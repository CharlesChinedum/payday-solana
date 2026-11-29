#!/usr/bin/env bash
# Build, test and lint the Payday Anchor program.
#   scripts/program.sh build   on-chain .so + IDL + TS types
#   scripts/program.sh test    build, then unit and LiteSVM tests
#   scripts/program.sh lint    rustfmt --check and clippy -D warnings
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=env.sh
source scripts/env.sh

PROGRAM_KEYPAIR="${PAYDAY_PROGRAM_KEYPAIR:-keys/payday-program-keypair.json}"

build() {
  mkdir -p target/deploy target/idl target/types
  if [ -f "$PROGRAM_KEYPAIR" ]; then
    cp "$PROGRAM_KEYPAIR" target/deploy/payday-keypair.json
  fi
  cargo build-sbf --tools-version "$PAYDAY_SBF_TOOLS_VERSION" \
    --manifest-path programs/payday/Cargo.toml --sbf-out-dir target/deploy
  anchor idl build -p payday -o target/idl/payday.json -t target/types/payday.ts
}

case "${1:-}" in
  build) build ;;
  test)
    build
    cargo test -p payday
    ;;
  lint)
    cargo fmt --all -- --check
    cargo clippy -p payday --all-targets -- -D warnings
    ;;
  *)
    echo "usage: $0 {build|test|lint}" >&2
    exit 2
    ;;
esac
