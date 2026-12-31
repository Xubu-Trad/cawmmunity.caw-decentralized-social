// Offline, fixed four-post comparison for the fictional funded-name history.
// No expected ID, selected name, claimed sequence number or wallet is an input.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"io"
	"os"
	"unicode/utf8"

	"golang.org/x/crypto/sha3"
)

const (
	trialChain = 11155111
	maxBody    = 8192
	postCount  = 4
)

func word(n uint64) (out [32]byte) {
	binary.BigEndian.PutUint64(out[24:], n)
	return
}

func digest(data []byte) []byte {
	h := sha3.NewLegacyKeccak256()
	h.Write(data)
	return h.Sum(nil)
}

// Parse the actual event data again. Do not round-trip text through a
// string, apply Unicode normalization or include ABI padding in the body.
func publication(pool [20]byte, position uint64, token [32]byte, event []byte) ([]byte, bool) {
	if pool == [20]byte{} || token == [32]byte{} || position == 0 || position > postCount ||
		len(event) < 128 || len(event) > 96+maxBody {
		return nil, false
	}
	n := binary.BigEndian.Uint64(event[88:96])
	if [32]byte(event[32:64]) != word(64) || [32]byte(event[64:96]) != word(n) ||
		n == 0 || n > maxBody || len(event) != 96+32*((int(n)+31)/32) {
		return nil, false
	}
	body, tail := event[96:96+n], event[96+n:]
	if !utf8.Valid(body) || !bytes.Equal(tail, make([]byte, len(tail))) {
		return nil, false
	}
	var abi [6 * 32]byte
	binary.BigEndian.PutUint64(abi[24:32], trialChain)
	copy(abi[44:64], pool[:])
	binary.BigEndian.PutUint64(abi[88:96], position)
	copy(abi[96:128], token[:])
	copy(abi[128:160], event[:32]) // epoch at publication
	copy(abi[160:], digest(body))
	return digest(abi[:]), true
}

// Only return a fresh comparison value after four complete records and EOF.
func check(r io.Reader) []byte {
	take := func(b []byte) bool {
		_, err := io.ReadFull(r, b)
		return err == nil
	}
	var random [32]byte
	var pool [20]byte
	if !take(random[:]) || !take(pool[:]) {
		return nil
	}
	h := sha256.New()
	h.Write(random[:])
	for i := uint64(1); i <= postCount; i++ {
		var token [32]byte
		var size [2]byte
		if !take(token[:]) || !take(size[:]) {
			return nil
		}
		n := int(binary.BigEndian.Uint16(size[:]))
		if n < 128 || n > 96+maxBody || n%32 != 0 {
			return nil
		}
		raw := make([]byte, n)
		if !take(raw) {
			return nil
		}
		id, ok := publication(pool, i, token, raw)
		if !ok {
			return nil
		}
		h.Write(id)
	}
	var extra [1]byte
	if n, err := io.ReadFull(r, extra[:]); n != 0 || err != io.EOF {
		return nil
	}
	return h.Sum(nil)
}

func pipe(f *os.File) bool {
	info, err := f.Stat()
	return err == nil && info.Mode()&os.ModeNamedPipe != 0
}

func main() {
	interfaces, err := os.ReadDir("/sys/class/net")
	if len(os.Args) != 1 || err != nil || len(interfaces) != 1 || interfaces[0].Name() != "lo" ||
		!pipe(os.Stdin) || !pipe(os.Stdout) {
		os.Exit(2)
	}
	result := check(os.Stdin)
	if len(result) != sha256.Size {
		os.Exit(2)
	}
	if n, err := os.Stdout.Write(result); err != nil || n != len(result) {
		os.Exit(2)
	}
}
