BEGIN;
CREATE FUNCTION public.leadtrack_report(period text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,leadtrack AS $$
DECLARE
 viewer users%rowtype;
 start_ms bigint;
 end_ms bigint;
 stale_before bigint := floor(extract(epoch FROM now())*1000)-1209600000;
 result jsonb;
BEGIN
 SELECT * INTO viewer FROM users WHERE identity_id=auth.uid() AND active FOR SHARE;
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 IF period IS NULL OR period !~ '^[1-9][0-9]{3}-(0[1-9]|1[012])$' THEN RETURN '{"status":400}'; END IF;
 start_ms:=extract(epoch FROM ((period||'-01')::timestamp AT TIME ZONE 'Asia/Kolkata'))*1000;
 end_ms:=extract(epoch FROM (((period||'-01')::timestamp + interval '1 month') AT TIME ZONE 'Asia/Kolkata'))*1000;
 SELECT jsonb_agg(q) INTO result FROM (
WITH activity AS (
 SELECT l.id AS lead,l.agent,'added' AS metric,'Created' AS kind,l.created AS stamp,0 AS item
 FROM leads l WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.lead=l.id AND e.kind='Reassigned')
 UNION ALL
 SELECT lead,agent,'visits','Visit',time,id FROM events WHERE kind='Visit'
 UNION ALL
 SELECT lead,requester,'visits','Meeting',completed,id FROM meetings WHERE completed IS NOT NULL
 UNION ALL
 SELECT l.id,l.agent,'issued','Issued',l.issued,0 FROM leads l WHERE l.issued IS NOT NULL
 AND coalesce((SELECT e.agent FROM events e WHERE e.lead=l.id AND e.destination='Policy Issued' ORDER BY e.id DESC LIMIT 1),l.agent)=l.agent
 UNION ALL
 SELECT l.id,l.agent,'stale','Last activity',coalesce((SELECT max(e.time) FROM events e WHERE e.lead=l.id AND e.kind IN ('Stage changed','Note','Visit','Follow-up') AND e.time>l.created),l.created),0
 FROM leads l WHERE l.stage NOT IN ('Policy Issued','Lost')
), details AS (
 SELECT a.*,l.name AS title,l.stage,l.area,p.name AS product,s.name AS source,
 CASE WHEN a.metric='issued' THEN l.actual ELSE 0 END AS amount
 FROM activity a JOIN leads l ON l.id=a.lead AND l.agent=a.agent
 LEFT JOIN catalog p ON p.id=l.product LEFT JOIN catalog s ON s.id=l.source
 WHERE (a.metric='stale' AND a.stamp<=stale_before) OR (a.metric<>'stale' AND a.stamp>=start_ms AND a.stamp<end_ms)
)
SELECT u.id,u.name,u.email,u.manager AS supervisor,m.name AS manager,
 t.leads,t.meetings,t.policies,t.premium,d.*
 FROM users u JOIN users m ON u.manager=m.id
 LEFT JOIN targets t ON t.agent=u.id AND t.month=period
 LEFT JOIN details d ON d.agent=u.id
 WHERE u.active AND u.role='agent' AND (viewer.role='owner' OR (viewer.role='do' AND u.manager=viewer.id) OR u.id=viewer.id)
 ORDER BY m.name,u.name,u.id,d.stamp DESC,d.lead,d.kind,d.item
 ) q;
 RETURN coalesce(result,'[]');
END $$;
REVOKE ALL ON FUNCTION public.leadtrack_report(text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.leadtrack_report(text) TO authenticated;
COMMIT;
