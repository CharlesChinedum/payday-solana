//! Rules a new tranche's `(amount, start, end)` must satisfy (ADR-0012). Used by `fund_tranche`.
use anchor_lang::prelude::*;

use crate::constants::{
    MAX_TRANCHE_BACKDATE_SECONDS, MAX_TRANCHE_DURATION_SECONDS, MAX_TRANCHE_START_DELAY_SECONDS,
    MIN_TRANCHE_DURATION_SECONDS,
};
use crate::errors::PaydayError;
use crate::state::Stream;

pub fn validate_tranche_schedule(
    stream: &Stream,
    amount: u64,
    start: i64,
    end: i64,
    now: i64,
) -> Result<()> {
    require!(stream.cancelled_at.is_none(), PaydayError::StreamCancelled);
    require!(amount > 0, PaydayError::InvalidAmount);
    require!(start > 0 && start < end, PaydayError::InvalidTimestamp);
    // `start > 0` and `end > start`, so this cannot overflow.
    let duration = end - start;
    require!(
        (MIN_TRANCHE_DURATION_SECONDS..=MAX_TRANCHE_DURATION_SECONDS).contains(&duration),
        PaydayError::InvalidDuration
    );
    let earliest = now.saturating_sub(MAX_TRANCHE_BACKDATE_SECONDS);
    let latest = now.saturating_add(MAX_TRANCHE_START_DELAY_SECONDS);
    require!(
        (earliest..=latest).contains(&start),
        PaydayError::InvalidTimestamp
    );
    require!(
        start >= stream.last_tranche_end_time,
        PaydayError::TrancheOverlap
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    const NOW: i64 = 1_767_225_600;
    const MONTH: i64 = 30 * 86_400;

    fn stream(last_tranche_end_time: i64) -> Stream {
        Stream {
            organization: Pubkey::default(),
            employee: Pubkey::default(),
            stream_id: 0,
            next_tranche_index: 0,
            last_tranche_end_time,
            created_at: NOW,
            cancelled_at: None,
            bump: 0,
        }
    }

    fn check(stream: &Stream, amount: u64, start: i64, end: i64) -> Result<()> {
        validate_tranche_schedule(stream, amount, start, end, NOW)
    }

    fn fails(result: Result<()>, expected: PaydayError) {
        assert_eq!(result.unwrap_err(), expected.into());
    }

    #[test]
    fn accepts_a_normal_monthly_tranche() {
        check(&stream(0), 3_000_000_000, NOW, NOW + MONTH).unwrap();
    }

    #[test]
    fn rejects_a_cancelled_stream() {
        let mut s = stream(0);
        s.cancelled_at = Some(NOW);
        fails(check(&s, 1, NOW, NOW + MONTH), PaydayError::StreamCancelled);
    }

    #[test]
    fn rejects_a_zero_amount() {
        fails(
            check(&stream(0), 0, NOW, NOW + MONTH),
            PaydayError::InvalidAmount,
        );
    }

    #[test]
    fn rejects_non_positive_or_inverted_times() {
        let s = stream(0);
        fails(check(&s, 1, 0, 60), PaydayError::InvalidTimestamp);
        fails(check(&s, 1, -60, 60), PaydayError::InvalidTimestamp);
        fails(check(&s, 1, NOW, NOW), PaydayError::InvalidTimestamp);
        fails(check(&s, 1, NOW, NOW - 1), PaydayError::InvalidTimestamp);
    }

    #[test]
    fn duration_bounds_are_inclusive() {
        let s = stream(0);
        let min = MIN_TRANCHE_DURATION_SECONDS;
        let max = MAX_TRANCHE_DURATION_SECONDS;
        fails(
            check(&s, 1, NOW, NOW + min - 1),
            PaydayError::InvalidDuration,
        );
        check(&s, 1, NOW, NOW + min).unwrap();
        check(&s, 1, NOW, NOW + max).unwrap();
        fails(
            check(&s, 1, NOW, NOW + max + 1),
            PaydayError::InvalidDuration,
        );
        fails(check(&s, 1, 1, i64::MAX), PaydayError::InvalidDuration);
    }

    #[test]
    fn start_window_bounds_are_inclusive() {
        let s = stream(0);
        let back = NOW - MAX_TRANCHE_BACKDATE_SECONDS;
        let ahead = NOW + MAX_TRANCHE_START_DELAY_SECONDS;
        fails(
            check(&s, 1, back - 1, back + MONTH),
            PaydayError::InvalidTimestamp,
        );
        check(&s, 1, back, back + MONTH).unwrap();
        check(&s, 1, ahead, ahead + MONTH).unwrap();
        fails(
            check(&s, 1, ahead + 1, ahead + MONTH),
            PaydayError::InvalidTimestamp,
        );
    }

    #[test]
    fn tranches_may_touch_but_not_overlap() {
        let s = stream(NOW + MONTH);
        fails(
            check(&s, 1, NOW + MONTH - 1, NOW + 2 * MONTH),
            PaydayError::TrancheOverlap,
        );
        check(&s, 1, NOW + MONTH, NOW + 2 * MONTH).unwrap();
        check(&s, 1, NOW + MONTH + 1, NOW + 2 * MONTH).unwrap();
    }

    #[test]
    fn extreme_clock_values_do_not_overflow() {
        let s = stream(0);
        assert!(validate_tranche_schedule(&s, 1, 1, 61, i64::MIN).is_err());
        assert!(validate_tranche_schedule(&s, 1, i64::MAX - 60, i64::MAX, i64::MAX).is_ok());
    }

    proptest! {
        /// Applying the rule `last_tranche_end_time = end` after each accepted tranche, accepted
        /// tranches never overlap one another.
        #[test]
        fn accepted_tranches_never_overlap(
            proposals in prop::collection::vec((-2 * MONTH..2 * MONTH, 0..2 * MONTH), 1..32),
        ) {
            let mut s = stream(0);
            let mut accepted: Vec<(i64, i64)> = Vec::new();
            for (offset, duration) in proposals {
                let start = NOW + offset;
                let end = start + duration;
                if check(&s, 1, start, end).is_ok() {
                    accepted.push((start, end));
                    s.last_tranche_end_time = end;
                    s.next_tranche_index += 1;
                }
            }
            for pair in accepted.windows(2) {
                prop_assert!(pair[0].1 <= pair[1].0);
            }
        }
    }
}
