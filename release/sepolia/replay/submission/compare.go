package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math/big"
	"os"
	"slices"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/holiman/uint256"
)

// A dry run records both submitters in fixed [relay, alternate] order.
// Decimal strings avoid rounding in clients. Omit the field in historical
// comparisons where the alternate was never executed.
type payerState struct {
	Address, Nonce, Wei string
}
type payerStep struct {
	EnvelopeNonce, PriceWei string
	Before, After           [2]payerState
}
type effect struct {
	Native                                    payerStep `json:",omitzero"`
	Label, Outcome                            string
	Terms                                     actionTerms
	NativePayer, MaxNativeWei                 string
	InclusionTime                             uint64
	Block, Position                           uint64
	AttemptHash, CalldataHash                 string
	GasUsed                                   uint64
	NativeWei, TestCharge, ToID2, ToID3, Dust string
	Before, After                             sliceState
}
type gateDifference struct {
	Label                          string
	Recorded, Empty, OneWeiControl uint64
	OpeningBalanceAuthenticated    bool
}
type totals struct {
	ExactReceipts                                                                                                           int
	Gate                                                                                                                    *gateDifference
	Issue                                                                                                                   int
	ZipSHA256                                                                                                               string
	Cases, Transactions, Events, AppliedAuthorizations, Calls, ReadReverts, CodeQueries, NonceQueries, NativeBalanceQueries int
	Settled, Reverted, OutsideBlocks                                                                                        int
	Posts                                                                                                                   []effect
}

func numer(s string) *big.Int {
	v, ok := new(big.Int).SetString(s, 10)
	must(ok && v.Sign() >= 0, "amount")
	return v
}
func change(a, b string) *big.Int { return new(big.Int).Sub(numer(b), numer(a)) }
func (q *totals) add(op operation, before, after sliceState, wei *big.Int) {
	m := effect{Label: op.label, Block: op.r.BlockNumber.Uint64(), Position: uint64(op.r.TransactionIndex),
		AttemptHash: op.tx.Hash().Hex(), CalldataHash: crypto.Keccak256Hash(op.tx.Data()).Hex(),
		NativeWei: wei.String(), GasUsed: op.r.GasUsed, Before: before, After: after,
		TestCharge: "0", ToID2: "0", ToID3: "0", Dust: "0"}
	if op.r.Status == 0 {
		must(before == after && len(op.r.Logs) == 0, "failed post moved application state")
		m.Outcome = "REVERTED"
		q.Reverted++
	} else {
		fee := numer("5000000000000000000000")
		must(before.Stakes == after.Stakes && change(after.Credits[0], before.Credits[0]).Cmp(fee) == 0 &&
			change(before.Messages, after.Messages).Cmp(bn(1)) == 0 && change(before.Nonces[0], after.Nonces[0]).Cmp(bn(1)) == 0,
			"post payer change")
		eligible := new(big.Int).Add(numer(before.Stakes[1]), numer(before.Stakes[2]))
		must(eligible.Sign() > 0, "empty denominator")
		rem := new(big.Int).Set(fee)
		for _, id := range []int{1, 2} {
			cut := new(big.Int).Mul(fee, numer(before.Stakes[id]))
			cut.Quo(cut, eligible)
			must(change(before.Credits[id], after.Credits[id]).Cmp(cut) == 0 && before.Nonces[id] == after.Nonces[id], "recipient amount")
			if id == 1 {
				m.ToID2 = cut.String()
			} else {
				m.ToID3 = cut.String()
			}
			rem.Sub(rem, cut)
		}
		must(change(before.Dust, after.Dust).Cmp(rem) == 0 && change(after.Total, before.Total).Cmp(rem) == 0, "rounding")
		m.Outcome = "SETTLED"
		m.TestCharge = fee.String()
		m.Dust = rem.String()
		q.Settled++
	}
	q.Posts = append(q.Posts, m)
}

type program struct {
	Address       common.Address
	Runtime, Code hexutil.Bytes
}

func artifacts(z packet, n int) map[string]program {
	data := parse[map[string]raw](z.read("DEPLOYMENTS"))
	if n == 6 {
		data = parse[map[string]raw](data["code"])
	}
	delete(data, "initialState")
	out := map[string]program{}
	for k, x := range data {
		p := parse[program](x)
		if n == 6 {
			p.Code = p.Runtime
		}
		must(len(p.Code) > 0, "missing runtime")
		out[k] = p
	}
	must(out["token"].Address == token && len(out["probe"].Code) > 0, "fixture roles")
	return out
}

var position string

func replay(n int, p packet) totals {
	return replayObserved(n, p, nil)
}

// A test observer can inspect an isolated copy immediately before each
// existing wallet step. It cannot change the replay or feed a new envelope.
func replayObserved(n int, p packet, visit func(int, *world, common.Address, common.Address, string)) totals {
	must(visit == nil || n == 6, "only the fixed wallet probe")
	transactionFile, logFile, pin, txCount := "TRANSACTIONS", "RPC_LOG", walletSHA, 43
	var attempts []operation
	if n == 7 {
		transactionFile, logFile, pin, txCount = "EXECUTION_LOGS/setup-transactions", "EXECUTION_LOGS/parent-rpc", routeSHA, 15
		attempts = routes(p)
	}
	stats := totals{Issue: n, ZipSHA256: pin}
	programs := artifacts(p, n)
	probe := programs["probe"].Address
	log := parse[[]request](p.read(logFile))
	source := parse[[]row](p.read(transactionFile))
	must(len(source) == txCount, "setup length")
	setup := make([]operation, 0, len(source))
	for _, r := range source {
		setup = append(setup, decode(r))
	}
	w := world{st: db(), when: 1800000000}
	var restore *world
	var snapshot string
	head, child, codeCount := 0, 0, 0
	var jump uint64
	// Competition transactions in a shared block must both be applied before
	// reading a single block-end getter. Also retain true per-transaction state.
	var paired common.Hash
	apply := func(x operation) { w.apply(x, &stats, probe) }
	for seq, e := range log {
		m, q, a := e.Request.Method, e.Request.Params, e.Response.Result
		position = fmt.Sprintf("issue %d record %d %s", n, seq, m)
		switch m {
		case "eth_chainId":
			if len(a) > 0 {
				must(parse[hexutil.Uint64](a) == 31337, "wrong network")
			}
		case "anvil_setBalance":
			addr := parse[common.Address](q[0])
			v := value(hexutil.DecodeBig(parse[string](q[1])))
			must(v.Sign() == 0 || v.Cmp(numer("1000000000000000000000")) == 0, "unexpected genesis funds")
			w.st.SetBalance(addr, uint256.MustFromBig(v), tracing.BalanceChangeUnspecified)
		case "anvil_setCode":
			must(parse[common.Address](q[0]) == token && bytes.Equal(parse[hexutil.Bytes](q[1]), programs["token"].Code), "fixture override")
			w.st.SetCode(token, programs["token"].Code, tracing.CodeChangeUnspecified)
			codeCount++
		case "evm_snapshot":
			must(restore == nil && paired == (common.Hash{}), "nested or unfinished case")
			for _, v := range programs {
				must(bytes.Equal(w.st.GetCode(v.Address), v.Code), "fixture runtime mismatch")
			}
			isolated := w
			isolated.st = w.st.Copy()
			restore = &isolated
			snapshot = parse[string](a)
			stats.Cases++
		case "evm_revert":
			must(restore != nil && parse[string](q[0]) == snapshot && parse[bool](a) && paired == (common.Hash{}) && jump == 0, "snapshot sequence")
			w = *restore
			restore = nil
		case "evm_increaseTime":
			jump = parse[uint64](q[0])
		case "evm_mine":
			if jump > 0 {
				w.when += jump
				w.height++
				jump = 0
			}
		case "eth_sendRawTransaction":
			x := setup[head]
			head++
			must(x.tx.Hash() == parse[common.Hash](a) && bytes.Equal(parse[hexutil.Bytes](q[0]), value(x.tx.MarshalBinary())), "setup ordering")
			if visit != nil && head > 17 {
				observe := w
				observe.st = w.st.Copy()
				visit(head-1, &observe, probe, x.sender, x.label)
			}
			apply(x)
		case "eth_getTransactionReceipt":
			if n != 7 || string(a) == "null" || len(a) == 0 {
				continue
			}
			id := parse[common.Hash](q[0])
			if id == paired {
				paired = common.Hash{}
				continue
			}
			if head > 0 && id == setup[head-1].tx.Hash() {
				continue
			}
			for child < len(attempts) && attempts[child].r == nil {
				if child == 10 {
					must(w.st.GetBalance(attempts[child].sender).IsZero(), "unfunded control")
				}
				child++
				stats.OutsideBlocks++
			}
			x := attempts[child]
			must(restore != nil && id == x.tx.Hash(), "worker ordering")
			apply(x)
			child++
			if child == 5 || child == 7 {
				y := attempts[child]
				must(x.sender != y.sender && x.r.BlockHash == y.r.BlockHash && x.r.Status == 1 && y.r.Status == 0 &&
					bytes.Equal(x.tx.Data(), y.tx.Data()), "competition content or ordering")
				apply(y)
				paired = y.tx.Hash()
				child++
			}
		case "eth_call":
			w.callLog(e, &stats)
		case "eth_getCode", "eth_getBalance", "eth_getTransactionCount":
			addr := parse[common.Address](q[0])
			must(parse[string](q[1]) == "latest", "query")
			switch m {
			case "eth_getCode":
				must(bytes.Equal(w.st.GetCode(addr), parse[hexutil.Bytes](a)), "code")
				stats.CodeQueries++
			case "eth_getBalance":
				must(w.st.GetBalance(addr).ToBig().Cmp(value(hexutil.DecodeBig(parse[string](a)))) == 0, "native balance")
				stats.NativeBalanceQueries++
			default:
				must(w.st.GetNonce(addr) == uint64(parse[hexutil.Uint64](a)), "account nonce")
				stats.NonceQueries++
			}
		case "eth_getBlockByNumber":
			data := parse[struct{ Number, Timestamp hexutil.Uint64 }](a)
			must(uint64(data.Number) == w.height, "unexpected application read height")
			w.when = uint64(data.Timestamp)
		case "web3_clientVersion", "eth_getTransactionByHash", "debug_traceTransaction", "evm_setAutomine", "anvil_dropTransaction":
			// No conclusions about running processes, pool policy, traces or P2P.
		default:
			panic("unhandled method")
		}
	}
	must(restore == nil && codeCount == 1 && head == len(setup) && child == len(attempts), "incomplete replay")
	if n == 6 {
		must(stats.Transactions == 43 && stats.Cases == 10 && stats.Calls == 752 && stats.AppliedAuthorizations == 10 && stats.Settled == 6 && stats.Reverted == 8, "wallet totals")
	} else {
		for _, pair := range [][2]int{{8, 9}, {10, 11}, {12, 13}, {14, 15}, {18, 20}, {24, 25}} {
			x, y := attempts[pair[0]], attempts[pair[1]]
			must(bytes.Equal(x.tx.Data(), y.tx.Data()) && y.r.Status == 1, "retry changed payload or did not settle")
		}
		must(!slices.Equal(attempts[16].tx.Data(), attempts[17].tx.Data()), "expired payload reused")
		must(stats.Transactions == 38 && stats.Cases == 13 && stats.Calls == 1984 && stats.OutsideBlocks == 3 && stats.Settled == 14 && stats.Reverted == 9, "relay totals")
	}
	return stats
}
func main() {
	defer func() {
		if r := recover(); r != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE", position, r)
			os.Exit(2)
		}
	}()
	if len(os.Args) > 1 && (os.Args[1] == "--check-parent" || os.Args[1] == "--check-responses") {
		openingCLI(os.Args[2:], os.Args[1] == "--check-responses")
		return
	}
	if routeModes(os.Args[1:]) {
		return
	}
	if len(os.Args) > 1 && os.Args[1] == "--fixture-route" {
		fixtureRoute(os.Args[2:])
		return
	}
	strict := len(os.Args) == 4 && os.Args[3] == "--require-exact"
	must(len(os.Args) == 3 || strict, "wallet zip and submission zip")
	one := replay(6, load(os.Args[1], walletSHA, "issue6-e01/"))
	two := replay(7, load(os.Args[2], routeSHA, "CAWmmunity_Issue7_E01_Evidence/"))
	report := struct {
		Scope                                                                                                  string
		StrictComparison                                                                                       string
		Wallet, Relay                                                                                          totals
		SimulatedInterfaceOnly                                                                                 []mockCheck
		CanonicalChainProved, PublicMempoolReproduced, GasSponsorGuaranteed, IndependentCustody, FundedRelease bool
	}{Scope: "LOCAL_GETH_PRAGUE_FROM_TWO_RETAINED_ANVIL_FIXTURES", Wallet: one, Relay: two, StrictComparison: "INCOMPLETE_ISSUE6_INITIAL_DELEGATION_GAS", SimulatedInterfaceOnly: mockReport()}
	must(one.ExactReceipts == 42 && two.ExactReceipts == 38 && one.Gate != nil, "byte comparison totals")
	out := json.NewEncoder(os.Stdout)
	out.SetIndent("", "  ")
	must(out.Encode(report) == nil, "output")
	if strict && one.Gate != nil {
		fmt.Fprintln(os.Stderr, "INCOMPLETE. Need the original authority prestate and independent metering check.")
		os.Exit(2)
	}
}
