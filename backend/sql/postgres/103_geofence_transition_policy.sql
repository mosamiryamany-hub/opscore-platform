-- 103: persist validated, per-geofence transition and geometric hysteresis policy.
BEGIN;
ALTER TABLE public.geofences
 ADD COLUMN IF NOT EXISTS transition_config_json text NOT NULL
 DEFAULT '{"debounceSamples":2,"debounceMs":1000,"dwellMs":5000,"replayWindow":256,"enterBufferM":10,"exitBufferM":15}';
DO $policy$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.geofences'::regclass AND conname='geofences_transition_config_object_check') THEN
  ALTER TABLE public.geofences ADD CONSTRAINT geofences_transition_config_object_check
   CHECK (jsonb_typeof(transition_config_json::jsonb)='object');
 END IF;
END $policy$;
COMMIT;
