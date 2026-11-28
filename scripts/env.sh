#!/usr/bin/env bash
# Selects the Solana toolchain Payday builds with, without changing the global active release.
# Source it: `source scripts/env.sh`. Override with SOLANA_RELEASE_BIN=/path/to/solana-release/bin.

PAYDAY_SOLANA_VERSION="${PAYDAY_SOLANA_VERSION:-2.3.13}"
PAYDAY_SBF_TOOLS_VERSION="${PAYDAY_SBF_TOOLS_VERSION:-v1.54}"
export PAYDAY_SOLANA_VERSION PAYDAY_SBF_TOOLS_VERSION

_payday_default_bin="$HOME/.local/share/solana/install/releases/$PAYDAY_SOLANA_VERSION/solana-release/bin"
SOLANA_RELEASE_BIN="${SOLANA_RELEASE_BIN:-$_payday_default_bin}"
if [ -d "$SOLANA_RELEASE_BIN" ]; then
  export PATH="$SOLANA_RELEASE_BIN:$PATH"
fi
unset _payday_default_bin

if ! cargo build-sbf --version 2>/dev/null | grep -q "solana-cargo-build-sbf $PAYDAY_SOLANA_VERSION"; then
  echo "warning: cargo build-sbf $PAYDAY_SOLANA_VERSION not found." >&2
  echo "         install it with: agave-install init $PAYDAY_SOLANA_VERSION" >&2
  echo "         (or set SOLANA_RELEASE_BIN to its bin directory)" >&2
fi
