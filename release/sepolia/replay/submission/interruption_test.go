// Exercise a carrier loss across a restart with the same reviewed fixture.
// Only touches previously archived, local Issue 6 messages. Nothing signs or broadcasts.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/ethereum/go-ethereum/common"
)

type handoffRow struct {
	Index               int
	First, Case, Review string
	Forwarded           int
	Trial               *retryTrial
}

func TestArchiveInterruption(t *testing.T) {
	file := os.Getenv("CAW_PIPE_WALLET")
	if file == "" {
		t.Skip("CAW_PIPE_WALLET absent, interruption exercise NOT RUN")
	}
	must(filepath.IsAbs(file) && onlyLocalPipe(), "offline Linux only")
	pack := load(file, walletSHA, "issue6-e01/")
	source := parse[[]row](pack.read("TRANSACTIONS"))
	items := walletItems()
	var n, settled, reverted, noReceipt int
	var out []handoffRow
	original := replayObserved(6, pack, func(i int, w *world, probe, sender common.Address, label string) {
		op := decode(source[i])
		if op.tx.To() == nil || *op.tx.To() != probe {
			return
		}
		q := items[n]
		raw := value(op.tx.MarshalBinary())
		must(q.Index == i && q.Tx == op.tx.Hash().Hex() && op.label == label && op.sender == sender &&
			q.At == op.when && q.End == terms(op).Deadline && terms(op).ValidAfter <= q.At &&
			q.End > q.At+1 && q.End+1 > q.End, "reviewed interval")
		before := observeWallet(i, w, probe, sender, label)
		path := filepath.Join(t.TempDir(), "before-stop")
		must(fresh(path, value(json.Marshal(q))), "retain intent")
		for _, node := range []bool{true, false} {
			first := "go"
			if node {
				first = "node"
			}
			for _, name := range []string{"no-arrival", "direct", "other-first", "at-deadline", "late", "too-late-to-start"} {
				// Both an acknowledgement without a delivery and a delivery
				// without an acknowledgement have to survive the handoff.
				firstMode, secondMode := "silent", "empty"
				switch name {
				case "direct", "too-late-to-start":
					firstMode = "refuse"
				case "other-first":
					firstMode, secondMode = "lost", "lost"
				case "at-deadline":
					firstMode = "lost"
				case "late":
					secondMode = "pass"
				}
				a := pipeTry(node, firstMode, q, q.At, raw)
				held := parse[walletItem](value(os.ReadFile(path)))
				must(q == held && before == observeWallet(i, w, probe, sender, label), "review changed")
				b := pipeTry(!node, secondMode, held, held.End-1, source[i].Raw)
				var chosen []byte
				forwarded := 0
				if len(a) > 0 {
					forwarded++
				}
				if len(b) > 0 {
					forwarded++
				}
				at := held.End - 1
				switch name {
				case "no-arrival", "too-late-to-start":
					must(forwarded == 0, "unexpected arrival")
					if name == "too-late-to-start" {
						must(len(pipeTry(!node, "pass", held, held.End, raw)) == 0, "late carrier")
					}
					// There is no inclusion observation. A sender may not
					// present a zero fee, a revert or an unchanged balance.
					out = append(out, handoffRow{i, first, name, held.Review, 0, nil})
					noReceipt++
					continue
				case "direct":
					// Bypass both carriers only in this isolated executor.
					// Read the exact public bytes independently from the local
					// fixture. No new envelope, payer, key or submission path.
					must(forwarded == 0 && at >= held.At && at < held.End, "no carrier bytes")
					chosen = value(decode(source[i]).tx.MarshalBinary())
				case "other-first":
					must(forwarded == 2 && bytes.Equal(a, b), "different duplicate")
					chosen = b
				case "at-deadline":
					must(forwarded == 1 && len(b) == 0, "first pending")
					at = held.End
					chosen = a
				case "late":
					must(forwarded == 1 && len(a) == 0, "replacement pending")
					at = held.End + 1
					chosen = b
				}
				must(bytes.Equal(raw, chosen), "substitution")
				r := source[i]
				r.Raw = chosen
				// forceRetry applies the first inclusion then attempts the
				// exact duplicate, demanding rejection and an identical root.
				x := forceRetry(i, w, probe, decode(r), at)
				must(x.Attempt == held.Tx && x.NativeWei != "0" && x.Duplicate == "REJECTED_OLD_NATIVE_NONCE", "receipt or duplicate")
				if x.Outcome == "SETTLED" {
					must(at < held.End, "expired settlement")
					settled++
				} else {
					must(x.Outcome == "REVERTED" && x.Charge == "0" && x.ID2 == "0" && x.ID3 == "0" && x.Dust == "0", "revert")
					reverted++
				}
				out = append(out, handoffRow{i, first, name, held.Review, forwarded, &x})
			}
		}
		n++
	})
	must(n == 14 && len(out) == 168 && settled == 24 && reverted == 88 && noReceipt == 56, "case counts")
	must(original.ExactReceipts == 42 && original.Transactions == 43 && original.Gate != nil &&
		original.Gate.Recorded == 36800 && original.Gate.Empty == 46000, "opening still unresolved")
	fmt.Printf("INTERRUPT %s\n", value(json.Marshal(out)))
}
