# Accounting model

This is the financial core of Payday. The program implements it in [`programs/payday/src/utils/`](../../programs/payday/src/utils). The SDK (Phase 6) must reproduce it exactly and is checked against the same test vectors ([`programs/payday/tests/vectors/vesting.json`](../../programs/payday/tests/vectors/vesting.json)).

All amounts are `u64` USDC base units (1 USDC = 1,000,000). All times are `i64` Unix seconds read from the Solana `Clock` sysvar. There are no floating-point numbers anywhere (ADR-0003).

## 1. Per-tranche quantities

| Symbol | Field | Meaning |
|---|---|---|
| `A` (or `F`) | `tranche.amount` | Funded amount. Written once by `fund_tranche` and never changed |
| `S` | `tranche.start_time` | Vesting starts |
| `E` | `tranche.end_time` | Vesting completes |
| `W` | `tranche.withdrawn` | Withdrawn by the employee so far |
| `R` | `tranche.refunded` | Refunded to the employer so far |
| `t` | `Clock::unix_timestamp` | Now |

### Vesting

```text
V(A, S, E, t) = 0                              if t <= S
              = A                              if t >= E
              = floor(A * (t - S) / (E - S))   otherwise
```

The product is computed in `u128`. `A < 2^64` and `t − S < E − S < 2^64`, so it is below `2^128` and cannot overflow. The quotient is at most `A`, so converting back to `u64` cannot fail; the conversion is still checked. Floor division means rounding always favours the unearned side by less than one base unit. That fraction becomes vested later, and all of it is vested at `E`.

### Cancellation (ADR-0005)

```text
effective_end = min(E, tranche.cancelled_at, stream.cancelled_at)   (only the timestamps that exist)
V_eff(t)      = V(A, S, E, min(t, effective_end))
```

`(S, E)` keeps setting the rate. Cancelling stops the clock and never rescales the schedule, so earnings up to the cancellation instant are exactly what the uncancelled schedule would have paid. `cancelled_at` always comes from the clock, never from an argument, so a cancellation cannot be backdated. A tranche cancelled before `S` vests nothing.

### Derived balances

```text
O    = A − W − R          outstanding (still in the vault for this tranche)
C(t) = V_eff(t) − W       claimable by the employee
U(t) = A − V_eff(t) − R   unearned
O    = C(t) + U(t)        the fundamental invariant
```

`U(t)` exists from the moment of funding, but it is only **refundable** once the tranche or its stream is cancelled. From then on `V_eff` is frozen, so `U` can only fall, and only through refunds.

Each subtraction is checked. If one ever underflows, for example `W > V_eff`, the instruction fails with `AccountingInvariantViolation` instead of wrapping or clamping. It can only happen through a bug, and failing loudly keeps a bug from moving money.

## 2. Operations and their effect

| Instruction | Requires | Changes |
|---|---|---|
| `fund_tranche(A, S, E)` | Schedule rules in §4 | Tranche created with `W = R = 0`. `org.total_funded += A`. `stream.last_tranche_end_time = E`. `A` moves into the vault |
| `withdraw(x)` | Employee signs, `0 < x ≤ C(now)` | `W += x`. `org.total_withdrawn += x`. `x` moves vault → employee |
| `cancel_tranche` / `cancel_stream` | Authority signs, not already cancelled | `cancelled_at = now`. No funds move |
| `refund_cancelled_tranche` | Authority signs, cancelled, `U > 0` | Transfers all of `U`. `R += U`. `org.total_refunded += U` |

A refund always takes the whole of `U`. A second call finds `U = 0` and transfers nothing, so a refund cannot be paid twice (threat T-09). Whether that second call is a clean error or a no-op is settled in Phase 5; either way no tokens move. Withdrawals can be partial. There is no "withdraw everything" sentinel: the client computes `C` and passes it explicitly (brief §8.5).

## 3. Organisation and vault

```text
org_outstanding = total_funded − total_withdrawn − total_refunded
vault.amount   ≥ org_outstanding
```

`org_outstanding` is the sum of every tranche's `O`. Every instruction that moves tokens updates the matching total in the same instruction, reloads the vault and asserts the inequality (`InsufficientVaultBacking`). Tokens sent straight to the vault by anyone else make `vault.amount` larger, never smaller, so they cannot break solvency. They are not credited to any tranche either, so the program never treats the whole vault balance as available for a new obligation.

## 4. Tranche schedule rules (ADR-0012)

`fund_tranche` accepts `(A, S, E)` only if:

| Rule | Error |
|---|---|
| `A > 0` | `InvalidAmount` |
| `S > 0` and `S < E` | `InvalidTimestamp` |
| `MIN_TRANCHE_DURATION ≤ E − S ≤ MAX_TRANCHE_DURATION` (60 seconds to 4 years) | `InvalidDuration` |
| `now − MAX_BACKDATE ≤ S ≤ now + MAX_START_DELAY` (366 days each way) | `InvalidTimestamp` |
| `S ≥ stream.last_tranche_end_time` (back-to-back is allowed) | `TrancheOverlap` |
| Stream not cancelled | `StreamCancelled` |

Because `E` becomes the new `last_tranche_end_time`, tranches in one stream are strictly ordered and never overlap. A backdated start (for example a monthly tranche funded on the 3rd and starting on the 1st) is allowed and makes part of the amount claimable immediately. That only ever favours the employee.

## 5. Worked example (brief §8.4)

`A = 3,000 USDC`, `S = 0`, `E = 30 days`. Cancelled at 15 days. The employee withdrew 500 USDC before that.

| | Value |
|---|---|
| `V_eff` | `floor(3,000 × 15 / 30)` = 1,500 USDC |
| `W` | 500 USDC |
| `C` | 1,500 − 500 = 1,000 USDC, still claimable after cancellation |
| `U` | 3,000 − 1,500 − 0 = 1,500 USDC, refundable to the employer |
| `O` | 3,000 − 500 − 0 = 2,500 = `C + U` |

After the refund: `R = 1,500`, `U = 0`, `O = 1,000 = C`. The employee can still withdraw the 1,000 at any time, including while the platform is paused or the organisation is inactive (ADR-0008).

## 6. Tests

| Property | Where |
|---|---|
| Exact values at `S−1`, `S`, `S+1`, `E−1`, `E`, `E+1`, and at `u64::MAX` and extreme timestamps | `utils::vesting` unit tests and the shared vectors |
| `V` is monotonic in `t` and `0 ≤ V ≤ A` | `utils::vesting` property tests |
| Cancellation never lowers `V` below what was earned at the cancel instant, and freezes it afterwards | `utils::vesting` property tests |
| `O = C + U` for any reachable `(A, W, R, t)` | `utils::accounting` property tests |
| Random sequences of withdrawals, cancellations and refunds never take `W` above `V`, `R` above `U`, or `vault` below `org_outstanding` | `utils::accounting` model test now; instruction-level tests in Phases 3–5 |
| Schedule rules in §4 | `utils::schedule` unit tests now; `fund_tranche` integration tests in Phase 3 |
