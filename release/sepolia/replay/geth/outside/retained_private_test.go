//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"syscall"
	"testing"
	"unicode/utf8"
)

type heldSet struct {
	card, seal, inventory    []byte
	outside, prior, retained string
	ordinary                 [5][]byte
	earlier                  map[int][]byte
}

var heldNames = [5]string{"chain-id.json", "blocks.ndjson", "receipts.ndjson", "proofs.ndjson", "slots.ndjson"}

func heldDigest(raw []byte) string { return fmt.Sprintf("%x", sha256.Sum256(raw)) }

func heldIsolated() {
	interfaces, err := net.Interfaces()
	must(err == nil && os.Geteuid() != 0, "run unprivileged and offline")
	for _, link := range interfaces {
		must(link.Flags&net.FlagLoopback != 0, "non-loopback interface")
	}
}

// Descriptor-relative opens refuse links on every path component. The
// scratch area, files and machine must still be under the holder's control.
func heldOpen(path string, dir bool) *os.File {
	must(filepath.IsAbs(path) && filepath.Clean(path) == path && path != "/" && len(path) < 1600 && utf8.ValidString(path) &&
		!strings.ContainsAny(path, "\r\n\x00\t"), "path")
	const flags = syscall.O_NOFOLLOW | syscall.O_RDONLY | syscall.O_CLOEXEC | syscall.O_NONBLOCK
	fd, err := syscall.Open("/", flags|syscall.O_DIRECTORY, 0)
	must(err == nil, "open root")
	parts := strings.Split(path[1:], "/")
	for i, part := range parts {
		opts := flags
		if dir || i < len(parts)-1 {
			opts |= syscall.O_DIRECTORY
		}
		next, e := syscall.Openat(fd, part, opts, 0)
		syscall.Close(fd)
		must(e == nil, "component")
		fd = next
	}
	return os.NewFile(uintptr(fd), "held")
}

type heldIDs map[[2]uint64]bool

func (ids heldIDs) check(f *os.File, dir bool) os.FileInfo {
	info, err := f.Stat()
	must(err == nil && info.IsDir() == dir && info.Mode().Perm()&0077 == 0, "private input")
	st, ok := info.Sys().(*syscall.Stat_t)
	must(ok && st != nil && int(st.Uid) == os.Geteuid() && (dir || (info.Mode().IsRegular() && st.Nlink == 1)), "owned input")
	key := [2]uint64{uint64(st.Dev), uint64(st.Ino)}
	must(!ids[key], "aliased input")
	ids[key] = true
	return info
}

func (ids heldIDs) data(f *os.File, max int64) []byte {
	info := ids.check(f, false)
	must(info.Size() > 0 && info.Size() <= max, "size")
	b, e := io.ReadAll(io.LimitReader(f, max+1))
	end, e2 := f.Stat()
	must(e == nil && e2 == nil && info.Size() == int64(len(b)) && end.Size() == info.Size() && info.ModTime() == end.ModTime(), "changed")
	return b
}
func (ids heldIDs) file(path string, max int64) []byte {
	f := heldOpen(path, false)
	defer f.Close()
	return ids.data(f, max)
}
func (ids heldIDs) pin(path string) string {
	raw := ids.file(path, 66)
	p := string(bytes.TrimSuffix(bytes.TrimSuffix(raw, []byte("\n")), []byte("\r")))
	must(pin(p), "pin")
	return p
}
func (ids heldIDs) exactDir(path string, names []string) {
	f := heldOpen(path, true)
	defer f.Close()
	ids.check(f, true)
	got, err := f.Readdirnames(len(names) + 1)
	must((err == nil || err == io.EOF) && len(got) == len(names), "folder")
	want := append([]string{}, names...)
	sort.Strings(got)
	sort.Strings(want)
	for i, v := range want {
		must(got[i] == v, "unexpected files")
	}
}

func heldRead(input *os.File) heldSet {
	heldIsolated()
	ids := heldIDs{}
	var path []string
	decode(ids.data(input, 32768), &path)
	must(len(path) == 8, "eight inputs")
	for i, p := range path {
		for _, q := range path[:i] {
			must(!strings.HasPrefix(p+"/", q+"/") && !strings.HasPrefix(q+"/", p+"/"), "overlap")
		}
	}
	s := heldSet{outside: ids.pin(path[1]), prior: ids.pin(path[4]), retained: ids.pin(path[7]),
		card: ids.file(path[0], 4096), seal: ids.file(path[3], 1024), inventory: ids.file(path[6], 4096), earlier: map[int][]byte{}}
	meta := s.metadata()
	ids.exactDir(path[2], heldNames[:])
	for i, k := range heldNames {
		max := int64(8 << 20)
		if i == 0 {
			max = 64
		}
		s.ordinary[i] = ids.file(filepath.Join(path[2], k), max)
	}
	var names []string
	for _, part := range meta.parts {
		names = append(names, fmt.Sprintf("slots-%d.ndjson", part.height))
	}
	ids.exactDir(path[5], names)
	for i, k := range names {
		part := meta.parts[i]
		s.earlier[part.height] = ids.file(filepath.Join(path[5], k), int64(part.size))
	}
	return s
}

// A private locator file enters through stdin, never through a command line.
// No names, file paths, values or linkable fingerprints appear in the output.
const heldPublicLine = "HELD_LOCAL_ONLY receiptRoots=matched storagePaths=matched attribution=matched walletCounters=observed callHistory=false signedTransactions=false initialTrust=false separateCustody=false outage=false release=false"

func TestHeldArchive(t *testing.T) {
	defer func() {
		if recover() != nil {
			t.Fatal("INCOMPLETE. Check the offline profile, files and retained observations privately.")
		}
	}()
	result := heldRead(os.Stdin).verify()
	must(len(result.stops) >= 2 && result.handovers > 0, "insufficient")
	fmt.Println(heldPublicLine)
}
