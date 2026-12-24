BEGIN;
CREATE SCHEMA leadtrack;
REVOKE ALL ON SCHEMA leadtrack FROM public, anon, authenticated;
SET LOCAL search_path=leadtrack,pg_catalog;
CREATE TABLE users(
 id serial PRIMARY KEY,
 identity_id uuid UNIQUE NOT NULL REFERENCES auth.users(id),
 name text NOT NULL,
 email text NOT NULL UNIQUE,
 role text NOT NULL CHECK(role IN ('owner','do','agent')),
 manager integer REFERENCES users,
 CHECK ((role='agent')=(manager IS NOT NULL))
);
CREATE UNIQUE INDEX one_owner ON users(role) WHERE role='owner';
CREATE TABLE catalog(
 id serial PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('Product','Source')),
 name text NOT NULL, archived integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX catalog_names ON catalog(kind,lower(name));

CREATE TABLE stages(
 name TEXT PRIMARY KEY,
 position INTEGER UNIQUE NOT NULL
);
INSERT INTO stages VALUES ('New',1),('Contacted',2),('Met',3),('Canvassing',4),
 ('DO Meeting',5),('Proposal Submitted',6),('Policy Issued',7),('Lost',8);

CREATE TABLE leads(
 id serial PRIMARY KEY,
 team INTEGER NOT NULL REFERENCES users,
 agent INTEGER NOT NULL REFERENCES users,
 creator INTEGER NOT NULL REFERENCES users,
 created bigint NOT NULL,
 name TEXT NOT NULL,
 mobile TEXT NOT NULL,
 area TEXT NOT NULL,
 occupation TEXT NOT NULL,
 source INTEGER REFERENCES catalog,
 product INTEGER REFERENCES catalog,
 expected bigint,
 followup TEXT NOT NULL,
 stage TEXT NOT NULL REFERENCES stages,
 actual bigint,
 issued bigint,
 revision INTEGER NOT NULL DEFAULT 1,
 UNIQUE(team,mobile),
 CHECK((stage='Policy Issued')=(actual IS NOT NULL)),
 CHECK((stage='Policy Issued')=(issued IS NOT NULL))
);
CREATE INDEX assigned ON leads(agent);
CREATE TABLE events(
 id serial PRIMARY KEY,
 lead INTEGER NOT NULL REFERENCES leads,
 actor INTEGER NOT NULL REFERENCES users,
 agent INTEGER NOT NULL REFERENCES users,
 time bigint NOT NULL,
 kind TEXT NOT NULL,
 detail TEXT NOT NULL,
 previous TEXT,
 destination TEXT,
 amount bigint
);
CREATE INDEX timeline ON events(lead,id);



CREATE TABLE targets(
 agent INTEGER NOT NULL REFERENCES users,
 month TEXT NOT NULL,
 leads INTEGER NOT NULL CHECK(leads>=0),
 meetings INTEGER NOT NULL CHECK(meetings>=0),
 policies INTEGER NOT NULL CHECK(policies>=0),
 premium bigint NOT NULL CHECK(premium>=0),
 PRIMARY KEY(agent,month)
);
CREATE INDEX visit_count ON events(agent,time) WHERE kind='Visit';
CREATE INDEX creation_count ON leads(agent,created);
CREATE INDEX issuance_count ON leads(agent,issued);



-- Only Supabase admin-created identities carry trusted app metadata.
CREATE FUNCTION leadtrack.provision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,leadtrack AS $$
DECLARE info jsonb := NEW.raw_app_meta_data->'leadtrack';
BEGIN
 IF info IS NULL THEN RETURN NEW; END IF;
 IF info->>'role' NOT IN ('do','agent') OR length(trim(info->>'name')) NOT BETWEEN 1 AND 80 THEN
   RAISE EXCEPTION 'Invalid profile';
 END IF;
 IF info->>'role'='agent' AND NOT EXISTS(SELECT 1 FROM users WHERE id=(info->>'manager')::int AND role IN ('do','owner')) THEN
   RAISE EXCEPTION 'Invalid manager';
 END IF;
 INSERT INTO users(identity_id,name,email,role,manager)
 VALUES(NEW.id,trim(info->>'name'),NEW.email,info->>'role',(info->>'manager')::int);
 RETURN NEW;
END $$;
CREATE TRIGGER leadtrack_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION leadtrack.provision();

CREATE FUNCTION leadtrack.to_paise(value text) RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
 IF value IS NULL OR value='' THEN RETURN NULL; END IF;
 IF value !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' THEN RAISE EXCEPTION 'Invalid premium'; END IF;
 RETURN (value::numeric*100)::bigint;
END $$;

CREATE FUNCTION public.leadtrack_api(route text, payload jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,leadtrack AS $$
DECLARE
 me users%rowtype;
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
 SELECT * INTO STRICT me FROM users WHERE identity_id=auth.uid();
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
 IF route='targets' AND me.role IN ('owner','do') AND EXISTS(SELECT 1 FROM users WHERE role='agent' AND id=(payload->>'agent')::int AND (me.role='owner' OR manager=me.id)) THEN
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
       (SELECT count(*) FROM leads WHERE agent=u.id AND created>=lo AND created<hi) AS added,
       (SELECT count(*) FROM events WHERE agent=u.id AND kind='Visit' AND time>=lo AND time<hi) AS visits,
       (SELECT count(*) FROM leads WHERE agent=u.id AND issued>=lo AND issued<hi) AS issued,
       (SELECT coalesce(sum(actual),0) FROM leads WHERE agent=u.id AND issued>=lo AND issued<hi) AS collected
     FROM users u JOIN users s ON s.id=u.manager LEFT JOIN targets t ON t.agent=u.id AND t.month=period
     WHERE u.role='agent' AND (me.role='owner' OR u.manager=me.id OR u.id=me.id) ORDER BY s.name,u.name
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
 SELECT manager INTO STRICT item.team FROM users WHERE id=item.agent AND role='agent';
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
 IF route LIKE 'leads%' THEN RETURN '{"status":409,"error":"Mobile already exists in this team."}'; END IF;
 RETURN '{"status":409}';
END $$;
REVOKE ALL ON FUNCTION public.leadtrack_api(text,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.leadtrack_api(text,jsonb) TO authenticated;
COMMIT;
