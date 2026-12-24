BEGIN;
SET LOCAL search_path=leadtrack,pg_catalog;
ALTER TABLE users ADD COLUMN active boolean NOT NULL DEFAULT true;
-- Retire only the banned temporary verification identities, keeping demo teams.
UPDATE users u SET active=false FROM auth.users a WHERE a.id=u.identity_id
 AND a.banned_until>now() AND u.email IN ('testdo@example.test','testagent@example.test') AND u.role<>'owner';
CREATE TABLE meetings(
 id serial PRIMARY KEY, lead INTEGER NOT NULL REFERENCES leads,
 requester INTEGER NOT NULL REFERENCES users, recipient INTEGER NOT NULL REFERENCES users,
 scheduled bigint NOT NULL, status TEXT NOT NULL DEFAULT 'Pending'
 CHECK(status IN ('Pending','Accepted','Rescheduled','Declined','Completed','Cancelled')),
 reason TEXT, outcome TEXT, completed bigint,
 CHECK((status='Completed')=(completed IS NOT NULL))
);
CREATE INDEX inbox ON meetings(recipient);
CREATE INDEX credits ON meetings(requester,completed);

-- Serialize profile provisioning against a concurrent manager departure.
CREATE FUNCTION leadtrack.check_manager() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,leadtrack AS $$
BEGIN
 IF NEW.role='agent' THEN
   PERFORM id FROM users WHERE id=NEW.manager AND active AND role IN ('owner','do') FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Inactive manager'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER active_manager BEFORE INSERT OR UPDATE OF manager ON users FOR EACH ROW EXECUTE FUNCTION leadtrack.check_manager();


CREATE OR REPLACE FUNCTION public.leadtrack_api(route text, payload jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,leadtrack AS $$
DECLARE
 me users%rowtype;
 member users%rowtype;
 appointment meetings%rowtype;
 dest int;
 slot bigint;
 op text:=payload->>'action';
 memo text:=regexp_replace(coalesce(payload->>'note',''),'^[[:space:]]+|[[:space:]]+$','','g');
 prior leads%rowtype;
 item leads%rowtype;
 record_id int;
 result jsonb;
 stamp bigint := floor(extract(epoch from clock_timestamp())*1000);
 period text;
 lo bigint;
 hi bigint;
 label text := trim(payload->>'name');
BEGIN
 -- Team changes exclude concurrent edits and requests until commit.
 IF route='team' THEN LOCK TABLE users IN EXCLUSIVE MODE; END IF;
 SELECT * INTO me FROM users WHERE identity_id=auth.uid() AND active FOR SHARE;
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 IF route='meetings' AND payload IS NULL THEN
 RETURN jsonb_build_object(
 'rows',coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id DESC) FROM (
 SELECT m.*,l.name AS title,a.name AS sender,r.name AS receiver FROM meetings m
 JOIN leads l ON l.id=m.lead JOIN users a ON a.id=m.requester JOIN users r ON r.id=m.recipient
 WHERE (m.requester=me.id OR m.recipient=me.id) AND l.agent=m.requester AND (r.role='owner' OR l.team=r.id)) q),'[]'),
 'leads',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'mobile',mobile) ORDER BY name) FROM leads WHERE agent=me.id),'[]'),
 'recipients',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role)) FROM users WHERE me.role='agent' AND active AND (role='owner' OR id=me.manager)),'[]'));
 END IF;
 IF route IN ('team','meetings') THEN
 record_id:=(payload->>'id')::int;
 dest:=(payload->>'destination')::int;
 IF route='team' THEN
 SELECT * INTO member FROM users WHERE id=record_id AND role<>'owner' AND (me.role='owner' OR (me.role='do' AND manager=me.id)) FOR UPDATE;
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 IF op='deactivate' THEN
 IF NOT member.active OR EXISTS(SELECT FROM users WHERE manager=record_id) THEN RETURN '{"status":409,"error":"Move every agent to another DO first."}'; END IF;
 UPDATE users SET active=false WHERE id=record_id;
 ELSIF member.role='agent' THEN
 SELECT name INTO label FROM users WHERE id=dest AND active AND
 ((op='move' AND me.role='owner' AND role='do' AND id<>member.manager) OR
 (op='reassign' AND NOT member.active AND role='agent' AND manager=member.manager));
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 INSERT INTO events(lead,actor,agent,time,kind,detail)
 SELECT id,me.id,agent,stamp,CASE WHEN op='move' THEN 'Team moved' ELSE 'Reassigned' END,member.name||' → '||label FROM leads WHERE agent=record_id;
 IF op='move' THEN
 UPDATE users SET manager=dest WHERE id=record_id;
 UPDATE leads SET team=dest,revision=revision+1 WHERE agent=record_id;
 ELSE
 UPDATE leads SET agent=dest,revision=revision+1 WHERE agent=record_id;
 END IF;
 ELSE RETURN '{"status":403}'; END IF;
 UPDATE meetings SET status='Cancelled',reason='Team change' WHERE (requester=record_id OR recipient=record_id) AND status IN ('Pending','Accepted','Rescheduled');
 RETURN '{}';
 END IF;
 slot:=(payload->>'scheduled')::bigint;
 IF length(memo)>1000 THEN RETURN '{"status":400}'; END IF;
 IF op IN ('request','reschedule') AND coalesce(slot,0) NOT BETWEEN stamp+1 AND 253402280000000 THEN RETURN '{"status":400,"error":"Choose a future time in IST."}'; END IF;
 IF op='request' THEN
 IF me.role<>'agent' OR NOT EXISTS(SELECT FROM leads WHERE id=record_id AND agent=me.id) OR NOT EXISTS(SELECT FROM users WHERE id=dest AND active AND (role='owner' OR id=me.manager)) THEN RETURN '{"status":403}'; END IF;
 INSERT INTO meetings(lead,requester,recipient,scheduled) VALUES(record_id,me.id,dest,slot);
 RETURN '{}';
 END IF;
 SELECT * INTO appointment FROM meetings WHERE id=record_id AND recipient=me.id FOR UPDATE;
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 IF op='complete' THEN
 IF appointment.status NOT IN ('Accepted','Rescheduled') OR appointment.scheduled>stamp THEN RETURN '{"status":409,"error":"Complete only a confirmed meeting once its time arrives."}'; END IF;
 IF memo='' THEN RETURN '{"status":400,"error":"Enter an outcome."}'; END IF;
 UPDATE meetings SET status='Completed',completed=stamp,outcome=memo WHERE id=record_id;
 ELSIF appointment.status<>'Pending' THEN RETURN '{"status":409}';
 ELSIF op='accept' THEN UPDATE meetings SET status='Accepted' WHERE id=record_id;
 ELSIF op IN ('decline','reschedule') THEN
 IF memo='' OR (op='reschedule' AND slot=appointment.scheduled) THEN RETURN '{"status":400,"error":"Enter a reason and check the new time."}'; END IF;
 UPDATE meetings SET status=CASE WHEN op='decline' THEN 'Declined' ELSE 'Rescheduled' END,scheduled=CASE WHEN op='decline' THEN scheduled ELSE slot END,reason=memo WHERE id=record_id;
 ELSE RETURN '{"status":400}'; END IF;
 RETURN '{}';
 END IF;
 IF route='home' AND payload IS NULL THEN
   RETURN jsonb_build_object('me',to_jsonb(me)-'identity_id',
   'users',coalesce((SELECT jsonb_agg(to_jsonb(u)-'identity_id' ORDER BY u.name) FROM users u
     WHERE me.role='owner' OR (me.role='do' AND u.manager=me.id)),'[]'),
   'catalog',coalesce((SELECT jsonb_agg(c ORDER BY c.kind,c.name) FROM catalog c WHERE me.role='owner'),'[]'));
 END IF;
 IF route='catalog' AND me.role='owner' AND length(label) BETWEEN 1 AND 80 THEN
   IF payload?'id' THEN
     UPDATE catalog SET name=label,archived=CASE WHEN (payload->>'archived')::boolean THEN 1 ELSE 0 END WHERE id=(payload->>'id')::int;
   ELSE INSERT INTO catalog(kind,name) VALUES(payload->>'kind',label);
   END IF;
   RETURN '{}';
 END IF;
 IF route='targets' AND me.role IN ('owner','do') AND EXISTS(SELECT 1 FROM users WHERE active AND role='agent' AND id=(payload->>'agent')::int AND (me.role='owner' OR manager=me.id)) THEN
   IF payload->>'month' ~ '^[1-9][0-9]{3}-(0[1-9]|1[012])$' THEN
     INSERT INTO targets(agent,month,leads,meetings,policies,premium)
     VALUES((payload->>'agent')::int,payload->>'month',(payload->>'leads')::int,(payload->>'meetings')::int,(payload->>'policies')::int,to_paise(payload->>'premium'))
     ON CONFLICT(agent,month) DO UPDATE SET leads=excluded.leads, meetings=excluded.meetings, policies=excluded.policies, premium=excluded.premium;
     RETURN '{}';
   END IF;
 END IF;
 IF route ~ '^dashboard/[1-9][0-9]{3}-(0[1-9]|1[012])$' AND payload IS NULL THEN
   period:=split_part(route,'/',2);
   lo:=extract(epoch FROM ((period||'-01')::timestamp AT TIME ZONE 'Asia/Kolkata'))*1000;
   hi:=extract(epoch FROM (((period||'-01')::timestamp + interval '1 month') AT TIME ZONE 'Asia/Kolkata'))*1000;
   SELECT jsonb_agg(d) INTO result FROM (
     SELECT u.id,u.name,u.email,s.name AS manager,t.leads,t.meetings,t.policies,t.premium,
       (SELECT count(*) FROM leads WHERE coalesce((SELECT e.agent FROM events e WHERE e.lead=leads.id AND e.kind='Reassigned' ORDER BY e.id LIMIT 1),agent)=u.id AND created>=lo AND created<hi) AS added,
       (SELECT count(*) FROM events WHERE agent=u.id AND kind='Visit' AND time>=lo AND time<hi) + (SELECT count(*) FROM meetings WHERE requester=u.id AND completed>=lo AND completed<hi) AS visits,
       (SELECT count(*) FROM leads WHERE coalesce((SELECT e.agent FROM events e WHERE e.lead=leads.id AND e.destination='Policy Issued' ORDER BY e.id DESC LIMIT 1),agent)=u.id AND issued>=lo AND issued<hi) AS issued,
       (SELECT coalesce(sum(actual),0) FROM leads WHERE coalesce((SELECT e.agent FROM events e WHERE e.lead=leads.id AND e.destination='Policy Issued' ORDER BY e.id DESC LIMIT 1),agent)=u.id AND issued>=lo AND issued<hi) AS collected
     FROM users u JOIN users s ON s.id=u.manager LEFT JOIN targets t ON t.agent=u.id AND t.month=period
     WHERE u.active AND u.role='agent' AND (me.role='owner' OR u.manager=me.id OR u.id=me.id) ORDER BY s.name,u.name
   ) d;
   RETURN coalesce(result,'[]');
 END IF;
 IF route='leads' AND payload IS NULL THEN
   RETURN jsonb_build_object('rows',coalesce((SELECT jsonb_agg(to_jsonb(l)||jsonb_build_object('assigned',u.name) ORDER BY l.id DESC)
   FROM leads l JOIN users u ON u.id=l.agent WHERE me.role='owner' OR l.team=me.id OR l.agent=me.id),'[]'),
   'stages',(SELECT jsonb_agg(name ORDER BY position) FROM stages),
   'catalog',coalesce((SELECT jsonb_agg(c ORDER BY c.name) FROM catalog c),'[]'));
 END IF;
 IF route ~ '^leads/[0-9]+$' THEN
   record_id:=split_part(route,'/',2)::int;
   SELECT * INTO prior FROM leads WHERE id=record_id AND (me.role='owner' OR team=me.id OR agent=me.id) FOR UPDATE;
   IF NOT FOUND THEN RETURN '{"status":404}'; END IF;
   IF payload IS NULL THEN
     RETURN jsonb_build_object('lead',to_jsonb(prior)||jsonb_build_object('assigned',(SELECT name FROM users WHERE id=prior.agent)),
       'history',coalesce((SELECT jsonb_agg(to_jsonb(e)||jsonb_build_object('author',u.name) ORDER BY e.id DESC)
        FROM events e JOIN users u ON u.id=e.actor WHERE e.lead=record_id),'[]'));
   END IF;
   IF prior.revision IS DISTINCT FROM (payload->>'revision')::int THEN RETURN '{"status":409,"error":"Reopen this lead before saving."}'; END IF;
 ELSIF route<>'leads' OR route IS NULL THEN RETURN '{"status":403}';
 END IF;
 IF me.role='do' THEN RETURN '{"status":403}'; END IF;
 item.agent:=coalesce(prior.agent,CASE WHEN me.role='agent' THEN me.id ELSE (payload->>'agent')::int END);
 SELECT manager INTO STRICT item.team FROM users WHERE id=item.agent AND active AND role='agent';
 item.mobile:=regexp_replace(translate(payload->>'mobile',' -',''), '^[+]91','');
 IF coalesce(length(label),0) NOT BETWEEN 1 AND 80 THEN RETURN '{"status":400,"error":"Name must have 1–80 characters."}'; END IF;
 IF coalesce(item.mobile,'') !~ '^[0-9]{10}$' THEN RETURN '{"status":400,"error":"Mobile must have 10 digits with optional +91."}'; END IF;
 item.stage:=CASE WHEN record_id IS NULL THEN 'New' ELSE payload->>'stage' END;
 item.expected:=to_paise(payload->>'expected');
 IF item.stage='Policy Issued' THEN
   item.actual:=to_paise(payload->>'actual');
   IF item.actual IS NULL THEN RETURN '{"status":400,"error":"Enter actual annual premium."}'; END IF;
   item.issued:=coalesce(prior.issued,stamp);
 END IF;
 item.followup:=coalesce(payload->>'followup','');
 IF item.followup<>'' AND to_char(item.followup::date,'YYYY-MM-DD')<>item.followup THEN RAISE EXCEPTION 'Invalid date'; END IF;
 item.product:=nullif(payload->>'product','')::int;
 item.source:=nullif(payload->>'source','')::int;
 IF item.product IS NOT NULL AND item.product IS DISTINCT FROM prior.product AND NOT EXISTS(SELECT 1 FROM catalog WHERE id=item.product AND kind='Product' AND archived=0) THEN RAISE EXCEPTION 'Invalid product'; END IF;
 IF item.source IS NOT NULL AND item.source IS DISTINCT FROM prior.source AND NOT EXISTS(SELECT 1 FROM catalog WHERE id=item.source AND kind='Source' AND archived=0) THEN RAISE EXCEPTION 'Invalid source'; END IF;
 item.area:=coalesce(payload->>'area','');
 item.occupation:=coalesce(payload->>'occupation','');
 IF record_id IS NULL THEN
   INSERT INTO leads(agent,team,creator,created,name,mobile,area,occupation,source,product,expected,followup,stage)
   VALUES(item.agent,item.team,me.id,stamp,label,item.mobile,item.area,item.occupation,item.source,item.product,item.expected,item.followup,item.stage)
   RETURNING id INTO record_id;
 ELSE
   UPDATE leads SET name=label,mobile=item.mobile,area=item.area,occupation=item.occupation,source=item.source,product=item.product,
    expected=item.expected,followup=item.followup,stage=item.stage,actual=item.actual,issued=item.issued,revision=revision+1 WHERE id=record_id;
 END IF;
 IF prior.stage IS DISTINCT FROM item.stage THEN
   INSERT INTO events(lead,actor,agent,time,kind,detail,previous,destination,amount)
   VALUES(record_id,me.id,item.agent,stamp,CASE WHEN prior.id IS NULL THEN 'Lead created' ELSE 'Stage changed' END,
   coalesce(prior.stage||' → ','')||item.stage,prior.stage,item.stage,item.actual);
 ELSIF prior.actual IS DISTINCT FROM item.actual THEN
   INSERT INTO events(lead,actor,agent,time,kind,detail) VALUES(record_id,me.id,item.agent,stamp,'Premium updated',(item.actual/100.0)::text);
 END IF;
 IF coalesce(prior.followup,'')<>item.followup THEN
   INSERT INTO events(lead,actor,agent,time,kind,detail) VALUES(record_id,me.id,item.agent,stamp,'Follow-up',coalesce(nullif(item.followup,''),'Cleared'));
 END IF;
 IF length(trim(payload->>'note'))>0 THEN
   INSERT INTO events(lead,actor,agent,time,kind,detail) VALUES(record_id,me.id,item.agent,stamp,'Note',trim(payload->>'note'));
 END IF;
 IF payload->'visit'='true'::jsonb THEN
   INSERT INTO events(lead,actor,agent,time,kind,detail) VALUES(record_id,me.id,item.agent,stamp,'Visit','Visit logged');
 END IF;
 RETURN jsonb_build_object('id',record_id);
EXCEPTION WHEN unique_violation THEN
 IF route='team' THEN RETURN '{"status":409,"error":"Duplicate mobile in destination team. Nothing moved."}'; END IF;
 IF route LIKE 'leads%' THEN RETURN '{"status":409,"error":"Mobile already exists in this team."}'; END IF;
 RETURN '{"status":409}';
END $$;
REVOKE ALL ON FUNCTION public.leadtrack_api(text,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.leadtrack_api(text,jsonb) TO authenticated;
COMMIT;
