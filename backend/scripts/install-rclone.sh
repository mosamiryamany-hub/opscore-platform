#!/usr/bin/env bash
set -euo pipefail

VERSION="1.76.1"
# SHA-256 values below are pinned to the official GitHub release asset digests.
INSTALL_DIR="${RCLONE_INSTALL_DIR:-${HOME}/.local/bin}"
TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

case "$(uname -s)" in
  Linux) ;;
  *) echo "RCLONE_INSTALL_UNSUPPORTED_OS" >&2; exit 2 ;;
esac

case "$(uname -m)" in
  x86_64|amd64)
    ARCH="amd64"
    SHA256="76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31"
    ;;
  aarch64|arm64)
    ARCH="arm64"
    SHA256="3eef4b7ed3f71f9d8c37ab63939caafb35f61441819bb91c53b4ce5c1181c698"
    ;;
  *)
    echo "RCLONE_INSTALL_UNSUPPORTED_ARCH" >&2
    exit 2
    ;;
esac

ARCHIVE="rclone-v${VERSION}-linux-${ARCH}.zip"
URL="https://github.com/rclone/rclone/releases/download/v${VERSION}/${ARCHIVE}"
command -v curl >/dev/null 2>&1 || { echo "RCLONE_INSTALL_CURL_REQUIRED" >&2; exit 2; }
command -v unzip >/dev/null 2>&1 || { echo "RCLONE_INSTALL_UNZIP_REQUIRED" >&2; exit 2; }
command -v sha256sum >/dev/null 2>&1 || { echo "RCLONE_INSTALL_SHA256SUM_REQUIRED" >&2; exit 2; }

curl --fail --location --proto '=https' --tlsv1.2 --retry 3 --retry-all-errors \
  --output "${TMP_DIR}/${ARCHIVE}" "$URL"
printf '%s  %s\n' "$SHA256" "${TMP_DIR}/${ARCHIVE}" | sha256sum --check --status || {
  echo "RCLONE_INSTALL_CHECKSUM_MISMATCH" >&2
  exit 1
}

unzip -q "${TMP_DIR}/${ARCHIVE}" -d "$TMP_DIR"
SOURCE="${TMP_DIR}/rclone-v${VERSION}-linux-${ARCH}/rclone"
test -s "$SOURCE" || { echo "RCLONE_INSTALL_BINARY_MISSING" >&2; exit 1; }

mkdir -p "$INSTALL_DIR"
chmod 0755 "$INSTALL_DIR"
install -m 0755 "$SOURCE" "${INSTALL_DIR}/rclone"
"${INSTALL_DIR}/rclone" version | grep -Fx "rclone v${VERSION}" >/dev/null || {
  echo "RCLONE_INSTALL_VERSION_VERIFY_FAILED" >&2
  exit 1
}
printf 'RCLONE_INSTALLED=%s\n' "${INSTALL_DIR}/rclone"
