use anchor_lang::prelude::*;

use crate::constants::ORGANIZATION_SEED;
use crate::errors::PaydayError;
use crate::events::OrganizationStatusChanged;
use crate::state::Organization;

/// Deactivation blocks new streams and funding; it never blocks withdrawals of earned pay,
/// cancellations or refunds (ADR-0008). Not gated by the platform pause.
#[event_cpi]
#[derive(Accounts)]
pub struct UpdateOrganizationStatus<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [ORGANIZATION_SEED, organization.creator.as_ref(), &organization.organization_id.to_le_bytes()],
        bump = organization.bump,
        has_one = authority @ PaydayError::Unauthorized,
    )]
    pub organization: Account<'info, Organization>,
}

pub fn handle_update_organization_status(
    ctx: Context<UpdateOrganizationStatus>,
    active: bool,
) -> Result<()> {
    ctx.accounts.organization.active = active;
    emit_cpi!(OrganizationStatusChanged {
        organization: ctx.accounts.organization.key(),
        authority: ctx.accounts.authority.key(),
        active,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
