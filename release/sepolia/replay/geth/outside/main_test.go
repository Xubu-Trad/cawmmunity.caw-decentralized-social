package main

import (
	"bytes"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// Public, invented test inputs only. These do not establish a role list.
const practiceRound = "1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b"
const practicePin = "43a47d849d33f260e46892a32fed7390c453bc166f5b2f1cdda4b5983ec888ae"
const practiceRoles = `[["0x1b6aad9c7223c4fe22337c07e1f013dade081047","0x0326504acdef17687908931632067ee060accdf76c2068f58797f9462f7cdd53"],["0x6283583f6553d2a0dd9832060dbf81e05e81e37d","0x9de2d8edbc91e1fb63e89656c848f4c17a2961079bad7c28c87dd05e65f67b92"],["0x3655adeb5d875cba5f13fabef324a15d71fc6343","0xe98d90a6a66402a2bf8ea0122d63dc413e33926d491bfba38811dbc6767fc4a5"],["0x0abe9d82ba3ab9d248abd1685880e32fa65b13c4","0xa7850a13582a04d42a06d415442205ee92bf3e0ed18e14626f5d42c6e9fe3f93"]]`

func sample() ([]byte, []byte) {
	dir := "../../block-range/logbook/example/"
	return read(dir+"blocks.ndjson", 8<<20, false), read(dir+"proofs.ndjson", 8<<20, false)
}

func refuses(t *testing.T, fn func()) {
	t.Helper()
	defer func() {
		if recover() == nil {
			t.Fatal("unexpected acceptance")
		}
	}()
	fn()
}
func pack(rows []object, wrapped bool) []byte {
	var out bytes.Buffer
	for i, row := range rows {
		item := encode(row)
		if wrapped {
			item = encode(map[string]any{"jsonrpc": "2.0", "id": i + 1, "result": row})
		}
		out.Write(item)
		out.WriteString("\r\n")
	}
	return out.Bytes()
}
func TestIndependentExample(t *testing.T) {
	b, p := sample()
	if reference("example", practiceRound, []byte(practiceRoles), b, p) != practicePin {
		t.Fatal("disagrees with the JS reader")
	}
	blocks, proofs := lines(b, 12), lines(p, 4)
	slices.Reverse(blocks)
	slices.Reverse(proofs)
	if reference("example", practiceRound, []byte(practiceRoles), pack(blocks, true), pack(proofs, true)) != practicePin {
		t.Fatal("RPC order changed result")
	}
	for _, round := range []string{practiceRound + "1", strings.Repeat("0", 64), strings.ToUpper(practiceRound)} {
		refuses(t, func() { reference("example", round, []byte(practiceRoles), b, p) })
	}
	if reference("example", strings.Repeat("a", 64), []byte(practiceRoles), b, p) == practicePin {
		t.Fatal("reused reference")
	}
	var roles [][]string
	decode([]byte(practiceRoles), &roles)
	roles[1], roles[2] = roles[2], roles[1]
	if reference("example", practiceRound, encode(roles), b, p) == practicePin {
		t.Fatal("role order ignored")
	}
	roles[0] = roles[1]
	refuses(t, func() { reference("example", practiceRound, encode(roles), b, p) })
	refuses(t, func() { reference("trial", practiceRound, []byte(practiceRoles), b, p) })
}
func TestEveryPositionRequired(t *testing.T) {
	b, p := sample()
	run := func(blocks, proofs []object) {
		refuses(t, func() {
			reference("example", practiceRound, []byte(practiceRoles), pack(blocks, false), pack(proofs, false))
		})
	}
	for i := 0; i < 12; i++ {
		blocks, proofs := lines(b, 12), lines(p, 4)
		run(slices.Delete(slices.Clone(blocks), i, i+1), proofs)
		blocks[i]["stateRoot"] = encode("0x" + strings.Repeat("00", 32))
		run(blocks, proofs)
		blocks[i] = blocks[(i+1)%12]
		run(blocks, proofs)
	}
	for i := 0; i < 4; i++ {
		blocks, proofs := lines(b, 12), lines(p, 4)
		run(blocks, slices.Delete(slices.Clone(proofs), i, i+1))
		proofs[i] = proofs[(i+1)%4]
		run(blocks, proofs)
		for key, value := range map[string]any{"codeHash": "0x" + strings.Repeat("de", 32),
			"storageHash": "0x" + strings.Repeat("67", 32), "balance": "0x75", "nonce": "0x98",
			"address": "0x" + strings.Repeat("07", 20), "storageProof": []int{1}, "accountProof": []string{"0x00"}} {
			changed := lines(p, 4)
			changed[i][key] = encode(value)
			run(blocks, changed)
		}
		for _, method := range []string{"repeat", "omit", "extra"} {
			changed := lines(p, 4)
			var path []string
			decode(changed[i]["accountProof"], &path)
			switch method {
			case "repeat":
				path = append(path, path[0])
			case "omit":
				path = path[1:]
			case "extra":
				path = append(path, "0xab")
			}
			changed[i]["accountProof"] = encode(path)
			run(blocks, changed)
		}
	}
}
func TestNoUnsupportedInput(t *testing.T) {
	b, p := sample()
	for _, bad := range []string{
		`{"number":"0x1","number":"0x2"}`, `{"a":{"x":1,"\u0078":2}}`,
		`{"jsonrpc":"2.0","error":null,"result":{}}`, `{"jsonrpc":"1.0","result":{}}`, `{"result":{}}`,
		`{"a":1}{"a":1}`, `{"a":1} null`, `[]`, `null`, strings.Repeat("[", 10) + strings.Repeat("]", 10),
		string([]byte{255}), strings.Repeat("a", 1100*1024+1),
	} {
		refuses(t, func() { lines([]byte(bad), 1) })
	}
	for key, val := range map[string]any{
		"stateRoot": nil, "Number": "0x1", "requestsHash": "0x0", "transactions": []object{{}},
		"withdrawals": []int{1}, "uncles": []int{1}, "nonce": nil, "hash": nil,
	} {
		rows := lines(b, 12)
		rows[0][key] = encode(val)
		refuses(t, func() { reference("example", practiceRound, []byte(practiceRoles), pack(rows, true), p) })
	}
}
func TestPrivateExchange(t *testing.T) {
	b, p := sample()
	dir := t.TempDir()
	save := func(file string, data []byte) string {
		path := filepath.Join(dir, file)
		if e := os.WriteFile(path, data, 0600); e != nil {
			t.Fatal(e)
		}
		return path
	}
	pinFile := filepath.Join(dir, "reference")
	args := []string{"reference", "example", save("round", []byte(practiceRound+"\n")), save("roles", []byte(practiceRoles)),
		save("chain", b), save("programs", p), pinFile}
	run(args)
	st, e := os.Stat(pinFile)
	if e != nil || st.Mode().Perm() != 0600 || string(read(pinFile, 66, true)) != practicePin+"\n" {
		t.Fatal("private output")
	}
	refuses(t, func() { run(args) })
	args[0] = "match"
	run(args)
	args[6] = save("other", []byte(strings.Repeat("6", 64)))
	refuses(t, func() { run(args) })
	args[6] = pinFile
	if e := os.Chmod(pinFile, 0644); e != nil {
		t.Fatal(e)
	}
	refuses(t, func() { run(args) })
	if e := os.Chmod(pinFile, 0600); e != nil {
		t.Fatal(e)
	}
	link := filepath.Join(dir, "linked")
	if e := os.Symlink(pinFile, link); e != nil {
		t.Fatal(e)
	}
	args[6] = link
	refuses(t, func() { run(args) })
	refuses(t, func() { read(dir, 8192, false) })
	refuses(t, func() { run(append(args, "username")) })
}
