//go:build windows && amd64

package main

import (
	"archive/zip"
	"bytes"
	"context"
	_ "embed"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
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

type localServer struct {
	srv      *http.Server
	baseURL  string
	exeDir   string
	entries  map[string]assetEntry
	bootTime time.Time
	onHit    func(rel string, status int)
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

	ls := &localServer{
		baseURL:  "http://" + ln.Addr().String(),
		exeDir:   exeDir,
		entries:  entries,
		bootTime: time.Now(),
	}

	mux := http.NewServeMux()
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

func (ls *localServer) Close() {
	if ls == nil || ls.srv == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
	defer cancel()
	_ = ls.srv.Shutdown(ctx)
}
