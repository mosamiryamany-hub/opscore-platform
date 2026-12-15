import importlib.util
import pathlib
import tempfile
import unittest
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
