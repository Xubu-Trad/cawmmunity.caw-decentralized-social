// Run with a new private directory, no uplink, and no other participants.
// Output is limited to simulated practice. Never use these as witness pins.
package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

func loadFile(path string) ([]byte, error) {
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() > 256<<10 {
		return nil, errors.New("expected a bounded local compiler file")
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	same, err := f.Stat()
	if err != nil || !os.SameFile(same, info) {
		return nil, errors.New("compiler file changed")
	}
	return io.ReadAll(io.LimitReader(f, (256<<10)+1))
}

func run(args []string) error {
	if len(args) != 2 || !filepath.IsAbs(args[0]) || !filepath.IsAbs(args[1]) {
		return errors.New("usage: sourcecheck ABSOLUTE_COMPILER_FILE NEW_PRIVATE_DIRECTORY")
	}
	// A private/disconnected namespace only. Do not use a shared host namespace.
	interfaces, err := net.Interfaces()
	if err != nil {
		return err
	}
	for _, i := range interfaces {
		if i.Flags&net.FlagLoopback == 0 {
			return errors.New("practice requires loopback only")
		}
	}
	input, err := loadFile(args[0])
	if err != nil {
		return err
	}
	codes, err := programs(input)
	if err != nil {
		return err
	}
	var nonce common.Hash
	if _, err = rand.Read(nonce[:]); err != nil {
		return err
	}
	a, err := build(codes, nonce)
	if err != nil {
		return err
	}
	defer a.tree.Close()
	roles, err := a.manifest()
	if err != nil {
		return err
	}
	data, err := json.Marshal(roles)
	if err != nil {
		return err
	}
	if err = os.Mkdir(args[1], 0700); err != nil {
		return errors.New("need a new output directory")
	}
	put := func(name string, data []byte) error {
		f, err := os.OpenFile(filepath.Join(args[1], name), os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
		if err != nil {
			return err
		}
		if _, err = f.Write(data); err != nil {
			f.Close()
			return err
		}
		return f.Close()
	}
	if err = put("fiction", a.fiction); err != nil {
		return err
	}
	if err = put("roles", data); err != nil {
		return err
	}
	for name, n := range map[string]int{"parent": 0, "early": early, "end": end} {
		hash := a.blocks[n].h.Hash()
		if err = put(name, []byte(hex.EncodeToString(hash[:]))); err != nil {
			return err
		}
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()
	if err = put("port", []byte(fmt.Sprint(listener.Addr().(*net.TCPAddr).Port))); err != nil {
		return err
	}
	fmt.Println("PRACTICE ONLY. Unsigned in-memory Geth messages. 26 blocks, earlier point 19. Local reads only.")
	server := http.Server{Handler: a.handler(), ReadHeaderTimeout: 2 * time.Second, ReadTimeout: 4 * time.Second, WriteTimeout: 6 * time.Second, IdleTimeout: 5 * time.Second, MaxHeaderBytes: 4096}
	return server.Serve(listener)
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
