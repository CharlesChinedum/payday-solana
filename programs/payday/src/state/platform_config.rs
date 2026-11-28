use anchor_lang::prelude::*;

/// Seeds: `["platform_config"]`.
#[account]
#[derive(InitSpace)]
pub struct PlatformConfig {
    pub authority: Pubkey,
    pub usdc_mint: Pubkey,
    pub token_program: Pubkey,
    pub paused: bool,
    pub bump: u8,
}
