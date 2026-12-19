-- SQLite parity: per-geofence validated transition and hysteresis policy.
ALTER TABLE geofences ADD COLUMN transition_config_json TEXT NOT NULL DEFAULT '{"debounceSamples":2,"debounceMs":1000,"dwellMs":5000,"replayWindow":256,"enterBufferM":10,"exitBufferM":15}';
