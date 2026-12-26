// Offline witness for a repeat delivery after an owner or wallet change.
// The public zip is pinned before it is parsed. No RPC, signer or private input.
package main

import (
	"encoding/json"
	"os"
	"strconv"
	"strings"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
)

type authorityRead struct {
	Kind, Owner, Epoch, ActionNonce, AuthorityNonce string
	RuntimeHash, Target, TargetRuntimeHash          string
}
type beforeWallet struct {
	Index                                                         int
	Label, EnvelopeSender, EnvelopeSenderNonce, EnvelopeSenderWei string
	Policy                                                        authorityRead
	Ledger                                                        sliceState
}

func observeWallet(index int, w *world, probe, sender common.Address, label string) beforeWallet {
	decimal := func(n uint64) string { return strconv.FormatUint(n, 10) }
	book := w.balance(probe)
	who := common.HexToAddress(book.Owners[0])
	code := w.st.GetCode(who)
	digest := func(b []byte) string { return crypto.Keccak256Hash(b).Hex() }
	grant := authorityRead{
		Kind: "contract", Owner: strings.ToLower(who.Hex()), Epoch: book.Epochs[0],
		ActionNonce: book.Nonces[0], AuthorityNonce: decimal(w.st.GetNonce(who)), RuntimeHash: digest(code),
	}
	if len(code) == 0 {
		grant.Kind = "external"
	}
	if target, ok := types.ParseDelegation(code); ok {
		grant.Kind = "delegated"
		grant.Target = strings.ToLower(target.Hex())
		runtime := w.st.GetCode(target)
		must(len(runtime) > 0, "fixture delegation has no code")
		grant.TargetRuntimeHash = digest(runtime)
	}
	for i := range book.Owners {
		book.Owners[i] = strings.ToLower(book.Owners[i])
	}
	return beforeWallet{Index: index, Label: label, EnvelopeSender: strings.ToLower(sender.Hex()),
		EnvelopeSenderNonce: decimal(w.st.GetNonce(sender)), EnvelopeSenderWei: w.st.GetBalance(sender).ToBig().String(),
		Policy: grant, Ledger: book}
}

func TestRetryRead(t *testing.T) {
	path := os.Getenv("WALLET")
	if path == "" {
		t.Skip("WALLET missing, wallet change comparison NOT RUN")
	}
	rows := []beforeWallet{}
	pack := load(path, walletSHA, "issue6-e01/")
	source := parse[[]row](pack.read("TRANSACTIONS"))
	trials := []retryTrial{}
	result := replayObserved(6, pack, func(i int, w *world, probe, sender common.Address, label string) {
		must(i == 17+len(rows), "step order")
		rows = append(rows, observeWallet(i, w, probe, sender, label))
		op := decode(source[i])
		if op.tx.To() != nil && *op.tx.To() == probe {
			deadline := terms(op).Deadline
			for _, at := range []uint64{op.when, deadline - 1, deadline, deadline + 1} {
				trials = append(trials, forceRetry(i, w, probe, op, at))
			}
		}
	})
	must(len(rows) == 26 && result.Transactions == 43 && len(result.Posts) == 14 && result.ExactReceipts == 42 &&
		result.Gate != nil && result.Gate.Recorded == 36800 && result.Gate.Empty == 46000, "preserve historical limits")
	at := func(i int) authorityRead { return rows[i-17].Policy }
	must(at(17).Kind == "external" && at(20).Kind == "contract" && at(22).Kind == "delegated", "three paths")
	// The two replacement targets in 06a contain the same runtime but
	// live at different addresses. A code hash alone would miss this.
	must(at(29).Target != "" && at(29).Target != at(30).Target && at(29).TargetRuntimeHash == at(30).TargetRuntimeHash &&
		at(29).Owner == at(30).Owner && at(29).Epoch == at(30).Epoch && at(29).AuthorityNonce != at(30).AuthorityNonce, "same signer")
	must(at(32).TargetRuntimeHash != at(33).TargetRuntimeHash && at(32).Owner == at(33).Owner, "new signer")
	must(at(35).Owner != at(36).Owner && at(35).Owner == at(37).Owner && at(35).Epoch != at(37).Epoch, "return transfer")
	must(at(22).ActionNonce != at(23).ActionNonce, "post replay")
	must(len(trials) == 56, "retry count")
	report := struct {
		Trials   []retryTrial
		Archive  string
		Readings []beforeWallet
		Posts    []effect
	}{trials, walletSHA, rows, result.Posts}
	if path := os.Getenv("OBSERVATIONS"); path != "" {
		f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			t.Fatal(err)
		}
		enc := json.NewEncoder(f)
		err = enc.Encode(report)
		if closeErr := f.Close(); closeErr != nil {
			t.Fatal(closeErr)
		}
		if err != nil {
			t.Fatal(err)
		}
	}
}
