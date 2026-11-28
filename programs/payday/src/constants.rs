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
