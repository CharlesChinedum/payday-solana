use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::{ORGANIZATION_SEED, PLATFORM_CONFIG_SEED, STREAM_SEED, TRANCHE_SEED};
use crate::errors::PaydayError;
use crate::events::TrancheFunded;
use crate::state::{Organization, PlatformConfig, Stream, Tranche};
use crate::utils::accounting::{add, require_vault_backing};
use crate::utils::schedule::validate_tranche_schedule;

/// Moves `amount` USDC from the authority's token account into the organisation vault and creates
/// the stream's next tranche, in one instruction (brief §9). Blocked while the platform is paused,
/// the organisation is inactive or the stream is cancelled (ADR-0008).
#[event_cpi]
#[derive(Accounts)]
pub struct FundTranche<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [PLATFORM_CONFIG_SEED],
        bump = platform_config.bump,
        constraint = !platform_config.paused @ PaydayError::PlatformPaused,
    )]
    pub platform_config: Box<Account<'info, PlatformConfig>>,

    #[account(
        mut,
        seeds = [ORGANIZATION_SEED, organization.creator.as_ref(), &organization.organization_id.to_le_bytes()],
        bump = organization.bump,
        has_one = authority @ PaydayError::Unauthorized,
        has_one = vault @ PaydayError::InvalidTokenAccount,
        constraint = organization.active @ PaydayError::OrganizationInactive,
    )]
    pub organization: Box<Account<'info, Organization>>,

    /// The seeds bind the stream to this organisation; `has_one` repeats it from the stored field.
    #[account(
        mut,
        seeds = [STREAM_SEED, organization.key().as_ref(), &stream.stream_id.to_le_bytes()],
        bump = stream.bump,
        has_one = organization @ PaydayError::InvalidStream,
    )]
    pub stream: Box<Account<'info, Stream>>,

    /// `init` at the stream's next index: a tranche can never be funded twice (threat T-07).
    #[account(
        init,
        payer = authority,
        space = 8 + Tranche::INIT_SPACE,
        seeds = [TRANCHE_SEED, stream.key().as_ref(), &stream.next_tranche_index.to_le_bytes()],
        bump,
    )]
    pub tranche: Box<Account<'info, Tranche>>,

    /// Owned by the signing authority, so nobody can fund from an account they only hold a
    /// delegation over, and the vault can never be its own source (threat T-06).
    #[account(
        mut,
        constraint = source.mint == usdc_mint.key() @ PaydayError::InvalidMint,
        constraint = source.owner == authority.key() @ PaydayError::InvalidTokenAccount,
    )]
    pub source: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = vault.mint == usdc_mint.key() @ PaydayError::InvalidMint,
    )]
    pub vault: Box<Account<'info, TokenAccount>>,

    #[account(address = platform_config.usdc_mint @ PaydayError::InvalidMint)]
    pub usdc_mint: Box<Account<'info, Mint>>,

    #[account(address = platform_config.token_program @ PaydayError::InvalidTokenProgram)]
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_fund_tranche(
    ctx: Context<FundTranche>,
    amount: u64,
    start_time: i64,
    end_time: i64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    validate_tranche_schedule(&ctx.accounts.stream, amount, start_time, end_time, now)?;
    require!(
        ctx.accounts.source.amount >= amount,
        PaydayError::InsufficientFunds
    );

    let vault_before = ctx.accounts.vault.amount;
    token::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.source.to_account_info(),
                mint: ctx.accounts.usdc_mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
            },
        ),
        amount,
        ctx.accounts.usdc_mint.decimals,
    )?;

    let stream = &mut ctx.accounts.stream;
    let tranche_index = stream.next_tranche_index;
    ctx.accounts.tranche.set_inner(Tranche {
        organization: stream.organization,
        stream: stream.key(),
        employee: stream.employee,
        tranche_index,
        amount,
        withdrawn: 0,
        refunded: 0,
        start_time,
        end_time,
        cancelled_at: None,
        created_at: now,
        bump: ctx.bumps.tranche,
    });
    stream.next_tranche_index = add(tranche_index, 1)?;
    stream.last_tranche_end_time = end_time;

    let organization = &mut ctx.accounts.organization;
    organization.total_funded = add(organization.total_funded, amount)?;

    // The vault must have received exactly `amount`, and must still back every obligation.
    let vault = &mut ctx.accounts.vault;
    vault.reload()?;
    require!(
        vault.amount.checked_sub(vault_before) == Some(amount),
        PaydayError::AccountingInvariantViolation
    );
    require_vault_backing(vault.amount, organization)?;

    emit_cpi!(TrancheFunded {
        organization: organization.key(),
        stream: stream.key(),
        tranche: ctx.accounts.tranche.key(),
        employee: stream.employee,
        tranche_index,
        amount,
        start_time,
        end_time,
        organization_total_funded: organization.total_funded,
        timestamp: now,
    });
    Ok(())
}
