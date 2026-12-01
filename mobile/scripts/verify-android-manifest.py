#!/usr/bin/env python3
"""Verify generated or Gradle-merged Android manifest policy; not device evidence."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

args = list(sys.argv[1:])
merged = "--merged" in args
args = [arg for arg in args if arg != "--merged"]
manifest_path = Path(args[0]) if args else Path("android/app/src/main/AndroidManifest.xml")
if not manifest_path.is_file():
    raise SystemExit(f"FAIL generated Android manifest missing: {manifest_path}")

ANDROID = "http://schemas.android.com/apk/res/android"
TOOLS = "http://schemas.android.com/tools"
A = f"{{{ANDROID}}}"
T = f"{{{TOOLS}}}"
root = ET.parse(manifest_path).getroot()
app = root.find("application")
if app is None:
    raise SystemExit("FAIL application element missing")

package = root.attrib.get("package")
gradle_path = next((parent / "build.gradle" for parent in manifest_path.parents if (parent / "build.gradle").is_file()), None)
if not package and gradle_path is not None:
    gradle = gradle_path.read_text(encoding="utf-8")
    match = re.search(r"applicationId\s+['\"]([^'\"]+)['\"]", gradle)
    package = match.group(1) if match else None

permission_nodes = []
for element_name in ("uses-permission", "uses-permission-sdk-23", "uses-permission-sdk-m"):
    permission_nodes.extend(root.findall(element_name))
declared_permissions = {node.attrib.get(A + "name", "") for node in permission_nodes}
active_permissions = {
    node.attrib.get(A + "name", "")
    for node in permission_nodes
    if node.attrib.get(T + "node") != "remove"
}
removal_directives = {
    node.attrib.get(A + "name", "")
    for node in permission_nodes
    if node.attrib.get(T + "node") == "remove"
}
blocked_permissions = {
    "android.permission.READ_MEDIA_IMAGES",
    "android.permission.READ_MEDIA_VIDEO",
    "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
    "android.permission.READ_EXTERNAL_STORAGE",
    "android.permission.WRITE_EXTERNAL_STORAGE",
    "android.permission.RECORD_AUDIO",
    "android.permission.SYSTEM_ALERT_WINDOW",
    "android.permission.ACCESS_BACKGROUND_LOCATION",
}
schemes = {node.attrib.get(A + "scheme") for node in root.findall(".//data")}
if merged:
    blocked_check = not (declared_permissions & blocked_permissions)
    blocked_label = "blocked permissions absent from Gradle-merged manifest"
else:
    blocked_check = blocked_permissions <= removal_directives and not (active_permissions & blocked_permissions)
    blocked_label = "manifest merger removal directives cover all unneeded permissions"
checks = {
    "package id": package == "com.opscore.mobile",
    "cleartext traffic explicitly disabled": app.attrib.get(A + "usesCleartextTraffic") == "false",
    "Android backup disabled": app.attrib.get(A + "allowBackup") == "false",
    "foreground location permissions present": "android.permission.ACCESS_COARSE_LOCATION" in active_permissions and "android.permission.ACCESS_FINE_LOCATION" in active_permissions,
    "camera permission present": "android.permission.CAMERA" in active_permissions,
    blocked_label: blocked_check,
    "opscore deep-link scheme present": "opscore" in schemes,
}

for label, ok in checks.items():
    print(f"{'PASS' if ok else 'FAIL'} {label}")
if not all(checks.values()):
    raise SystemExit(1)
