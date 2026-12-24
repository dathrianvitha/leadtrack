-- Auth may attach trusted app metadata after inserting the identity.
CREATE OR REPLACE TRIGGER leadtrack_profile_metadata
AFTER UPDATE OF raw_app_meta_data ON auth.users
FOR EACH ROW WHEN (
  (OLD.raw_app_meta_data->'leadtrack') IS NULL
  AND (NEW.raw_app_meta_data->'leadtrack') IS NOT NULL
)
EXECUTE FUNCTION leadtrack.provision();
