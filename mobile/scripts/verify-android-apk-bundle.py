#!/usr/bin/env python3
"""Fail-closed verification of the JavaScript payload embedded in a release APK."""
import argparse
import hashlib
import json
import pathlib
import zipfile

BUNDLE_PATH = "assets/index.android.bundle"
HERMES_MAGIC = bytes.fromhex("c61fbc03")
MIN_BUNDLE_BYTES = 100_000


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inspect_apk(apk_path):
    apk_path = pathlib.Path(apk_path)
    if not apk_path.is_file() or apk_path.stat().st_size == 0:
        raise ValueError("APK_MISSING_OR_EMPTY")
    try:
        with zipfile.ZipFile(apk_path) as archive:
            bad_member = archive.testzip()
            if bad_member:
                raise ValueError(f"APK_ZIP_CRC_FAILURE:{bad_member}")
            matches = [item for item in archive.infolist() if item.filename == BUNDLE_PATH]
            if len(matches) != 1:
                raise ValueError(f"ANDROID_BUNDLE_ENTRY_COUNT_INVALID:{len(matches)}")
            info = matches[0]
            if info.file_size < MIN_BUNDLE_BYTES:
                raise ValueError(f"ANDROID_BUNDLE_TOO_SMALL:{info.file_size}")
            with archive.open(info) as bundle:
                magic = bundle.read(4)
            if magic != HERMES_MAGIC:
                raise ValueError(f"ANDROID_BUNDLE_HERMES_MAGIC_INVALID:{magic.hex()}")
            with archive.open(info) as bundle:
                digest = hashlib.sha256()
                for chunk in iter(lambda: bundle.read(1024 * 1024), b""):
                    digest.update(chunk)
            return {
                "bundlePath": BUNDLE_PATH,
                "bundleBytes": info.file_size,
                "bundleSha256": digest.hexdigest(),
                "bundleFormat": "HERMES_BYTECODE",
                "apkBytes": apk_path.stat().st_size,
                "apkSha256": sha256_file(apk_path),
            }
    except zipfile.BadZipFile as error:
        raise ValueError("APK_NOT_A_VALID_ZIP") from error


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apk", required=True)
    parser.add_argument("--app-json", required=True)
    parser.add_argument("--package-json", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    result = inspect_apk(args.apk)
    app = json.loads(pathlib.Path(args.app_json).read_text())
    package = json.loads(pathlib.Path(args.package_json).read_text())
    expo = app["expo"]
    if package["version"] != expo["version"]:
        raise ValueError("MOBILE_PACKAGE_APP_VERSION_MISMATCH")
    result.update({
        "schemaVersion": "opscore.android.embedded-js-bundle.v1",
        "packageName": expo["android"]["package"],
        "version": package["version"],
        "androidVersionCode": expo["android"]["versionCode"],
        "sourceSha": __import__("os").environ.get("GITHUB_SHA", "LOCAL_UNBOUND"),
        "releaseVariant": "release",
        "metroRequiredAtRuntime": False,
        "verification": "PASS",
        "truthBoundary": "Embedded bundle verified inside this exact APK; device install/runtime and commercial signing are separate gates."
    })
    output = pathlib.Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
