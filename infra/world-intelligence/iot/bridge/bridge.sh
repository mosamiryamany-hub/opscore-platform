#!/bin/sh
set -eu
: "${OPSC_IOT_API_ORIGIN:?Set OpsCore API origin}"
: "${OPSC_IOT_SESSION_COOKIE:?Set a dedicated tenant-scoped service-account session cookie}"
: "${OPSC_IOT_TOPIC:?Set one tenant-specific MQTT topic}"
: "${MQTT_BRIDGE_USER:?Set MQTT bridge username}"
: "${MQTT_BRIDGE_PASSWORD:?Set MQTT bridge password}"
: "${MQTT_DOMAIN:?Set broker TLS hostname}"
API_ORIGIN="${OPSC_IOT_API_ORIGIN%/}"
echo "OpsCore IoT bridge started for configured topic; session and payload values are never logged."
while :; do
  mosquitto_sub -h "$MQTT_DOMAIN" -p 8883 --cafile /certs/ca.crt -u "$MQTT_BRIDGE_USER" -P "$MQTT_BRIDGE_PASSWORD" -i opscore-iot-bridge -c -q 1 -t "$OPSC_IOT_TOPIC" -v | while IFS=' ' read -r topic payload; do
    [ -n "${payload:-}" ] || continue
    normalized="$(printf '%s' "$payload" | jq -ce '
      . as $o
      | ($o.result // {}) as $r
      | ($o.FeatureOfInterest.feature.geometry.coordinates // []) as $coords
      | ($r.eventType // $o.eventType) as $eventType
      | if ($eventType == "clear") then ($r.clearOfSourceEventId // $o.clearOfSourceEventId // $o.sourceEventId) else ($o.sourceEventId // $o["@iot.id"]) end as $rawSourceEventId
      | ($rawSourceEventId | tostring) as $sourceEventId
      | ($o["@iot.id"] // $o.messageId // $rawSourceEventId | tostring) as $rawIdempotencyKey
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
            and (.sourceEventId|type == "string") and (.sourceEventId|test("^[A-Za-z0-9._:-]{1,200}$"))\n            and (.idempotencyKey|type == "string") and (.idempotencyKey|test("^mqtt-observation:[A-Za-z0-9._:-]{1,200}$"))
            and (.expiresAt|type == "string")) then . else error("SENSOR_OBSERVATION_INVALID") end
    ' 2>/dev/null)" || { echo "Rejected malformed MQTT observation; source message not forwarded." >&2; continue; }
    key="$(printf '%s' "$normalized" | jq -r '.idempotencyKey')"
    body="$(printf '%s' "$normalized" | jq -c 'del(.idempotencyKey)')"
    if ! curl --silent --show-error --fail-with-body --retry 2 --retry-delay 1 --max-time 15 \
      -X POST "$API_ORIGIN/api/v1/geofences/dynamic-events" \
      -H "Cookie: $OPSC_IOT_SESSION_COOKIE" \
      -H 'Content-Type: application/json' \
      -H "Idempotency-Key: $key" \
      --data "$body" >/dev/null; then
      echo "OpsCore rejected or could not persist an MQTT observation; check service-account session and API health." >&2
    fi
  done
  echo "MQTT connection ended; retrying shortly." >&2
  sleep 5
done
