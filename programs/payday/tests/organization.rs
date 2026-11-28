mod common;

use anchor_lang::prelude::pubkey;
use anchor_lang::solana_program::program_pack::Pack;

use anchor_spl::associated_token::spl_associated_token_account::instruction::create_associated_token_account_idempotent;
use anchor_spl::token::spl_token;
use common::*;
use payday::events::OrganizationCreated;
use solana_signer::Signer;

#[test]
fn creates_organization_with_a_pda_owned_usdc_vault() {
    let mut env = Env::initialized();
    let employer = env.funded_keypair();
    let ix = create_organization_ix(&employer.pubkey(), 7, env.usdc_mint);
    let meta = env.send(&[ix], &[&employer]).expect("create_organization");

    let address = organization_pda(&employer.pubkey(), 7);
    let org: Organization = env.account(&address);
    let vault = vault_address(&address, &env.usdc_mint);
    assert_eq!(org.creator, employer.pubkey());
    assert_eq!(org.authority, employer.pubkey());
    assert_eq!(org.organization_id, 7);
    assert_eq!(org.vault, vault);
    assert_eq!(
        (org.total_funded, org.total_withdrawn, org.total_refunded),
        (0, 0, 0)
    );
    assert_eq!(org.next_stream_id, 0);
    assert!(org.active);
    assert_eq!(org.created_at, START_TIME);

    // The vault is the vault-authority PDA's USDC ATA: no wallet or backend key controls it.
    let vault_account = env.svm.get_account(&vault).unwrap();
    assert_eq!(vault_account.owner, spl_token::ID);
    let token = spl_token::state::Account::unpack(&vault_account.data).unwrap();
    assert_eq!(token.owner, vault_authority_pda(&address));
    assert_eq!(token.mint, env.usdc_mint);
    assert_eq!(token.amount, 0);
    assert!(token.delegate.is_none() && token.close_authority.is_none());

    let emitted = events::<OrganizationCreated>(&meta);
    assert_eq!(emitted.len(), 1);
    assert_eq!(emitted[0].organization, address);
    assert_eq!(emitted[0].vault, vault);
    assert_eq!(emitted[0].organization_id, 7);
}

#[test]
fn refuses_new_organizations_while_paused() {
    let mut env = Env::initialized();
    let deployer = env.deployer.insecure_clone();
    env.send(&[set_pause_ix(&deployer.pubkey(), true)], &[&deployer])
        .unwrap();

    let employer = env.funded_keypair();
    let result = env.send(
        &[create_organization_ix(&employer.pubkey(), 1, env.usdc_mint)],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::PlatformPaused);
}

#[test]
fn refuses_a_mint_other_than_the_pinned_one() {
    let mut env = Env::initialized();
    let fake_usdc = env.create_mint(USDC_DECIMALS);
    let employer = env.funded_keypair();
    let result = env.send(
        &[create_organization_ix(&employer.pubkey(), 1, fake_usdc)],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::InvalidMint);
}

#[test]
fn refuses_a_token_program_other_than_spl_token() {
    let mut env = Env::initialized();
    let employer = env.funded_keypair();
    let mut accounts = create_organization_accounts(&employer.pubkey(), 1, env.usdc_mint);
    accounts.token_program = pubkey!("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
    let ix = ix(
        accounts,
        payday::instruction::CreateOrganization { organization_id: 1 },
    );
    assert!(env.send(&[ix], &[&employer]).is_err());
}

#[test]
fn organization_ids_are_unique_per_creator_but_not_squattable() {
    let mut env = Env::initialized();
    let (employer, _) = env.create_organization(1);

    let again = env.send(
        &[create_organization_ix(&employer.pubkey(), 1, env.usdc_mint)],
        &[&employer],
    );
    assert_fails_with_log(again, "already in use");

    // Threat T-22: another creator using the same ID gets its own organisation.
    let (other, other_org) = env.create_organization(1);
    assert_ne!(other_org, organization_pda(&employer.pubkey(), 1));
    assert_eq!(
        env.account::<Organization>(&other_org).authority,
        other.pubkey()
    );
}

#[test]
fn a_front_run_vault_does_not_block_the_organization() {
    // Threat T-26: anyone may create the vault ATA first; creation must still succeed.
    let mut env = Env::initialized();
    let employer = env.funded_keypair();
    let attacker = env.funded_keypair();
    let organization = organization_pda(&employer.pubkey(), 3);
    let vault_authority = vault_authority_pda(&organization);
    env.send(
        &[create_associated_token_account_idempotent(
            &attacker.pubkey(),
            &vault_authority,
            &env.usdc_mint,
            &spl_token::ID,
        )],
        &[&attacker],
    )
    .expect("attacker pre-creates the vault ATA");

    env.send(
        &[create_organization_ix(&employer.pubkey(), 3, env.usdc_mint)],
        &[&employer],
    )
    .expect("create_organization succeeds anyway");
    assert_eq!(
        env.account::<Organization>(&organization).vault,
        vault_address(&organization, &env.usdc_mint)
    );
}

#[test]
fn rejects_substituted_pdas_and_vaults() {
    let mut env = Env::initialized();
    let employer = env.funded_keypair();
    let stranger = env.funded_keypair();

    // Organisation address derived from someone else's key.
    let mut accounts = create_organization_accounts(&employer.pubkey(), 1, env.usdc_mint);
    accounts.organization = organization_pda(&stranger.pubkey(), 1);
    let result = env.send(
        &[ix(
            accounts,
            payday::instruction::CreateOrganization { organization_id: 1 },
        )],
        &[&employer],
    );
    assert_fails_with_log(result, "ConstraintSeeds");

    // Vault owned by the employer's wallet instead of the vault-authority PDA.
    let mut accounts = create_organization_accounts(&employer.pubkey(), 1, env.usdc_mint);
    accounts.vault = anchor_spl::associated_token::get_associated_token_address(
        &employer.pubkey(),
        &env.usdc_mint,
    );
    let result = env.send(
        &[ix(
            accounts,
            payday::instruction::CreateOrganization { organization_id: 1 },
        )],
        &[&employer],
    );
    assert!(result.is_err());

    // Vault authority that is not the organisation's PDA.
    let mut accounts = create_organization_accounts(&employer.pubkey(), 1, env.usdc_mint);
    accounts.vault_authority = stranger.pubkey();
    accounts.vault = anchor_spl::associated_token::get_associated_token_address(
        &stranger.pubkey(),
        &env.usdc_mint,
    );
    let result = env.send(
        &[ix(
            accounts,
            payday::instruction::CreateOrganization { organization_id: 1 },
        )],
        &[&employer],
    );
    assert_fails_with_log(result, "ConstraintSeeds");

    assert!(!env.exists(&organization_pda(&employer.pubkey(), 1)));
}

#[test]
fn needs_an_initialized_platform() {
    let mut env = Env::new();
    let employer = env.funded_keypair();
    let result = env.send(
        &[create_organization_ix(&employer.pubkey(), 1, env.usdc_mint)],
        &[&employer],
    );
    assert_fails_with_log(result, "AccountNotInitialized");
}
