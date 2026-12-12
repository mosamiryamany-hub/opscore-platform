#!/usr/bin/env python3
"""Items 68, 69, 70(B2 side): real Backblaze B2 round-trip and a WORM bucket.

Credentials are read from /home/user/.secrets (mode 0600) and never printed,
logged or written to the evidence files. No existing object is deleted; the
only deletes attempted are against the object created by this run inside the
dedicated acceptance bucket, and they are expected to fail.
"""
import hashlib, json, os, sys, time, glob
from datetime import datetime, timezone, timedelta

from b2sdk.v2 import B2Api, InMemoryAccountInfo, FileRetentionSetting, RetentionMode
from b2sdk.v2.exception import B2Error

SECRETS = "/home/user/.secrets"
BACKUP_BUCKET = "opscore-backup-70d98d375c96"
WORM_BUCKET = "Ops-team1-worm-acceptance"
OUT = os.path.dirname(os.path.abspath(__file__)) + "/../raw/offsite"


def read_secret(name):
    with open(os.path.join(SECRETS, name), "r") as handle:
        return handle.read().strip()


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha1(path):
    digest = hashlib.sha1()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def now_stamp():
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def main():
    api = B2Api(InMemoryAccountInfo())
    api.authorize_account("production", read_secret("b2.keyid"), read_secret("b2.appkey"))

    artifacts = sorted(glob.glob(os.path.expanduser("~/lab/backups/*.pgdump.aesgcm")))
    if not artifacts:
        raise SystemExit("no local encrypted backup artifact to upload")
    local = os.path.abspath(artifacts[-1])
    size = os.path.getsize(local)
    local_sha256 = sha256(local)
    local_sha1 = sha1(local)
    stamp = now_stamp()
    remote_name = "Ops-team1-blocked50-81/%s-%s" % (stamp, os.path.basename(local))

    bucket = api.get_bucket_by_name(BACKUP_BUCKET)
    item68 = {
        "schemaVersion": "opscore.closure.team1.item68.offsite-roundtrip.v1",
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "provider": "Backblaze B2",
        "bucket": BACKUP_BUCKET,
        "bucketId": bucket.get_id(),
        "object": remote_name,
        "localPath": local,
        "bytes": size,
        "sha256Local": local_sha256,
        "sha1Local": local_sha1,
        "keyRestriction": "object names must begin with 'Ops'",
    }

    started = time.time()
    uploaded = bucket.upload_local_file(local_file=local, file_name=remote_name)
    item68["uploadSeconds"] = round(time.time() - started, 3)
    item68["fileId"] = uploaded.id_
    item68["uploadContentSha1Reported"] = uploaded.content_sha1
    item68["uploadAction"] = uploaded.action

    info = bucket.get_file_info_by_name(remote_name)
    item68["remoteBytes"] = info.size
    item68["remoteContentType"] = info.content_type if isinstance(info.content_type, str) else str(info.content_type)
    item68["remoteSha1"] = info.content_sha1
    item68["b2FileInfo"] = dict(info.file_info or {})

    download_to = os.path.join("/tmp", "b2-roundtrip-" + os.path.basename(local))
    if os.path.exists(download_to):
        os.remove(download_to)
    started = time.time()
    bucket.download_file_by_name(remote_name).save_to(download_to)
    item68["downloadSeconds"] = round(time.time() - started, 3)
    item68["sha256Downloaded"] = sha256(download_to)
    item68["bytesDownloaded"] = os.path.getsize(download_to)
    item68["sha1Downloaded"] = sha1(download_to)
    item68["sha256Match"] = item68["sha256Downloaded"] == local_sha256
    item68["sha1Match"] = item68["sha1Downloaded"] == local_sha1 == info.content_sha1
    item68["status"] = "PASS" if (item68["sha256Match"] and item68["bytesDownloaded"] == size) else "FAIL"

    with open(os.path.join(OUT, "item68.json"), "w") as handle:
        json.dump(item68, handle, indent=1)
    os.remove(download_to)

    # ----- item 69: dedicated WORM bucket, no other bucket is touched -----
    existing = {b.name: b for b in api.list_buckets()}
    created = False
    if WORM_BUCKET in existing:
        worm = existing[WORM_BUCKET]
    else:
        worm = api.create_bucket(WORM_BUCKET, "allPrivate", is_file_lock_enabled=True)
        created = True
    worm_dict = worm.as_dict()
    lock_state = {b["bucketName"]: b.get("fileLockConfiguration") for b in
                  api.session.list_buckets(api.account_info.get_account_id())["buckets"]}
    item69 = {
        "schemaVersion": "opscore.closure.team1.item69.worm.v1",
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "bucket": WORM_BUCKET,
        "bucketId": worm.get_id(),
        "created": created,
        "bucketType": worm_dict.get("bucketType"),
        "fileLockConfiguration": lock_state.get(WORM_BUCKET),
        "otherBucketsFileLock": [
            {"name": b.name, "bucketId": b.get_id(), "fileLockConfiguration": lock_state.get(b.name)}
            for b in api.list_buckets() if b.name != WORM_BUCKET
        ],
    }
    protected = {
        "schemaVersion": "opscore.closure.team1.item69.probe.v1",
        "creator": "team-1 acceptance harness",
    }
    probe_name = "Ops-team1-worm/probe-%s.json" % stamp
    retain_until = int((datetime.now(timezone.utc) + timedelta(days=1)).timestamp() * 1000)
    retention = FileRetentionSetting(RetentionMode.COMPLIANCE, retain_until)
    started = time.time()
    uploaded_worm = worm.upload_local_file(
        local_file=write_json("/tmp/worm-probe.json", protected),
        file_name=probe_name,
        file_retention=retention,
        content_type="application/json",
    )
    item69["uploadSeconds"] = round(time.time() - started, 3)
    item69["object"] = probe_name
    item69["fileId"] = uploaded_worm.id_
    item69["retentionMode"] = str(retention.mode)
    item69["retainUntilEpochMs"] = retain_until
    item69["retainUntilUtc"] = datetime.fromtimestamp(retain_until / 1000, timezone.utc).isoformat()

    info_worm = worm.get_file_info_by_name(probe_name)
    item69["retentionFromApi"] = {
        "mode": getattr(info_worm.file_retention, "mode", None) and str(info_worm.file_retention.mode),
        "retainUntil": getattr(info_worm.file_retention, "retain_until", None),
    }

    def attempt(label, fn):
        started = time.time()
        try:
            fn()
            return {"case": label, "outcome": "ALLOWED", "seconds": round(time.time() - started, 3)}
        except B2Error as error:
            return {
                "case": label,
                "outcome": "REJECTED",
                "error": type(error).__name__,
                "code": getattr(error, "code", None),
                "message": str(error)[:300],
                "seconds": round(time.time() - started, 3),
            }

    # Control case: an otherwise identical delete without retention must succeed,
    # proving the rejections below come from File Lock retention and not from a
    # missing capability on the application key.
    control_name = "Ops-team1-worm/control-%s.txt" % stamp
    control = worm.upload_bytes(b"control-without-retention", control_name)
    control_result = attempt("control delete without retention", lambda: worm.delete_file_version(control.id_, control_name))
    item69["controlDelete"] = control_result

    attempts = []
    attempts.append(attempt("delete retained version", lambda: worm.delete_file_version(uploaded_worm.id_, probe_name)))
    attempts.append(attempt(
        "delete retained version with bypass_governance",
        lambda: worm.delete_file_version(uploaded_worm.id_, probe_name, bypass_governance=True)))
    attempts.append(attempt(
        "overwrite retained object name with new content",
        lambda: worm.upload_bytes(b'{"tampered":true}', probe_name, content_type="application/json")))

    versions = list(worm.list_file_versions(probe_name))
    item69["attempts"] = attempts
    item69["versionsAfterAttempts"] = [
        {"fileId": v.id_, "action": v.action, "size": v.size,
         "retentionMode": str(v.file_retention.mode) if v.file_retention else None,
         "retainUntil": v.file_retention.retain_until if v.file_retention else None}
        for v in versions
    ]
    item69["originalVersionStillPresent"] = any(v.id_ == uploaded_worm.id_ for v in versions)
    item69["deleteRejected"] = all(a["outcome"] == "REJECTED" for a in attempts if a["case"].startswith("delete"))
    enabled = bool((lock_state.get(WORM_BUCKET) or {}).get("value", {}).get("isFileLockEnabled"))
    item69["fileLockEnabled"] = enabled
    item69["rejectionIsRetentionNotPermission"] = control_result["outcome"] == "ALLOWED"
    item69["status"] = "PASS" if (enabled and item69["deleteRejected"]
                                  and item69["originalVersionStillPresent"]
                                  and item69["rejectionIsRetentionNotPermission"]) else "FAIL"

    with open(os.path.join(OUT, "item69.json"), "w") as handle:
        json.dump(item69, handle, indent=1)

    print(json.dumps({
        "item68": {k: item68[k] for k in ("status", "bytes", "uploadSeconds", "downloadSeconds", "sha256Match", "object")},
        "item69": {k: item69[k] for k in ("status", "bucket", "fileLockEnabled", "deleteRejected", "originalVersionStillPresent")},
    }, indent=1))


def write_json(path, payload):
    with open(path, "w") as handle:
        json.dump(payload, handle, indent=1)
    return path


if __name__ == "__main__":
    main()
