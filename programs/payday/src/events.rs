//! Indexed by the backend. Borsh layouts are append-incompatible, so a breaking change ships as a
//! new event type (e.g. `TrancheFundedV2`) rather than an edited one.
use anchor_lang::prelude::*;

#[event]
pub struct PlatformPauseChanged {
    pub authority: Pubkey,
    pub paused: bool,
    pub timestamp: i64,
}

#[event]
pub struct OrganizationCreated {
    pub organization: Pubkey,
    pub creator: Pubkey,
    pub authority: Pubkey,
    pub organization_id: u64,
    pub vault: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct OrganizationStatusChanged {
    pub organization: Pubkey,
    pub authority: Pubkey,
    pub active: bool,
    pub timestamp: i64,
}

#[event]
pub struct OrganizationAuthorityTransferred {
    pub organization: Pubkey,
    pub previous_authority: Pubkey,
    pub new_authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct StreamCreated {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub employee: Pubkey,
    pub stream_id: u64,
    pub timestamp: i64,
}

#[event]
pub struct StreamCancelled {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub employee: Pubkey,
    pub stream_id: u64,
    pub cancelled_at: i64,
}

#[event]
pub struct TrancheFunded {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub tranche: Pubkey,
    pub employee: Pubkey,
    pub tranche_index: u64,
    pub amount: u64,
    pub start_time: i64,
    pub end_time: i64,
    pub organization_total_funded: u64,
    pub timestamp: i64,
}

#[event]
pub struct WithdrawalCompleted {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub tranche: Pubkey,
    pub employee: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
    pub tranche_withdrawn: u64,
    pub organization_total_withdrawn: u64,
    pub timestamp: i64,
}

#[event]
pub struct TrancheCancelled {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub tranche: Pubkey,
    pub employee: Pubkey,
    pub vested_at_cancellation: u64,
    pub cancelled_at: i64,
}

#[event]
pub struct RefundCompleted {
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub tranche: Pubkey,
    pub employee: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
    pub tranche_refunded: u64,
    pub organization_total_refunded: u64,
    pub timestamp: i64,
}
