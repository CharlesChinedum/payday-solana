use anchor_lang::prelude::*;

#[error_code]
pub enum PaydayError {
    #[msg("Signer is not authorised for this action")]
    Unauthorized,
    #[msg("Platform is already initialised")]
    PlatformAlreadyInitialized,
    #[msg("Platform is paused")]
    PlatformPaused,
    #[msg("Organisation is inactive")]
    OrganizationInactive,
    #[msg("Organisation account does not match")]
    InvalidOrganization,
    #[msg("Employee does not match this stream or tranche")]
    InvalidEmployee,
    #[msg("Stream account does not match")]
    InvalidStream,
    #[msg("Tranche account does not match")]
    InvalidTranche,
    #[msg("Stream is cancelled")]
    StreamCancelled,
    #[msg("Amount must be greater than zero and within limits")]
    InvalidAmount,
    #[msg("Tranche duration is invalid")]
    InvalidDuration,
    #[msg("Timestamp is invalid or outside the allowed window")]
    InvalidTimestamp,
    #[msg("Amount exceeds the vested, unwithdrawn balance")]
    InsufficientVestedBalance,
    #[msg("Vault does not hold enough to back outstanding liabilities")]
    InsufficientVaultBacking,
    #[msg("Source account has insufficient funds")]
    InsufficientFunds,
    #[msg("Token mint is not the approved settlement mint")]
    InvalidMint,
    #[msg("Token program is not the approved token program")]
    InvalidTokenProgram,
    #[msg("Token account is invalid")]
    InvalidTokenAccount,
    #[msg("Tranche is already cancelled")]
    TrancheAlreadyCancelled,
    #[msg("Tranche has nothing left to refund")]
    TrancheAlreadyRefunded,
    #[msg("Accounting invariant violated")]
    AccountingInvariantViolation,
    #[msg("Arithmetic overflow")]
    ArithmeticOverflow,
    #[msg("Account address does not match its expected PDA")]
    InvalidPda,
    #[msg("Destination token account is invalid")]
    InvalidDestination,
    #[msg("Tranche starts before the previous tranche in this stream ends")]
    TrancheOverlap,
}
