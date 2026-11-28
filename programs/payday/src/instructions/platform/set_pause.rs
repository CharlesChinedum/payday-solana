use anchor_lang::prelude::*;

use crate::constants::PLATFORM_CONFIG_SEED;
use crate::errors::PaydayError;
use crate::events::PlatformPauseChanged;
use crate::state::PlatformConfig;

/// Routine pause: blocks new organisations, streams and funding. Never blocks withdrawals,
/// cancellations or refunds (ADR-0008).
#[event_cpi]
#[derive(Accounts)]
pub struct SetPause<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [PLATFORM_CONFIG_SEED],
        bump = platform_config.bump,
        has_one = authority @ PaydayError::Unauthorized,
    )]
    pub platform_config: Account<'info, PlatformConfig>,
}

pub fn handle_set_pause(ctx: Context<SetPause>, paused: bool) -> Result<()> {
    ctx.accounts.platform_config.paused = paused;
    emit_cpi!(PlatformPauseChanged {
        authority: ctx.accounts.authority.key(),
        paused,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
