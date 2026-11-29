use anchor_lang::prelude::*;

/// Seeds: `["organization", creator, organization_id.to_le_bytes()]`.
///
/// `creator` is immutable and seeds the PDA so ownership can move (ADR-0004);
/// `authority` is the current owner.
#[account]
#[derive(InitSpace)]
pub struct Organization {
    pub creator: Pubkey,
    pub authority: Pubkey,
    pub organization_id: u64,
    pub vault: Pubkey,
    pub total_funded: u64,
    pub total_withdrawn: u64,
    pub total_refunded: u64,
    pub next_stream_id: u64,
    pub active: bool,
    pub created_at: i64,
    pub bump: u8,
    pub vault_authority_bump: u8,
}
