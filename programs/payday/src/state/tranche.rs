use anchor_lang::prelude::*;

/// Seeds: `["tranche", stream, tranche_index.to_le_bytes()]`.
#[account]
#[derive(InitSpace)]
pub struct Tranche {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub employee: Pubkey,
    pub tranche_index: u64,
    pub amount: u64,
    pub withdrawn: u64,
    pub refunded: u64,
    pub start_time: i64,
    pub end_time: i64,
    pub cancelled_at: Option<i64>,
    pub created_at: i64,
    pub bump: u8,
}
