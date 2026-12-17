// A synthetic GasPool exercise. No EVM invocation or transaction construction.
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/params"
)

type proposal struct {
	Role                    string
	Limit, Execution, State uint64
}

type permutation struct {
	Order []int
	Peak  struct {
		Execution, State, ExecutionAt, StateAt, ChargedE, ChargedS uint64
	}
	Outcomes []bool
}

func must(ok bool) {
	if !ok {
		panic("unexpected sequential capacity result")
	}
}

func try(limit, e, s uint64, rows []proposal, order []int) bool {
	must(e <= limit && s <= limit)
	pool := core.NewGasPool(limit)
	must(pool.ChargeGasAmsterdam(limit-e, limit-s, 0) == nil)
	for _, i := range order {
		item := rows[i]
		if pool.CheckGasAmsterdam(min(item.Limit, uint64(params.MaxTxGas)), item.Limit) != nil {
			return false
		}
		must(pool.ChargeGasAmsterdam(item.Execution, item.State, 0) == nil)
		e -= item.Execution
		s -= item.State
		must(pool.CumulativeExecution() == limit-e && pool.CumulativeState() == limit-s)
	}
	return true
}

func main() {
	var v struct {
		Scope, SourceComment, ApprovedWei                                string
		ActualHistoricalSplit, ActualCharges, ValidDeploymentOrderTested bool
		SigningEnabled, TransactionInclusionProven                       bool
		Samples                                                          []struct {
			Block, Limit, Used uint64
			Simultaneous       string
		}
		Rows         []proposal
		Labels       []string
		Passed       []int
		Permutations []permutation
	}
	d := json.NewDecoder(os.Stdin)
	d.DisallowUnknownFields()
	must(d.Decode(&v) == nil && d.Decode(new(any)) == io.EOF)
	must(v.Scope == "SYNTHETIC_SEQUENTIAL_RESERVATIONS" && v.SourceComment == "7790616213" && v.ApprovedWei == "0")
	must(!v.ActualHistoricalSplit && !v.ActualCharges && !v.ValidDeploymentOrderTested && !v.SigningEnabled && !v.TransactionInclusionProven)
	must(len(v.Samples) == 2 && len(v.Rows) == 4 && len(v.Permutations) == 24 && len(v.Passed) == 8 && len(v.Labels) == 8)
	a, b := v.Samples[0], v.Samples[1]
	must(a.Block == 12342843 && a.Limit == 200000000 && a.Used == 174814740 && a.Simultaneous == "NO_SPLIT")
	must(b.Block == 12342872 && b.Limit == 199999428 && b.Used == 129462480 && b.Simultaneous == "ALL_SPLITS")
	for i, x := range []proposal{
		{"TestCaw", 4966000, 1000000, 400000},
		{"CawUsernameRegistration", 11882000, 1000000, 600000},
		{"FundedNames", 19308000, 4000000, 2000000},
		{"FundedWallet", 33704000, 12000000, 5000000},
	} {
		must(v.Rows[i] == x)
	}
	for i, label := range []string{"execution-heavy", "state-heavy", "both", "joint-peak", "one-below-execution", "state-peak", "one-below-state", "later-both"} {
		must(v.Labels[i] == label)
	}
	seen := map[[4]int]bool{}
	counts := [8]int{}
	for _, p := range v.Permutations {
		must(len(p.Order) == 4 && len(p.Outcomes) == 8)
		id := [4]int(p.Order)
		must(!seen[id])
		seen[id] = true
		mask := 0
		var e, s, iE, iS, spentE, spentS uint64
		for index, i := range p.Order {
			must(i >= 0 && i < 4)
			mask |= 1 << i
			t := v.Rows[i]
			if x := spentE + min(t.Limit, uint64(params.MaxTxGas)); x > e {
				e, iE = x, uint64(index+1)
			}
			if y := spentS + t.Limit; y > s {
				s, iS = y, uint64(index+1)
			}
			spentE += t.Execution
			spentS += t.State
		}
		must(mask == 15 && e == p.Peak.Execution && s == p.Peak.State && iE == p.Peak.ExecutionAt && iS == p.Peak.StateAt)
		must(spentE == p.Peak.ChargedE && spentS == p.Peak.ChargedS)
		x, y := a.Limit-a.Used, b.Limit-b.Used
		for j, args := range [][3]uint64{
			{a.Limit, x, a.Limit}, {a.Limit, a.Limit, x}, {a.Limit, x, x}, {a.Limit, e, s},
			{a.Limit, e - 1, s}, {a.Limit, a.Limit, s}, {a.Limit, a.Limit, s - 1}, {b.Limit, y, y},
		} {
			ok := try(args[0], args[1], args[2], v.Rows, p.Order)
			must(ok == p.Outcomes[j])
			if ok {
				counts[j]++
			}
		}
	}
	must(counts == [8]int(v.Passed) && counts == [8]int{8, 0, 0, 24, 0, 24, 0, 24})
	fmt.Println("Geth matched 192 synthetic sequential checks. No historical split or transaction inclusion established.")
}
