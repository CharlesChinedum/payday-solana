"""Writes vesting.json: shared vesting test vectors for the program and the SDK.

An independent implementation of docs/program/accounting-model.md §1 using Python's
arbitrary-precision integers. Every integer is written as a decimal string so JavaScript
can read it without losing precision. Run: python3 generate_vesting.py
"""

import json
from pathlib import Path

U64_MAX = 2**64 - 1
I64_MIN, I64_MAX = -(2**63), 2**63 - 1
S = 1_767_225_600
DAY = 86_400
MONTH = 30 * DAY
USDC = 1_000_000


def vested(a, s, e, t):
    if s >= e:
        return None
    if t <= s:
        return 0
    if t >= e:
        return a
    return a * (t - s) // (e - s)


def vector(name, a, s, e, t, tranche_cancelled_at=None, stream_cancelled_at=None):
    eff = min([e] + [c for c in (tranche_cancelled_at, stream_cancelled_at) if c is not None])
    v = vested(a, s, e, min(t, eff))
    row = {"name": name, "amount": str(a), "start": str(s), "end": str(e), "now": str(t)}
    if tranche_cancelled_at is not None:
        row["trancheCancelledAt"] = str(tranche_cancelled_at)
    if stream_cancelled_at is not None:
        row["streamCancelledAt"] = str(stream_cancelled_at)
    row["vested" if v is not None else "error"] = str(v) if v is not None else "InvalidDuration"
    return row


A = 3_000 * USDC
E = S + MONTH
vectors = [
    vector("before start", A, S, E, S - 1),
    vector("at start", A, S, E, S),
    vector("one second in", A, S, E, S + 1),
    vector("halfway", A, S, E, S + MONTH // 2),
    vector("one second before end", A, S, E, E - 1),
    vector("at end", A, S, E, E),
    vector("after end", A, S, E, E + 1),
    vector("one base unit, not yet", 1, 100, 103, 102),
    vector("one base unit, at end", 1, 100, 103, 103),
    vector("rounds down", 2, 0, 3, 2),
    vector("odd amount over a week", 1_234_567, S, S + 7 * DAY, S + 3 * DAY + 17),
    vector("u64 max halfway", U64_MAX, 1, 3, 2),
    vector("widest schedule, middle", U64_MAX, I64_MIN, I64_MAX, 0),
    vector("widest schedule, one before end", U64_MAX, I64_MIN, I64_MAX, I64_MAX - 1),
    vector("tranche cancelled halfway, read later", A, S, E, E + DAY, tranche_cancelled_at=S + MONTH // 2),
    vector("read before the cancel instant", A, S, E, S + DAY, tranche_cancelled_at=S + MONTH // 2),
    vector("stream cancelled before the tranche", A, S, E, E, S + 20 * DAY, S + 10 * DAY),
    vector("cancelled before start", A, S, E, E, tranche_cancelled_at=S - DAY),
    vector("cancelled after end", A, S, E, E + DAY, tranche_cancelled_at=E + 1),
    vector("empty schedule", A, S, S, S),
    vector("inverted schedule", A, S + 1, S, S),
]

out = Path(__file__).with_name("vesting.json")
out.write_text(json.dumps(vectors, indent=2) + "\n")
print(f"wrote {len(vectors)} vectors to {out}")
