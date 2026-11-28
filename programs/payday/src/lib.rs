use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi");

#[program]
pub mod payday {
    use super::*;

    pub fn initialize_platform(ctx: Context<InitializePlatform>) -> Result<()> {
        handle_initialize_platform(ctx)
    }

    pub fn set_pause(ctx: Context<SetPause>, paused: bool) -> Result<()> {
        handle_set_pause(ctx, paused)
    }
}
