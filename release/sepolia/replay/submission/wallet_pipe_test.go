// Fixed local histories only. Both couriers receive a pipe, an opaque
// cost-review pin and a clock. Neither receives the archive or an endpoint.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"testing"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
)

type walletItem struct {
	Index      int
	Review, Tx string
	At, End    uint64
}

func onlyLocalPipe() bool {
	adapters, err := net.Interfaces()
	if err != nil || runtime.GOOS != "linux" {
		return false
	}
	for _, a := range adapters {
		if a.Flags&net.FlagLoopback == 0 {
			return false
		}
	}
	return true
}

func walletItems() []walletItem {
	b := value(os.ReadFile("wallet-pipes.json"))
	must(fmt.Sprintf("%x", sha256.Sum256(b)) == "8204f7a94d4202803de5c0ae62161cfe7a5c707c0bd23f303fe4d1d0ec7f3d8b", "review file")
	items := parse[[]walletItem](b)
	must(len(items) == 14, "whole list")
	return items
}

// A second implementation of the pipe. No inherited archive paths.
// The sender's answer and the executor's arrival use separate channels.
func TestWalletPipeChild(t *testing.T) {
	mode := os.Getenv("CAW_FIXTURE_PIPE")
	if mode == "" {
		return
	}
	at, err := strconv.ParseUint(os.Getenv("CAW_FIXTURE_TIME"), 10, 64)
	if err != nil || !onlyLocalPipe() {
		os.Exit(2)
	}
	tx := ""
	for _, item := range walletItems() {
		if item.Review == os.Getenv("CAW_FIXTURE_REVIEW") && item.At <= at && at < item.End {
			tx = item.Tx
		}
	}
	if tx == "" {
		os.Exit(2)
	}
	if mode == "refuse" {
		os.Exit(20)
	}
	b, err := io.ReadAll(io.LimitReader(os.Stdin, 65536))
	if err != nil || len(b) < 2 || len(b) >= 65536 || b[0] != 2 || crypto.Keccak256Hash(b).Hex() != tx {
		os.Exit(2)
	}
	switch mode {
	case "silent":
		os.Exit(21)
	case "empty":
	case "lost", "pass":
		if n, err := os.Stdout.Write(b); err != nil || n != len(b) {
			os.Exit(2)
		}
		if mode == "lost" {
			os.Exit(22)
		}
	default:
		os.Exit(2)
	}
	if n, e := io.WriteString(os.Stderr, tx); e != nil || n != 66 {
		os.Exit(2)
	}
	os.Exit(0)
}

func pipeTry(node bool, mode string, q walletItem, at uint64, input []byte) []byte {
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	clock := strconv.FormatUint(at, 10)
	cmd := exec.CommandContext(ctx, value(os.Executable()), "-test.run=^TestWalletPipeChild$")
	if node {
		cmd = exec.CommandContext(ctx, "node", "wallet-pipe.mjs", mode, q.Review, clock)
	}
	cmd.Env = []string{"CAW_FIXTURE_PIPE=" + mode, "CAW_FIXTURE_REVIEW=" + q.Review, "CAW_FIXTURE_TIME=" + clock}
	var output, reply bytes.Buffer
	cmd.Stdin = bytes.NewReader(input)
	cmd.Stdout = &output
	cmd.Stderr = &reply
	err := cmd.Run()
	must(ctx.Err() == nil && cmd.ProcessState != nil, "worker did not start")
	code := cmd.ProcessState.ExitCode()
	must((err == nil) == (code == 0), "exit state")
	if at < q.At || at >= q.End || crypto.Keccak256Hash(input).Hex() != q.Tx {
		must(code == 2 && output.Len() == 0 && reply.Len() == 0, "bad input must not reach executor")
		return nil
	}
	want := map[string]int{"refuse": 20, "silent": 21, "lost": 22, "empty": 0, "pass": 0}
	message := ""
	if mode == "empty" || mode == "pass" {
		message = q.Tx
	}
	must(code == want[mode] && reply.String() == message, "reply channel")
	if mode == "pass" || mode == "lost" {
		must(bytes.Equal(output.Bytes(), input), "exact delivery")
	} else {
		must(output.Len() == 0, "undisclosed forwarding")
	}
	return output.Bytes()
}

type routeMeasurement struct {
	First, Failure string
	Copies         int
	Trial          retryTrial
}

func TestArchivedWalletPipes(t *testing.T) {
	file := os.Getenv("CAW_PIPE_WALLET")
	if file == "" {
		t.Skip("CAW_PIPE_WALLET missing, transport and execution NOT RUN")
	}
	must(filepath.IsAbs(file) && onlyLocalPipe(), "offline Linux only")
	pack := load(file, walletSHA, "issue6-e01/")
	source := parse[[]row](pack.read("TRANSACTIONS"))
	items := walletItems()
	var n, settled, repeated, failures int
	report := []routeMeasurement{}
	result := replayObserved(6, pack, func(i int, w *world, probe, sender common.Address, label string) {
		op := decode(source[i])
		if op.tx.To() == nil || *op.tx.To() != probe {
			return
		}
		chosen := items[n]
		raw := value(op.tx.MarshalBinary())
		must(chosen.Index == i && chosen.Tx == op.tx.Hash().Hex() && op.label == label && op.sender == sender &&
			chosen.At == op.when && chosen.End == terms(op).Deadline && terms(op).ValidAfter <= op.when,
			"reviewed fixture only")
		watched := observeWallet(i, w, probe, sender, label)
		path := filepath.Join(t.TempDir(), "intent")
		must(fresh(path, value(json.Marshal(chosen))), "separate reviewed intent")
		var expected retryTrial
		for _, first := range []bool{true, false} {
			channel := "node"
			if !first {
				channel = "go"
			}
			// Different transaction from the very same public wallet trial.
			// Attempts 22 and 23 even have identical calldata.
			wrong := (n + 1) % len(items)
			if chosen.Index == 23 {
				wrong = n - 1
			}
			pipeTry(first, "pass", chosen, chosen.At, source[items[wrong].Index].Raw)
			pipeTry(first, "pass", chosen, chosen.End, raw)
			failures += 2
			for _, mode := range []string{"refuse", "silent", "empty", "lost"} {
				arrival := pipeTry(first, mode, chosen, chosen.At, raw)
				// Fresh process with no knowledge of the first arrival.
				saved := parse[walletItem](value(os.ReadFile(path)))
				must(saved == chosen && observeWallet(i, w, probe, sender, label) == watched, "changed review")
				second := pipeTry(!first, "pass", saved, saved.End-1, source[i].Raw)
				// Only the isolated executor can observe the first delivery.
				// If it arrived it is first in this chosen local order.
				copies := 1
				at := saved.End - 1
				delivered := second
				if len(arrival) != 0 {
					must(bytes.Equal(arrival, second), "second payer")
					delivered = arrival
					at = saved.At
					copies++
					repeated++
				}
				r := source[i]
				r.Raw = delivered
				executed := forceRetry(i, w, probe, decode(r), at)
				must(executed.Duplicate == "REJECTED_OLD_NATIVE_NONCE" && executed.Attempt == chosen.Tx, "one charge")
				report = append(report, routeMeasurement{channel, mode, copies, executed})
				if executed.Outcome == "SETTLED" {
					settled++
				}
				executed.At = chosen.At
				if expected.Index == 0 {
					expected = executed
				}
				must(expected == executed, "delivery order changed charges or state")
			}
		}
		n++
	})
	must(n == 14 && len(report) == 112 && settled == 48 && repeated == 28 && failures == 56, "case counts")
	must(result.ExactReceipts == 42 && result.Transactions == 43 && result.Gate != nil &&
		result.Gate.Recorded == 36800 && result.Gate.Empty == 46000, "keep unresolved opening")
	fmt.Printf("PIPE %s\n", value(json.Marshal(report)))
}
