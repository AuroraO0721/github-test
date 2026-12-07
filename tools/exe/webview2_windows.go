//go:build windows && amd64

package main

import (
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sync/atomic"
	"syscall"
	"unsafe"
)

// Official Microsoft Authenticode-signed WebView2Loader.dll (win-x64, v1.0.2903.40).
// Unpacked to %LOCALAPPDATA%\NightShift24H\runtime\ and loaded via standard LoadLibraryW.
//
//go:embed WebView2Loader.dll
var embeddedWebView2Loader []byte

const (
	sOK          = 0
	eNoInterface = 0x80004002

	coreWebView2PermissionStateAllow = 1
	coreWebView2KeyEventKindKeyDown  = 0
	coreWebView2KeyEventKindSysDown  = 2

	vkReturn = 0x0D
	vkF11    = 0x7A
	vkMenu   = 0x12
)

type guid struct {
	Data1 uint32
	Data2 uint16
	Data3 uint16
	Data4 [8]byte
}

func guidEqual(a, b *guid) bool {
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

var (
	iidIUnknown = guid{0x00000000, 0x0000, 0x0000, [8]byte{0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46}}

	// Exact IIDs verified against Microsoft.Web.WebView2 1.0.2903.40 WebView2.h
	iidController2           = guid{0xc979903e, 0xd4ca, 0x4228, [8]byte{0x92, 0xeb, 0x47, 0xee, 0x3f, 0xa9, 0x6e, 0xab}}
	iidSettings3             = guid{0xfdb5ab74, 0xaf33, 0x4854, [8]byte{0x84, 0xf0, 0x0a, 0x63, 0x1d, 0xeb, 0x5e, 0xba}}
	iidEnvCompletedHandler   = guid{0x4e8a3389, 0xc9d8, 0x4bd2, [8]byte{0xb6, 0xb5, 0x12, 0x4f, 0xee, 0x6c, 0xc1, 0x4d}}
	iidCtrlCompletedHandler  = guid{0x6c4819f3, 0xc9b7, 0x4260, [8]byte{0x81, 0x27, 0xc9, 0xf5, 0xbd, 0xe7, 0xf6, 0x8c}}
	iidWebMessageHandler     = guid{0x57213f19, 0x00e6, 0x49fa, [8]byte{0x8e, 0x07, 0x89, 0x8e, 0xa0, 0x1e, 0xcb, 0xd2}}
	iidNewWindowHandler      = guid{0xd4c185fe, 0xc81c, 0x4989, [8]byte{0x97, 0xaf, 0x2d, 0x3f, 0xa7, 0xab, 0x56, 0x51}}
	iidPermissionHandler     = guid{0x15e1c6a3, 0xc72a, 0x4df3, [8]byte{0x91, 0xd7, 0xd0, 0x97, 0xfb, 0xec, 0x6b, 0xfd}}
	iidFullScreenHandler     = guid{0xe45d98b1, 0xafef, 0x45be, [8]byte{0x8b, 0xaf, 0x6c, 0x77, 0x28, 0x86, 0x7f, 0x73}}
	iidWindowCloseHandler    = guid{0x5c19e9e0, 0x092f, 0x486b, [8]byte{0xaf, 0xfa, 0xca, 0x82, 0x31, 0x91, 0x30, 0x39}}
	iidAccelKeyHandler       = guid{0xb29c7e28, 0xfa79, 0x41a8, [8]byte{0x8e, 0x44, 0x65, 0x81, 0x1c, 0x76, 0xdc, 0xb2}}
	iidNavCompletedHandler   = guid{0xd33a35bf, 0x1c49, 0x4f98, [8]byte{0x93, 0xab, 0x00, 0x6e, 0x05, 0x33, 0xfe, 0x1c}}
)

type comObject struct {
	vtbl *[64]uintptr
}

func comCall(obj uintptr, index int, args ...uintptr) uintptr {
	vtbl := (*comObject)(unsafe.Pointer(obj)).vtbl
	callArgs := make([]uintptr, 0, len(args)+1)
	callArgs = append(callArgs, obj)
	callArgs = append(callArgs, args...)
	r1, _, _ := syscall.SyscallN(vtbl[index], callArgs...)
	return r1
}

func comQueryInterface(obj uintptr, iid *guid) uintptr {
	var out uintptr
	hr := comCall(obj, 0, uintptr(unsafe.Pointer(iid)), uintptr(unsafe.Pointer(&out)))
	if int32(hr) < 0 {
		return 0
	}
	return out
}

func comRelease(obj uintptr) {
	if obj != 0 {
		comCall(obj, 2)
	}
}

// Generic 4-slot COM event/completion handler (IUnknown + Invoke(this, arg1, arg2)).
type handlerVtbl struct {
	QueryInterface uintptr
	AddRef         uintptr
	Release        uintptr
	Invoke         uintptr
}

type comHandler struct {
	vtbl *handlerVtbl
	iid  *guid
	ref  int32
	fn   func(arg1, arg2 uintptr) uintptr
}

var (
	sharedHandlerVtbl handlerVtbl
	pinnedHandlers    []*comHandler
	comPinner         runtime.Pinner
)

func init() {
	sharedHandlerVtbl = handlerVtbl{
		QueryInterface: syscall.NewCallback(handlerQueryInterface),
		AddRef:         syscall.NewCallback(handlerAddRef),
		Release:        syscall.NewCallback(handlerRelease),
		Invoke:         syscall.NewCallback(handlerInvoke),
	}
	comPinner.Pin(&sharedHandlerVtbl)
}

func newCOMHandler(iid *guid, fn func(arg1, arg2 uintptr) uintptr) *comHandler {
	h := &comHandler{
		vtbl: &sharedHandlerVtbl,
		iid:  iid,
		ref:  1,
		fn:   fn,
	}
	comPinner.Pin(h)
	pinnedHandlers = append(pinnedHandlers, h)
	return h
}

func handlerQueryInterface(this, riid, ppv uintptr) uintptr {
	h := (*comHandler)(unsafe.Pointer(this))
	target := (*guid)(unsafe.Pointer(riid))
	out := (*uintptr)(unsafe.Pointer(ppv))
	if guidEqual(target, &iidIUnknown) || guidEqual(target, h.iid) {
		*out = this
		atomic.AddInt32(&h.ref, 1)
		return sOK
	}
	*out = 0
	return eNoInterface
}

func handlerAddRef(this uintptr) uintptr {
	h := (*comHandler)(unsafe.Pointer(this))
	return uintptr(atomic.AddInt32(&h.ref, 1))
}

func handlerRelease(this uintptr) uintptr {
	h := (*comHandler)(unsafe.Pointer(this))
	return uintptr(atomic.AddInt32(&h.ref, -1))
}

func handlerInvoke(this, arg1, arg2 uintptr) uintptr {
	h := (*comHandler)(unsafe.Pointer(this))
	if h.fn != nil {
		return h.fn(arg1, arg2)
	}
	return sOK
}

// ---------- WebView2 Host Wrapper ----------

type webViewHost struct {
	hwnd       uintptr
	controller uintptr
	webview    uintptr
	devMode    bool
	startURL   string
	onReady    func()
	onNavDone  func(ok bool, errStatus uint32)
	onMessage  func(msg string)
	onFullScr  func(on bool)
	onCloseReq func()
	onToggleFS func()
	onError    func(hr int32, step string)
}

func ensureLoaderDLL() (string, error) {
	baseDir := getAppDataDir()
	runtimeDir := filepath.Join(baseDir, "runtime")
	if err := os.MkdirAll(runtimeDir, 0755); err != nil {
		return "", err
	}
	sum := sha256.Sum256(embeddedWebView2Loader)
	tag := hex.EncodeToString(sum[:6])
	dllPath := filepath.Join(runtimeDir, "WebView2Loader-"+tag+".dll")

	if st, err := os.Stat(dllPath); err == nil && st.Size() == int64(len(embeddedWebView2Loader)) {
		return dllPath, nil
	}
	if err := os.WriteFile(dllPath, embeddedWebView2Loader, 0644); err != nil {
		return "", err
	}
	return dllPath, nil
}

func getAppDataDir() string {
	if override := os.Getenv("NS_DATA_DIR"); override != "" {
		if err := os.MkdirAll(override, 0755); err == nil {
			return override
		}
	}
	if local := os.Getenv("LOCALAPPDATA"); local != "" {
		dir := filepath.Join(local, "NightShift24H")
		if err := os.MkdirAll(dir, 0755); err == nil {
			return dir
		}
	}
	dir := filepath.Join(os.TempDir(), "NightShift24H")
	_ = os.MkdirAll(dir, 0755)
	return dir
}

func (w *webViewHost) start() error {
	dllPath, err := ensureLoaderDLL()
	if err != nil {
		return fmt.Errorf("prepare WebView2Loader.dll: %w", err)
	}
	loader := syscall.NewLazyDLL(dllPath)
	createEnvProc := loader.NewProc("CreateCoreWebView2EnvironmentWithOptions")
	if err := createEnvProc.Find(); err != nil {
		return fmt.Errorf("load WebView2Loader.dll: %w", err)
	}

	userDataDir := filepath.Join(getAppDataDir(), "WebView2")
	_ = os.MkdirAll(userDataDir, 0755)
	userDataPtr, err := syscall.UTF16PtrFromString(userDataDir)
	if err != nil {
		return err
	}

	envHandler := newCOMHandler(&iidEnvCompletedHandler, func(errCode, envPtr uintptr) uintptr {
		hr := int32(errCode)
		if hr < 0 || envPtr == 0 {
			if w.onError != nil {
				w.onError(hr, "create-environment")
			}
			return sOK
		}
		w.onEnvironmentCreated(envPtr)
		return sOK
	})

	hr, _, _ := createEnvProc.Call(
		0, // browserExecutableFolder = NULL (use system Edge WebView2 Runtime)
		uintptr(unsafe.Pointer(userDataPtr)),
		0, // environmentOptions = NULL
		uintptr(unsafe.Pointer(envHandler)),
	)
	if int32(hr) < 0 {
		return fmt.Errorf("CreateCoreWebView2EnvironmentWithOptions failed: 0x%08x", uint32(hr))
	}
	return nil
}

func (w *webViewHost) onEnvironmentCreated(envPtr uintptr) {
	ctrlHandler := newCOMHandler(&iidCtrlCompletedHandler, func(errCode, ctrlPtr uintptr) uintptr {
		hr := int32(errCode)
		if hr < 0 || ctrlPtr == 0 {
			if w.onError != nil {
				w.onError(hr, "create-controller")
			}
			return sOK
		}
		w.onControllerCreated(ctrlPtr)
		return sOK
	})
	// ICoreWebView2Environment::CreateCoreWebView2Controller (vtable [3])
	hr := comCall(envPtr, 3, w.hwnd, uintptr(unsafe.Pointer(ctrlHandler)))
	if int32(hr) < 0 && w.onError != nil {
		w.onError(int32(hr), "start-controller")
	}
}

func (w *webViewHost) onControllerCreated(ctrlPtr uintptr) {
	// AddRef controller to keep it alive for the window lifetime.
	comCall(ctrlPtr, 1)
	w.controller = ctrlPtr

	// Set dark default background color via ICoreWebView2Controller2 (no white flash!).
	if ctrl2 := comQueryInterface(ctrlPtr, &iidController2); ctrl2 != 0 {
		// COREWEBVIEW2_COLOR { A: 0xFF, R: 0x05, G: 0x06, B: 0x08 }
		darkBG := uintptr(0xFF) | (uintptr(0x05) << 8) | (uintptr(0x06) << 16) | (uintptr(0x08) << 24)
		comCall(ctrl2, 27, darkBG) // put_DefaultBackgroundColor
		comRelease(ctrl2)
	}

	// Get ICoreWebView2 (vtable [25] get_CoreWebView2)
	var wvPtr uintptr
	hr := comCall(ctrlPtr, 25, uintptr(unsafe.Pointer(&wvPtr)))
	if int32(hr) < 0 || wvPtr == 0 {
		if w.onError != nil {
			w.onError(int32(hr), "get-webview2")
		}
		return
	}
	w.webview = wvPtr

	w.configureSettings()
	w.attachHandlers()
	w.injectDesktopBridge()
	w.resizeToParent()

	// Make visible and focus
	comCall(w.controller, 4, 1)  // put_IsVisible(TRUE)
	comCall(w.controller, 12, 0) // MoveFocus(PROGRAMMATIC)

	// Navigate to local in-memory HTTP server
	if urlPtr, err := syscall.UTF16PtrFromString(w.startURL); err == nil {
		comCall(w.webview, 5, uintptr(unsafe.Pointer(urlPtr))) // Navigate
	}

	if w.onReady != nil {
		w.onReady()
	}
}

func (w *webViewHost) configureSettings() {
	var settingsPtr uintptr
	hr := comCall(w.webview, 3, uintptr(unsafe.Pointer(&settingsPtr))) // get_Settings
	if int32(hr) < 0 || settingsPtr == 0 {
		return
	}
	defer comRelease(settingsPtr)

	comCall(settingsPtr, 4, 1)  // put_IsScriptEnabled(TRUE)
	comCall(settingsPtr, 6, 1)  // put_IsWebMessageEnabled(TRUE)
	comCall(settingsPtr, 10, 0) // put_IsStatusBarEnabled(FALSE)
	comCall(settingsPtr, 18, 0) // put_IsZoomControlEnabled(FALSE)
	if !w.devMode {
		comCall(settingsPtr, 12, 0) // put_AreDevToolsEnabled(FALSE)
		comCall(settingsPtr, 14, 0) // put_AreDefaultContextMenusEnabled(FALSE)
	}

	// Disable browser accelerator keys (Ctrl+W, Ctrl+R, F5, Ctrl+F, Ctrl+P, Alt+Left/Right)
	// so crouching forward with Ctrl+W NEVER triggers a browser shortcut!
	if settings3 := comQueryInterface(settingsPtr, &iidSettings3); settings3 != 0 {
		if !w.devMode {
			comCall(settings3, 24, 0) // put_AreBrowserAcceleratorKeysEnabled(FALSE)
		}
		comRelease(settings3)
	}
}

func (w *webViewHost) attachHandlers() {
	var token int64

	// 1. WebMessageReceived (JS -> Go bridge for exit & fullscreen)
	msgHandler := newCOMHandler(&iidWebMessageHandler, func(_, argsPtr uintptr) uintptr {
		if argsPtr == 0 {
			return sOK
		}
		var rawPtr uintptr
		// TryGetWebMessageAsString (vtable [5])
		hr := comCall(argsPtr, 5, uintptr(unsafe.Pointer(&rawPtr)))
		if int32(hr) >= 0 && rawPtr != 0 {
			msg := utf16PtrToString(rawPtr)
			coTaskMemFree(rawPtr)
			if w.onMessage != nil {
				w.onMessage(msg)
			}
		}
		return sOK
	})
	comCall(w.webview, 34, uintptr(unsafe.Pointer(msgHandler)), uintptr(unsafe.Pointer(&token)))

	// 2. ContainsFullScreenElementChanged (HTML5 requestFullscreen <-> native borderless fullscreen)
	fsHandler := newCOMHandler(&iidFullScreenHandler, func(sender, _ uintptr) uintptr {
		if sender == 0 {
			return sOK
		}
		var isFS int32
		comCall(sender, 54, uintptr(unsafe.Pointer(&isFS))) // get_ContainsFullScreenElement
		if w.onFullScr != nil {
			w.onFullScr(isFS != 0)
		}
		return sOK
	})
	comCall(w.webview, 52, uintptr(unsafe.Pointer(fsHandler)), uintptr(unsafe.Pointer(&token)))

	// 3. NewWindowRequested (block stray popups)
	nwHandler := newCOMHandler(&iidNewWindowHandler, func(_, argsPtr uintptr) uintptr {
		if argsPtr != 0 {
			comCall(argsPtr, 6, 1) // put_Handled(TRUE)
		}
		return sOK
	})
	comCall(w.webview, 44, uintptr(unsafe.Pointer(nwHandler)), uintptr(unsafe.Pointer(&token)))

	// 4. PermissionRequested (auto-allow for local game)
	permHandler := newCOMHandler(&iidPermissionHandler, func(_, argsPtr uintptr) uintptr {
		if argsPtr != 0 {
			comCall(argsPtr, 7, coreWebView2PermissionStateAllow) // put_State(ALLOW)
		}
		return sOK
	})
	comCall(w.webview, 23, uintptr(unsafe.Pointer(permHandler)), uintptr(unsafe.Pointer(&token)))

	// 5. WindowCloseRequested (window.close() -> exit app)
	closeHandler := newCOMHandler(&iidWindowCloseHandler, func(_, _ uintptr) uintptr {
		if w.onCloseReq != nil {
			w.onCloseReq()
		}
		return sOK
	})
	comCall(w.webview, 59, uintptr(unsafe.Pointer(closeHandler)), uintptr(unsafe.Pointer(&token)))

	// 6. AcceleratorKeyPressed (native F11 & Alt+Enter fullscreen even when WebView2 has focus)
	accelHandler := newCOMHandler(&iidAccelKeyHandler, func(_, argsPtr uintptr) uintptr {
		if argsPtr == 0 {
			return sOK
		}
		var kind uint32
		var vkey uint32
		comCall(argsPtr, 3, uintptr(unsafe.Pointer(&kind))) // get_KeyEventKind
		comCall(argsPtr, 4, uintptr(unsafe.Pointer(&vkey))) // get_VirtualKey
		if kind == coreWebView2KeyEventKindKeyDown || kind == coreWebView2KeyEventKindSysDown {
			if vkey == vkF11 || (vkey == vkReturn && isKeyDown(vkMenu)) {
				comCall(argsPtr, 8, 1) // put_Handled(TRUE)
				if w.onToggleFS != nil {
					w.onToggleFS()
				}
			}
		}
		return sOK
	})
	comCall(w.controller, 19, uintptr(unsafe.Pointer(accelHandler)), uintptr(unsafe.Pointer(&token)))
	// 7. NavigationCompleted (vtable [15])
	navHandler := newCOMHandler(&iidNavCompletedHandler, func(_, argsPtr uintptr) uintptr {
		if argsPtr != 0 && w.onNavDone != nil {
			var isOK int32
			var errStatus uint32
			comCall(argsPtr, 3, uintptr(unsafe.Pointer(&isOK)))      // get_IsSuccess
			comCall(argsPtr, 4, uintptr(unsafe.Pointer(&errStatus))) // get_WebErrorStatus
			w.onNavDone(isOK != 0, errStatus)
		}
		return sOK
	})
	comCall(w.webview, 15, uintptr(unsafe.Pointer(navHandler)), uintptr(unsafe.Pointer(&token)))
}

func (w *webViewHost) injectDesktopBridge() {
	script := `
(function () {
  if (window.NS_DESKTOP) return;
  window.NS_DESKTOP = {
    isExe: true,
    fullscreen: false,
    toggleFullscreen: function () {
      if (window.chrome && window.chrome.webview) window.chrome.webview.postMessage('toggleFullscreen');
    },
    setFullscreen: function (on) {
      if (window.chrome && window.chrome.webview) window.chrome.webview.postMessage(on ? 'enterFullscreen' : 'exitFullscreen');
    },
    exit: function () {
      if (window.chrome && window.chrome.webview) window.chrome.webview.postMessage('exit');
    }
  };
  window.__nsSyncFullscreen = function (on) {
    window.NS_DESKTOP.fullscreen = !!on;
    document.querySelectorAll('.desktop-fs-btn').forEach(function (btn) {
      btn.textContent = on ? '切换窗口模式（F11）' : '切换全屏模式（F11）';
    });
  };
})();`
	if ptr, err := syscall.UTF16PtrFromString(script); err == nil {
		// AddScriptToExecuteOnDocumentCreated (vtable [27])
		comCall(w.webview, 27, uintptr(unsafe.Pointer(ptr)), 0)
	}
}

func (w *webViewHost) addInitScript(script string) {
	if w.webview == 0 {
		return
	}
	if ptr, err := syscall.UTF16PtrFromString(script); err == nil {
		comCall(w.webview, 27, uintptr(unsafe.Pointer(ptr)), 0)
	}
}

func (w *webViewHost) evalJS(js string) {
	if w.webview == 0 {
		return
	}
	if ptr, err := syscall.UTF16PtrFromString(js); err == nil {
		comCall(w.webview, 29, uintptr(unsafe.Pointer(ptr)), 0) // ExecuteScript
	}
}

func (w *webViewHost) resizeToParent() {
	if w.controller == 0 || w.hwnd == 0 {
		return
	}
	var rc winRect
	getClientRect(w.hwnd, &rc)
	// Windows x64 ABI: 16-byte RECT is passed by pointer in RDX.
	comCall(w.controller, 6, uintptr(unsafe.Pointer(&rc))) // put_Bounds
}

func (w *webViewHost) notifyMoved() {
	if w.controller != 0 {
		comCall(w.controller, 23) // NotifyParentWindowPositionChanged
	}
}

func (w *webViewHost) focus() {
	if w.controller != 0 {
		comCall(w.controller, 12, 0) // MoveFocus(PROGRAMMATIC)
	}
}

func (w *webViewHost) close() {
	if w.controller != 0 {
		comCall(w.controller, 24) // Close
		comRelease(w.controller)
		w.controller = 0
	}
	if w.webview != 0 {
		comRelease(w.webview)
		w.webview = 0
	}
}

func utf16PtrToString(ptr uintptr) string {
	if ptr == 0 {
		return ""
	}
	var buf []uint16
	for i := uintptr(0); i < 65536; i++ {
		v := *(*uint16)(unsafe.Pointer(ptr + i*2))
		if v == 0 {
			break
		}
		buf = append(buf, v)
	}
	return syscall.UTF16ToString(buf)
}
