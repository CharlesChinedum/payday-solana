mod common;

use common::*;
use payday::events::{OrganizationAuthorityTransferred, OrganizationStatusChanged};
use solana_signer::Signer;

#[test]
fn owner_deactivates_and_reactivates() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);

    let meta = env
        .send(
            &[update_organization_status_ix(
                &employer.pubkey(),
                org,
                false,
            )],
            &[&employer],
        )
        .expect("deactivate");
    assert!(!env.account::<Organization>(&org).active);
    let emitted = events::<OrganizationStatusChanged>(&meta);
    assert_eq!(emitted.len(), 1);
    assert!(!emitted[0].active);
    assert_eq!(emitted[0].organization, org);

    env.send(
        &[update_organization_status_ix(&employer.pubkey(), org, true)],
        &[&employer],
    )
    .expect("reactivate");
    assert!(env.account::<Organization>(&org).active);
}

#[test]
fn only_the_owner_changes_status() {
    let mut env = Env::initialized();
    let (_, org) = env.create_organization(1);
    let stranger = env.funded_keypair();
    let result = env.send(
        &[update_organization_status_ix(
            &stranger.pubkey(),
            org,
            false,
        )],
        &[&stranger],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
    assert!(env.account::<Organization>(&org).active);
}

#[test]
fn status_and_transfer_are_not_blocked_by_the_platform_pause() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let deployer = env.deployer.insecure_clone();
    env.send(&[set_pause_ix(&deployer.pubkey(), true)], &[&deployer])
        .unwrap();

    env.send(
        &[update_organization_status_ix(
            &employer.pubkey(),
            org,
            false,
        )],
        &[&employer],
    )
    .expect("status change while paused");
    let successor = env.funded_keypair();
    env.send(
        &[transfer_organization_authority_ix(
            &employer.pubkey(),
            &successor.pubkey(),
            org,
        )],
        &[&employer, &successor],
    )
    .expect("transfer while paused");
}

#[test]
fn transfer_moves_ownership_and_keeps_the_address() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(9);
    let successor = env.funded_keypair();

    let meta = env
        .send(
            &[transfer_organization_authority_ix(
                &employer.pubkey(),
                &successor.pubkey(),
                org,
            )],
            &[&employer, &successor],
        )
        .expect("transfer");

    let state: Organization = env.account(&org);
    assert_eq!(state.authority, successor.pubkey());
    assert_eq!(state.creator, employer.pubkey(), "creator is immutable");
    assert_eq!(
        org,
        organization_pda(&employer.pubkey(), 9),
        "address still derives from creator"
    );
    let emitted = events::<OrganizationAuthorityTransferred>(&meta);
    assert_eq!(emitted.len(), 1);
    assert_eq!(emitted[0].previous_authority, employer.pubkey());
    assert_eq!(emitted[0].new_authority, successor.pubkey());

    // The previous owner has no power left; the new one does.
    let result = env.send(
        &[update_organization_status_ix(
            &employer.pubkey(),
            org,
            false,
        )],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
    env.send(
        &[update_organization_status_ix(
            &successor.pubkey(),
            org,
            false,
        )],
        &[&successor],
    )
    .expect("new owner acts");

    // And can hand it on again: the PDA check survives repeated transfers.
    let third = env.funded_keypair();
    env.send(
        &[transfer_organization_authority_ix(
            &successor.pubkey(),
            &third.pubkey(),
            org,
        )],
        &[&successor, &third],
    )
    .expect("second transfer");
    assert_eq!(env.account::<Organization>(&org).authority, third.pubkey());
}

#[test]
fn transfer_requires_the_new_authority_to_sign() {
    // ADR-0010 / threat T-21.
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let successor = env.funded_keypair();

    let mut ix = transfer_organization_authority_ix(&employer.pubkey(), &successor.pubkey(), org);
    ix.accounts[1].is_signer = false;
    let result = env.send(&[ix], &[&employer]);
    assert_fails_with_log(result, "AccountNotSigner");
    assert_eq!(
        env.account::<Organization>(&org).authority,
        employer.pubkey()
    );
}

#[test]
fn only_the_owner_can_transfer() {
    let mut env = Env::initialized();
    let (_, org) = env.create_organization(1);
    let thief = env.funded_keypair();
    let result = env.send(
        &[transfer_organization_authority_ix(
            &thief.pubkey(),
            &thief.pubkey(),
            org,
        )],
        &[&thief],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
}
