use anchor_lang::prelude::*;

use crate::constants::ORGANIZATION_SEED;
use crate::errors::PaydayError;
use crate::events::OrganizationAuthorityTransferred;
use crate::state::Organization;

/// Both the current and the new authority sign, so ownership can never move to a key nobody
/// controls; a lost authority would strand every unearned balance (ADR-0010). The PDA stays
/// seeded by `creator`, so the organisation's address does not change (ADR-0004).
#[event_cpi]
#[derive(Accounts)]
pub struct TransferOrganizationAuthority<'info> {
    pub authority: Signer<'info>,

    pub new_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [ORGANIZATION_SEED, organization.creator.as_ref(), &organization.organization_id.to_le_bytes()],
        bump = organization.bump,
        has_one = authority @ PaydayError::Unauthorized,
    )]
    pub organization: Account<'info, Organization>,
}

pub fn handle_transfer_organization_authority(
    ctx: Context<TransferOrganizationAuthority>,
) -> Result<()> {
    let previous_authority = ctx.accounts.authority.key();
    let new_authority = ctx.accounts.new_authority.key();
    ctx.accounts.organization.authority = new_authority;
    emit_cpi!(OrganizationAuthorityTransferred {
        organization: ctx.accounts.organization.key(),
        previous_authority,
        new_authority,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
