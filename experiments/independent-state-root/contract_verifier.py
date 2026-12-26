"""Offline contract verification CLI for the restricted London fixture lane."""
import argparse
from dataclasses import asdict
from pathlib import Path
import sys

from trie.exceptions import InvalidNode

from common import Rejected, bounded_read, digest, encoded, hx, load, raw, write_new
from contract_commitment import authenticate_state, commit, derive
from contract_context import open_package, prepare
from verifier import MODULES

EXTRA_MODULES = ("london_contract.py", "contract_context.py", "contract_commitment.py", "contract_compare.py",
                 "contract_verifier.py")


def identity():
    path = Path(__file__).resolve().parent
    sources = {name: digest((path / name).read_bytes()) for name in (*MODULES, *EXTRA_MODULES)}
    return {"id": "ahdmesh/oi09-restricted-contract", "version": 1,
            "source_manifest_sha256": digest(encoded(sources))}


def compute(data, pin):
    pkg, tx = open_package(data, pin)
    ctx = pkg["context"]
    witness = pkg["parent_witnesses"]
    parent = raw(ctx["parent_state_root"], 32)
    state = authenticate_state(parent, witness, ctx, tx)
    delta = derive(tx, ctx, state)
    commitments = commit(tx, ctx, witness, delta)
    execution = asdict(delta.execution)
    resulting = dict(state.slots)
    for slot, _, new in delta.execution.committed:
        resulting[slot] = new
    execution["resulting_slots"] = {f"0x{k:064x}": v for k, v in resulting.items()}
    execution["status"] = delta.execution.status
    return {"schema": "oi09-contract-computation-record/1", "verifier": identity(), "context": ctx,
            "context_sha256": pin, "input_sha256": digest(data),
            "transaction": {"hash": hx(tx.hash), "sender": hx(tx.sender), "recipient": hx(tx.recipient),
                            "gas_price": tx.gas_price, "signed_gas_limit": tx.gas_limit,
                            "total_fee": delta.total_fee, "base_fee_burn": delta.base_fee_burn,
                            "beneficiary_tip": delta.beneficiary_tip},
            "execution": execution, "commitment": commitments,
            "finalized_local_block_state_root": commitments["transaction_post_state_root"],
            "finalization": {"policy": ctx["finalization_policy"], "actions": []},
            "limitations": {"restricted_london_opcode_set": True, "execution_authentication": False,
                            "public_chain_authentication": False, "production_accepted": False}}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    cmds = parser.add_subparsers(dest="action", required=True)
    prep, calc, comp = (cmds.add_parser(name) for name in ("prepare", "compute", "compare"))
    for command in (prep, calc, comp):
        command.add_argument("--output", type=Path, required=True)
    for command in (prep, comp):
        command.add_argument("--fixture", type=Path, required=True)
        command.add_argument("--selection", type=Path, required=True)
    calc.add_argument("--input", type=Path, required=True)
    calc.add_argument("--context-sha256", required=True)
    comp.add_argument("--record", type=Path, required=True)
    comp.add_argument("--record-sha256", required=True)
    args = parser.parse_args(argv)
    try:
        if args.action == "prepare":
            result = prepare(bounded_read(args.fixture), load(bounded_read(args.selection)))
        elif args.action == "compute":
            result = compute(bounded_read(args.input), args.context_sha256)
        else:
            from contract_compare import compare, load_pinned

            rec = load_pinned(args.record, args.record_sha256, identity())
            result = compare(rec, args.record_sha256, bounded_read(args.fixture),
                             load(bounded_read(args.selection)))
        contents = encoded(result)
        write_new(args.output, contents)
        print(encoded({"file": str(args.output), "sha256": digest(contents),
                       "disposition": result.get("disposition", "WRITTEN")}).decode(), end="")
        return int(result.get("disposition") == "MISMATCH")
    except (Rejected, OSError, InvalidNode, KeyError, TypeError, AttributeError, RecursionError) as exc:
        print(f"REJECTED {type(exc).__name__}: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
