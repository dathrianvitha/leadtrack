BEGIN;
CREATE FUNCTION public.leadtrack_analytics(period text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,leadtrack AS $$
DECLARE
 viewer users%rowtype;
 start_ms bigint;
 end_ms bigint;
 result jsonb;
BEGIN
 SELECT * INTO viewer FROM users WHERE identity_id=auth.uid() AND active FOR SHARE;
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 IF period IS NULL OR period !~ '^[1-9][0-9]{3}-(0[1-9]|1[012])$' THEN RETURN '{"status":400}'; END IF;
 start_ms:=extract(epoch FROM ((period||'-01')::timestamp AT TIME ZONE 'Asia/Kolkata'))*1000;
 end_ms:=extract(epoch FROM (((period||'-01')::timestamp + interval '1 month') AT TIME ZONE 'Asia/Kolkata'))*1000;
 SELECT jsonb_agg(q) INTO result FROM (
WITH permitted AS (
 SELECT u.id,u.name FROM users u WHERE u.active AND u.role='agent'
 AND (viewer.role='owner' OR (viewer.role='do' AND u.manager=viewer.id) OR u.id=viewer.id)
), cohort AS (
 SELECT l.id FROM leads l JOIN permitted a ON a.id=l.agent WHERE l.created>=start_ms AND l.created<end_ms
), counts AS (
 SELECT a.id,a.name,count(l.id) AS n FROM permitted a LEFT JOIN leads l
 ON l.issued>=start_ms AND l.issued<end_ms AND coalesce((SELECT e.agent FROM events e JOIN stages s ON s.name=e.destination
 WHERE e.lead=l.id AND s.category='won' ORDER BY e.id DESC LIMIT 1),l.agent)=a.id
 GROUP BY a.id,a.name
), reached AS (
 SELECT e.destination,count(DISTINCT e.lead) AS n FROM events e JOIN cohort c ON c.id=e.lead GROUP BY e.destination
)
SELECT 'stage' AS kind,s.position AS slot,s.label AS title,coalesce(r.n,0) AS total,(SELECT count(*) FROM cohort) AS size
 FROM stages s LEFT JOIN reached r ON r.destination=s.name WHERE s.enabled=1 OR r.n>0
UNION ALL
SELECT 'agent',rank() OVER(ORDER BY n DESC),name,n,id FROM counts
ORDER BY 1,2,3,5
 ) q;
 RETURN coalesce(result,'[]');
END $$;
REVOKE ALL ON FUNCTION public.leadtrack_analytics(text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.leadtrack_analytics(text) TO authenticated;
COMMIT;
