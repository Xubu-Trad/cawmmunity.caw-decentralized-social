// A reader for disposable chain 31337 unit tests. No network or key APIs.
// Compute the observed header hash, rule set, message, creation address,
// ABI, signer, accounting and installed runtime again in Geth.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/txpool"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/holiman/uint256"
	"io"
	"math/big"
	"os"
)

type sample struct {
	Header  *types.Header
	Signers []common.Address
	Public  hexutil.Bytes
	Domain  common.Hash
	Items   []item
}
type item struct {
	Wire    hexutil.Bytes
	Digest  common.Hash
	Runtime common.Hash
	Address common.Address
}
type artifact struct {
	Role            string
	Length, Runtime int
	Gas             uint64
	Hash            string
	Args            []string
}

var contracts = []artifact{
	{"TestCaw", 3074, 2076, 4966000, "0x29c8dc67f3d57c6c97060b0552358c460987d4a7fa75ff11f4b98b46ffd4ce4c", nil},
	{"CawUsernameRegistration", 6587, 5608, 11882000, "0x0e5b594c82e4d3eb2a10aea5dd5f06ada4b238452e3d8fdf88d5af156db14d08", []string{"address"}},
	{"FundedNames", 10032, 9475, 19308000, "0xd17fbe84f47feea697f1b1b8375a7afe34962f38a57880f3014a64d3021d1be6", []string{"address"}},
	{"FundedWallet", 17547, 16666, 33704000, "0x123fcbe74baaebfc7a1a4032090c6d37e1f6e0a7d532aeed484fdb7137730163", []string{"bytes", "bytes32", "address"}},
}

const hash = "0x3e2d1e84e99e238d525540c96af0e319ab5c6a4662c5ad7a0da9aa8ec70fb146"
const genesis = "0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9"
const excluded = "0x96a410ea1f13b954a8657ae9fe32c4eb8d6a7cd0"
const fixture = 31337
const capWei uint64 = 50_000_000_000
const tipWei uint64 = 100_000_000

func need(ok bool, step string) {
	if !ok {
		fmt.Fprintln(os.Stderr, "INCOMPLETE", step)
		os.Exit(1)
	}
}
func expected(in *sample, i int) (common.Address, uint64) {
	if i == 3 {
		return in.Signers[1], 0
	}
	return in.Signers[0], uint64(i)
}
func checkMessage(in *sample, i int, signer types.Signer, head *types.Header, cfg *params.ChainConfig) (*types.Transaction, bool) {
	r := in.Items[i]
	c := contracts[i]
	var tx types.Transaction
	if tx.UnmarshalBinary(r.Wire) != nil || tx.Type() != types.DynamicFeeTxType || tx.ChainId().Cmp(big.NewInt(fixture)) != 0 ||
		tx.To() != nil || tx.Value().Sign() != 0 || len(tx.AccessList()) != 0 || tx.Gas() != c.Gas ||
		tx.GasFeeCap().Cmp(new(big.Int).SetUint64(capWei)) != 0 || tx.GasTipCap().Cmp(new(big.Int).SetUint64(tipWei)) != 0 ||
		signer.Hash(&tx) != r.Digest {
		return nil, false
	}
	b, e := tx.MarshalBinary()
	if e != nil || !bytes.Equal(r.Wire, b) {
		return nil, false
	}
	who, n := expected(in, i)
	a, err := types.Sender(signer, &tx)
	if err != nil || who != a || tx.Nonce() != n || crypto.CreateAddress(a, n) != r.Address {
		return nil, false
	}
	data := tx.Data()
	if len(data) < c.Length || crypto.Keccak256Hash(data[:c.Length]) != common.HexToHash(c.Hash) {
		return nil, false
	}
	var fields abi.Arguments
	for _, name := range c.Args {
		t, err := abi.NewType(name, "", nil)
		if err != nil {
			return nil, false
		}
		fields = append(fields, abi.Argument{Type: t})
	}
	suffix := data[c.Length:]
	values, e := fields.Unpack(suffix)
	if e != nil || len(values) != len(fields) {
		return nil, false
	}
	canonical, e := fields.Pack(values...)
	if e != nil || !bytes.Equal(canonical, suffix) {
		return nil, false
	}
	if i == 1 || i == 2 {
		if values[0].(common.Address) != crypto.CreateAddress(in.Signers[0], uint64(i-1)) {
			return nil, false
		}
	} else if i == 3 {
		if !bytes.Equal(values[0].([]byte), in.Public) || common.Hash(values[1].([32]byte)) != in.Domain ||
			values[2].(common.Address) != crypto.CreateAddress(in.Signers[0], 2) {
			return nil, false
		}
	}
	rules := cfg.Rules(head.Number, true, head.Time)
	opts := &txpool.ValidationOptions{Config: cfg, Accept: 1 << types.DynamicFeeTxType, MaxSize: 128 * 1024, MinTip: big.NewInt(1)}
	if txpool.ValidateTransaction(&tx, head, signer, opts) != nil || core.CheckGasLimitCap(tx.Gas(), rules) != nil ||
		vm.CheckMaxInitCodeSize(&rules, uint64(len(data))) != nil || vm.CheckMaxCodeSize(&rules, uint64(c.Runtime)) != nil {
		return nil, false
	}
	return &tx, true
}

type metering struct {
	Role                                                                                    string
	InitBytes, RuntimeBytes                                                                 int
	Limit, Execution, State, Charged, Peak                                                  uint64
	AfterAmsterdam, BeforeAmsterdam, DeployedCodeMatches, SenderMatches, ConstructorMatches bool
}

func main() {
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, 1<<20))
	var in sample
	need(err == nil && len(raw) < 1<<20 && json.Unmarshal(raw, &in) == nil && len(in.Items) == 4 &&
		len(in.Signers) == 2 && in.Signers[0] != in.Signers[1] && len(in.Public) == 1952 && in.Domain != (common.Hash{}), "local input")
	for _, a := range in.Signers {
		need(a != (common.Address{}) && a != common.HexToAddress(excluded), "test actors only")
	}
	h := in.Header
	need(h != nil && h.Hash() == common.HexToHash(hash) && h.Number.Uint64() == 12342872 && h.BaseFee.Uint64() == 965053 && h.Difficulty.Sign() == 0, "historical header")
	cfg := *params.SepoliaChainConfig
	need(cfg.ChainID.Cmp(big.NewInt(11155111)) == 0 && params.SepoliaGenesisHash == common.HexToHash(genesis) && cfg.AmsterdamTime != nil, "fork schedule")
	activation := *cfg.AmsterdamTime
	before := cfg.Rules(h.Number, true, activation-1)
	current := cfg.Rules(h.Number, true, h.Time)
	need(before.IsOsaka && !before.IsAmsterdam && current.IsAmsterdam && cfg.IsAmsterdam(h.Number, activation), "fork boundary")
	need(core.CheckGasLimitCap(params.MaxTxTotalGas, current) == nil && core.CheckGasLimitCap(params.MaxTxTotalGas+1, current) != nil &&
		core.CheckGasLimitCap(params.MaxTxGas, before) == nil && core.CheckGasLimitCap(params.MaxTxGas+1, before) != nil &&
		vm.CheckMaxCodeSize(&current, params.MaxCodeSizeAmsterdam) == nil && vm.CheckMaxCodeSize(&current, params.MaxCodeSizeAmsterdam+1) != nil &&
		vm.CheckMaxInitCodeSize(&current, params.MaxInitCodeSizeAmsterdam) == nil && vm.CheckMaxInitCodeSize(&current, params.MaxInitCodeSizeAmsterdam+1) != nil, "boundaries")
	// Empty isolated world. Only the public fork schedule, header and gas market
	// are reused. No live transaction, public signing context or modified header.
	testCfg := cfg
	testCfg.ChainID = big.NewInt(fixture)
	signer := types.LatestSignerForChainID(testCfg.ChainID)
	db, e := state.New(types.EmptyRootHash, state.NewDatabaseForTesting())
	need(e == nil, "local state")
	start := []uint64{25, 20} // tenths of a test ETH, two unrelated synthetic payers
	for i, a := range in.Signers {
		b := new(uint256.Int).Mul(uint256.NewInt(start[i]), uint256.NewInt(params.Ether/10))
		db.SetBalance(a, b, tracing.BalanceChangeUnspecified)
	}
	db.Finalise(current)
	ctx := vm.BlockContext{CanTransfer: core.CanTransfer, Transfer: core.Transfer, GetHash: func(uint64) common.Hash { panic("unexpected history read") },
		BlockNumber: h.Number, Time: h.Time, Random: &h.MixDigest, Difficulty: h.Difficulty, BaseFee: h.BaseFee, BlobBaseFee: big.NewInt(1), GasLimit: h.GasLimit,
		CostPerStateByte: params.CostPerStateByte, Coinbase: h.Coinbase}
	pool := core.NewGasPool(h.GasLimit)
	var rows []metering
	var sum, coreLimit uint64
	for i, c := range contracts {
		tx, ok := checkMessage(&in, i, signer, h, &testCfg)
		need(ok, "independent transaction or constructor comparison")
		prior := core.CheckGasLimitCap(c.Gas, before) == nil
		need(prior == (i < 2), "wrong prior-fork outcome")
		local, err := core.TransactionToMessage(tx, signer, h.BaseFee)
		need(err == nil, "transaction fields")
		who, _ := expected(&in, i)
		need(local.From == who && local.GasPrice.Uint64() == h.BaseFee.Uint64()+tipWei, "effective fee")
		// Check the expected refusal of the literal 31337 envelope separately.
		// No production signer can recover a valid public-chain sender from it.
		_, mismatch := types.Sender(types.LatestSignerForChainID(cfg.ChainID), tx)
		need(mismatch != nil, "chain separation")
		if i == 0 {
			tmp := db.Copy()
			tmp.SetTxContext(tx.Hash(), 0, 1)
			rejected, err := core.ApplyMessage(vm.NewEVM(ctx, tmp, &testCfg, vm.Config{}), local, core.NewGasPool(h.GasLimit))
			need(err == nil && rejected != nil && rejected.Err == vm.ErrExecutionReverted, "expected local refusal")
			reason, err := abi.UnpackRevert(rejected.ReturnData)
			need(err == nil && reason == "TEST_CHAIN_ONLY", "unexpected local refusal")
		}
		// A second test uses the same ABI and immutable bindings as a message only.
		// No Sepolia signing hash, serialized public transaction or provider.
		_, n := expected(&in, i)
		msg := &core.Message{From: who, Nonce: n, Data: bytes.Clone(tx.Data()), Value: new(uint256.Int), GasLimit: c.Gas,
			GasPrice: uint256.NewInt(h.BaseFee.Uint64() + tipWei), GasFeeCap: uint256.NewInt(capWei), GasTipCap: uint256.NewInt(tipWei)}
		beforeWei := new(uint256.Int).Set(db.GetBalance(who))
		db.SetTxContext(crypto.Keccak256Hash([]byte("isolated creation model"), msg.Data), i, 1)
		machine := vm.NewEVM(ctx, db, &cfg, vm.Config{})
		result, e := core.ApplyMessage(machine, msg, pool)
		need(e == nil && result != nil && !result.Failed() && result.GasUsage != nil, "creation in local world")
		db.Finalise(machine.GetRules())
		fee := new(uint256.Int).Mul(msg.GasPrice, uint256.NewInt(result.UsedGas))
		need(beforeWei.Cmp(fee) >= 0 && beforeWei.Sub(beforeWei, fee).Cmp(db.GetBalance(who)) == 0 &&
			db.GetNonce(who) == tx.Nonce()+1, "debited exactly once")
		id := in.Items[i]
		code := db.GetCode(id.Address)
		need(len(code) == c.Runtime && db.GetCodeHash(id.Address) == id.Runtime && crypto.Keccak256Hash(code) == id.Runtime, "full runtime and immutables")
		used := result.GasUsage.Block
		need(used.Execution <= params.MaxTxGas && used.Execution+used.State <= c.Gas && result.MaxUsedGas <= tx.Gas() &&
			result.UsedGas <= result.MaxUsedGas, "execution or state budget")
		rows = append(rows, metering{c.Role, len(tx.Data()), len(code), tx.Gas(), used.Execution, used.State, result.UsedGas, result.MaxUsedGas, true, prior, true, true, true})
		sum += c.Gas
		if i < 3 {
			coreLimit += c.Gas
		}
	}
	need(pool.Used() == max(pool.CumulativeExecution(), pool.CumulativeState()) && sum == 69860000 && coreLimit == 36156000, "block usage")
	// A block can lack space for one dimension even when the other is empty.
	largest := contracts[3].Gas
	probe := core.NewGasPool(h.GasLimit)
	need(probe.ChargeGasAmsterdam(0, h.GasLimit-largest, 0) == nil && probe.CheckGasAmsterdam(params.MaxTxGas, largest) == nil &&
		probe.ChargeGasAmsterdam(0, 1, 0) == nil && probe.CheckGasAmsterdam(params.MaxTxGas, largest) != nil, "state reservation")
	probe = core.NewGasPool(h.GasLimit)
	need(probe.ChargeGasAmsterdam(h.GasLimit-params.MaxTxGas, 0, 0) == nil && probe.CheckGasAmsterdam(params.MaxTxGas, largest) == nil &&
		probe.ChargeGasAmsterdam(1, 0, 0) == nil && probe.CheckGasAmsterdam(params.MaxTxGas, largest) != nil, "execution reservation")
	summary := map[string]any{"forkActivation": activation, "headerGasLimit": h.GasLimit, "headerGasUsed": h.GasUsed,
		"blockSlackLowerBound": h.GasLimit - h.GasUsed, "regularCap": params.MaxTxGas, "totalCap": params.MaxTxTotalGas,
		"initCap": params.MaxInitCodeSizeAmsterdam, "runtimeCap": params.MaxCodeSizeAmsterdam,
		"coreReservation": coreLimit, "allFourReservation": sum, "isolatedExecution": pool.CumulativeExecution(), "isolatedState": pool.CumulativeState(),
		"isolatedReceiptGas": pool.CumulativeUsed(), "rows": rows, "envelopeChainId": fixture, "testTokenOnFixture": "TEST_CHAIN_ONLY", "memoryMessageRules": cfg.ChainID.Uint64(), "inclusionProven": false}
	need(json.NewEncoder(os.Stdout).Encode(summary) == nil, "output")
}
