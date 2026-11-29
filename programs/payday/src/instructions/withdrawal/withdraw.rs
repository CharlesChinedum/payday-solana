use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::{
    ORGANIZATION_SEED, PLATFORM_CONFIG_SEED, STREAM_SEED, TRANCHE_SEED, VAULT_AUTHORITY_SEED,
};
use crate::errors::PaydayError;
use crate::events::WithdrawalCompleted;
use crate::state::{Organization, PlatformConfig, Stream, Tranche};
use crate::utils::accounting::{add, require_vault_backing, TrancheBalances};

/// The employee withdraws `amount` of what they have earned on one tranche. Only the employee's
/// signature authorises it; a fee payer may be anyone (threat T-02, S-03). Never blocked by the
/// platform pause, organisation deactivation or cancellation (ADR-0008).
#[event_cpi]
#[derive(Accounts)]
pub struct Withdraw<'info> {
    pub employee: Signer<'info>,

    #[account(seeds = [PLATFORM_CONFIG_SEED], bump = platform_config.bump)]
    pub platform_config: Box<Account<'info, PlatformConfig>>,

    #[account(
        mut,
        seeds = [ORGANIZATION_SEED, organization.creator.as_ref(), &organization.organization_id.to_le_bytes()],
        bump = organization.bump,
        has_one = vault @ PaydayError::InvalidTokenAccount,
    )]
    pub organization: Box<Account<'info, Organization>>,

    #[account(
        seeds = [STREAM_SEED, organization.key().as_ref(), &stream.stream_id.to_le_bytes()],
        bump = stream.bump,
        has_one = organization @ PaydayError::InvalidStream,
        has_one = employee @ PaydayError::InvalidEmployee,
    )]
    pub stream: Box<Account<'info, Stream>>,

    #[account(
        mut,
        seeds = [TRANCHE_SEED, stream.key().as_ref(), &tranche.tranche_index.to_le_bytes()],
        bump = tranche.bump,
        has_one = stream @ PaydayError::InvalidTranche,
        has_one = organization @ PaydayError::InvalidTranche,
        has_one = employee @ PaydayError::InvalidEmployee,
    )]
    pub tranche: Box<Account<'info, Tranche>>,

    /// CHECK: data-less PDA that owns the vault; signs the transfer through its seeds.
    #[account(
        seeds = [VAULT_AUTHORITY_SEED, organization.key().as_ref()],
        bump = organization.vault_authority_bump,
    )]
    pub vault_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        constraint = vault.mint == usdc_mint.key() @ PaydayError::InvalidMint,
    )]
    pub vault: Box<Account<'info, TokenAccount>>,

    /// Any USDC account the employee owns; its ATA in practice. Never the vault, whose owner is
    /// the vault authority.
    #[account(
        mut,
        constraint = destination.mint == usdc_mint.key() @ PaydayError::InvalidDestination,
        constraint = destination.owner == employee.key() @ PaydayError::InvalidDestination,
    )]
    pub destination: Box<Account<'info, TokenAccount>>,

    #[account(address = platform_config.usdc_mint @ PaydayError::InvalidMint)]
    pub usdc_mint: Box<Account<'info, Mint>>,

    #[account(address = platform_config.token_program @ PaydayError::InvalidTokenProgram)]
    pub token_program: Program<'info, Token>,
}

pub fn handle_withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    require!(amount > 0, PaydayError::InvalidAmount);
    let now = Clock::get()?.unix_timestamp;
    let balances =
        TrancheBalances::of(&ctx.accounts.tranche, ctx.accounts.stream.cancelled_at, now)?;
    require!(
        amount <= balances.claimable,
        PaydayError::InsufficientVestedBalance
    );

    let organization_key = ctx.accounts.organization.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        VAULT_AUTHORITY_SEED,
        organization_key.as_ref(),
        &[ctx.accounts.organization.vault_authority_bump],
    ]];
    let vault_before = ctx.accounts.vault.amount;
    token::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.vault.to_account_info(),
                mint: ctx.accounts.usdc_mint.to_account_info(),
                to: ctx.accounts.destination.to_account_info(),
                authority: ctx.accounts.vault_authority.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
        ctx.accounts.usdc_mint.decimals,
    )?;

    let tranche = &mut ctx.accounts.tranche;
    tranche.withdrawn = add(tranche.withdrawn, amount)?;
    let organization = &mut ctx.accounts.organization;
    organization.total_withdrawn = add(organization.total_withdrawn, amount)?;

    let vault = &mut ctx.accounts.vault;
    vault.reload()?;
    require!(
        vault_before.checked_sub(vault.amount) == Some(amount),
        PaydayError::AccountingInvariantViolation
    );
    require_vault_backing(vault.amount, organization)?;

    emit_cpi!(WithdrawalCompleted {
        organization: organization_key,
        stream: ctx.accounts.stream.key(),
        tranche: tranche.key(),
        employee: ctx.accounts.employee.key(),
        destination: ctx.accounts.destination.key(),
        amount,
        tranche_withdrawn: tranche.withdrawn,
        organization_total_withdrawn: organization.total_withdrawn,
        timestamp: now,
    });
    Ok(())
}
