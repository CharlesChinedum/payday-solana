use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod state;

declare_id!("5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi");

#[program]
pub mod payday {}
