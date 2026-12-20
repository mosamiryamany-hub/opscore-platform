#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
[[ -f .env ]] || { echo "Copy .env.example to .env first" >&2; exit 1; }
set -a; source .env; set +a
for name in MQTT_DOMAIN MQTT_DEVICE_USER MQTT_DEVICE_PASSWORD MQTT_BRIDGE_USER MQTT_BRIDGE_PASSWORD OPSC_IOT_TOPIC; do
  [[ -n "${!name:-}" ]] || { echo "Missing $name" >&2; exit 1; }
done
mkdir -p certs config data
if [[ ! -s certs/ca.crt || ! -s certs/server.crt || ! -s certs/server.key ]]; then
  openssl req -x509 -newkey rsa:4096 -nodes -keyout certs/ca.key -out certs/ca.crt -days 3650 -subj "/CN=OpsCore-IoT-CA" -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
  openssl req -newkey rsa:2048 -nodes -keyout certs/server.key -out certs/server.csr -subj "/CN=$MQTT_DOMAIN"
  printf 'subjectAltName=DNS:%s\\nbasicConstraints=critical,CA:FALSE\\nkeyUsage=critical,digitalSignature,keyEncipherment\\nextendedKeyUsage=serverAuth\\n' "$MQTT_DOMAIN" > certs/server.ext
  openssl x509 -req -in certs/server.csr -CA certs/ca.crt -CAkey certs/ca.key -CAcreateserial -out certs/server.crt -days 825 -sha256 -extfile certs/server.ext
  chmod 600 certs/ca.key certs/server.key certs/server.csr certs/server.ext
  chmod 644 certs/ca.crt certs/server.crt
fi
rm -f config/passwords
printf '%s\n%s\n' "$MQTT_DEVICE_PASSWORD" "$MQTT_DEVICE_PASSWORD" | docker run --rm -i --entrypoint mosquitto_passwd -v "$ROOT/config:/mosquitto/config" eclipse-mosquitto:2.0.22 -c /mosquitto/config/passwords "$MQTT_DEVICE_USER"
printf '%s\n%s\n' "$MQTT_BRIDGE_PASSWORD" "$MQTT_BRIDGE_PASSWORD" | docker run --rm -i --entrypoint mosquitto_passwd -v "$ROOT/config:/mosquitto/config" eclipse-mosquitto:2.0.22 /mosquitto/config/passwords "$MQTT_BRIDGE_USER"
cat > config/acl <<EOF
user $MQTT_DEVICE_USER
topic write $OPSC_IOT_TOPIC
user $MQTT_BRIDGE_USER
topic read $OPSC_IOT_TOPIC
EOF
chmod 600 config/passwords config/acl
chmod 600 .env
echo "MQTT TLS, password and topic ACL prepared. Distribute certs/ca.crt to devices; keep certs/ca.key offline."
