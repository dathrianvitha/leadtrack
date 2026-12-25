BEGIN;
CREATE TABLE leadtrack.sync_receipts (
 creator integer NOT NULL REFERENCES leadtrack.users(id),
 operation uuid NOT NULL,
 lead integer NOT NULL UNIQUE REFERENCES leadtrack.leads(id),
 PRIMARY KEY (creator, operation)
);
ALTER TABLE leadtrack.sync_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON leadtrack.sync_receipts FROM public, anon, authenticated;

CREATE FUNCTION public.leadtrack_sync(payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,leadtrack AS $$
DECLARE
 actor_id integer;
 op uuid;
 result jsonb;
 saved integer;
BEGIN
 SELECT id INTO actor_id FROM users WHERE identity_id=auth.uid() AND active AND role='agent' FOR SHARE;
 IF actor_id IS NULL OR payload->'creator' IS DISTINCT FROM to_jsonb(actor_id) THEN
   RETURN '{"status":403}';
 END IF;
 IF coalesce(payload->>'operation','') !~ '^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' THEN
   RETURN '{"status":400}';
 END IF;
 op := (payload->>'operation')::uuid;
 -- Serialize concurrent retries before calling the existing validated creation path.
 PERFORM pg_advisory_xact_lock(actor_id,hashtext(op::text));
 SELECT lead INTO saved FROM sync_receipts WHERE creator=actor_id AND operation=op;
 IF FOUND THEN RETURN jsonb_build_object('id',saved); END IF;
 result := public.leadtrack_api('leads',payload);
 IF result ? 'id' THEN
   INSERT INTO sync_receipts VALUES(actor_id,op,(result->>'id')::integer);
 END IF;
 RETURN result;
EXCEPTION WHEN raise_exception OR data_exception THEN
 RETURN '{"status":400,"error":"Check premium, date, product and source."}';
END $$;
REVOKE ALL ON FUNCTION public.leadtrack_sync(jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.leadtrack_sync(jsonb) TO authenticated;
COMMIT;
