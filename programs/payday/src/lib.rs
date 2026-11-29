use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;
pub mod utils;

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

    pub fn create_organization(
        ctx: Context<CreateOrganization>,
        organization_id: u64,
    ) -> Result<()> {
        handle_create_organization(ctx, organization_id)
    }

    pub fn update_organization_status(
        ctx: Context<UpdateOrganizationStatus>,
        active: bool,
    ) -> Result<()> {
        handle_update_organization_status(ctx, active)
    }

    pub fn transfer_organization_authority(
        ctx: Context<TransferOrganizationAuthority>,
    ) -> Result<()> {
        handle_transfer_organization_authority(ctx)
    }

    pub fn create_stream(ctx: Context<CreateStream>, employee: Pubkey) -> Result<()> {
        handle_create_stream(ctx, employee)
    }

    pub fn fund_tranche(
        ctx: Context<FundTranche>,
        amount: u64,
        start_time: i64,
        end_time: i64,
    ) -> Result<()> {
        handle_fund_tranche(ctx, amount, start_time, end_time)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        handle_withdraw(ctx, amount)
    }
}
