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

    def test_apk_manifest_identity_must_match_expected_package_and_version(self):
        output = "package: name='com.opscore.mobile' versionCode='10017' versionName='0.1.17' platformBuildVersionName='16'\\n"
        completed = type("Completed", (), {"returncode": 0, "stdout": output})()
        with patch.object(MODULE.subprocess, "run", return_value=completed):
            result = MODULE.inspect_apk_identity(
                "app.apk", "aapt", "com.opscore.mobile", "0.1.17", 10017
            )
        self.assertEqual(result["manifestIdentityVerification"], "PASS")
        self.assertEqual(result["manifestVersionCode"], 10017)

    def test_rejects_apk_package_identity_mismatch(self):
        output = "package: name='com.example.old' versionCode='10017' versionName='0.1.17'\\n"
        completed = type("Completed", (), {"returncode": 0, "stdout": output})()
        with patch.object(MODULE.subprocess, "run", return_value=completed):
            with self.assertRaisesRegex(ValueError, "ANDROID_APK_PACKAGE_IDENTITY_MISMATCH"):
                MODULE.inspect_apk_identity(
                    "app.apk", "aapt", "com.opscore.mobile", "0.1.17", 10017
                )

    def test_rejects_apk_version_code_mismatch(self):
        output = "package: name='com.opscore.mobile' versionCode='10016' versionName='0.1.17'\\n"
        completed = type("Completed", (), {"returncode": 0, "stdout": output})()
        with patch.object(MODULE.subprocess, "run", return_value=completed):
            with self.assertRaisesRegex(ValueError, "ANDROID_APK_VERSION_CODE_MISMATCH"):
                MODULE.inspect_apk_identity(
                    "app.apk", "aapt", "com.opscore.mobile", "0.1.17", 10017
                )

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
