mod common;

use common::*;
use payday::events::WithdrawalCompleted;
use solana_keypair::Keypair;
use solana_signer::Signer;

const SALARY: u64 = 3_000 * USDC;
const END: i64 = START_TIME + MONTH;
const HALF: i64 = START_TIME + MONTH / 2;

fn funded(env: &mut Env) -> Funded {
    let f = env.payroll(10_000 * USDC);
    env.fund_tranche(&f, SALARY, START_TIME, END).expect("fund");
    f
}

fn tranche(env: &Env, f: &Funded) -> Tranche {
    env.account::<Tranche>(&tranche_pda(&f.stream, 0))
}

#[test]
fn withdraws_part_of_what_has_been_earned() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(HALF);

    let meta = env.withdraw(&f, 0, 500 * USDC).expect("withdraw");
    let destination = env.employee_account(&f);
    assert_eq!(env.token_balance(&destination), 500 * USDC);
    assert_eq!(env.token_balance(&f.vault), SALARY - 500 * USDC);
    assert_eq!(tranche(&env, &f).withdrawn, 500 * USDC);
    assert_eq!(
        env.account::<Organization>(&f.organization).total_withdrawn,
        500 * USDC
    );

    assert!(
        meta.compute_units_consumed < 60_000,
        "{}",
        meta.compute_units_consumed
    );
    let e = &events::<WithdrawalCompleted>(&meta)[0];
    assert_eq!((e.organization, e.stream), (f.organization, f.stream));
    assert_eq!(e.tranche, tranche_pda(&f.stream, 0));
    assert_eq!(
        (e.employee, e.destination),
        (f.employee.pubkey(), destination)
    );
    assert_eq!((e.amount, e.tranche_withdrawn), (500 * USDC, 500 * USDC));
    assert_eq!(
        (e.organization_total_withdrawn, e.timestamp),
        (500 * USDC, HALF)
    );
}

#[test]
fn cannot_withdraw_one_base_unit_more_than_claimable() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(HALF);
    let claimable = 1_500 * USDC;

    assert_payday_error(
        env.withdraw(&f, 0, claimable + 1),
        PaydayError::InsufficientVestedBalance,
    );
    env.withdraw(&f, 0, claimable).expect("exactly claimable");
    assert_payday_error(
        env.withdraw(&f, 0, 1),
        PaydayError::InsufficientVestedBalance,
    );
    assert_payday_error(env.withdraw(&f, 0, 0), PaydayError::InvalidAmount);
}

#[test]
fn nothing_is_claimable_before_the_start_and_everything_after_the_end() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    assert_payday_error(
        env.withdraw(&f, 0, 1),
        PaydayError::InsufficientVestedBalance,
    );

    env.set_time(END + 1);
    env.withdraw(&f, 0, 1_000 * USDC).unwrap();
    env.withdraw(&f, 0, 2_000 * USDC).unwrap();
    assert_payday_error(
        env.withdraw(&f, 0, 1),
        PaydayError::InsufficientVestedBalance,
    );
    assert_eq!(env.token_balance(&f.vault), 0);
    let org = env.account::<Organization>(&f.organization);
    assert_eq!(org.total_withdrawn, org.total_funded);
}

#[test]
fn repeated_withdrawals_never_exceed_vesting() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    let mut total = 0;
    for day in 1..=31 {
        let now = START_TIME + day * 86_400;
        env.set_time(now);
        let vested = payday::utils::vesting::vested_amount(SALARY, START_TIME, END, now).unwrap();
        let claimable = vested - total;
        if claimable > 0 {
            env.withdraw(&f, 0, claimable).unwrap();
            total += claimable;
        }
        assert_eq!(tranche(&env, &f).withdrawn, vested);
    }
    assert_eq!(total, SALARY);
}

#[test]
fn only_the_employee_can_withdraw() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(END);

    // The employer, or any stranger, signing as "employee" with their own destination.
    for signer in [f.employer.insecure_clone(), env.funded_keypair()] {
        let destination = env.mint_to(env.usdc_mint, &signer.pubkey(), 0);
        let accounts = withdraw_accounts(
            &signer.pubkey(),
            f.organization,
            f.stream,
            tranche_pda(&f.stream, 0),
            destination,
            env.usdc_mint,
        );
        let result = env.send(
            &[ix(accounts, payday::instruction::Withdraw { amount: 1 })],
            &[&signer],
        );
        assert_payday_error(result, PaydayError::InvalidEmployee);
    }

    // A fee payer submitting with the employee's key but without the employee's signature.
    let sponsor = env.funded_keypair();
    let destination = env.employee_account(&f);
    let mut instruction = ix(
        withdraw_accounts(
            &f.employee.pubkey(),
            f.organization,
            f.stream,
            tranche_pda(&f.stream, 0),
            destination,
            env.usdc_mint,
        ),
        payday::instruction::Withdraw { amount: 1 },
    );
    instruction.accounts[0].is_signer = false;
    assert_fails_with_log(env.send(&[instruction], &[&sponsor]), "AccountNotSigner");
    assert_eq!(tranche(&env, &f).withdrawn, 0);
}

#[test]
fn a_sponsor_can_pay_the_fee_while_the_employee_signs() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(END);
    let sponsor = env.funded_keypair();
    let destination = env.employee_account(&f);
    let accounts = withdraw_accounts(
        &f.employee.pubkey(),
        f.organization,
        f.stream,
        tranche_pda(&f.stream, 0),
        destination,
        env.usdc_mint,
    );
    // The employee holds no SOL at all.
    assert_eq!(env.svm.get_balance(&f.employee.pubkey()).unwrap_or(0), 0);
    env.send(
        &[ix(
            accounts,
            payday::instruction::Withdraw { amount: SALARY },
        )],
        &[&sponsor, &f.employee],
    )
    .expect("sponsored withdrawal");
    assert_eq!(env.token_balance(&destination), SALARY);
}

#[test]
fn the_destination_must_be_the_employees_usdc_account() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(END);
    let someone = Keypair::new();
    let theirs = env.mint_to(env.usdc_mint, &someone.pubkey(), 0);
    let fake = env.create_mint(USDC_DECIMALS);
    let employee_fake = env.mint_to(fake, &f.employee.pubkey(), 0);
    env.svm.airdrop(&f.employee.pubkey(), SOL).unwrap();

    for (destination, expected) in [
        (theirs, PaydayError::InvalidDestination),
        (employee_fake, PaydayError::InvalidDestination),
        (f.vault, PaydayError::InvalidDestination),
    ] {
        let accounts = withdraw_accounts(
            &f.employee.pubkey(),
            f.organization,
            f.stream,
            tranche_pda(&f.stream, 0),
            destination,
            env.usdc_mint,
        );
        let employee = f.employee.insecure_clone();
        let result = env.send(
            &[ix(accounts, payday::instruction::Withdraw { amount: 1 })],
            &[&employee],
        );
        assert_payday_error(result, expected);
    }
    assert_eq!(env.token_balance(&f.vault), SALARY);
}

#[test]
fn rejects_substituted_tranches_streams_and_vaults() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    let employer = f.employer.insecure_clone();
    // A second stream for the same employee, with its own tranche.
    let other_stream = env.create_stream(&employer, f.organization, f.employee.pubkey());
    let g = Funded {
        employer: employer.insecure_clone(),
        organization: f.organization,
        stream: other_stream,
        employee: f.employee.insecure_clone(),
        source: f.source,
        vault: f.vault,
    };
    env.fund_tranche(&g, USDC, START_TIME, END).unwrap();
    // Another organisation's vault.
    let (_, other_org) = env.create_organization(2);
    env.set_time(END);
    let destination = env.employee_account(&f);
    env.svm.airdrop(&f.employee.pubkey(), SOL).unwrap();

    let base = || {
        withdraw_accounts(
            &f.employee.pubkey(),
            f.organization,
            f.stream,
            tranche_pda(&f.stream, 0),
            destination,
            env.usdc_mint,
        )
    };
    let mut wrong_tranche = base();
    wrong_tranche.tranche = tranche_pda(&other_stream, 0);
    let mut wrong_vault = base();
    wrong_vault.vault = vault_address(&other_org, &env.usdc_mint);
    let mut wrong_authority = base();
    wrong_authority.vault_authority = vault_authority_pda(&other_org);

    let employee = f.employee.insecure_clone();
    let cases: [(payday::accounts::Withdraw, &str); 3] = [
        (wrong_tranche, "ConstraintSeeds"),
        (wrong_vault, "InvalidTokenAccount"),
        (wrong_authority, "ConstraintSeeds"),
    ];
    for (accounts, needle) in cases {
        let result = env.send(
            &[ix(accounts, payday::instruction::Withdraw { amount: 1 })],
            &[&employee],
        );
        assert_fails_with_log(result, needle);
    }
    assert_eq!(tranche(&env, &f).withdrawn, 0);
}

#[test]
fn not_blocked_by_pause_or_deactivation() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(HALF);
    let deployer = env.deployer.insecure_clone();
    env.send(&[set_pause_ix(&deployer.pubkey(), true)], &[&deployer])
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
    env.withdraw(&f, 0, 1_500 * USDC)
        .expect("withdraw while paused and inactive");
}

#[test]
fn after_cancellation_only_what_was_earned_is_claimable() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    // `cancel_stream` and `cancel_tranche` arrive in Phase 5; set the fields to prove the rule.
    let mut stream = env.account::<Stream>(&f.stream);
    stream.cancelled_at = Some(HALF);
    env.write_account(&f.stream, &stream);
    env.set_time(END + 86_400);

    assert_payday_error(
        env.withdraw(&f, 0, 1_500 * USDC + 1),
        PaydayError::InsufficientVestedBalance,
    );
    env.withdraw(&f, 0, 1_500 * USDC)
        .expect("earned pay survives cancellation");
}

#[test]
fn several_withdrawals_in_one_transaction_are_atomic() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    let feb = END;
    env.fund_tranche(&f, SALARY, feb, feb + MONTH).unwrap();
    env.set_time(feb + MONTH);
    let destination = env.employee_account(&f);
    env.svm.airdrop(&f.employee.pubkey(), SOL).unwrap();
    let mint = env.usdc_mint;
    let withdraw = |index: u64, amount: u64| {
        ix(
            withdraw_accounts(
                &f.employee.pubkey(),
                f.organization,
                f.stream,
                tranche_pda(&f.stream, index),
                destination,
                mint,
            ),
            payday::instruction::Withdraw { amount },
        )
    };
    let employee = f.employee.insecure_clone();
    // The second instruction over-withdraws, so neither happens.
    let result = env.send(
        &[withdraw(0, SALARY), withdraw(1, SALARY + 1)],
        &[&employee],
    );
    assert_payday_error(result, PaydayError::InsufficientVestedBalance);
    assert_eq!(env.token_balance(&destination), 0);
    env.send(&[withdraw(0, SALARY), withdraw(1, SALARY)], &[&employee])
        .expect("both tranches in one transaction");
    assert_eq!(env.token_balance(&destination), 2 * SALARY);
}

#[test]
fn total_withdrawn_overflow_is_rejected_atomically() {
    let mut env = Env::initialized();
    let f = funded(&mut env);
    env.set_time(END);
    let mut org = env.account::<Organization>(&f.organization);
    org.total_withdrawn = u64::MAX;
    env.write_account(&f.organization, &org);
    assert_payday_error(env.withdraw(&f, 0, 1), PaydayError::ArithmeticOverflow);
    assert_eq!(env.token_balance(&f.vault), SALARY);
}
