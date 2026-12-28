//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"
	"encoding/json"
)

// Field order is part of the two pre-existing JSON interchange hashes.
// False flags stay explicit. A match does not turn any of them on.
type heldReport struct {
	Scope                          string `json:"scope"`
	Blocks                         int    `json:"blocks"`
	ReceiptCount                   int    `json:"receiptCount"`
	Reverted                       int    `json:"reverted"`
	Names                          int    `json:"names"`
	Posts                          int    `json:"posts"`
	Actions                        int    `json:"actions"`
	Transfers                      int    `json:"transfers"`
	FundedWriterTransfers          int    `json:"fundedWriterTransfers"`
	PositiveFiveComponentTransfers int    `json:"positiveFiveComponentTransfers"`
	TerminalSlots                  int    `json:"terminalSlots"`
	StoragePoint                   int    `json:"storagePoint"`
	CompleteReceiptHistoryCompared bool   `json:"completeReceiptHistoryCompared"`
	TerminalValuesCompared         bool   `json:"terminalValuesCompared"`
	SelectedNameRequested          bool   `json:"selectedNameRequested"`
	AllHeightsStorageChecked       bool   `json:"allHeightsStorageChecked"`
	EligibleForWitness             bool   `json:"eligibleForWitness"`
	BuilderOutageProved            bool   `json:"builderOutageProved"`
	SigningEnabled                 bool   `json:"signingEnabled"`
	TransactionReplay              bool   `json:"transactionReplay"`
	TransactionAssociation         bool   `json:"transactionAssociation"`
	PublicFinality                 bool   `json:"publicFinality"`
	InitialTrustEstablished        bool   `json:"initialTrustEstablished"`
	IndependentCustody             bool   `json:"independentCustody"`
	SigningAuthorityRecovered      bool   `json:"signingAuthorityRecovered"`
}
type heldSummary struct {
	Report            heldReport     `json:"report"`
	Accounts          []heldPosition `json:"accounts"`
	Changes           []heldChange   `json:"changes"`
	Events            []heldSocial   `json:"events"`
	Transfers         []heldMove     `json:"transfers"`
	ProgramAndHistory string         `json:"programAndHistory"`
	Pool              heldPool       `json:"pool"`
	Issued            string         `json:"issued"`
	Deposited         string         `json:"deposited"`
	Withdrawn         string         `json:"withdrawn"`
	Surplus           string         `json:"surplus"`
	WalletTokens      string         `json:"walletTokens"`
}

type heldResult struct {
	stops     []heldStop
	handovers int
	summary   heldSummary
}

// JSON.stringify does not HTML-escape post text. Convert the two literal
// separator escapes emitted by encoding/json, leaving escaped backslashes
// alone (the text six characters backslash-u-2-0-2-8 is not a separator).
func heldJSON(x any) []byte {
	var buf bytes.Buffer
	encoder := json.NewEncoder(&buf)
	encoder.SetEscapeHTML(false)
	must(encoder.Encode(x) == nil, "serialization")
	b := bytes.TrimSuffix(buf.Bytes(), []byte{'\n'})
	out := make([]byte, 0, len(b))
	for i := 0; i < len(b); i++ {
		if b[i] == '\\' {
			if i+5 < len(b) && string(b[i+1:i+5]) == "u202" && (b[i+5] == '8' || b[i+5] == '9') {
				out = append(out, 0xe2, 0x80, 0xa8+(b[i+5]-'8'))
				i += 5
				continue
			}
			out = append(out, b[i])
			i++
		}
		out = append(out, b[i])
	}
	return out
}

func (s heldSet) verify() heldResult {
	m := s.metadata()
	s.checkBytes(m)
	headers := s.blockHeaders(m)
	batches := heldBatches(s.ordinary[2], m.last.height)
	b := heldNew(m)
	var result heldResult
	lookup := map[int]heldStop{}
	var steps [][]any
	gas := uint64(0)
	for n := 1; n <= m.last.height; n++ {
		h := headers[n]
		gas += h.GasUsed
		must(gas <= 500000000, "gas limit")
		for index, r := range heldReceipts(h, batches[n]) {
			b.apply(n, index, h.Hash(), r)
		}
		i := len(result.stops)
		if n != m.heights[i] {
			continue
		}
		raw := s.earlier[n]
		if n == m.last.height {
			raw = s.ordinary[4]
		}
		table := heldStorage(raw, h.Root, m.roles, m.counts[i])
		stop := b.snapshot(n, h.Hash(), m.counts[i], table)
		lookup[n] = stop
		result.stops = append(result.stops, stop)
		steps = append(steps, []any{n, stop.head, stop.count, stop.positions})
	}
	last := lookup[m.last.height]
	required := map[int]bool{last.height: true}
	positive := 0
	for _, change := range b.changes {
		if !change.Funded || !change.Writer {
			continue
		}
		result.handovers++
		required[change.Height-1] = true
		required[change.Height] = true
		heldHandoff(lookup[change.Height-1].account(change.Token), lookup[change.Height].account(change.Token), change)
		if change.positive() {
			positive++
		}
	}
	must(positive > 0 && len(required) == len(result.stops), "exact transfer coverage")
	report := heldReport{Scope: "LOCAL_RANGE_COMPARISON_ONLY", Blocks: m.last.height, ReceiptCount: b.receipts,
		Reverted: b.failed, Names: len(b.names), Posts: len(b.publications), Actions: len(b.events), Transfers: len(b.changes),
		FundedWriterTransfers: result.handovers, PositiveFiveComponentTransfers: positive,
		TerminalSlots: last.count, StoragePoint: last.height, CompleteReceiptHistoryCompared: true, TerminalValuesCompared: true}
	result.summary = heldSummary{report, last.positions, b.changes, b.events, b.transfers, m.last.reference, last.pool,
		b.issued.String(), b.deposited.String(), b.withdrawn.String(), b.surplus.String(), b.balance(b.wallet).String()}
	must(heldDigest(heldJSON([]any{"caw/local-range-result/1", m.last.round, result.summary})) == m.result, "ordinary result")
	must(heldDigest(heldJSON([]any{heldDomain, "accounts", s.outside, result.summary, steps})) == m.compared, "handover result")
	return result
}
