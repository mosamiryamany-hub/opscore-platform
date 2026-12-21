#!/usr/bin/env bash
set -euo pipefail

VERSION="1.76.1"
SOURCE_COMMIT="90b51bb9bccc1df9ab0edb9524b30345315ab00b"
GO_VERSION="1.27.5"
X_NET_VERSION="v0.64.0"
INSTALL_DIR="${RCLONE_INSTALL_DIR:-${HOME}/.local/bin}"
TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

case "$(uname -s)" in
  Linux) ;;
  *) echo "RCLONE_INSTALL_UNSUPPORTED_OS" >&2; exit 2 ;;
esac

case "$(uname -m)" in
  x86_64|amd64) EXPECTED_GOARCH="amd64" ;;
  aarch64|arm64) EXPECTED_GOARCH="arm64" ;;
  *)
    echo "RCLONE_INSTALL_UNSUPPORTED_ARCH" >&2
    exit 2
    ;;
esac

command -v git >/dev/null 2>&1 || { echo "RCLONE_INSTALL_GIT_REQUIRED" >&2; exit 2; }
command -v go >/dev/null 2>&1 || { echo "RCLONE_INSTALL_GO_REQUIRED" >&2; exit 2; }
# Pin and auto-fetch the exact Go toolchain required for reproducible rclone builds.
export GOTOOLCHAIN="go${GO_VERSION}"
export GOTOOLCHAIN_AUTO=1
GOOS_ACTUAL="$(go env GOOS)"
GOARCH_ACTUAL="$(go env GOARCH)"
if [[ "$GOOS_ACTUAL" != "linux" || "$GOARCH_ACTUAL" != "$EXPECTED_GOARCH" ]]; then
  echo "RCLONE_INSTALL_GO_ARCH_MISMATCH expected=linux/${EXPECTED_GOARCH} actual=${GOOS_ACTUAL}/${GOARCH_ACTUAL}" >&2
  exit 1
fi
# Force the toolchain selection before version assertion.
go version >/dev/null
GO_ACTUAL="$(go version)"
if [[ "$GO_ACTUAL" != "go version go${GO_VERSION} linux/${EXPECTED_GOARCH}" ]]; then
  echo "RCLONE_INSTALL_GO_TOOLCHAIN_MISMATCH expected=go${GO_VERSION}-linux/${EXPECTED_GOARCH} actual=$GO_ACTUAL" >&2
  exit 1
fi

git -C "$TMP_DIR" init -q
git -C "$TMP_DIR" remote add origin https://github.com/rclone/rclone.git
git -C "$TMP_DIR" fetch --quiet --depth=1 origin "refs/tags/v${VERSION}:refs/tags/v${VERSION}"
git -C "$TMP_DIR" checkout --quiet --detach "$SOURCE_COMMIT"
test "$(git -C "$TMP_DIR" rev-parse HEAD)" = "$SOURCE_COMMIT" || {
  echo "RCLONE_INSTALL_SOURCE_COMMIT_MISMATCH" >&2
  exit 1
}

cd "$TMP_DIR"
go get "golang.org/x/net@${X_NET_VERSION}"
go mod tidy
go mod verify
CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w -X github.com/rclone/rclone/fs.Version=v${VERSION}" -o "$TMP_DIR/rclone" .

go version -m "$TMP_DIR/rclone" | tee "$TMP_DIR/build-info"
grep -E "golang.org/x/net[[:space:]]+${X_NET_VERSION}" "$TMP_DIR/build-info" >/dev/null || {
  echo "RCLONE_INSTALL_X_NET_VERSION_VERIFY_FAILED" >&2
  exit 1
}
grep -F "go${GO_VERSION}" "$TMP_DIR/build-info" >/dev/null || {
  echo "RCLONE_INSTALL_GO_VERSION_VERIFY_FAILED" >&2
  exit 1
}
"$TMP_DIR/rclone" version | tee "$TMP_DIR/rclone-version"
grep -Fx "rclone v${VERSION}" "$TMP_DIR/rclone-version" >/dev/null || {
  echo "RCLONE_INSTALL_VERSION_VERIFY_FAILED" >&2
  exit 1
}

install -d -m 0755 "$INSTALL_DIR"
install -m 0755 "$TMP_DIR/rclone" "$INSTALL_DIR/rclone"
"$INSTALL_DIR/rclone" version | grep -Fx "rclone v${VERSION}" >/dev/null || {
  echo "RCLONE_INSTALL_POST_INSTALL_VERIFY_FAILED" >&2
  exit 1
}
printf 'RCLONE_INSTALLED=%s\n' "$INSTALL_DIR/rclone"
printf 'RCLONE_SOURCE_COMMIT=%s\n' "$SOURCE_COMMIT"
printf 'RCLONE_GO_VERSION=%s\n' "$GO_VERSION"
printf 'RCLONE_X_NET_VERSION=%s\n' "$X_NET_VERSION"
