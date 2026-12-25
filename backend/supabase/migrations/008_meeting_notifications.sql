BEGIN;
SET LOCAL search_path=leadtrack,pg_catalog;
CREATE TABLE meeting_notifications (
 id serial PRIMARY KEY,
 meeting INTEGER NOT NULL REFERENCES meetings(id),
 recipient INTEGER NOT NULL REFERENCES users(id),
 seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX meeting_notification_inbox ON meeting_notifications(recipient,id) WHERE seen=0;
CREATE VIEW unread_meeting_notifications AS
 SELECT n.id,n.recipient FROM meeting_notifications n
 JOIN meetings m ON m.id=n.meeting JOIN leads l ON l.id=m.lead
 JOIN users r ON r.id=m.recipient
 WHERE n.seen=0 AND l.agent=m.requester AND (r.role='owner' OR l.team=r.id);
REVOKE ALL ON meeting_notifications,unread_meeting_notifications FROM public,anon,authenticated;
ALTER TABLE meeting_notifications ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION notify_meeting_update() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,leadtrack AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.status='Pending' THEN
     INSERT INTO meeting_notifications(meeting,recipient) VALUES(NEW.id,NEW.recipient);
   END IF;
 ELSIF OLD.status='Pending' AND NEW.status IN ('Accepted','Rescheduled') THEN
   INSERT INTO meeting_notifications(meeting,recipient) VALUES(NEW.id,NEW.requester);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION notify_meeting_update() FROM public,anon,authenticated;
CREATE TRIGGER meeting_update_notification AFTER INSERT OR UPDATE OF status ON meetings
 FOR EACH ROW EXECUTE FUNCTION notify_meeting_update();

CREATE FUNCTION public.leadtrack_meeting_notifications(seen_ids integer[] DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,leadtrack AS $$
DECLARE viewer integer;
BEGIN
 SELECT id INTO viewer FROM users WHERE identity_id=auth.uid() AND active FOR SHARE;
 IF NOT FOUND THEN RETURN '{"status":403}'; END IF;
 IF cardinality(seen_ids)>200 THEN RETURN '{"status":400}'; END IF;
 IF seen_ids IS NOT NULL THEN
   UPDATE meeting_notifications SET seen=1 WHERE recipient=viewer AND seen=0 AND id=ANY(seen_ids);
 END IF;
 RETURN (SELECT jsonb_build_object('count',count(*),'ids',coalesce((SELECT jsonb_agg(id) FROM (SELECT id FROM unread_meeting_notifications WHERE recipient=viewer ORDER BY id LIMIT 200) a),'[]'::jsonb))
 FROM unread_meeting_notifications WHERE recipient=viewer);
END $$;
REVOKE ALL ON FUNCTION public.leadtrack_meeting_notifications(integer[]) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.leadtrack_meeting_notifications(integer[]) TO authenticated;
COMMIT;
