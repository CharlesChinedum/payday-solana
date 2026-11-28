use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{ORGANIZATION_SEED, PLATFORM_CONFIG_SEED, VAULT_AUTHORITY_SEED};
use crate::errors::PaydayError;
use crate::events::OrganizationCreated;
use crate::state::{Organization, PlatformConfig};

#[event_cpi]
#[derive(Accounts)]
#[instruction(organization_id: u64)]
pub struct CreateOrganization<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [PLATFORM_CONFIG_SEED],
        bump = platform_config.bump,
        constraint = !platform_config.paused @ PaydayError::PlatformPaused,
    )]
    pub platform_config: Account<'info, PlatformConfig>,

    /// Seeded by the creator, who is the first authority (ADR-0004).
    #[account(
        init,
        payer = authority,
        space = 8 + Organization::INIT_SPACE,
        seeds = [ORGANIZATION_SEED, authority.key().as_ref(), &organization_id.to_le_bytes()],
        bump,
    )]
    pub organization: Account<'info, Organization>,

    /// CHECK: data-less PDA; only signs vault transfers via its seeds.
    #[account(seeds = [VAULT_AUTHORITY_SEED, organization.key().as_ref()], bump)]
    pub vault_authority: UncheckedAccount<'info>,

    /// `init_if_needed` because anyone can create an ATA for any owner: plain `init` would let a
    /// front-runner block this organisation ID (threat T-26). The ATA address fixes owner and
    /// mint, and only the PDA owner could set a delegate or close authority, so a pre-existing
    /// vault is equivalent to a fresh one.
    #[account(
        init_if_needed,
        payer = authority,
        associated_token::mint = usdc_mint,
        associated_token::authority = vault_authority,
        associated_token::token_program = token_program,
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(address = platform_config.usdc_mint @ PaydayError::InvalidMint)]
    pub usdc_mint: Account<'info, Mint>,

    #[account(address = platform_config.token_program @ PaydayError::InvalidTokenProgram)]
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_organization(
    ctx: Context<CreateOrganization>,
    organization_id: u64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let authority = ctx.accounts.authority.key();
    let vault = ctx.accounts.vault.key();

    ctx.accounts.organization.set_inner(Organization {
        creator: authority,
        authority,
        organization_id,
        vault,
        total_funded: 0,
        total_withdrawn: 0,
        total_refunded: 0,
        next_stream_id: 0,
        active: true,
        created_at: now,
        bump: ctx.bumps.organization,
        vault_authority_bump: ctx.bumps.vault_authority,
    });

    emit_cpi!(OrganizationCreated {
        organization: ctx.accounts.organization.key(),
        creator: authority,
        authority,
        organization_id,
        vault,
        timestamp: now,
    });
    Ok(())
}
