use anchor_lang::prelude::*;

use crate::constants::{
    ORGANIZATION_SEED, PLATFORM_CONFIG_SEED, STREAM_SEED, VAULT_AUTHORITY_SEED,
};
use crate::errors::PaydayError;
use crate::events::StreamCreated;
use crate::state::{Organization, PlatformConfig, Stream};
use crate::utils::accounting::add;

/// Opens a compensation stream for `employee` at `organization.next_stream_id` (ADR-0007).
/// Blocked while the platform is paused or the organisation is inactive (ADR-0008).
#[event_cpi]
#[derive(Accounts)]
pub struct CreateStream<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [PLATFORM_CONFIG_SEED],
        bump = platform_config.bump,
        constraint = !platform_config.paused @ PaydayError::PlatformPaused,
    )]
    pub platform_config: Account<'info, PlatformConfig>,

    #[account(
        mut,
        seeds = [ORGANIZATION_SEED, organization.creator.as_ref(), &organization.organization_id.to_le_bytes()],
        bump = organization.bump,
        has_one = authority @ PaydayError::Unauthorized,
        constraint = organization.active @ PaydayError::OrganizationInactive,
    )]
    pub organization: Account<'info, Organization>,

    #[account(
        init,
        payer = authority,
        space = 8 + Stream::INIT_SPACE,
        seeds = [STREAM_SEED, organization.key().as_ref(), &organization.next_stream_id.to_le_bytes()],
        bump,
    )]
    pub stream: Account<'info, Stream>,

    pub system_program: Program<'info, System>,
}

pub fn handle_create_stream(ctx: Context<CreateStream>, employee: Pubkey) -> Result<()> {
    let organization = &ctx.accounts.organization;
    require!(
        !is_reserved(&employee, organization, &ctx.accounts.platform_config.key())?,
        PaydayError::InvalidEmployee
    );

    let now = Clock::get()?.unix_timestamp;
    let stream_id = organization.next_stream_id;
    let organization_key = organization.key();

    ctx.accounts.stream.set_inner(Stream {
        organization: organization_key,
        employee,
        stream_id,
        next_tranche_index: 0,
        last_tranche_end_time: 0,
        created_at: now,
        cancelled_at: None,
        bump: ctx.bumps.stream,
    });
    ctx.accounts.organization.next_stream_id = add(stream_id, 1)?;

    emit_cpi!(StreamCreated {
        organization: organization_key,
        stream: ctx.accounts.stream.key(),
        employee,
        stream_id,
        timestamp: now,
    });
    Ok(())
}

/// Keys that can never sign a withdrawal: the default key and this program's own accounts. A
/// stream paid to one of them could only ever be refunded.
fn is_reserved(
    employee: &Pubkey,
    organization: &Account<Organization>,
    platform_config: &Pubkey,
) -> Result<bool> {
    let vault_authority = Pubkey::create_program_address(
        &[
            VAULT_AUTHORITY_SEED,
            organization.key().as_ref(),
            &[organization.vault_authority_bump],
        ],
        &crate::ID,
    )
    .map_err(|_| error!(PaydayError::InvalidPda))?;
    Ok([
        Pubkey::default(),
        organization.key(),
        organization.vault,
        vault_authority,
        *platform_config,
    ]
    .contains(employee))
}
