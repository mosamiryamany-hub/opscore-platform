#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
[[ "$EUID" -eq 0 ]] || { echo "Run this setup as root (sudo ./setup.sh) so broker-owned files can be prepared safely." >&2; exit 1; }
[[ -f .env ]] || { echo "Copy .env.example to .env first" >&2; exit 1; }
set -a; source .env; set +a
for name in MQTT_DOMAIN MQTT_DEVICE_USER MQTT_DEVICE_PASSWORD MQTT_BRIDGE_USER MQTT_BRIDGE_PASSWORD OPSC_IOT_TOPIC OPSC_IOT_API_ORIGIN OPSC_IOT_SESSION_COOKIE; do
  [[ -n "${!name:-}" ]] || { echo "Missing $name" >&2; exit 1; }
done
[[ "$OPSC_IOT_TOPIC" =~ ^opscore/[A-Za-z0-9_-]{1,128}/observations$ ]] || { echo "OPSC_IOT_TOPIC must be one tenant topic: opscore/<tenant-id>/observations" >&2; exit 1; }
[[ "$MQTT_DEVICE_PASSWORD" =~ ^[A-Fa-f0-9]{64}$ && "$MQTT_BRIDGE_PASSWORD" =~ ^[A-Fa-f0-9]{64}$ ]] || { echo "MQTT passwords must each be unique 64-hex-character secrets" >&2; exit 1; }
[[ "$MQTT_DEVICE_PASSWORD" != "$MQTT_BRIDGE_PASSWORD" ]] || { echo "Device and bridge MQTT passwords must differ" >&2; exit 1; }
[[ "$OPSC_IOT_API_ORIGIN" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || { echo "OPSC_IOT_API_ORIGIN must be a bare HTTPS origin" >&2; exit 1; }
[[ "$OPSC_IOT_SESSION_COOKIE" =~ ^__Host-opscore_session=[A-Za-z0-9._~-]{16,512}$ ]] || { echo "OPSC_IOT_SESSION_COOKIE must contain a valid __Host-opscore_session service cookie" >&2; exit 1; }
mkdir -p certs config data/bridge
if [[ ! -s certs/ca.crt || ! -s certs/ca.key ]]; then
  rm -f certs/ca.crt certs/ca.key certs/server.crt certs/server.key certs/server.csr certs/server.ext
  openssl req -x509 -newkey rsa:4096 -nodes -keyout certs/ca.key -out certs/ca.crt -days 3650 -subj "/CN=OpsCore-IoT-CA" -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
fi
if [[ ! -s certs/server.crt || ! -s certs/server.key ]] || ! openssl x509 -in certs/server.crt -noout -ext subjectAltName 2>/dev/null | grep -Fq "DNS:$MQTT_DOMAIN"; then
  rm -f certs/server.crt certs/server.key certs/server.csr certs/server.ext
  openssl req -newkey rsa:2048 -nodes -keyout certs/server.key -out certs/server.csr -subj "/CN=$MQTT_DOMAIN"
  printf 'subjectAltName=DNS:%s\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n' "$MQTT_DOMAIN" > certs/server.ext
  openssl x509 -req -in certs/server.csr -CA certs/ca.crt -CAkey certs/ca.key -CAcreateserial -out certs/server.crt -days 825 -sha256 -extfile certs/server.ext
fi
chmod 600 certs/ca.key certs/server.key
chmod 644 certs/ca.crt certs/server.crt
rm -f config/passwords
printf '%s\n%s\n' "$MQTT_DEVICE_PASSWORD" "$MQTT_DEVICE_PASSWORD" | docker run --rm -i --user 0:0 --entrypoint mosquitto_passwd -v "$ROOT/config:/mosquitto/config" eclipse-mosquitto:2.0.22 -c /mosquitto/config/passwords "$MQTT_DEVICE_USER"
printf '%s\n%s\n' "$MQTT_BRIDGE_PASSWORD" "$MQTT_BRIDGE_PASSWORD" | docker run --rm -i --user 0:0 --entrypoint mosquitto_passwd -v "$ROOT/config:/mosquitto/config" eclipse-mosquitto:2.0.22 /mosquitto/config/passwords "$MQTT_BRIDGE_USER"
cat > config/acl <<EOF
user $MQTT_DEVICE_USER
topic write $OPSC_IOT_TOPIC
user $MQTT_BRIDGE_USER
topic read $OPSC_IOT_TOPIC
EOF
chmod 600 config/passwords config/acl
chown 1883:1883 config/passwords config/acl data certs/server.key
chown 10001:10001 data/bridge
chmod 700 data/bridge
chmod 600 certs/ca.key certs/server.key
chmod 600 .env
echo "MQTT TLS, password and topic ACL prepared. Distribute certs/ca.crt to devices; keep certs/ca.key offline."
