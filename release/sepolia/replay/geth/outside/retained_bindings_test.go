//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"
	"encoding/json"
	"strings"

	"github.com/ethereum/go-ethereum/core/types"
)

const heldDomain = "caw/local-funded-edges/1"

type heldObservation struct {
	height                int
	tip, round, reference string
}

type heldPart struct {
	height, size int
	digest       string
}
type heldMeta struct {
	origin                   string
	roles                    [][]string
	first, last              heldObservation
	parts                    []heldPart
	counts, heights          []int
	backup, result, compared string
}

func heldCanonical(raw []byte, x any) {
	decode(raw, x)
	must(bytes.Equal(raw, append(encode(x), '\n')), "canonical record")
}

func (s heldSet) metadata() heldMeta {
	must(heldDigest(s.card) == s.outside && heldDigest(s.seal) == s.prior && heldDigest(s.inventory) == s.retained, "retained inputs")
	var card struct {
		Schema string            `json:"schema"`
		Origin string            `json:"origin"`
		Roles  [][]string        `json:"roles"`
		First  []json.RawMessage `json:"first"`
		Last   []json.RawMessage `json:"last"`
	}
	heldCanonical(s.card, &card)
	must(card.Schema == heldDomain && len(card.Roles) == 4 && strings.HasPrefix(card.Origin, "0x"), "card")
	seen := map[string]bool{}
	unique := func(v string) { must(pin(v) && !seen[v], "distinct value"); seen[v] = true }
	binding := sha([]any{"caw/local-storage/1", card.Roles})
	for _, v := range []string{s.outside, s.prior, s.retained, card.Origin[2:], binding} {
		unique(v)
	}
	point := func(row []json.RawMessage) heldObservation {
		must(len(row) == 4, "point")
		var p heldObservation
		decode(row[0], &p.height)
		decode(row[1], &p.tip)
		decode(row[2], &p.round)
		decode(row[3], &p.reference)
		unique(p.tip)
		unique(p.round)
		unique(p.reference)
		must(p.height >= 5 && p.height <= 4096 &&
			sha([]any{"caw/local-range/1", p.round, 11155111, card.Origin, p.height, "0x" + p.tip, binding}) == p.reference, "point binding")
		must(bytes.Equal(encode(row), encode([]any{p.height, p.tip, p.round, p.reference})), "point bytes")
		return p
	}
	m := heldMeta{origin: card.Origin, roles: card.Roles}
	m.first = point(card.First)
	m.last = point(card.Last)
	must(m.first.height < m.last.height, "observation order")
	var seal struct {
		Schema    string `json:"schema"`
		Reference string `json:"reference"`
		Backup    string `json:"backup"`
		Result    string `json:"result"`
	}
	heldCanonical(s.seal, &seal)
	must(seal.Schema == "caw/local-range-receipt/1" && seal.Reference == m.last.reference && pin(seal.Result) && pin(seal.Backup), "range receipt")
	m.backup = seal.Backup
	m.result = seal.Result
	var supplement struct {
		Schema    string              `json:"schema"`
		Scope     string              `json:"scope"`
		Inventory [][]json.RawMessage `json:"inventory"`
		Counts    []int               `json:"counts"`
		Compared  string              `json:"compared"`
	}
	heldCanonical(s.inventory, &supplement)
	must(supplement.Schema == heldDomain && len(supplement.Inventory) > 0 && len(supplement.Inventory) <= 7 &&
		len(supplement.Counts) == len(supplement.Inventory)+1 && pin(supplement.Compared), "edge receipt")
	total, prior := 0, m.first.height-1
	for _, r := range supplement.Inventory {
		must(len(r) == 3, "entry")
		var part heldPart
		decode(r[0], &part.height)
		decode(r[1], &part.size)
		decode(r[2], &part.digest)
		must(part.height > prior && part.height < m.last.height && part.size > 0 && part.size <= 8<<20 && pin(part.digest) &&
			bytes.Equal(encode(r), encode([]any{part.height, part.size, part.digest})), "edge")
		total += part.size
		must(total <= 32<<20, "budget")
		prior = part.height
		m.parts = append(m.parts, part)
		m.heights = append(m.heights, prior)
	}
	m.heights = append(m.heights, m.last.height)
	m.counts = supplement.Counts
	m.compared = supplement.Compared
	for _, n := range m.counts {
		must(n > 0 && n <= 1024, "key count")
	}
	must(supplement.Scope == sha([]any{heldDomain, "recording", s.outside, s.prior, m.heights}), "scope")
	return m
}

func (s heldSet) checkBytes(m heldMeta) {
	var files [][]any
	for i, k := range heldNames {
		raw := s.ordinary[i]
		must(len(raw) > 0 && len(raw) <= 8<<20, "ordinary size")
		must(bytes.Count(raw, []byte{'\n'}) <= 16384, "line budget")
		files = append(files, []any{k, len(raw), heldDigest(raw)})
	}
	must(m.backup == sha([]any{"caw/held-range/1", files}), "ordinary files")
	var chainID string
	decode(s.ordinary[0], &chainID)
	must(chainID == "0xaa36a7" && len(s.earlier) == len(m.parts), "local profile")
	for _, p := range m.parts {
		raw := s.earlier[p.height]
		must(len(raw) == p.size && heldDigest(raw) == p.digest, "early proof bytes")
	}
}

// The ordered role binding matters even if two programs have the same code.
func (s heldSet) blockHeaders(m heldMeta) []*types.Header {
	rows := lines(s.ordinary[1], m.last.height)
	last := chainAt(rows, m.origin, true)
	must(last.Hash().Hex() == "0x"+m.last.tip, "held end")
	headers := make([]*types.Header, len(rows)+1)
	for _, row := range rows {
		var h types.Header
		decode(encode(row), &h)
		must(string(h.Extra) != "CAW/DERIVED-PRACTICE/1", "derived practice only")
		headers[h.Number.Uint64()] = &h
	}
	must(headers[m.first.height].Hash().Hex() == "0x"+m.first.tip, "earlier tip")
	programs := lines(s.ordinary[3], 4)
	prove(last.Root, m.roles, programs)
	return headers
}
