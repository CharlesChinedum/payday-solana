use anchor_lang::prelude::*;

#[constant]
pub const PLATFORM_CONFIG_SEED: &[u8] = b"platform_config";
#[constant]
pub const ORGANIZATION_SEED: &[u8] = b"organization";
#[constant]
pub const VAULT_AUTHORITY_SEED: &[u8] = b"vault_authority";
#[constant]
pub const STREAM_SEED: &[u8] = b"stream";
#[constant]
pub const TRANCHE_SEED: &[u8] = b"tranche";

/// USDC has six decimals; the program refuses a mint with any other precision.
#[constant]
pub const USDC_DECIMALS: u8 = 6;

/// Tranche schedule bounds (ADR-0012). Exported in the IDL so clients do not copy them.
#[constant]
pub const MIN_TRANCHE_DURATION_SECONDS: i64 = 60;
/// Four years of 365.25 days.
#[constant]
pub const MAX_TRANCHE_DURATION_SECONDS: i64 = 126_230_400;
/// 366 days.
#[constant]
pub const MAX_TRANCHE_BACKDATE_SECONDS: i64 = 31_622_400;
/// 366 days.
#[constant]
pub const MAX_TRANCHE_START_DELAY_SECONDS: i64 = 31_622_400;
