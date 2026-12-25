BEGIN;
CREATE TABLE meeting_notifications (
 id INTEGER PRIMARY KEY,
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
CREATE TRIGGER notify_meeting_request AFTER INSERT ON meetings
WHEN NEW.status='Pending' BEGIN
 INSERT INTO meeting_notifications(meeting,recipient) VALUES(NEW.id,NEW.recipient);
END;
CREATE TRIGGER notify_meeting_response AFTER UPDATE OF status ON meetings
WHEN OLD.status='Pending' AND NEW.status IN ('Accepted','Rescheduled') BEGIN
 INSERT INTO meeting_notifications(meeting,recipient) VALUES(NEW.id,NEW.requester);
END;
PRAGMA user_version=7;
COMMIT;
