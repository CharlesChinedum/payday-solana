mod common;

use anchor_lang::prelude::Pubkey;
use common::*;
use payday::events::StreamCreated;
use solana_keypair::Keypair;
use solana_signer::Signer;

#[test]
fn creates_sequential_streams_with_their_own_pdas() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let employee = Keypair::new().pubkey();

    let first = stream_pda(&org, 0);
    let meta = env
        .send(
            &[create_stream_ix(&employer.pubkey(), org, first, employee)],
            &[&employer],
        )
        .expect("first stream");

    let stream = env.account::<Stream>(&first);
    assert_eq!(stream.organization, org);
    assert_eq!(stream.employee, employee);
    assert_eq!(stream.stream_id, 0);
    assert_eq!(stream.next_tranche_index, 0);
    assert_eq!(stream.last_tranche_end_time, 0);
    assert_eq!(stream.created_at, START_TIME);
    assert_eq!(stream.cancelled_at, None);

    let emitted = events::<StreamCreated>(&meta);
    assert_eq!(emitted.len(), 1);
    assert_eq!(emitted[0].stream, first);
    assert_eq!(emitted[0].organization, org);
    assert_eq!(emitted[0].employee, employee);
    assert_eq!(emitted[0].stream_id, 0);
    assert_eq!(emitted[0].timestamp, START_TIME);

    // The same employee can hold several streams (salary, bonus, ...).
    let second = env.create_stream(&employer, org, employee);
    assert_eq!(second, stream_pda(&org, 1));
    assert_eq!(env.account::<Stream>(&second).stream_id, 1);
    assert_eq!(env.account::<Organization>(&org).next_stream_id, 2);
}

#[test]
fn stream_ids_are_per_organisation() {
    let mut env = Env::initialized();
    let (employer_a, org_a) = env.create_organization(1);
    let (employer_b, org_b) = env.create_organization(1);
    let employee = Keypair::new().pubkey();
    let a = env.create_stream(&employer_a, org_a, employee);
    let b = env.create_stream(&employer_b, org_b, employee);
    assert_ne!(a, b);
    assert_eq!(env.account::<Stream>(&a).stream_id, 0);
    assert_eq!(env.account::<Stream>(&b).stream_id, 0);
}

#[test]
fn rejects_a_stream_address_out_of_sequence() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let employee = Keypair::new().pubkey();
    let skipped = stream_pda(&org, 1);
    let result = env.send(
        &[create_stream_ix(&employer.pubkey(), org, skipped, employee)],
        &[&employer],
    );
    assert_fails_with_log(result, "ConstraintSeeds");

    // A stream PDA belonging to another organisation is rejected the same way.
    let (_, other_org) = env.create_organization(2);
    let foreign = stream_pda(&other_org, 0);
    let result = env.send(
        &[create_stream_ix(&employer.pubkey(), org, foreign, employee)],
        &[&employer],
    );
    assert_fails_with_log(result, "ConstraintSeeds");
    assert_eq!(env.account::<Organization>(&org).next_stream_id, 0);
}

#[test]
fn a_stream_id_cannot_be_created_twice() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let employee = Keypair::new().pubkey();
    env.create_stream(&employer, org, employee);

    // Roll the counter back to simulate a replay at an existing ID: `init` refuses it.
    let mut state = env.account::<Organization>(&org);
    state.next_stream_id = 0;
    env.write_account(&org, &state);
    let result = env.send(
        &[create_stream_ix(
            &employer.pubkey(),
            org,
            stream_pda(&org, 0),
            employee,
        )],
        &[&employer],
    );
    assert_fails_with_log(result, "already in use");
}

#[test]
fn only_the_owner_creates_streams() {
    let mut env = Env::initialized();
    let (_, org) = env.create_organization(1);
    let stranger = env.funded_keypair();
    let result = env.send(
        &[create_stream_ix(
            &stranger.pubkey(),
            org,
            stream_pda(&org, 0),
            stranger.pubkey(),
        )],
        &[&stranger],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
    assert!(!env.exists(&stream_pda(&org, 0)));
}

#[test]
fn ownership_transfer_moves_the_right_to_create_streams() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let successor = env.funded_keypair();
    env.send(
        &[transfer_organization_authority_ix(
            &employer.pubkey(),
            &successor.pubkey(),
            org,
        )],
        &[&employer, &successor],
    )
    .expect("transfer");

    let employee = Keypair::new().pubkey();
    let result = env.send(
        &[create_stream_ix(
            &employer.pubkey(),
            org,
            stream_pda(&org, 0),
            employee,
        )],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
    env.create_stream(&successor, org, employee);
}

#[test]
fn refused_while_the_platform_is_paused() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let deployer = env.deployer.insecure_clone();
    env.send(&[set_pause_ix(&deployer.pubkey(), true)], &[&deployer])
        .unwrap();
    let employee = Keypair::new().pubkey();
    let result = env.send(
        &[create_stream_ix(
            &employer.pubkey(),
            org,
            stream_pda(&org, 0),
            employee,
        )],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::PlatformPaused);
}

#[test]
fn refused_for_an_inactive_organisation() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    env.send(
        &[update_organization_status_ix(
            &employer.pubkey(),
            org,
            false,
        )],
        &[&employer],
    )
    .unwrap();
    let employee = Keypair::new().pubkey();
    let result = env.send(
        &[create_stream_ix(
            &employer.pubkey(),
            org,
            stream_pda(&org, 0),
            employee,
        )],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::OrganizationInactive);
}

#[test]
fn rejects_employee_keys_that_can_never_sign() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let reserved = [
        Pubkey::default(),
        org,
        vault_address(&org, &env.usdc_mint),
        vault_authority_pda(&org),
        platform_config_pda(),
    ];
    for employee in reserved {
        let result = env.send(
            &[create_stream_ix(
                &employer.pubkey(),
                org,
                stream_pda(&org, 0),
                employee,
            )],
            &[&employer],
        );
        assert_payday_error(result, PaydayError::InvalidEmployee);
    }
    assert_eq!(env.account::<Organization>(&org).next_stream_id, 0);
}

#[test]
fn the_owner_may_pay_themselves() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let stream = env.create_stream(&employer, org, employer.pubkey());
    assert_eq!(env.account::<Stream>(&stream).employee, employer.pubkey());
}

#[test]
fn stream_counter_overflow_is_rejected() {
    let mut env = Env::initialized();
    let (employer, org) = env.create_organization(1);
    let mut state = env.account::<Organization>(&org);
    state.next_stream_id = u64::MAX;
    env.write_account(&org, &state);

    let employee = Keypair::new().pubkey();
    let result = env.send(
        &[create_stream_ix(
            &employer.pubkey(),
            org,
            stream_pda(&org, u64::MAX),
            employee,
        )],
        &[&employer],
    );
    assert_payday_error(result, PaydayError::ArithmeticOverflow);
    assert!(!env.exists(&stream_pda(&org, u64::MAX)));
}
