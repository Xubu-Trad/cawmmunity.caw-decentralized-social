// Independently check the JavaScript arithmetic against the pinned GasPool.
// This exercise reads only the offline record. No transactions are created.
package main

import (
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/params"
	"os"
)

type check struct {
	ExecutionLeft, StateLeft uint64
	Room                     bool
}
type trial struct {
	Block, Limit, Used                                              uint64
	Role                                                            string
	Limits                                                          []uint64
	Reservation                                                     struct{ Execution, State uint64 }
	SyntheticExecutionHeavy, SyntheticStateHeavy, SyntheticBothFull check
	Classification                                                  string
}

func must(ok bool) {
	if !ok {
		panic("capacity comparison failed")
	}
}
func compare(t trial, exe, state uint64, want check) {
	gp := core.NewGasPool(t.Limit)
	must(gp.ChargeGasAmsterdam(exe, state, 0) == nil && gp.Used() == t.Used)
	must(want.ExecutionLeft == t.Limit-gp.CumulativeExecution() && want.StateLeft == t.Limit-gp.CumulativeState())
	var e, s uint64
	room := true
	for _, n := range t.Limits {
		must(n > 0 && n <= params.MaxTxTotalGas)
		reg := min(n, uint64(params.MaxTxGas))
		e += reg
		s += n
		if !room {
			continue
		}
		if gp.CheckGasAmsterdam(reg, n) != nil {
			room = false
			continue
		}
		// Charge the entire proposed reservation to preserve worst-case headroom.
		// Deliberately no fee or receipt arithmetic here.
		must(gp.ChargeGasAmsterdam(reg, n, 0) == nil)
	}
	must(e == t.Reservation.Execution && s == t.Reservation.State)
	must(room == want.Room)
}
func main() {
	var in struct {
		Cases                                                             []trial
		Scope, ApprovedWei                                                string
		ActualHistoricalSplit, SigningEnabled, TransactionInclusionProven bool
	}
	d := json.NewDecoder(os.Stdin)
	must(d.Decode(&in) == nil && len(in.Cases) == 10 && in.Scope == "RESERVATION_ARITHMETIC" && in.ApprovedWei == "0" && !in.ActualHistoricalSplit && !in.SigningEnabled && !in.TransactionInclusionProven)
	for i, t := range in.Cases {
		must(t.Block == []uint64{12342843, 12342872}[i/5] && t.Used <= t.Limit && ((i%5 == 4 && len(t.Limits) == 4) || (i%5 != 4 && len(t.Limits) == 1)))
		compare(t, t.Used, 0, t.SyntheticExecutionHeavy)
		compare(t, 0, t.Used, t.SyntheticStateHeavy)
		compare(t, t.Used, t.Used, t.SyntheticBothFull)
		kind := "ALL_SPLITS"
		if !t.SyntheticBothFull.Room {
			if !t.SyntheticExecutionHeavy.Room {
				kind = "NO_SPLIT"
			} else {
				kind = "DEPENDS_ON_SPLIT"
			}
		}
		must(kind == t.Classification)
		if i == 3 {
			must(t.Role == "FundedWallet" && t.Limit == 200000000 && t.Used == 174814740 && t.Reservation.Execution == 16777216 && t.Reservation.State == 33704000 && t.SyntheticExecutionHeavy.Room && !t.SyntheticStateHeavy.Room)
		}
	}
	fmt.Println("Geth matched 30 synthetic pool checks. No public inclusion or historical split established.")
}
