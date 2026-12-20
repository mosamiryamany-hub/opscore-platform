#!/bin/sh
set -eu
: "${OPSC_IOT_API_ORIGIN:?Set OpsCore API origin}"
: "${OPSC_IOT_SESSION_COOKIE:?Set a dedicated tenant-scoped service-account session cookie}"
: "${OPSC_IOT_TOPIC:?Set one tenant-specific MQTT topic}"
: "${MQTT_BRIDGE_USER:?Set MQTT bridge username}"
: "${MQTT_BRIDGE_PASSWORD:?Set MQTT bridge password}"
: "${MQTT_DOMAIN:?Set broker TLS hostname}"
API_ORIGIN="${OPSC_IOT_API_ORIGIN%/}"
QUEUE_DIR="${OPSC_IOT_QUEUE_DIR:-/data/queue}"
QUEUE_WARN_FILES="${OPSC_IOT_QUEUE_WARN_FILES:-1000}"
case "$QUEUE_WARN_FILES" in ''|*[!0-9]*) echo "OPSC_IOT_QUEUE_WARN_FILES must be an integer" >&2; exit 1 ;; esac
[ "$QUEUE_WARN_FILES" -ge 1 ] && [ "$QUEUE_WARN_FILES" -le 10000 ] || { echo "OPSC_IOT_QUEUE_WARN_FILES must be between 1 and 10000" >&2; exit 1; }
umask 077
mkdir -p "$QUEUE_DIR"
chmod 700 "$QUEUE_DIR"
echo "OpsCore IoT bridge started; persisted events are retried by a separate queue worker. Secrets/payloads are never logged."
flush_worker() {
  while :; do
    flush_pending || true
    sleep 5
  done
}
flush_worker &
FLUSH_PID=$!
trap 'kill "$FLUSH_PID" 2>/dev/null || true; wait "$FLUSH_PID" 2>/dev/null || true; exit 0' TERM INT

next_sequence() {
  sequence=0
  if [ -f "$QUEUE_DIR/.sequence" ]; then
    sequence="$(cat "$QUEUE_DIR/.sequence")"
    case "$sequence" in ''|*[!0-9]*) sequence=0 ;; esac
  fi
  sequence=$((sequence + 1))
  sequence_tmp="$QUEUE_DIR/.sequence.$$"
  printf '%s\n' "$sequence" > "$sequence_tmp"
  chmod 600 "$sequence_tmp"
  mv "$sequence_tmp" "$QUEUE_DIR/.sequence"
  printf '%020d' "$sequence"
}

post_event() {
  event_key="$1"
  event_body="$2"
  curl --silent --show-error --max-time 15 --output /dev/null --write-out '%{http_code}' \
    -X POST "$API_ORIGIN/api/v1/geofences/dynamic-events" \
    -H "Cookie: $OPSC_IOT_SESSION_COOKIE" \
    -H "Origin: $API_ORIGIN" \
    -H 'Content-Type: application/json' \
    -H "Idempotency-Key: $event_key" \
    --data "$event_body" || true
}

flush_pending() {
  for pending in "$QUEUE_DIR"/*.json; do
    [ -f "$pending" ] || continue
    event_key="$(sed -n '1p' "$pending")"
    event_body="$(sed -n '2p' "$pending")"
    if [ -z "$event_key" ] || [ -z "$event_body" ]; then
      echo "Malformed local IoT queue entry retained for operator inspection." >&2
      return 1
    fi
    http_status="$(post_event "$event_key" "$event_body")"
    case "$http_status" in
      2??) rm -f "$pending" ;;
      *) echo "OpsCore IoT delivery deferred; queued event retained (HTTP ${http_status:-000})." >&2; return 1 ;;
    esac
  done
  return 0
}

enqueue_event() {
  event_key="$1"
  event_body="$2"
  digest="$(printf '%s' "$event_key" | sha256sum | cut -d ' ' -f 1)"
  count=0
  for item in "$QUEUE_DIR"/*.json; do [ -f "$item" ] && count=$((count + 1)); done
  if [ "$count" -ge "$QUEUE_WARN_FILES" ] && [ ! -f "$QUEUE_DIR/.queue-warning" ]; then
    : > "$QUEUE_DIR/.queue-warning"
    chmod 600 "$QUEUE_DIR/.queue-warning"
    echo "OpsCore IoT durable queue crossed its warning threshold; delivery continues while disk monitoring alerts the operator." >&2
  elif [ "$count" -lt "$QUEUE_WARN_FILES" ] && [ -f "$QUEUE_DIR/.queue-warning" ]; then
    rm -f "$QUEUE_DIR/.queue-warning"
  fi
  sequence="$(next_sequence)"
  pending="$QUEUE_DIR/$sequence-$digest.json"
  temporary="$QUEUE_DIR/.$sequence-$digest.$$"
  printf '%s\n%s\n' "$event_key" "$event_body" > "$temporary"
  chmod 600 "$temporary"
  mv "$temporary" "$pending"
}

while :; do
  flush_pending || true
  mosquitto_sub -h "$MQTT_DOMAIN" -p 8883 --cafile /certs/ca.crt -u "$MQTT_BRIDGE_USER" -P "$MQTT_BRIDGE_PASSWORD" -i opscore-iot-bridge -c -q 1 -t "$OPSC_IOT_TOPIC" -v | while IFS=' ' read -r topic payload; do
    [ -n "${payload:-}" ] || continue
    normalized="$(printf '%s' "$payload" | jq -ce '
      . as $o
      | ($o.result // {}) as $r
      | ($o.FeatureOfInterest.feature.geometry.coordinates // []) as $coords
      | ($r.eventType // $o.eventType) as $eventType
      | if ($eventType == "clear") then ($r.clearOfSourceEventId // $o.clearOfSourceEventId // $o.sourceEventId) else ($o.sourceEventId // $o["@iot.id"]) end as $rawSourceEventId
      | ($rawSourceEventId | tostring) as $sourceEventId
      | ($o["@iot.id"] // $o.messageId // null | tostring) as $rawIdempotencyKey
      | {
          idempotencyKey: ("mqtt-observation:" + $rawIdempotencyKey),
          source: (if $eventType == "clear" then "mqtt-sensor-gateway-clear" else "mqtt-sensor-gateway" end),
          eventType: $eventType,
          severity: ($r.severity // $o.severity),
          latitude: ($r.latitude // $o.latitude // $coords[1]),
          longitude: ($r.longitude // $o.longitude // $coords[0]),
          radiusM: ($r.radiusM // $o.radiusM),
          reason: ($r.reason // $o.reason // $o.Datastream.name // "SensorThings alarm"),
          sourceEventId: $sourceEventId,
          activeFrom: ($o.phenomenonTime // $o.activeFrom),
          expiresAt: ($r.expiresAt // $o.expiresAt),
          geofenceId: ($r.geofenceId // $o.geofenceId)
        }
      | with_entries(select(.value != null))
      | if ((.eventType == "hazard" or .eventType == "restriction" or .eventType == "clear")
            and (.severity == "low" or .severity == "medium" or .severity == "high" or .severity == "critical")
            and (.latitude|type == "number") and (.longitude|type == "number")
            and (.radiusM|type == "number") and (.reason|type == "string")
            and (.sourceEventId|type == "string") and (.sourceEventId != "null") and (.sourceEventId|test("^[A-Za-z0-9._:-]{1,200}$"))
            and (.idempotencyKey|type == "string") and (.idempotencyKey != "mqtt-observation:null") and (.idempotencyKey|test("^mqtt-observation:[A-Za-z0-9._:-]{1,200}$"))
            and (.expiresAt|type == "string")) then . else error("SENSOR_OBSERVATION_INVALID") end
    ' 2>/dev/null)" || { echo "Rejected malformed MQTT observation; source message not forwarded." >&2; continue; }
    key="$(printf '%s' "$normalized" | jq -r '.idempotencyKey')"
    body="$(printf '%s' "$normalized" | jq -c 'del(.idempotencyKey)')"
    if ! enqueue_event "$key" "$body"; then
      echo "CRITICAL: durable IoT spool write failed; source device must retain and replay this event until OpsCore confirms it." >&2
    fi
  done
  echo "MQTT connection ended; reconnecting with pending queue preserved." >&2
  sleep 5
done
