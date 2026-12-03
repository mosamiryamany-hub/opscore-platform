FROM postgis/postgis:18-3.7@sha256:6c3614d782094a536017671547fa94db99ab02b6df28ca8a50eaaacffe9bfdcf

USER root
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql-18-pgvector \
  && rm -rf /var/lib/apt/lists/*

COPY --chown=postgres:postgres entrypoint.sh /usr/local/bin/opscore-postgres-entrypoint.sh
RUN chmod 0755 /usr/local/bin/opscore-postgres-entrypoint.sh

USER root
ENTRYPOINT ["/usr/local/bin/opscore-postgres-entrypoint.sh"]
CMD ["postgres", "-c", "ssl=on", "-c", "ssl_cert_file=/var/lib/postgresql/server.crt", "-c", "ssl_key_file=/var/lib/postgresql/server.key"]
