#!/usr/bin/env bash
# Build the static site with the same Hugo version production uses.
# Preview builds do not inherit the production HUGO_VERSION variable, and the
# default Workers Builds Hugo is too old for this site's templates.
set -euo pipefail

HUGO_VERSION="0.166.0"

hugo_ok() {
  command -v hugo >/dev/null 2>&1 && hugo version 2>/dev/null | grep -q "v${HUGO_VERSION}"
}

if ! hugo_ok; then
  arch="$(uname -m)"
  case "$arch" in
    x86_64) hugo_arch="amd64" ;;
    aarch64|arm64) hugo_arch="arm64" ;;
    *)
      echo "Unsupported architecture: $arch" >&2
      exit 1
      ;;
  esac

  tmp="$(mktemp -d)"
  curl -fsSL -o "$tmp/hugo.tar.gz" \
    "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VERSION}/hugo_${HUGO_VERSION}_linux-${hugo_arch}.tar.gz"
  tar -xzf "$tmp/hugo.tar.gz" -C "$tmp" hugo
  export PATH="$tmp:$PATH"
fi

hugo --gc --minify
