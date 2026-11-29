//! LiteSVM harness: deploys Payday as an upgradeable program, creates a 6-decimal mint, warps
//! the clock and decodes `emit_cpi!` events from inner instructions.
#![allow(dead_code)]
// LiteSVM's FailedTransactionMetadata is large by design; boxing it in tests buys nothing.
#![allow(clippy::result_large_err)]

use anchor_lang::solana_program::{instruction::Instruction, program_pack::Pack};
use anchor_lang::{event::EVENT_IX_TAG_LE, prelude::*};
use anchor_lang::{AnchorDeserialize, Discriminator, InstructionData, ToAccountMetas};
use anchor_spl::associated_token::{self, get_associated_token_address};
use anchor_spl::token::spl_token;
use litesvm::types::{FailedTransactionMetadata, TransactionMetadata};
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;

pub use payday::{constants::*, errors::PaydayError, state::*};

pub type TxResult = std::result::Result<TransactionMetadata, FailedTransactionMetadata>;

pub const START_TIME: i64 = 1_767_225_600; // 2026-01-01T00:00:00Z
pub const SOL: u64 = 1_000_000_000;
pub const USDC: u64 = 1_000_000;

const BPF_LOADER_UPGRADEABLE: Pubkey = pubkey!("BPFLoaderUpgradeab1e11111111111111111111111");

pub struct Env {
    pub svm: LiteSVM,
    /// Program upgrade authority; also the platform authority after `initialize_platform`.
    pub deployer: Keypair,
    pub usdc_mint: Pubkey,
    pub mint_authority: Keypair,
}

impl Env {
    /// Fresh VM with Payday deployed (upgrade authority = `deployer`) and a 6-decimal mint.
    pub fn new() -> Self {
        Self::with_mint_decimals(USDC_DECIMALS)
    }

    pub fn with_mint_decimals(decimals: u8) -> Self {
        let mut svm = LiteSVM::new();
        let deployer = Keypair::new();
        svm.airdrop(&deployer.pubkey(), 100 * SOL).unwrap();
        deploy_upgradeable(&mut svm, &deployer.pubkey());

        let mut env = Self {
            svm,
            deployer,
            usdc_mint: Pubkey::default(),
            mint_authority: Keypair::new(),
        };
        env.set_time(START_TIME);
        env.usdc_mint = env.create_mint(decimals);
        env
    }

    pub fn set_time(&mut self, unix_timestamp: i64) {
        let mut clock: Clock = self.svm.get_sysvar();
        clock.unix_timestamp = unix_timestamp;
        clock.slot += 1;
        self.svm.set_sysvar(&clock);
    }

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }

    pub fn funded_keypair(&mut self) -> Keypair {
        let keypair = Keypair::new();
        self.svm.airdrop(&keypair.pubkey(), 10 * SOL).unwrap();
        keypair
    }

    pub fn send(&mut self, instructions: &[Instruction], signers: &[&Keypair]) -> TxResult {
        let payer = signers[0].pubkey();
        let message = Message::new(instructions, Some(&payer));
        let tx = Transaction::new(signers, message, self.svm.latest_blockhash());
        let result = self.svm.send_transaction(tx);
        self.svm.expire_blockhash();
        result
    }

    pub fn create_mint(&mut self, decimals: u8) -> Pubkey {
        let mint = Keypair::new();
        let payer = self.funded_keypair();
        let rent = self
            .svm
            .minimum_balance_for_rent_exemption(spl_token::state::Mint::LEN);
        let ixs = [
            anchor_lang::solana_program::system_instruction::create_account(
                &payer.pubkey(),
                &mint.pubkey(),
                rent,
                spl_token::state::Mint::LEN as u64,
                &spl_token::ID,
            ),
            spl_token::instruction::initialize_mint2(
                &spl_token::ID,
                &mint.pubkey(),
                &self.mint_authority.pubkey(),
                None,
                decimals,
            )
            .unwrap(),
        ];
        self.send(&ixs, &[&payer, &mint]).expect("create mint");
        mint.pubkey()
    }

    /// Creates `owner`'s ATA for `mint` (if needed) and mints `amount` into it.
    pub fn mint_to(&mut self, mint: Pubkey, owner: &Pubkey, amount: u64) -> Pubkey {
        let payer = self.funded_keypair();
        let ata = get_associated_token_address(owner, &mint);
        let mint_authority = self.mint_authority.insecure_clone();
        let ixs = [
            associated_token::spl_associated_token_account::instruction::create_associated_token_account_idempotent(
                &payer.pubkey(),
                owner,
                &mint,
                &spl_token::ID,
            ),
            spl_token::instruction::mint_to(&spl_token::ID, &mint, &ata, &mint_authority.pubkey(), &[], amount)
                .unwrap(),
        ];
        self.send(&ixs, &[&payer, &mint_authority])
            .expect("mint_to");
        ata
    }

    pub fn token_balance(&self, token_account: &Pubkey) -> u64 {
        let account = self
            .svm
            .get_account(token_account)
            .expect("token account exists");
        spl_token::state::Account::unpack(&account.data)
            .unwrap()
            .amount
    }

    pub fn account<T: AccountDeserialize>(&self, address: &Pubkey) -> T {
        let account = self.svm.get_account(address).expect("account exists");
        T::try_deserialize(&mut account.data.as_slice()).expect("decodes")
    }

    pub fn exists(&self, address: &Pubkey) -> bool {
        self.svm
            .get_account(address)
            .is_some_and(|a| a.lamports > 0)
    }
}

/// Writes ProgramData then Program accounts, as the upgradeable loader lays them out, so the
/// program's upgrade authority is real and `initialize_platform` can check it.
fn deploy_upgradeable(svm: &mut LiteSVM, upgrade_authority: &Pubkey) {
    let elf_path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/payday.so");
    let elf = std::fs::read(elf_path)
        .expect("target/deploy/payday.so missing: run scripts/program.sh build");
    let (program_data, _) =
        Pubkey::find_program_address(&[payday::ID.as_ref()], &BPF_LOADER_UPGRADEABLE);

    // UpgradeableLoaderState::ProgramData { slot, upgrade_authority_address } (bincode), then the ELF.
    let mut data = Vec::with_capacity(45 + elf.len());
    data.extend_from_slice(&3u32.to_le_bytes());
    data.extend_from_slice(&0u64.to_le_bytes());
    data.push(1);
    data.extend_from_slice(upgrade_authority.as_ref());
    data.extend_from_slice(&elf);
    svm.set_account(
        program_data,
        litesvm_account(
            svm.minimum_balance_for_rent_exemption(data.len()),
            data,
            BPF_LOADER_UPGRADEABLE,
            false,
        ),
    )
    .unwrap();

    // UpgradeableLoaderState::Program { programdata_address }.
    let mut program = Vec::with_capacity(36);
    program.extend_from_slice(&2u32.to_le_bytes());
    program.extend_from_slice(program_data.as_ref());
    svm.set_account(
        payday::ID,
        litesvm_account(
            svm.minimum_balance_for_rent_exemption(36),
            program,
            BPF_LOADER_UPGRADEABLE,
            true,
        ),
    )
    .unwrap();
}

fn litesvm_account(
    lamports: u64,
    data: Vec<u8>,
    owner: Pubkey,
    executable: bool,
) -> solana_account::Account {
    solana_account::Account {
        lamports,
        data,
        owner,
        executable,
        rent_epoch: 0,
    }
}

pub fn program_data_address() -> Pubkey {
    Pubkey::find_program_address(&[payday::ID.as_ref()], &BPF_LOADER_UPGRADEABLE).0
}

pub fn ix(accounts: impl ToAccountMetas, data: impl InstructionData) -> Instruction {
    Instruction {
        program_id: payday::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    }
}

pub fn event_authority() -> Pubkey {
    Pubkey::find_program_address(&[b"__event_authority"], &payday::ID).0
}

pub fn platform_config_pda() -> Pubkey {
    Pubkey::find_program_address(&[PLATFORM_CONFIG_SEED], &payday::ID).0
}

/// Decodes every `emit_cpi!` event of type `E` from a successful transaction.
pub fn events<E: AnchorDeserialize + Discriminator>(meta: &TransactionMetadata) -> Vec<E> {
    meta.inner_instructions
        .iter()
        .flatten()
        .filter_map(|inner| {
            let data = &inner.instruction.data;
            let body = data
                .strip_prefix(EVENT_IX_TAG_LE)?
                .strip_prefix(E::DISCRIMINATOR)?;
            Some(E::deserialize(&mut &body[..]).expect("event decodes"))
        })
        .collect()
}

/// Asserts the transaction failed with Payday error `expected`.
#[track_caller]
pub fn assert_payday_error(result: TxResult, expected: PaydayError) {
    let code = u32::from(expected);
    let failure = result.expect_err("transaction should have failed");
    let message = format!("{:?}", failure.err);
    assert!(
        message.contains(&format!("Custom({code})")),
        "expected {expected:?} (Custom({code})), got {message}\nlogs:\n{}",
        failure.meta.logs.join("\n")
    );
}

/// Asserts the transaction failed with any error whose logs contain `needle`.
#[track_caller]
pub fn assert_fails_with_log(result: TxResult, needle: &str) {
    let failure = result.expect_err("transaction should have failed");
    assert!(
        failure.meta.logs.iter().any(|line| line.contains(needle)),
        "expected a log containing {needle:?}, got:\n{}",
        failure.meta.logs.join("\n")
    );
}

pub fn initialize_platform_ix(authority: &Pubkey, mint: Pubkey) -> Instruction {
    ix(
        payday::accounts::InitializePlatform {
            authority: *authority,
            platform_config: platform_config_pda(),
            program: payday::ID,
            program_data: program_data_address(),
            usdc_mint: mint,
            token_program: spl_token::ID,
            system_program: anchor_lang::system_program::ID,
        },
        payday::instruction::InitializePlatform {},
    )
}

pub fn set_pause_ix(authority: &Pubkey, paused: bool) -> Instruction {
    ix(
        payday::accounts::SetPause {
            authority: *authority,
            platform_config: platform_config_pda(),
            event_authority: event_authority(),
            program: payday::ID,
        },
        payday::instruction::SetPause { paused },
    )
}

impl Env {
    /// Deploys and initialises the platform with the default mint.
    pub fn initialized() -> Self {
        let mut env = Self::new();
        let deployer = env.deployer.insecure_clone();
        let ix = initialize_platform_ix(&deployer.pubkey(), env.usdc_mint);
        env.send(&[ix], &[&deployer]).expect("initialize_platform");
        env
    }
}

pub fn organization_pda(creator: &Pubkey, organization_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[
            ORGANIZATION_SEED,
            creator.as_ref(),
            &organization_id.to_le_bytes(),
        ],
        &payday::ID,
    )
    .0
}

pub fn vault_authority_pda(organization: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[VAULT_AUTHORITY_SEED, organization.as_ref()], &payday::ID).0
}

pub fn vault_address(organization: &Pubkey, mint: &Pubkey) -> Pubkey {
    get_associated_token_address(&vault_authority_pda(organization), mint)
}

/// `create_organization` with every account derived the canonical way; tests override fields
/// on the returned accounts struct to probe substitutions.
pub fn create_organization_accounts(
    authority: &Pubkey,
    organization_id: u64,
    mint: Pubkey,
) -> payday::accounts::CreateOrganization {
    let organization = organization_pda(authority, organization_id);
    payday::accounts::CreateOrganization {
        authority: *authority,
        platform_config: platform_config_pda(),
        organization,
        vault_authority: vault_authority_pda(&organization),
        vault: vault_address(&organization, &mint),
        usdc_mint: mint,
        token_program: spl_token::ID,
        associated_token_program: associated_token::ID,
        system_program: anchor_lang::system_program::ID,
        event_authority: event_authority(),
        program: payday::ID,
    }
}

pub fn create_organization_ix(
    authority: &Pubkey,
    organization_id: u64,
    mint: Pubkey,
) -> Instruction {
    ix(
        create_organization_accounts(authority, organization_id, mint),
        payday::instruction::CreateOrganization { organization_id },
    )
}

impl Env {
    /// Creates organisation `organization_id` for a new funded employer; returns (employer, org).
    pub fn create_organization(&mut self, organization_id: u64) -> (Keypair, Pubkey) {
        let employer = self.funded_keypair();
        let ix = create_organization_ix(&employer.pubkey(), organization_id, self.usdc_mint);
        self.send(&[ix], &[&employer]).expect("create_organization");
        let organization = organization_pda(&employer.pubkey(), organization_id);
        (employer, organization)
    }
}

pub fn update_organization_status_ix(
    authority: &Pubkey,
    organization: Pubkey,
    active: bool,
) -> Instruction {
    ix(
        payday::accounts::UpdateOrganizationStatus {
            authority: *authority,
            organization,
            event_authority: event_authority(),
            program: payday::ID,
        },
        payday::instruction::UpdateOrganizationStatus { active },
    )
}

pub fn transfer_organization_authority_ix(
    authority: &Pubkey,
    new_authority: &Pubkey,
    organization: Pubkey,
) -> Instruction {
    ix(
        payday::accounts::TransferOrganizationAuthority {
            authority: *authority,
            new_authority: *new_authority,
            organization,
            event_authority: event_authority(),
            program: payday::ID,
        },
        payday::instruction::TransferOrganizationAuthority {},
    )
}

pub fn stream_pda(organization: &Pubkey, stream_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[STREAM_SEED, organization.as_ref(), &stream_id.to_le_bytes()],
        &payday::ID,
    )
    .0
}

pub fn create_stream_ix(
    authority: &Pubkey,
    organization: Pubkey,
    stream: Pubkey,
    employee: Pubkey,
) -> Instruction {
    ix(
        payday::accounts::CreateStream {
            authority: *authority,
            platform_config: platform_config_pda(),
            organization,
            stream,
            system_program: anchor_lang::system_program::ID,
            event_authority: event_authority(),
            program: payday::ID,
        },
        payday::instruction::CreateStream { employee },
    )
}

impl Env {
    /// Creates the organisation's next stream for `employee` and returns its address.
    pub fn create_stream(
        &mut self,
        employer: &Keypair,
        organization: Pubkey,
        employee: Pubkey,
    ) -> Pubkey {
        let id = self.account::<Organization>(&organization).next_stream_id;
        let stream = stream_pda(&organization, id);
        let ix = create_stream_ix(&employer.pubkey(), organization, stream, employee);
        self.send(&[ix], &[employer]).expect("create_stream");
        stream
    }

    /// Overwrites a program account's data, keeping its owner and lamports. For states that are
    /// unreachable in a test's lifetime, such as a counter at `u64::MAX`.
    pub fn write_account<T: AccountSerialize>(&mut self, address: &Pubkey, value: &T) {
        let mut account = self.svm.get_account(address).expect("account exists");
        let mut data = Vec::with_capacity(account.data.len());
        value.try_serialize(&mut data).unwrap();
        data.resize(account.data.len(), 0);
        account.data = data;
        self.svm.set_account(*address, account).unwrap();
    }
}

pub const MONTH: i64 = 30 * 86_400;
pub const TOKEN_2022: Pubkey = pubkey!("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

pub fn tranche_pda(stream: &Pubkey, tranche_index: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[TRANCHE_SEED, stream.as_ref(), &tranche_index.to_le_bytes()],
        &payday::ID,
    )
    .0
}

/// Accounts for funding `stream`'s tranche at `tranche_index` from `source`, with the vault and
/// mint the organisation was created with. Tests mutate fields to substitute accounts.
pub fn fund_tranche_accounts(
    authority: &Pubkey,
    organization: Pubkey,
    stream: Pubkey,
    tranche_index: u64,
    source: Pubkey,
    mint: Pubkey,
) -> payday::accounts::FundTranche {
    payday::accounts::FundTranche {
        authority: *authority,
        platform_config: platform_config_pda(),
        organization,
        stream,
        tranche: tranche_pda(&stream, tranche_index),
        source,
        vault: vault_address(&organization, &mint),
        usdc_mint: mint,
        token_program: spl_token::ID,
        system_program: anchor_lang::system_program::ID,
        event_authority: event_authority(),
        program: payday::ID,
    }
}

pub fn fund_tranche_data(
    amount: u64,
    start_time: i64,
    end_time: i64,
) -> payday::instruction::FundTranche {
    payday::instruction::FundTranche {
        amount,
        start_time,
        end_time,
    }
}

/// An organisation with one stream, an employer holding `balance` USDC, and the addresses a
/// funding test needs.
pub struct Funded {
    pub employer: Keypair,
    pub organization: Pubkey,
    pub stream: Pubkey,
    pub employee: Keypair,
    pub source: Pubkey,
    pub vault: Pubkey,
}

impl Env {
    pub fn payroll(&mut self, balance: u64) -> Funded {
        let (employer, organization) = self.create_organization(1);
        let employee = Keypair::new();
        let stream = self.create_stream(&employer, organization, employee.pubkey());
        let source = self.mint_to(self.usdc_mint, &employer.pubkey(), balance);
        Funded {
            vault: vault_address(&organization, &self.usdc_mint),
            employer,
            organization,
            stream,
            employee,
            source,
        }
    }

    /// Funds the stream's next tranche and returns its address.
    pub fn fund_tranche(&mut self, f: &Funded, amount: u64, start: i64, end: i64) -> TxResult {
        let index = self.account::<Stream>(&f.stream).next_tranche_index;
        let accounts = fund_tranche_accounts(
            &f.employer.pubkey(),
            f.organization,
            f.stream,
            index,
            f.source,
            self.usdc_mint,
        );
        let employer = f.employer.insecure_clone();
        self.send(
            &[ix(accounts, fund_tranche_data(amount, start, end))],
            &[&employer],
        )
    }
}

pub fn withdraw_accounts(
    employee: &Pubkey,
    organization: Pubkey,
    stream: Pubkey,
    tranche: Pubkey,
    destination: Pubkey,
    mint: Pubkey,
) -> payday::accounts::Withdraw {
    payday::accounts::Withdraw {
        employee: *employee,
        platform_config: platform_config_pda(),
        organization,
        stream,
        tranche,
        vault_authority: vault_authority_pda(&organization),
        vault: vault_address(&organization, &mint),
        destination,
        usdc_mint: mint,
        token_program: spl_token::ID,
        event_authority: event_authority(),
        program: payday::ID,
    }
}

impl Env {
    /// The employee's USDC ATA, created empty if needed.
    pub fn employee_account(&mut self, f: &Funded) -> Pubkey {
        self.mint_to(self.usdc_mint, &f.employee.pubkey(), 0)
    }

    /// The employee withdraws `amount` from tranche `index` into their ATA, paying their own fee.
    pub fn withdraw(&mut self, f: &Funded, index: u64, amount: u64) -> TxResult {
        let destination = self.employee_account(f);
        let accounts = withdraw_accounts(
            &f.employee.pubkey(),
            f.organization,
            f.stream,
            tranche_pda(&f.stream, index),
            destination,
            self.usdc_mint,
        );
        let employee = f.employee.insecure_clone();
        self.svm.airdrop(&employee.pubkey(), SOL).unwrap();
        self.send(
            &[ix(accounts, payday::instruction::Withdraw { amount })],
            &[&employee],
        )
    }
}
