//! Linear vesting, brief §8.2, with cancellation per ADR-0005. See `docs/program/accounting-model.md`.
use anchor_lang::prelude::*;

use crate::errors::PaydayError;

/// `V(t)`: `0` up to and including `start`, `amount` from `end` on, `floor(amount * elapsed / duration)`
/// in between.
pub fn vested_amount(amount: u64, start: i64, end: i64, now: i64) -> Result<u64> {
    require!(start < end, PaydayError::InvalidDuration);
    if now <= start {
        return Ok(0);
    }
    if now >= end {
        return Ok(amount);
    }
    // Both differences are positive and below 2^64, so the product is below 2^128.
    let elapsed = (i128::from(now) - i128::from(start)).unsigned_abs();
    let duration = (i128::from(end) - i128::from(start)).unsigned_abs();
    let vested = u128::from(amount)
        .checked_mul(elapsed)
        .ok_or(PaydayError::ArithmeticOverflow)?
        / duration;
    u64::try_from(vested).map_err(|_| error!(PaydayError::ArithmeticOverflow))
}

/// `min(end, tranche_cancelled_at, stream_cancelled_at)` over the timestamps that exist.
pub fn effective_end(
    end: i64,
    tranche_cancelled_at: Option<i64>,
    stream_cancelled_at: Option<i64>,
) -> i64 {
    [tranche_cancelled_at, stream_cancelled_at]
        .into_iter()
        .flatten()
        .fold(end, i64::min)
}

/// Vesting at `now` with accrual stopped at the effective end. The original `(start, end)` keeps
/// setting the rate, so cancelling never changes what was earned before it.
pub fn vested_with_cancellation(
    amount: u64,
    start: i64,
    end: i64,
    tranche_cancelled_at: Option<i64>,
    stream_cancelled_at: Option<i64>,
    now: i64,
) -> Result<u64> {
    let until = now.min(effective_end(
        end,
        tranche_cancelled_at,
        stream_cancelled_at,
    ));
    vested_amount(amount, start, end, until)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    const S: i64 = 1_767_225_600;
    const MONTH: i64 = 30 * 86_400;

    #[test]
    fn exact_values_around_the_boundaries() {
        let a = 3_000_000_000;
        let e = S + MONTH;
        let cases = [
            (S - 1, 0),
            (S, 0),
            (S + 1, 1_157),
            (S + MONTH / 2, 1_500_000_000),
            (e - 1, 2_999_998_842),
            (e, a),
            (e + 1, a),
        ];
        for (now, expected) in cases {
            assert_eq!(vested_amount(a, S, e, now).unwrap(), expected, "t = {now}");
        }
    }

    #[test]
    fn rounds_down_until_the_end() {
        assert_eq!(vested_amount(2, 0, 3, 1).unwrap(), 0);
        assert_eq!(vested_amount(2, 0, 3, 2).unwrap(), 1);
        assert_eq!(vested_amount(2, 0, 3, 3).unwrap(), 2);
    }

    #[test]
    fn handles_the_widest_inputs_without_overflow() {
        assert_eq!(vested_amount(u64::MAX, 1, 3, 2).unwrap(), u64::MAX / 2);
        assert_eq!(
            vested_amount(u64::MAX, i64::MIN, i64::MAX, i64::MAX - 1).unwrap(),
            u64::MAX - 1
        );
        assert_eq!(
            vested_amount(u64::MAX, i64::MIN, i64::MAX, 0).unwrap(),
            1 << 63
        );
    }

    #[test]
    fn rejects_an_empty_or_inverted_schedule() {
        assert!(vested_amount(1, S, S, S).is_err());
        assert!(vested_amount(1, S + 1, S, S).is_err());
    }

    #[test]
    fn effective_end_takes_the_earliest_existing_time() {
        assert_eq!(effective_end(100, None, None), 100);
        assert_eq!(effective_end(100, Some(40), None), 40);
        assert_eq!(effective_end(100, None, Some(30)), 30);
        assert_eq!(effective_end(100, Some(40), Some(30)), 30);
        assert_eq!(effective_end(100, Some(150), Some(120)), 100);
    }

    #[test]
    fn cancellation_freezes_accrual_at_the_cancel_instant() {
        let a = 3_000_000_000;
        let e = S + MONTH;
        let cancel = S + MONTH / 2;
        let later = e + 1;
        let frozen = vested_with_cancellation(a, S, e, Some(cancel), None, later).unwrap();
        assert_eq!(frozen, 1_500_000_000);
        // A stream cancellation before the tranche's own cancellation wins.
        let earlier = vested_with_cancellation(a, S, e, Some(cancel), Some(S), later).unwrap();
        assert_eq!(earlier, 0);
    }

    /// The vectors the SDK is also checked against, generated independently by
    /// `tests/vectors/generate_vesting.py`.
    #[test]
    fn matches_the_shared_vectors() {
        let vectors: Vec<serde_json::Map<String, serde_json::Value>> =
            serde_json::from_str(include_str!("../../tests/vectors/vesting.json")).unwrap();
        assert!(!vectors.is_empty());
        let int = |row: &serde_json::Map<_, _>, key: &str| -> Option<i128> {
            row.get(key).map(|v| v.as_str().unwrap().parse().unwrap())
        };
        for row in &vectors {
            let name = row["name"].as_str().unwrap();
            let result = vested_with_cancellation(
                u64::try_from(int(row, "amount").unwrap()).unwrap(),
                i64::try_from(int(row, "start").unwrap()).unwrap(),
                i64::try_from(int(row, "end").unwrap()).unwrap(),
                int(row, "trancheCancelledAt").map(|t| i64::try_from(t).unwrap()),
                int(row, "streamCancelledAt").map(|t| i64::try_from(t).unwrap()),
                i64::try_from(int(row, "now").unwrap()).unwrap(),
            );
            match int(row, "vested") {
                Some(expected) => assert_eq!(i128::from(result.unwrap()), expected, "{name}"),
                None => assert_eq!(
                    result.unwrap_err(),
                    PaydayError::InvalidDuration.into(),
                    "{name}"
                ),
            }
        }
    }

    fn schedule() -> impl Strategy<Value = (u64, i64, i64)> {
        (any::<u64>(), any::<i64>(), 1..=u64::MAX).prop_map(|(a, s, d)| {
            let e = s.saturating_add_unsigned(d);
            if e > s {
                (a, s, e)
            } else {
                (a, s - 1, s)
            }
        })
    }

    proptest! {
        #[test]
        fn never_exceeds_the_amount((a, s, e) in schedule(), now in any::<i64>()) {
            let v = vested_amount(a, s, e, now).unwrap();
            prop_assert!(v <= a);
        }

        #[test]
        fn is_monotonic_in_time((a, s, e) in schedule(), t1 in any::<i64>(), t2 in any::<i64>()) {
            let (lo, hi) = (t1.min(t2), t1.max(t2));
            prop_assert!(vested_amount(a, s, e, lo).unwrap() <= vested_amount(a, s, e, hi).unwrap());
        }

        #[test]
        fn matches_floor_division_exactly((a, s, e) in schedule(), now in any::<i64>()) {
            let v = u128::from(vested_amount(a, s, e, now).unwrap());
            let t = i128::from(now.clamp(s, e));
            let expected = u128::from(a) * (t - i128::from(s)) as u128 / (i128::from(e) - i128::from(s)) as u128;
            prop_assert_eq!(v, expected);
        }

        #[test]
        fn cancellation_keeps_what_was_earned(
            (a, s, e) in schedule(),
            cancel in any::<i64>(),
            now in any::<i64>(),
        ) {
            let with = vested_with_cancellation(a, s, e, Some(cancel), None, now).unwrap();
            // Before the cancel instant nothing differs from the uncancelled schedule.
            if now <= cancel {
                prop_assert_eq!(with, vested_amount(a, s, e, now).unwrap());
            }
            // After it, the value is frozen at what was earned at the cancel instant.
            prop_assert_eq!(
                with,
                vested_amount(a, s, e, now.min(cancel)).unwrap()
            );
            prop_assert!(with <= vested_amount(a, s, e, now).unwrap());
        }
    }
}
