#!/usr/bin/env python3
"""Fail-closed verification of the JavaScript payload embedded in a release APK."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import subprocess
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


def inspect_apk_identity(apk_path, aapt_path, expected_package, expected_version, expected_version_code):
    """Read identity from the APK manifest, never infer it from app config alone."""
    if not aapt_path:
        raise ValueError("ANDROID_AAPT_REQUIRED_FOR_PACKAGE_IDENTITY")

    # Treat CLI-supplied executable and APK paths as untrusted. Resolve both
    # before invocation, require the expected Android build-tools executable,
    # and pass a fixed argument vector (never through a shell).
    try:
        sdk_root_value = os.environ.get("ANDROID_SDK_ROOT") or os.environ.get("ANDROID_HOME")
        if not sdk_root_value:
            raise ValueError("ANDROID_SDK_ROOT_REQUIRED")
        sdk_root = pathlib.Path(sdk_root_value).expanduser().resolve(strict=True)
        build_tools_root = (sdk_root / "build-tools").resolve(strict=True)
        aapt_executable = pathlib.Path(aapt_path).expanduser().resolve(strict=True)
        apk_file = pathlib.Path(apk_path).expanduser().resolve(strict=True)
    except (OSError, RuntimeError) as error:
        raise ValueError("ANDROID_AAPT_OR_APK_PATH_INVALID") from error
    # Only execute the SDK-managed build-tools binary, never an arbitrary
    # executable merely named "aapt" supplied by an untrusted CLI argument.
    if (
        aapt_executable.parent.parent != build_tools_root
        or not re.fullmatch(r"[0-9]+(?:\\.[0-9]+){1,3}", aapt_executable.parent.name)
        or aapt_executable.name.lower() not in {"aapt", "aapt.exe"}
        or not aapt_executable.is_file()
        or not os.access(aapt_executable, os.X_OK)
    ):
        raise ValueError("ANDROID_AAPT_EXECUTABLE_INVALID")
    if not apk_file.is_file() or apk_file.suffix.lower() != ".apk":
        raise ValueError("ANDROID_APK_PATH_INVALID")

    completed = subprocess.run(
        [str(aapt_executable), "dump", "badging", str(apk_file)],
        check=False, capture_output=True, text=True, timeout=30, shell=False,
    )
    if completed.returncode != 0:
        raise ValueError("ANDROID_AAPT_BADGING_FAILED")
    match = re.search(
        r"^package: name='([^']+)' versionCode='([^']+)' versionName='([^']*)'",
        completed.stdout, re.MULTILINE,
    )
    if not match:
        raise ValueError("ANDROID_APK_MANIFEST_IDENTITY_NOT_FOUND")
    package_name, version_code, version_name = match.groups()
    if package_name != expected_package:
        raise ValueError("ANDROID_APK_PACKAGE_IDENTITY_MISMATCH")
    if version_name != expected_version:
        raise ValueError("ANDROID_APK_VERSION_NAME_MISMATCH")
    if version_code != str(expected_version_code):
        raise ValueError("ANDROID_APK_VERSION_CODE_MISMATCH")
    return {
        "manifestPackageName": package_name,
        "manifestVersionName": version_name,
        "manifestVersionCode": int(version_code),
        "manifestIdentityVerification": "PASS",
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apk", required=True)
    parser.add_argument("--app-json", required=True)
    parser.add_argument("--package-json", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--aapt", required=True, help="Android SDK build-tools aapt executable")
    args = parser.parse_args()
    result = inspect_apk(args.apk)
    app = json.loads(pathlib.Path(args.app_json).read_text())
    package = json.loads(pathlib.Path(args.package_json).read_text())
    expo = app["expo"]
    if package["version"] != expo["version"]:
        raise ValueError("MOBILE_PACKAGE_APP_VERSION_MISMATCH")
    result.update(inspect_apk_identity(
        args.apk, args.aapt, expo["android"]["package"],
        package["version"], expo["android"]["versionCode"],
    ))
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
