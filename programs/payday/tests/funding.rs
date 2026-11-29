mod common;

use anchor_lang::prelude::Pubkey;
use common::*;
use payday::events::TrancheFunded;
use solana_keypair::Keypair;
use solana_signer::Signer;

const SALARY: u64 = 3_000 * USDC;

/// Everything a failed funding must leave untouched (brief §19, invariant 9).
#[derive(Debug, PartialEq)]
struct Books {
    source: u64,
    vault: u64,
    total_funded: u64,
    next_tranche_index: u64,
    last_tranche_end_time: i64,
    tranche_exists: bool,
}

fn books(env: &Env, f: &Funded) -> Books {
    let stream = env.account::<Stream>(&f.stream);
    Books {
        source: env.token_balance(&f.source),
        vault: env.token_balance(&f.vault),
        total_funded: env.account::<Organization>(&f.organization).total_funded,
        next_tranche_index: stream.next_tranche_index,
        last_tranche_end_time: stream.last_tranche_end_time,
        tranche_exists: env.exists(&tranche_pda(&f.stream, stream.next_tranche_index)),
    }
}

#[allow(clippy::result_large_err)]
fn send_with(
    env: &mut Env,
    f: &Funded,
    edit: impl FnOnce(&mut payday::accounts::FundTranche),
) -> TxResult {
    let index = env.account::<Stream>(&f.stream).next_tranche_index;
    let mut accounts = fund_tranche_accounts(
        &f.employer.pubkey(),
        f.organization,
        f.stream,
        index,
        f.source,
        env.usdc_mint,
    );
    edit(&mut accounts);
    let employer = f.employer.insecure_clone();
    env.send(
        &[ix(
            accounts,
            fund_tranche_data(SALARY, START_TIME, START_TIME + MONTH),
        )],
        &[&employer],
    )
}

#[test]
fn funds_a_tranche_and_moves_the_usdc_into_the_vault() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);

    let meta = env
        .fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH)
        .expect("fund");

    assert_eq!(env.token_balance(&f.source), 2_000 * USDC);
    assert_eq!(env.token_balance(&f.vault), SALARY);

    let address = tranche_pda(&f.stream, 0);
    let tranche = env.account::<Tranche>(&address);
    assert_eq!(tranche.organization, f.organization);
    assert_eq!(tranche.stream, f.stream);
    assert_eq!(tranche.employee, f.employee.pubkey());
    assert_eq!(tranche.tranche_index, 0);
    assert_eq!(tranche.amount, SALARY);
    assert_eq!(tranche.withdrawn, 0);
    assert_eq!(tranche.refunded, 0);
    assert_eq!(tranche.start_time, START_TIME);
    assert_eq!(tranche.end_time, START_TIME + MONTH);
    assert_eq!(tranche.cancelled_at, None);
    assert_eq!(tranche.created_at, START_TIME);

    let stream = env.account::<Stream>(&f.stream);
    assert_eq!(stream.next_tranche_index, 1);
    assert_eq!(stream.last_tranche_end_time, START_TIME + MONTH);
    let org = env.account::<Organization>(&f.organization);
    assert_eq!(org.total_funded, SALARY);
    assert_eq!((org.total_withdrawn, org.total_refunded), (0, 0));

    // About 45k today. Payroll runs pack several fundings into one transaction, so a regression
    // here shrinks every batch.
    assert!(
        meta.compute_units_consumed < 60_000,
        "fund_tranche used {} compute units",
        meta.compute_units_consumed
    );
    let emitted = events::<TrancheFunded>(&meta);
    assert_eq!(emitted.len(), 1);
    let e = &emitted[0];
    assert_eq!(
        (e.organization, e.stream, e.tranche, e.employee),
        (f.organization, f.stream, address, f.employee.pubkey())
    );
    assert_eq!((e.tranche_index, e.amount), (0, SALARY));
    assert_eq!((e.start_time, e.end_time), (START_TIME, START_TIME + MONTH));
    assert_eq!(
        (e.organization_total_funded, e.timestamp),
        (SALARY, START_TIME)
    );
}

#[test]
fn funds_back_to_back_tranches_and_refuses_overlap() {
    let mut env = Env::initialized();
    let f = env.payroll(10_000 * USDC);
    let feb = START_TIME + MONTH;
    env.fund_tranche(&f, SALARY, START_TIME, feb).unwrap();
    env.fund_tranche(&f, SALARY, feb, feb + MONTH).unwrap();
    assert_eq!(
        env.account::<Tranche>(&tranche_pda(&f.stream, 1))
            .start_time,
        feb
    );

    let before = books(&env, &f);
    let result = env.fund_tranche(&f, SALARY, feb + MONTH - 1, feb + 2 * MONTH);
    assert_payday_error(result, PaydayError::TrancheOverlap);
    assert_eq!(books(&env, &f), before);

    let org = env.account::<Organization>(&f.organization);
    assert_eq!(org.total_funded, 2 * SALARY);
    assert_eq!(env.token_balance(&f.vault), 2 * SALARY);
}

#[test]
fn a_tranche_cannot_be_funded_twice() {
    let mut env = Env::initialized();
    let f = env.payroll(10_000 * USDC);
    env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH)
        .unwrap();

    // Roll the stream back as if replaying index 0: `init` refuses the existing tranche.
    let mut stream = env.account::<Stream>(&f.stream);
    stream.next_tranche_index = 0;
    stream.last_tranche_end_time = 0;
    env.write_account(&f.stream, &stream);
    let vault = env.token_balance(&f.vault);
    let result = env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH);
    assert_fails_with_log(result, "already in use");
    assert_eq!(env.token_balance(&f.vault), vault);
    assert_eq!(
        env.account::<Tranche>(&tranche_pda(&f.stream, 0)).amount,
        SALARY
    );
}

#[test]
fn rejects_a_tranche_address_out_of_sequence() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let before = books(&env, &f);
    let result = send_with(&mut env, &f, |a| a.tranche = tranche_pda(&f.stream, 1));
    assert_fails_with_log(result, "ConstraintSeeds");
    assert_eq!(books(&env, &f), before);
}

#[test]
fn rejects_a_stream_from_another_organisation() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let (other_employer, other_org) = env.create_organization(2);
    let foreign = env.create_stream(&other_employer, other_org, Keypair::new().pubkey());
    let result = send_with(&mut env, &f, |a| {
        a.stream = foreign;
        a.tranche = tranche_pda(&foreign, 0);
    });
    assert_fails_with_log(result, "ConstraintSeeds");
    assert!(!env.exists(&tranche_pda(&foreign, 0)));
}

#[test]
fn only_the_owner_can_fund() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let stranger = env.funded_keypair();
    let stranger_source = env.mint_to(env.usdc_mint, &stranger.pubkey(), 5_000 * USDC);
    let accounts = fund_tranche_accounts(
        &stranger.pubkey(),
        f.organization,
        f.stream,
        0,
        stranger_source,
        env.usdc_mint,
    );
    let result = env.send(
        &[ix(
            accounts,
            fund_tranche_data(SALARY, START_TIME, START_TIME + MONTH),
        )],
        &[&stranger],
    );
    assert_payday_error(result, PaydayError::Unauthorized);
    assert_eq!(env.token_balance(&stranger_source), 5_000 * USDC);
}

#[test]
fn refused_while_paused_inactive_or_cancelled() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let before = books(&env, &f);

    let deployer = env.deployer.insecure_clone();
    env.send(&[set_pause_ix(&deployer.pubkey(), true)], &[&deployer])
        .unwrap();
    let result = env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH);
    assert_payday_error(result, PaydayError::PlatformPaused);
    env.send(&[set_pause_ix(&deployer.pubkey(), false)], &[&deployer])
        .unwrap();

    let employer = f.employer.insecure_clone();
    env.send(
        &[update_organization_status_ix(
            &employer.pubkey(),
            f.organization,
            false,
        )],
        &[&employer],
    )
    .unwrap();
    let result = env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH);
    assert_payday_error(result, PaydayError::OrganizationInactive);
    env.send(
        &[update_organization_status_ix(
            &employer.pubkey(),
            f.organization,
            true,
        )],
        &[&employer],
    )
    .unwrap();

    // `cancel_stream` arrives in Phase 5; set the field directly to prove the guard.
    let mut stream = env.account::<Stream>(&f.stream);
    stream.cancelled_at = Some(START_TIME);
    env.write_account(&f.stream, &stream);
    let result = env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH);
    assert_payday_error(result, PaydayError::StreamCancelled);

    let mut after = books(&env, &f);
    after.last_tranche_end_time = before.last_tranche_end_time;
    assert_eq!(after, before);
}

#[test]
fn applies_the_schedule_rules() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let before = books(&env, &f);
    let cases = [
        (
            0,
            START_TIME,
            START_TIME + MONTH,
            PaydayError::InvalidAmount,
        ),
        (
            SALARY,
            START_TIME,
            START_TIME,
            PaydayError::InvalidTimestamp,
        ),
        (
            SALARY,
            START_TIME,
            START_TIME + 59,
            PaydayError::InvalidDuration,
        ),
        (
            SALARY,
            START_TIME,
            START_TIME + MAX_TRANCHE_DURATION_SECONDS + 1,
            PaydayError::InvalidDuration,
        ),
        (
            SALARY,
            START_TIME - MAX_TRANCHE_BACKDATE_SECONDS - 1,
            START_TIME,
            PaydayError::InvalidTimestamp,
        ),
        (
            SALARY,
            START_TIME + MAX_TRANCHE_START_DELAY_SECONDS + 1,
            START_TIME + MAX_TRANCHE_START_DELAY_SECONDS + MONTH,
            PaydayError::InvalidTimestamp,
        ),
    ];
    for (amount, start, end, expected) in cases {
        assert_payday_error(env.fund_tranche(&f, amount, start, end), expected);
    }
    assert_eq!(books(&env, &f), before);

    // A backdated tranche is accepted and is partly earned from the start.
    env.fund_tranche(&f, SALARY, START_TIME - MONTH / 2, START_TIME + MONTH / 2)
        .expect("backdated");
}

#[test]
fn refuses_more_than_the_source_holds() {
    let mut env = Env::initialized();
    let f = env.payroll(SALARY - 1);
    let before = books(&env, &f);
    let result = env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH);
    assert_payday_error(result, PaydayError::InsufficientFunds);
    assert_eq!(books(&env, &f), before);
}

#[test]
fn refuses_a_mint_other_than_the_pinned_one() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let fake = env.create_mint(USDC_DECIMALS);
    let fake_source = env.mint_to(fake, &f.employer.pubkey(), 5_000 * USDC);
    let before = books(&env, &f);

    // The fake mint itself.
    let result = send_with(&mut env, &f, |a| {
        a.usdc_mint = fake;
        a.source = fake_source;
    });
    assert_payday_error(result, PaydayError::InvalidMint);
    // The real mint, but a source holding the fake token.
    let result = send_with(&mut env, &f, |a| a.source = fake_source);
    assert_payday_error(result, PaydayError::InvalidMint);
    assert_eq!(books(&env, &f), before);
    assert_eq!(env.token_balance(&fake_source), 5_000 * USDC);
}

#[test]
fn refuses_a_token_program_other_than_spl_token() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let before = books(&env, &f);
    let result = send_with(&mut env, &f, |a| a.token_program = TOKEN_2022);
    assert_fails_with_log(result, "InvalidProgramId");
    let result = send_with(&mut env, &f, |a| a.token_program = Pubkey::new_unique());
    assert!(result.is_err());
    assert_eq!(books(&env, &f), before);
}

#[test]
fn the_source_must_belong_to_the_signing_owner() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let someone = Keypair::new();
    let someone_else_source = env.mint_to(env.usdc_mint, &someone.pubkey(), 5_000 * USDC);
    let before = books(&env, &f);

    let result = send_with(&mut env, &f, |a| a.source = someone_else_source);
    assert_payday_error(result, PaydayError::InvalidTokenAccount);
    // The vault as its own source would inflate `total_funded` without new money.
    let vault = f.vault;
    let result = send_with(&mut env, &f, |a| a.source = vault);
    assert_payday_error(result, PaydayError::InvalidTokenAccount);
    assert_eq!(books(&env, &f), before);
    assert_eq!(env.token_balance(&someone_else_source), 5_000 * USDC);
}

#[test]
fn funds_only_go_to_the_organisation_vault() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let (_, other_org) = env.create_organization(2);
    let other_vault = vault_address(&other_org, &env.usdc_mint);
    let employee_account = env.mint_to(env.usdc_mint, &f.employee.pubkey(), 0);
    let before = books(&env, &f);

    for wrong in [other_vault, employee_account, f.source] {
        let result = send_with(&mut env, &f, |a| a.vault = wrong);
        assert_payday_error(result, PaydayError::InvalidTokenAccount);
    }
    assert_eq!(books(&env, &f), before);
    assert_eq!(env.token_balance(&other_vault), 0);
}

#[test]
fn total_funded_overflow_is_rejected_atomically() {
    let mut env = Env::initialized();
    let f = env.payroll(5_000 * USDC);
    let mut org = env.account::<Organization>(&f.organization);
    org.total_funded = u64::MAX - 1;
    env.write_account(&f.organization, &org);
    let before = books(&env, &f);

    let result = env.fund_tranche(&f, 2, START_TIME, START_TIME + MONTH);
    assert_payday_error(result, PaydayError::ArithmeticOverflow);
    // The transfer happened before the overflow inside the instruction, and was rolled back.
    assert_eq!(books(&env, &f), before);
}

#[test]
fn vault_backing_holds_across_streams_and_donations() {
    let mut env = Env::initialized();
    let f = env.payroll(20_000 * USDC);
    let second_employee = Keypair::new().pubkey();
    let employer = f.employer.insecure_clone();
    let second = env.create_stream(&employer, f.organization, second_employee);

    env.fund_tranche(&f, SALARY, START_TIME, START_TIME + MONTH)
        .unwrap();
    let other = Funded {
        employer: f.employer.insecure_clone(),
        organization: f.organization,
        stream: second,
        employee: Keypair::new(),
        source: f.source,
        vault: f.vault,
    };
    env.fund_tranche(&other, 1_234_567, START_TIME, START_TIME + 7 * 86_400)
        .unwrap();

    // Tokens sent straight to the vault are not credited to any tranche.
    let mint = env.usdc_mint;
    let donor = Keypair::new();
    let donor_account = env.mint_to(mint, &donor.pubkey(), 50 * USDC);
    let transfer = anchor_spl::token::spl_token::instruction::transfer(
        &anchor_spl::token::spl_token::ID,
        &donor_account,
        &f.vault,
        &donor.pubkey(),
        &[],
        50 * USDC,
    )
    .unwrap();
    let payer = env.funded_keypair();
    env.send(&[transfer], &[&payer, &donor]).unwrap();

    let org = env.account::<Organization>(&f.organization);
    assert_eq!(org.total_funded, SALARY + 1_234_567);
    assert_eq!(env.token_balance(&f.vault), SALARY + 1_234_567 + 50 * USDC);
    assert!(
        env.token_balance(&f.vault) >= org.total_funded - org.total_withdrawn - org.total_refunded
    );

    // Funding still works with the donation present.
    env.fund_tranche(&f, SALARY, START_TIME + MONTH, START_TIME + 2 * MONTH)
        .unwrap();
}
