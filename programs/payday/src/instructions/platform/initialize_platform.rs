use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token};

use crate::constants::{PLATFORM_CONFIG_SEED, USDC_DECIMALS};
use crate::errors::PaydayError;
use crate::program::Payday;
use crate::state::PlatformConfig;

/// One-shot: the `platform_config` PDA can be created once. Only the program's upgrade
/// authority may call it, so nobody can front-run the deployment and pin their own mint
/// (ADR-0011). The mint and token program cannot be changed afterwards.
#[derive(Accounts)]
pub struct InitializePlatform<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + PlatformConfig::INIT_SPACE,
        seeds = [PLATFORM_CONFIG_SEED],
        bump,
    )]
    pub platform_config: Account<'info, PlatformConfig>,

    #[account(constraint = program.programdata_address()? == Some(program_data.key()) @ PaydayError::Unauthorized)]
    pub program: Program<'info, Payday>,

    #[account(constraint = program_data.upgrade_authority_address == Some(authority.key()) @ PaydayError::Unauthorized)]
    pub program_data: Account<'info, ProgramData>,

    #[account(
        mint::token_program = token_program,
        constraint = usdc_mint.decimals == USDC_DECIMALS @ PaydayError::InvalidMint,
    )]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_platform(ctx: Context<InitializePlatform>) -> Result<()> {
    ctx.accounts.platform_config.set_inner(PlatformConfig {
        authority: ctx.accounts.authority.key(),
        usdc_mint: ctx.accounts.usdc_mint.key(),
        token_program: ctx.accounts.token_program.key(),
        paused: false,
        bump: ctx.bumps.platform_config,
    });
    Ok(())
}
