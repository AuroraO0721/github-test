//go:build windows && amd64

package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	"context"
	"crypto/sha1"
	_ "embed"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed assets.zip
var embeddedAssetsZip []byte

//go:embed nightshift.ico
var embeddedFavicon []byte

type assetEntry struct {
	file   *zip.File
	offset int64 // >= 0 when stored uncompressed (zero-copy slice into embeddedAssetsZip)
	size   int64
}

type wsClient struct {
	id   string
	room string
	name string
	skin string
	role string
	conn net.Conn
	wmu  sync.Mutex
}

type localServer struct {
	srv      *http.Server
	mux      *http.ServeMux
	baseURL  string
	port     int
	lanPort  int
	exeDir   string
	entries  map[string]assetEntry
	bootTime time.Time
	onHit    func(rel string, status int)

	mu       sync.Mutex
	lanLns   []net.Listener
	hosting  bool
	rooms    map[string]map[string]*wsClient
	seq      int
}

var mimeTypes = map[string]string{
	".html": "text/html; charset=utf-8",
	".js":   "application/javascript; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
	".svg":  "image/svg+xml",
	".mp3":  "audio/mpeg",
	".ogg":  "audio/ogg",
	".wav":  "audio/wav",
	".json": "application/json; charset=utf-8",
	".txt":  "text/plain; charset=utf-8",
}

func startLocalServer() (*localServer, error) {
	zr, err := zip.NewReader(bytes.NewReader(embeddedAssetsZip), int64(len(embeddedAssetsZip)))
	if err != nil {
		return nil, fmt.Errorf("open embedded assets: %w", err)
	}

	entries := make(map[string]assetEntry, len(zr.File))
	for _, f := range zr.File {
		name := strings.TrimPrefix(path.Clean("/"+f.Name), "/")
		ent := assetEntry{
			file:   f,
			offset: -1,
			size:   int64(f.UncompressedSize64),
		}
		if f.Method == zip.Store {
			if off, err := f.DataOffset(); err == nil {
				ent.offset = off
			}
		}
		entries[name] = ent
	}

	exePath, _ := os.Executable()
	exeDir := filepath.Dir(exePath)

	// Prefer a fixed loopback port so localStorage settings & saves persist across launches.
	ln, err := net.Listen("tcp", "127.0.0.1:24819")
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return nil, fmt.Errorf("listen loopback: %w", err)
		}
	}

	_, portStr, _ := net.SplitHostPort(ln.Addr().String())
	portNum, _ := strconv.Atoi(portStr)

	mux := http.NewServeMux()
	ls := &localServer{
		mux:      mux,
		baseURL:  "http://" + ln.Addr().String(),
		port:     portNum,
		lanPort:  portNum,
		exeDir:   exeDir,
		entries:  entries,
		bootTime: time.Now(),
		rooms:    make(map[string]map[string]*wsClient),
	}

	mux.HandleFunc("/api/netinfo", ls.handleNetInfo)
	mux.HandleFunc("/api/room/open", ls.handleRoomOpen)
	mux.HandleFunc("/api/room/close", ls.handleRoomClose)
	mux.HandleFunc("/ws", ls.handleWS)
	mux.HandleFunc("/", ls.handleRequest)

	ls.srv = &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		_ = ls.srv.Serve(ln)
	}()

	return ls, nil
}

func (ls *localServer) handleRequest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}

	clean := path.Clean("/" + r.URL.Path)
	rel := strings.TrimPrefix(clean, "/")
	if rel == "" {
		rel = "index.html"
	}

	if rel == "favicon.ico" {
		if ls.onHit != nil {
			ls.onHit("EMBED:"+rel, http.StatusOK)
		}
		w.Header().Set("Content-Type", "image/x-icon")
		w.Header().Set("Cache-Control", "public, max-age=86400")
		_, _ = w.Write(embeddedFavicon)
		return
	}

	ext := strings.ToLower(path.Ext(rel))
	ct := mimeTypes[ext]
	if ct == "" {
		ct = "application/octet-stream"
	}

	// Optional external override for assets/ placed next to 夜班.exe
	// (e.g. dropping assets/audio/radio.mp3 or assets/tex/real_prod/01.jpg beside the EXE).
	if strings.HasPrefix(rel, "assets/") && ls.exeDir != "" {
		diskPath := filepath.Join(ls.exeDir, filepath.FromSlash(rel))
		relCheck, err := filepath.Rel(ls.exeDir, diskPath)
		if err == nil && !strings.HasPrefix(relCheck, "..") {
			if st, err := os.Stat(diskPath); err == nil && !st.IsDir() {
				if ls.onHit != nil {
					ls.onHit("DISK:"+rel, http.StatusOK)
				}
				w.Header().Set("Content-Type", ct)
				w.Header().Set("Cache-Control", "no-store")
				http.ServeFile(w, r, diskPath)
				return
			}
		}
	}

	ent, ok := ls.entries[rel]
	if !ok {
		if ls.onHit != nil {
			ls.onHit("MISS:"+rel, http.StatusNotFound)
		}
		http.NotFound(w, r)
		return
	}
	if ls.onHit != nil {
		ls.onHit("EMBED:"+rel, http.StatusOK)
	}

	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "no-cache")

	// Zero-copy ServeContent for stored binary media (supports HTTP Range for MP3 audio).
	if ent.offset >= 0 && ent.offset+ent.size <= int64(len(embeddedAssetsZip)) {
		slice := embeddedAssetsZip[ent.offset : ent.offset+ent.size]
		http.ServeContent(w, r, path.Base(rel), ls.bootTime, bytes.NewReader(slice))
		return
	}

	// Deflate-compressed text/JS/HTML entries.
	rc, err := ent.file.Open()
	if err != nil {
		http.Error(w, "Internal Error", http.StatusInternalServerError)
		return
	}
	defer rc.Close()

	data, err := io.ReadAll(rc)
	if err != nil {
		http.Error(w, "Internal Error", http.StatusInternalServerError)
		return
	}
	http.ServeContent(w, r, path.Base(rel), ls.bootTime, bytes.NewReader(data))
}

func detectLanIPs() ([]string, string) {
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return nil, "127.0.0.1"
	}
	var ips []string
	seen := map[string]bool{}
	for _, a := range addrs {
		ipNet, ok := a.(*net.IPNet)
		if !ok || ipNet.IP == nil || ipNet.IP.IsLoopback() {
			continue
		}
		v4 := ipNet.IP.To4()
		if v4 == nil {
			continue
		}
		s := v4.String()
		if strings.HasPrefix(s, "169.254.") || seen[s] {
			continue
		}
		seen[s] = true
		ips = append(ips, s)
	}
	// Prioritize Radmin VPN (26.x.x.x), then 192.168.x.x, then 10.x.x.x
	sort.Slice(ips, func(i, j int) bool {
		ri := ipPriority(ips[i])
		rj := ipPriority(ips[j])
		if ri != rj {
			return ri < rj
		}
		return ips[i] < ips[j]
	})
	pref := "127.0.0.1"
	if len(ips) > 0 {
		pref = ips[0]
	}
	return ips, pref
}

func ipPriority(ip string) int {
	if strings.HasPrefix(ip, "26.") {
		return 0
	}
	if strings.HasPrefix(ip, "192.168.") {
		return 1
	}
	if strings.HasPrefix(ip, "10.") {
		return 2
	}
	return 3
}

func writeJSON(w http.ResponseWriter, code int, v interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (ls *localServer) handleNetInfo(w http.ResponseWriter, r *http.Request) {
	ips, pref := detectLanIPs()
	ls.mu.Lock()
	hosting := ls.hosting
	port := ls.lanPort
	ls.mu.Unlock()
	if port == 0 {
		port = ls.port
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"ok":        true,
		"ips":       ips,
		"preferred": pref,
		"port":      port,
		"hosting":   hosting,
		"addr":      fmt.Sprintf("%s:%d", pref, port),
	})
}

func (ls *localServer) closeLanListenersLocked() {
	for _, ln := range ls.lanLns {
		_ = ln.Close()
	}
	ls.lanLns = nil
	ls.hosting = false
	ls.lanPort = ls.port
}

func (ls *localServer) handleRoomOpen(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost && r.Method != http.MethodGet {
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}
	ips, pref := detectLanIPs()
	ls.mu.Lock()
	if !ls.hosting {
		var opened []net.Listener
		usePort := ls.port
		for _, ip := range ips {
			if ln, err := net.Listen("tcp", net.JoinHostPort(ip, strconv.Itoa(ls.port))); err == nil {
				opened = append(opened, ln)
			}
		}
		if len(opened) == 0 {
			if ln, err := net.Listen("tcp", fmt.Sprintf("0.0.0.0:%d", ls.port+1)); err == nil {
				opened = append(opened, ln)
				usePort = ls.port + 1
			} else if ln, err := net.Listen("tcp", "0.0.0.0:0"); err == nil {
				opened = append(opened, ln)
				_, ps, _ := net.SplitHostPort(ln.Addr().String())
				if p, err := strconv.Atoi(ps); err == nil {
					usePort = p
				}
			}
		}
		ls.lanLns = opened
		ls.lanPort = usePort
		ls.hosting = true
		for _, ln := range opened {
			l := ln
			go func() {
				_ = ls.srv.Serve(l)
			}()
		}
	}
	port := ls.lanPort
	ls.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"ok":        true,
		"ips":       ips,
		"preferred": pref,
		"port":      port,
		"hosting":   true,
		"addr":      fmt.Sprintf("%s:%d", pref, port),
	})
}

func (ls *localServer) handleRoomClose(w http.ResponseWriter, r *http.Request) {
	ls.mu.Lock()
	ls.closeLanListenersLocked()
	ls.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "hosting": false})
}

const wsGUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

func (c *wsClient) sendText(payload []byte) error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	n := len(payload)
	var hdr []byte
	if n < 126 {
		hdr = []byte{0x81, byte(n)}
	} else if n < 65536 {
		hdr = []byte{0x81, 126, byte(n >> 8), byte(n)}
	} else {
		hdr = make([]byte, 10)
		hdr[0] = 0x81
		hdr[1] = 127
		binary.BigEndian.PutUint64(hdr[2:], uint64(n))
	}
	if _, err := c.conn.Write(hdr); err != nil {
		return err
	}
	_, err := c.conn.Write(payload)
	return err
}

func (c *wsClient) sendControl(op byte, payload []byte) {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	if len(payload) > 125 {
		payload = payload[:125]
	}
	hdr := []byte{0x80 | (op & 0x0f), byte(len(payload))}
	_, _ = c.conn.Write(hdr)
	if len(payload) > 0 {
		_, _ = c.conn.Write(payload)
	}
}

func readWSFrame(br *bufio.Reader) (byte, []byte, error) {
	var msg []byte
	var firstOp byte
	for {
		b0, err := br.ReadByte()
		if err != nil {
			return 0, nil, err
		}
		b1, err := br.ReadByte()
		if err != nil {
			return 0, nil, err
		}
		fin := (b0 & 0x80) != 0
		op := b0 & 0x0f
		if firstOp == 0 || op != 0 {
			firstOp = op
		}
		masked := (b1 & 0x80) != 0
		ln := uint64(b1 & 0x7f)
		if ln == 126 {
			var ext [2]byte
			if _, err := io.ReadFull(br, ext[:]); err != nil {
				return 0, nil, err
			}
			ln = uint64(binary.BigEndian.Uint16(ext[:]))
		} else if ln == 127 {
			var ext [8]byte
			if _, err := io.ReadFull(br, ext[:]); err != nil {
				return 0, nil, err
			}
			ln = binary.BigEndian.Uint64(ext[:])
		}
		if ln > 4*1024*1024 {
			return 0, nil, fmt.Errorf("frame too large")
		}
		var mask [4]byte
		if masked {
			if _, err := io.ReadFull(br, mask[:]); err != nil {
				return 0, nil, err
			}
		}
		buf := make([]byte, int(ln))
		if ln > 0 {
			if _, err := io.ReadFull(br, buf); err != nil {
				return 0, nil, err
			}
			if masked {
				for i := range buf {
					buf[i] ^= mask[i&3]
				}
			}
		}
		if op == 0x8 || op == 0x9 || op == 0xA {
			return op, buf, nil
		}
		msg = append(msg, buf...)
		if fin {
			return firstOp, msg, nil
		}
	}
}

func (ls *localServer) handleWS(w http.ResponseWriter, r *http.Request) {
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
		http.Error(w, "Expected WebSocket", http.StatusUpgradeRequired)
		return
	}
	key := strings.TrimSpace(r.Header.Get("Sec-WebSocket-Key"))
	if key == "" {
		http.Error(w, "Bad WebSocket Key", http.StatusBadRequest)
		return
	}
	hj, ok := w.(http.Hijacker)
	if !ok {
		http.Error(w, "Hijack Unsupported", http.StatusInternalServerError)
		return
	}
	conn, brw, err := hj.Hijack()
	if err != nil {
		return
	}

	h := sha1.Sum([]byte(key + wsGUID))
	accept := base64.StdEncoding.EncodeToString(h[:])
	resp := "HTTP/1.1 101 Switching Protocols\r\n" +
		"Upgrade: websocket\r\n" +
		"Connection: Upgrade\r\n" +
		"Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
	if _, err := conn.Write([]byte(resp)); err != nil {
		_ = conn.Close()
		return
	}

	q := r.URL.Query()
	room := q.Get("room")
	if room == "" {
		room = "67"
	}
	name := q.Get("name")
	if name == "" {
		name = "MJ"
	}
	skin := q.Get("skin")
	if skin == "" {
		skin = "classic"
	}
	role := q.Get("role")
	if role == "" {
		role = "client"
	}

	ls.mu.Lock()
	ls.seq++
	cid := fmt.Sprintf("p%d", ls.seq)
	c := &wsClient{id: cid, room: room, name: name, skin: skin, role: role, conn: conn}
	rm := ls.rooms[room]
	if rm == nil {
		rm = make(map[string]*wsClient)
		ls.rooms[room] = rm
	}
	var existing []map[string]string
	hostID := ""
	for _, p := range rm {
		if p.role == "host" {
			hostID = p.id
		}
		existing = append(existing, map[string]string{"id": p.id, "name": p.name, "skin": p.skin, "role": p.role})
	}
	if role == "host" {
		hostID = cid
	}
	rm[cid] = c
	others := make([]*wsClient, 0, len(rm))
	for _, p := range rm {
		if p.id != cid {
			others = append(others, p)
		}
	}
	ls.mu.Unlock()

	if wb, err := json.Marshal(map[string]interface{}{
		"t": "welcome", "id": cid, "room": room, "hostId": hostID, "peers": existing,
	}); err == nil {
		_ = c.sendText(wb)
	}
	if jb, err := json.Marshal(map[string]interface{}{
		"t": "peer_join",
		"peer": map[string]string{"id": cid, "name": name, "skin": skin, "role": role},
	}); err == nil {
		for _, p := range others {
			_ = p.sendText(jb)
		}
	}

	defer func() {
		_ = conn.Close()
		ls.mu.Lock()
		var leftPeers []*wsClient
		if rm2 := ls.rooms[room]; rm2 != nil {
			delete(rm2, cid)
			for _, p := range rm2 {
				leftPeers = append(leftPeers, p)
			}
			if len(rm2) == 0 {
				delete(ls.rooms, room)
			}
		}
		ls.mu.Unlock()
		if lb, err := json.Marshal(map[string]interface{}{"t": "peer_leave", "id": cid}); err == nil {
			for _, p := range leftPeers {
				_ = p.sendText(lb)
			}
		}
	}()

	for {
		op, payload, err := readWSFrame(brw.Reader)
		if err != nil {
			return
		}
		if op == 0x8 {
			c.sendControl(0x8, nil)
			return
		}
		if op == 0x9 {
			c.sendControl(0xA, payload)
			continue
		}
		if op != 0x1 {
			continue
		}
		var m map[string]interface{}
		if err := json.Unmarshal(payload, &m); err != nil {
			continue
		}
		m["from"] = cid
		to, _ := m["to"].(string)
		out, err := json.Marshal(m)
		if err != nil {
			continue
		}
		ls.mu.Lock()
		var targets []*wsClient
		if rm2 := ls.rooms[room]; rm2 != nil {
			if to != "" {
				if p := rm2[to]; p != nil {
					targets = append(targets, p)
				}
			} else {
				for _, p := range rm2 {
					if p.id != cid {
						targets = append(targets, p)
					}
				}
			}
		}
		ls.mu.Unlock()
		for _, p := range targets {
			_ = p.sendText(out)
		}
	}
}

func (ls *localServer) Close() {
	if ls == nil || ls.srv == nil {
		return
	}
	ls.mu.Lock()
	ls.closeLanListenersLocked()
	ls.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
	defer cancel()
	_ = ls.srv.Shutdown(ctx)
}
