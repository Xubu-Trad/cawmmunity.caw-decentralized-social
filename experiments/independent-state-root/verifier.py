"""CLI for the pinned offline historical transfer."""
import argparse
from pathlib import Path
import sys

from rlp.exceptions import DecodingError
from trie.exceptions import InvalidNode

from common import Rejected, bounded_read, digest, encoded, hx, load, raw, require, write_new
from commitment import authenticate, commit
from context import check_package, prepare, source_identity
from transition import derive

MODULES = ("common.py", "commitment.py", "comparison.py", "context.py", "transition.py", "verifier.py",
           "requirements-lock.txt")


def identity():
    here = Path(__file__).resolve().parent
    sources = {name: digest((here / name).read_bytes()) for name in MODULES}
    return {"id": "ahdmesh/oi09-transfer", "version": 1, "source_manifest_sha256": digest(encoded(sources))}


def compute(input_bytes, context_pin):
    # Compute accepts exactly the projected package and a separately selected pin.
    package = load(input_bytes)
    context, tx = check_package(package, context_pin)
    require(encoded(package) == input_bytes, "NONCANONICAL_COMPUTATION_PACKAGE")
    witnesses = package["parent_witnesses"]
    parent = raw(context["parent_state_root"], 32)
    accounts, _ = authenticate(parent, witnesses)
    delta = derive(tx, context, accounts)
    commitment = commit(tx, context, witnesses, delta)
    return {"schema": "oi09-transfer-computation-record/1", "verifier": identity(),
            "source_and_fixture": source_identity(context), "input_sha256": digest(input_bytes),
            "context_sha256": delta.context_sha256, "context": context,
            "transaction": {"hash": hx(tx.hash), "chain_id": tx.chain_id, "sender": hx(tx.sender),
                            "recipient": hx(tx.recipient), "nonce": tx.nonce, "gas_limit": tx.gas_limit,
                            "value": tx.value, "outcome_status": 1},
            "fees": {name: getattr(delta, name) for name in ("gas_used", "effective_gas_price", "total_fee",
                                                           "base_fee_burn", "beneficiary_tip")},
            "commitment": commitment,
            "finalized_local_block_state_root": commitment["transaction_post_state_root"],
            "finalization": {"policy": context["finalization_policy"], "actions": []},
            "limitations": {"bounded_transfer_only": True, "execution_authentication": False,
                            "public_chain_authentication": False, "production_accepted": False}}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest="action")
    preparer = commands.add_parser("prepare")
    preparer.add_argument("--fixture", type=Path, required=True)
    calculator = commands.add_parser("compute")
    calculator.add_argument("--input", type=Path, required=True)
    calculator.add_argument("--context-sha256", required=True)
    comparator = commands.add_parser("compare")
    comparator.add_argument("--record", type=Path, required=True)
    comparator.add_argument("--record-sha256", required=True)
    comparator.add_argument("--fixture", type=Path, required=True)
    for command in (preparer, calculator, comparator):
        command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        if args.action == "prepare":
            result = prepare(bounded_read(args.fixture))
        elif args.action == "compute":
            result = compute(bounded_read(args.input), args.context_sha256)
        else:
            from comparison import compare, load_pinned_record

            record, pinned_digest = load_pinned_record(args.record, args.record_sha256, identity())
            result = compare(record, pinned_digest, bounded_read(args.fixture))
        data = encoded(result)
        write_new(args.output, data)
        status = {"file": str(args.output), "sha256": digest(data)}
        if args.action == "prepare":
            status["proposed_context_sha256"] = result["context_sha256"]
        if args.action == "compare":
            status["disposition"] = result["disposition"]
        print(encoded(status).decode(), end="")
        return 1 if result.get("disposition") == "MISMATCH" else 0
    except (Rejected, OSError, DecodingError, InvalidNode, KeyError, TypeError, AttributeError,
            RecursionError) as exc:
        print(f"REJECTED {type(exc).__name__}: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
