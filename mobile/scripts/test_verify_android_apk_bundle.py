import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import patch
import zipfile

SCRIPT = pathlib.Path(__file__).with_name("verify-android-apk-bundle.py")
SPEC = importlib.util.spec_from_file_location("verify_android_apk_bundle", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class VerifyAndroidApkBundleTests(unittest.TestCase):
    def make_apk(self, payload):
        temporary = tempfile.NamedTemporaryFile(suffix=".apk", delete=False)
        temporary.close()
        with zipfile.ZipFile(temporary.name, "w") as archive:
            archive.writestr(MODULE.BUNDLE_PATH, payload)
        self.addCleanup(pathlib.Path(temporary.name).unlink, missing_ok=True)
        return temporary.name

    def make_aapt_fixture(self):
        sdk_root = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(__import__("shutil").rmtree, sdk_root, ignore_errors=True)
        aapt = sdk_root / "build-tools" / "35.0.0" / "aapt"
        aapt.parent.mkdir(parents=True)
        aapt.write_text("#!/bin/sh\\nexit 0\\n")
        aapt.chmod(0o755)
        apk = sdk_root / "app.apk"
        apk.write_bytes(b"apk")
        return sdk_root, aapt, apk

    def test_apk_manifest_identity_must_match_expected_package_and_version(self):
        sdk_root, aapt, apk = self.make_aapt_fixture()
        output = "package: name='com.opscore.mobile' versionCode='10017' versionName='0.1.17' platformBuildVersionName='16'\\n"
        completed = type("Completed", (), {"returncode": 0, "stdout": output})()
        with patch.dict(MODULE.os.environ, {"ANDROID_SDK_ROOT": str(sdk_root)}):
            with patch.object(MODULE.subprocess, "run", return_value=completed) as run:
                result = MODULE.inspect_apk_identity(
                    str(apk), str(aapt), "com.opscore.mobile", "0.1.17", 10017
                )
        self.assertFalse(run.call_args.kwargs["shell"])
        self.assertEqual(run.call_args.args[0][:3], [str(aapt.resolve()), "dump", "badging"])
        self.assertEqual(result["manifestIdentityVerification"], "PASS")
        self.assertEqual(result["manifestVersionCode"], 10017)

    def test_rejects_apk_package_identity_mismatch(self):
        output = "package: name='com.example.old' versionCode='10017' versionName='0.1.17'\\n"
        completed = type("Completed", (), {"returncode": 0, "stdout": output})()
        sdk_root, aapt, apk = self.make_aapt_fixture()
        with patch.dict(MODULE.os.environ, {"ANDROID_SDK_ROOT": str(sdk_root)}):
            with patch.object(MODULE.subprocess, "run", return_value=completed):
                with self.assertRaisesRegex(ValueError, "ANDROID_APK_PACKAGE_IDENTITY_MISMATCH"):
                    MODULE.inspect_apk_identity(
                        str(apk), str(aapt), "com.opscore.mobile", "0.1.17", 10017
                    )

    def test_rejects_apk_version_code_mismatch(self):
        output = "package: name='com.opscore.mobile' versionCode='10016' versionName='0.1.17'\\n"
        completed = type("Completed", (), {"returncode": 0, "stdout": output})()
        sdk_root, aapt, apk = self.make_aapt_fixture()
        with patch.dict(MODULE.os.environ, {"ANDROID_SDK_ROOT": str(sdk_root)}):
            with patch.object(MODULE.subprocess, "run", return_value=completed):
                with self.assertRaisesRegex(ValueError, "ANDROID_APK_VERSION_CODE_MISMATCH"):
                    MODULE.inspect_apk_identity(
                        str(apk), str(aapt), "com.opscore.mobile", "0.1.17", 10017
                    )

    def test_rejects_aapt_executable_outside_android_sdk_build_tools(self):
        sdk_root, _, apk = self.make_aapt_fixture()
        rogue_dir = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(__import__("shutil").rmtree, rogue_dir, ignore_errors=True)
        rogue = rogue_dir / "aapt"
        rogue.write_text("#!/bin/sh\\nexit 0\\n")
        rogue.chmod(0o755)
        with patch.dict(MODULE.os.environ, {"ANDROID_SDK_ROOT": str(sdk_root)}):
            with self.assertRaisesRegex(ValueError, "ANDROID_AAPT_EXECUTABLE_INVALID"):
                MODULE.inspect_apk_identity(str(apk), str(rogue), "com.opscore.mobile", "0.1.17", 10017)

    def test_accepts_nonempty_hermes_bundle_and_hashes_it(self):
        apk = self.make_apk(MODULE.HERMES_MAGIC + b"x" * MODULE.MIN_BUNDLE_BYTES)
        result = MODULE.inspect_apk(apk)
        self.assertEqual(result["bundleFormat"], "HERMES_BYTECODE")
        self.assertGreater(result["bundleBytes"], MODULE.MIN_BUNDLE_BYTES)
        self.assertEqual(len(result["bundleSha256"]), 64)

    def test_rejects_missing_bundle(self):
        with tempfile.NamedTemporaryFile(suffix=".apk") as temporary:
            with zipfile.ZipFile(temporary.name, "w") as archive:
                archive.writestr("classes.dex", b"dex")
            with self.assertRaisesRegex(ValueError, "ANDROID_BUNDLE_ENTRY_COUNT_INVALID"):
                MODULE.inspect_apk(temporary.name)

    def test_rejects_non_hermes_payload(self):
        apk = self.make_apk(b"not-hermes" * 20000)
        with self.assertRaisesRegex(ValueError, "ANDROID_BUNDLE_HERMES_MAGIC_INVALID"):
            MODULE.inspect_apk(apk)

    def test_rejects_truncated_bundle(self):
        apk = self.make_apk(MODULE.HERMES_MAGIC + b"tiny")
        with self.assertRaisesRegex(ValueError, "ANDROID_BUNDLE_TOO_SMALL"):
            MODULE.inspect_apk(apk)


if __name__ == "__main__":
    unittest.main()
