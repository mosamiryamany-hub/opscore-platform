FROM alpine:3.21
RUN apk add --no-cache ca-certificates curl jq mosquitto-clients
COPY bridge.sh /usr/local/bin/opscore-iot-bridge
RUN chmod 0755 /usr/local/bin/opscore-iot-bridge
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/opscore-iot-bridge"]
