"""Restricted, straight-line London interpreter for witnessed slot operations."""
from dataclasses import dataclass

from common import require

INTRINSIC = 21_000
WARM_READ = 100
COLD_SLOT = 2_100
RESET = 2_900
CLEAR_REFUND = 4_800
SSTORE_STIPEND = 2_300
MAX_WORD = (1 << 256) - 1
OPCODES = {0x00: "STOP", 0x01: "ADD", 0x54: "SLOAD", 0x55: "SSTORE", 0x60: "PUSH1", 0xfd: "REVERT"}


@dataclass(frozen=True)
class Execution:
    termination: str
    intrinsic_gas: int
    execution_gas: int
    pre_refund_gas: int
    tentative_refund_counter: int
    refund_counter: int
    refund_cap: int
    applied_refund: int
    gas_used: int
    trace: tuple
    committed: tuple
    discarded: tuple

    @property
    def status(self):
        return int(self.termination == "STOP")


def program(code):
    """Validate instruction boundaries and decode only the supported opcodes."""
    require(type(code) is bytes and 0 < len(code) <= 128, "BYTECODE_LENGTH")
    pc = 0
    while pc < len(code):
        opcode = code[pc]
        require(opcode in OPCODES, f"UNSUPPORTED_OPCODE 0x{opcode:02x} at {pc}")
        if opcode == 0x60:
            require(pc + 1 < len(code), "TRUNCATED_PUSH1")
            yield pc, OPCODES[opcode], code[pc + 1]
            pc += 2
        else:
            yield pc, OPCODES[opcode], None
            pc += 1


def store_cost(original, current, new):
    """EIP-2200 with London costs, for a proven nonzero original."""
    require(original > 0, "NONEXISTING_PARENT_SLOT")
    if new == current:
        return WARM_READ, 0
    if original == current:
        return RESET, CLEAR_REFUND if new == 0 else 0
    refund = (CLEAR_REFUND if new == 0 else 0) - (CLEAR_REFUND if current == 0 else 0)
    if new == original:
        refund += RESET - WARM_READ
    return WARM_READ, refund


def execute(code, originals, gas_limit):
    instructions = tuple(program(code))
    require(gas_limit >= INTRINSIC, "INTRINSIC_GAS")
    gas = gas_limit - INTRINSIC
    stack, warm, current, trace = [], set(), {}, []
    refund = 0
    termination = "STOP"  # Falling off the end of code has STOP semantics.

    def pop():
        require(stack, "STACK_UNDERFLOW")
        return stack.pop()

    def push(word):
        require(len(stack) < 1024, "STACK_OVERFLOW")
        stack.append(word)

    for pc, opcode, immediate in instructions:
        entry = {"pc": pc, "opcode": opcode, "gas_before": gas, "stack_depth_before": len(stack)}
        cost = 0
        if opcode == "PUSH1":
            push(immediate)
            cost = 3
            entry["immediate"] = immediate
        elif opcode == "ADD":
            push((pop() + pop()) & MAX_WORD)
            cost = 3
        elif opcode in {"SLOAD", "SSTORE"}:
            slot = pop()
            require(slot in originals, f"UNAUTHENTICATED_STORAGE_ACCESS 0x{slot:064x}")
            old = originals[slot]
            previous = current.get(slot, old)
            cold = slot not in warm
            warm.add(slot)
            entry.update(slot=f"0x{slot:064x}", cold=cold, original=old, current=previous)
            if opcode == "SLOAD":
                push(previous)
                cost = COLD_SLOT if cold else WARM_READ
            else:
                require(gas > SSTORE_STIPEND, "OUT_OF_SCOPE_SSTORE_STIPEND")
                new = pop()
                cost, refund_change = store_cost(old, previous, new)
                cost += COLD_SLOT if cold else 0
                current[slot] = new
                refund += refund_change
                entry.update(proposed=new, refund_change=refund_change)
        elif opcode == "REVERT":
            offset, size = pop(), pop()
            require(size == 0, "UNSUPPORTED_REVERT_OUTPUT")
            entry.update(offset=offset, size=size)
            termination = "REVERT"
        require(gas >= cost, "OUT_OF_SCOPE_EXCEPTIONAL_OUT_OF_GAS")
        gas -= cost
        entry.update(gas_cost=cost, gas_after=gas, stack_depth_after=len(stack), refund_counter=refund)
        trace.append(entry)
        if opcode in {"STOP", "REVERT"}:
            break

    before = gas_limit - gas
    changes = tuple((slot, originals[slot], value) for slot, value in sorted(current.items())
                    if value != originals[slot])
    require(refund >= 0, "NEGATIVE_CUMULATIVE_REFUND")
    successful = termination == "STOP"
    surviving_refund = refund if successful else 0
    applied = min(surviving_refund, before // 5)
    return Execution(termination, INTRINSIC, before - INTRINSIC, before, refund, surviving_refund,
                     before // 5, applied, before - applied, tuple(trace),
                     changes if successful else (), () if successful else changes)
