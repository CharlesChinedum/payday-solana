mod common;

use common::*;
use payday::events::PlatformPauseChanged;
use solana_signer::Signer;

#[test]
fn deployer_initializes_platform_once() {
    let mut env = Env::new();
    let deployer = env.deployer.insecure_clone();

    env.send(
        &[initialize_platform_ix(&deployer.pubkey(), env.usdc_mint)],
        &[&deployer],
    )
    .expect("initialize_platform");

    let config: PlatformConfig = env.account(&platform_config_pda());
    assert_eq!(config.authority, deployer.pubkey());
    assert_eq!(config.usdc_mint, env.usdc_mint);
    assert_eq!(config.token_program, anchor_spl::token::ID);
    assert!(!config.paused);

    // The PDA can only be created once, even with a different mint.
    let other_mint = env.create_mint(USDC_DECIMALS);
    let again = env.send(
        &[initialize_platform_ix(&deployer.pubkey(), other_mint)],
        &[&deployer],
    );
    assert_fails_with_log(again, "already in use");
    assert_eq!(
        env.account::<PlatformConfig>(&platform_config_pda())
            .usdc_mint,
        env.usdc_mint
    );
}

#[test]
fn only_the_upgrade_authority_can_initialize() {
    // Threat T-19: a watcher must not be able to initialise first and pin its own mint.
    let mut env = Env::new();
    let attacker = env.funded_keypair();
    let result = env.send(
        &[initialize_platform_ix(&attacker.pubkey(), env.usdc_mint)],
        &[&attacker],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
    assert!(!env.exists(&platform_config_pda()));
}

#[test]
fn rejects_a_mint_without_six_decimals() {
    let mut env = Env::with_mint_decimals(9);
    let deployer = env.deployer.insecure_clone();
    let result = env.send(
        &[initialize_platform_ix(&deployer.pubkey(), env.usdc_mint)],
        &[&deployer],
    );
    assert_payday_error(result, PaydayError::InvalidMint);
}

#[test]
fn rejects_a_mint_account_that_is_not_an_spl_mint() {
    let mut env = Env::new();
    let deployer = env.deployer.insecure_clone();
    let not_a_mint = env.funded_keypair().pubkey();
    let result = env.send(
        &[initialize_platform_ix(&deployer.pubkey(), not_a_mint)],
        &[&deployer],
    );
    assert!(result.is_err());
    assert!(!env.exists(&platform_config_pda()));
}

#[test]
fn authority_pauses_and_unpauses_with_events() {
    let mut env = Env::initialized();
    let deployer = env.deployer.insecure_clone();

    let meta = env
        .send(&[set_pause_ix(&deployer.pubkey(), true)], &[&deployer])
        .expect("pause");
    assert!(env.account::<PlatformConfig>(&platform_config_pda()).paused);
    let emitted = events::<PlatformPauseChanged>(&meta);
    assert_eq!(emitted.len(), 1);
    assert_eq!(emitted[0].authority, deployer.pubkey());
    assert!(emitted[0].paused);
    assert_eq!(emitted[0].timestamp, START_TIME);

    env.send(&[set_pause_ix(&deployer.pubkey(), false)], &[&deployer])
        .expect("unpause");
    assert!(!env.account::<PlatformConfig>(&platform_config_pda()).paused);
}

#[test]
fn only_the_platform_authority_can_pause() {
    let mut env = Env::initialized();
    let stranger = env.funded_keypair();
    let result = env.send(&[set_pause_ix(&stranger.pubkey(), true)], &[&stranger]);
    assert_payday_error(result, PaydayError::Unauthorized);
    assert!(!env.account::<PlatformConfig>(&platform_config_pda()).paused);
}
