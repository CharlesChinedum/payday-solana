use anchor_lang::prelude::*;

/// Seeds: `["stream", organization, stream_id.to_le_bytes()]`.
#[account]
#[derive(InitSpace)]
pub struct Stream {
    pub organization: Pubkey,
    pub employee: Pubkey,
    pub stream_id: u64,
    pub next_tranche_index: u64,
    /// A new tranche must start at or after this; prevents overlapping tranches.
    pub last_tranche_end_time: i64,
    pub created_at: i64,
    pub cancelled_at: Option<i64>,
    pub bump: u8,
}
