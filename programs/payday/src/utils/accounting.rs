//! Balances derived from a tranche and from an organisation, brief §8.1. Every subtraction is
//! checked: an underflow means the books are wrong, so it fails the instruction instead of clamping.
use anchor_lang::prelude::*;

use crate::errors::PaydayError;
use crate::state::{Organization, Tranche};
use crate::utils::vesting::vested_with_cancellation;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TrancheBalances {
    /// `V_eff(t)`.
    pub vested: u64,
    /// `C(t) = V − W`, what the employee may withdraw now.
    pub claimable: u64,
    /// `U(t) = A − V − R`. Refundable only once the tranche or its stream is cancelled.
    pub unearned: u64,
    /// `O = A − W − R`, what is still held in the vault for this tranche.
    pub outstanding: u64,
}

impl TrancheBalances {
    pub fn new(amount: u64, withdrawn: u64, refunded: u64, vested: u64) -> Result<Self> {
        let balances = Self {
            vested,
            claimable: sub(vested, withdrawn)?,
            unearned: sub(sub(amount, vested)?, refunded)?,
            outstanding: outstanding(amount, withdrawn, refunded)?,
        };
        // O = C + U. Implied by the definitions; asserted so a future edit cannot break it quietly.
        require!(
            balances.claimable.checked_add(balances.unearned) == Some(balances.outstanding),
            PaydayError::AccountingInvariantViolation
        );
        Ok(balances)
    }

    pub fn of(tranche: &Tranche, stream_cancelled_at: Option<i64>, now: i64) -> Result<Self> {
        let vested = vested_with_cancellation(
            tranche.amount,
            tranche.start_time,
            tranche.end_time,
            tranche.cancelled_at,
            stream_cancelled_at,
            now,
        )?;
        Self::new(tranche.amount, tranche.withdrawn, tranche.refunded, vested)
    }
}

/// `funded − withdrawn − refunded`, for a tranche or for an organisation's totals.
pub fn outstanding(funded: u64, withdrawn: u64, refunded: u64) -> Result<u64> {
    sub(sub(funded, withdrawn)?, refunded)
}

pub fn organization_outstanding(organization: &Organization) -> Result<u64> {
    outstanding(
        organization.total_funded,
        organization.total_withdrawn,
        organization.total_refunded,
    )
}

/// `vault.amount ≥ organisation outstanding`. Checked after every token movement.
pub fn require_vault_backing(vault_amount: u64, organization: &Organization) -> Result<()> {
    require!(
        vault_amount >= organization_outstanding(organization)?,
        PaydayError::InsufficientVaultBacking
    );
    Ok(())
}

/// Adds to a running total (`total_funded`, `withdrawn`, ...).
pub fn add(total: u64, amount: u64) -> Result<u64> {
    total
        .checked_add(amount)
        .ok_or_else(|| error!(PaydayError::ArithmeticOverflow))
}

fn sub(a: u64, b: u64) -> Result<u64> {
    a.checked_sub(b)
        .ok_or_else(|| error!(PaydayError::AccountingInvariantViolation))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::utils::vesting::vested_amount;
    use proptest::prelude::*;

    const USDC: u64 = 1_000_000;

    #[test]
    fn brief_example_8_4() {
        // A = 3,000, half vested at cancellation, 500 already withdrawn.
        let at_cancel = TrancheBalances::new(3_000 * USDC, 500 * USDC, 0, 1_500 * USDC).unwrap();
        assert_eq!(at_cancel.claimable, 1_000 * USDC);
        assert_eq!(at_cancel.unearned, 1_500 * USDC);
        assert_eq!(at_cancel.outstanding, 2_500 * USDC);

        let after_refund =
            TrancheBalances::new(3_000 * USDC, 500 * USDC, 1_500 * USDC, 1_500 * USDC).unwrap();
        assert_eq!(after_refund.claimable, 1_000 * USDC);
        assert_eq!(after_refund.unearned, 0);
        assert_eq!(after_refund.outstanding, 1_000 * USDC);
    }

    #[test]
    fn impossible_books_fail_instead_of_clamping() {
        // Withdrawn more than vested.
        assert!(TrancheBalances::new(10, 6, 0, 5).is_err());
        // Refunded more than was unearned.
        assert!(TrancheBalances::new(10, 0, 6, 5).is_err());
        // Vested more than funded.
        assert!(TrancheBalances::new(10, 0, 0, 11).is_err());
        assert!(outstanding(10, 6, 5).is_err());
    }

    #[test]
    fn totals_reject_overflow() {
        assert_eq!(add(u64::MAX - 1, 1).unwrap(), u64::MAX);
        assert!(add(u64::MAX, 1).is_err());
    }

    #[test]
    fn vault_backing_is_checked_against_outstanding_not_funded() {
        let mut org = organization();
        org.total_funded = 100;
        org.total_withdrawn = 30;
        org.total_refunded = 20;
        assert!(require_vault_backing(50, &org).is_ok());
        assert!(require_vault_backing(51, &org).is_ok());
        assert!(require_vault_backing(49, &org).is_err());
    }

    fn organization() -> Organization {
        Organization {
            creator: Pubkey::default(),
            authority: Pubkey::default(),
            organization_id: 0,
            vault: Pubkey::default(),
            total_funded: 0,
            total_withdrawn: 0,
            total_refunded: 0,
            next_stream_id: 0,
            active: true,
            created_at: 0,
            bump: 0,
            vault_authority_bump: 0,
        }
    }

    #[derive(Clone, Debug)]
    enum Op {
        Withdraw { at: i64, share: u8 },
        Cancel { at: i64 },
        Refund { at: i64 },
    }

    fn op(start: i64, end: i64) -> impl Strategy<Value = Op> {
        let t = (start - 10)..(end + 10);
        prop_oneof![
            (t.clone(), any::<u8>()).prop_map(|(at, share)| Op::Withdraw { at, share }),
            t.clone().prop_map(|at| Op::Cancel { at }),
            t.prop_map(|at| Op::Refund { at }),
        ]
    }

    fn scenario() -> impl Strategy<Value = (u64, i64, i64, Vec<Op>)> {
        (1..=u64::MAX / 2, 1..1_000i64, 1..1_000i64).prop_flat_map(|(a, s, d)| {
            let e = s + d;
            (
                Just(a),
                Just(s),
                Just(e),
                prop::collection::vec(op(s, e), 0..24),
            )
        })
    }

    proptest! {
        #[test]
        fn outstanding_equals_claimable_plus_unearned(
            a in any::<u64>(),
            v_share in any::<u64>(),
            w_share in any::<u64>(),
            r_share in any::<u64>(),
        ) {
            // Any reachable state: V ≤ A, W ≤ V, R ≤ A − V.
            let v = mul_div(a, v_share);
            let w = mul_div(v, w_share);
            let r = mul_div(a - v, r_share);
            let b = TrancheBalances::new(a, w, r, v).unwrap();
            prop_assert_eq!(u128::from(b.outstanding), u128::from(b.claimable) + u128::from(b.unearned));
            prop_assert_eq!(b.claimable, v - w);
            prop_assert_eq!(b.unearned, a - v - r);
        }

        /// A model of one tranche and its vault driven through random withdrawals, cancellations and
        /// refunds in time order, following the rules the instructions will apply in Phases 4–5.
        #[test]
        fn random_lifecycles_keep_every_invariant((a, s, e, mut ops) in scenario()) {
            ops.sort_by_key(|op| match op {
                Op::Withdraw { at, .. } | Op::Cancel { at } | Op::Refund { at } => *at,
            });
            let mut tranche = tranche(a, s, e);
            let mut org = organization();
            org.total_funded = a;
            let mut vault = a;
            let mut earned_at_cancel = None;

            for op in ops {
                match op {
                    Op::Withdraw { at, share } => {
                        let b = TrancheBalances::of(&tranche, None, at).unwrap();
                        let x = mul_div(b.claimable, u64::from(share) << 56);
                        if x == 0 { continue; }
                        tranche.withdrawn = add(tranche.withdrawn, x).unwrap();
                        org.total_withdrawn = add(org.total_withdrawn, x).unwrap();
                        vault -= x;
                    }
                    Op::Cancel { at } => {
                        if tranche.cancelled_at.is_none() {
                            tranche.cancelled_at = Some(at);
                            earned_at_cancel = Some(vested_amount(a, s, e, at).unwrap());
                        }
                    }
                    Op::Refund { at } => {
                        if tranche.cancelled_at.is_none() { continue; }
                        let b = TrancheBalances::of(&tranche, None, at).unwrap();
                        tranche.refunded = add(tranche.refunded, b.unearned).unwrap();
                        org.total_refunded = add(org.total_refunded, b.unearned).unwrap();
                        vault -= b.unearned;
                        // A second refund finds nothing left.
                        prop_assert_eq!(TrancheBalances::of(&tranche, None, at).unwrap().unearned, 0);
                    }
                }

                let at_end = TrancheBalances::of(&tranche, None, i64::MAX).unwrap();
                prop_assert!(tranche.withdrawn <= at_end.vested);
                prop_assert!(tranche.withdrawn + tranche.refunded <= a);
                require_vault_backing(vault, &org).unwrap();
                prop_assert_eq!(vault, organization_outstanding(&org).unwrap());
                if let Some(earned) = earned_at_cancel {
                    // Cancellation froze exactly what had been earned, and it stays claimable.
                    prop_assert_eq!(at_end.vested, earned);
                    prop_assert_eq!(at_end.claimable, earned - tranche.withdrawn);
                }
            }
        }
    }

    /// `x * share / 2^64`: a fraction of `x` in `[0, x]`.
    fn mul_div(x: u64, share: u64) -> u64 {
        ((u128::from(x) * u128::from(share)) >> 64) as u64
    }

    fn tranche(amount: u64, start_time: i64, end_time: i64) -> Tranche {
        Tranche {
            organization: Pubkey::default(),
            stream: Pubkey::default(),
            employee: Pubkey::default(),
            tranche_index: 0,
            amount,
            withdrawn: 0,
            refunded: 0,
            start_time,
            end_time,
            cancelled_at: None,
            created_at: 0,
            bump: 0,
        }
    }
}
