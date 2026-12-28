// A single native WebView2 window. Documents are served from the executable,
// without listening on a port, enabling a JS bridge to files or loading a website.
package main

import (
	_ "embed"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"unsafe"

	"github.com/wailsapp/go-webview2/pkg/edge"
	"github.com/wailsapp/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

//go:embed app.html
var document []byte

//go:embed NOTICES.md
var notices string

//go:embed check.js
var checkScript string

var (
	title     = "RiverLab"
	user      = windows.NewLazySystemDLL("user32.dll")
	defWindow = user.NewProc("DefWindowProcW")
	view      *edge.Chromium
)

var check = len(os.Args) == 2 && os.Args[1] == "--self-test"

const host = "riverlab.example"

type windowClass struct {
	size, style                        uint32
	procedure                          uintptr
	classExtra, windowExtra            int32
	instance, icon, cursor, background uintptr
	menu, name                         *uint16
	smallIcon                          uintptr
}
type point struct{ x, y int32 }
type message struct {
	window         uintptr
	code           uint32
	wParam, lParam uintptr
	time           uint32
	pos            point
	private        uint32
}

func trace(s string) {
	if !check {
		return
	}
	file, err := os.OpenFile(filepath.Join(os.TempDir(), "riverlab-test.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err == nil {
		fmt.Fprintln(file, s)
		file.Close()
	}
}
func alert(s string) {
	trace(s)
	if check {
		os.Exit(2)
	}
	msg, _ := windows.UTF16PtrFromString(s)
	name, _ := windows.UTF16PtrFromString(title)
	user.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(name)), 0x10)
	runtime.KeepAlive(msg)
	runtime.KeepAlive(name)
}
func windowProc(hwnd uintptr, code uint32, wp, lp uintptr) uintptr {
	switch code {
	case 2: // WM_DESTROY
		if view != nil {
			view.ShuttingDown()
		}
		user.NewProc("PostQuitMessage").Call(0)
		return 0
	case 5: // WM_SIZE
		if view != nil && wp != 1 {
			view.Resize()
		}
	case 3:
		if view != nil {
			_ = view.NotifyParentWindowPositionChanged()
		}
	case 7:
		if view != nil {
			view.Focus()
		}
	}
	r, _, _ := defWindow.Call(hwnd, uintptr(code), wp, lp)
	return r
}
func createWindow() (uintptr, error) {
	instance, _, _ := windows.NewLazySystemDLL("kernel32.dll").NewProc("GetModuleHandleW").Call(0)
	appIcon, _, _ := user.NewProc("LoadIconW").Call(instance, 1)
	cursor, _, _ := user.NewProc("LoadCursorW").Call(0, 32512)
	name, _ := windows.UTF16PtrFromString(title)
	wc := windowClass{procedure: windows.NewCallback(windowProc), instance: instance, icon: appIcon, smallIcon: appIcon, cursor: cursor, name: name}
	wc.size = uint32(unsafe.Sizeof(wc))
	if r, _, err := user.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&wc))); r == 0 {
		return 0, err
	}
	width, height := uintptr(1330), uintptr(910)
	if title == "RiverLab Flow" {
		width = 470
		height = 790
	}
	screen := user.NewProc("GetSystemMetrics")
	sw, _, _ := screen.Call(0)
	sh, _, _ := screen.Call(1)
	width = min(width, sw*96/100)
	height = min(height, sh*90/100)
	hwnd, _, err := user.NewProc("CreateWindowExW").Call(0, uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)), 0x00cf0000, (sw-width)/2, (sh-height)/2, width, height, 0, 0, instance, 0)
	runtime.KeepAlive(name)
	runtime.KeepAlive(&wc)
	if hwnd == 0 {
		return 0, err
	}
	return hwnd, nil
}

// Map only this application's HTML. Each window has its own temporary
// asset directory. Both apps share the same WebView2 origin and profile.
func loadPage(browser *edge.Chromium, assets string) error {
	page := "review.html"
	if title == "RiverLab Flow" {
		page = "flow.html"
	}
	contents := strings.Replace(string(document), "<head>", `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob: data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'">`, 1)
	if check {
		contents = strings.Replace(contents, "<script>", `<script>window.addEventListener('error',e=>chrome.webview.postMessage('error '+e.message));window.addEventListener('unhandledrejection',e=>chrome.webview.postMessage('exception '+String(e.reason)));</script><script>`, 1)
	}
	if err := os.WriteFile(filepath.Join(assets, page), []byte(contents), 0600); err != nil {
		return err
	}
	hostView := browser.GetICoreWebView2_3()
	if hostView == nil {
		return fmt.Errorf("Обновите Microsoft Edge WebView2 Runtime.")
	}
	defer hostView.Release()
	if err := hostView.SetVirtualHostNameToFolderMapping(host, assets, edge.COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY); err != nil {
		return err
	}
	browser.Navigate("https://" + host + "/" + page)
	return nil
}
func run() error {
	if len(os.Args) > 1 && os.Args[1] == "--licenses" {
		alert(notices)
		return nil
	}
	if v, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(""); err != nil || v == "" {
		return fmt.Errorf("Установите Microsoft Edge WebView2 Runtime с сайта Microsoft и откройте программу снова.\nhttps://developer.microsoft.com/microsoft-edge/webview2/")
	}
	local, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	session, err := startSession(local)
	if err != nil {
		return err
	}
	defer session.finish()
	folder := filepath.Join(local, "RiverLab", "WebView2")
	if check {
		folder = filepath.Join(local, "RiverLab", "TestProfile")
	}
	if err = os.MkdirAll(folder, 0700); err != nil {
		return err
	}
	user.NewProc("SetProcessDPIAware").Call()
	hwnd, err := createWindow()
	if err != nil {
		return err
	}
	passed := false
	trace("Window created: " + title)
	browser := edge.NewChromium()
	browser.DataPath = folder
	browser.SetErrorCallback(func(err error) { alert("Ошибка WebView2\n" + err.Error()) })

	browser.MessageCallback = func(s string, _ *edge.ICoreWebView2, args *edge.ICoreWebView2WebMessageReceivedEventArgs) {
		if strings.HasPrefix(s, "updates:") {
			source, err := args.GetSource()
			if err == nil && strings.HasPrefix(source, "https://"+host+"/") {
				browser.Eval(session.command(s))
			}
			return
		}
		trace("Browser: " + s)
		if check && s == "TestSuccess" {
			passed = true
			user.NewProc("PostMessageW").Call(hwnd, 0x10, 0, 0) // WM_CLOSE
			return
		}
		if title != "RiverLab Flow" || (s != "pin" && s != "unpin") {
			return
		}
		after := ^uintptr(0) // HWND_TOPMOST
		if s == "unpin" {
			after--
		}
		user.NewProc("SetWindowPos").Call(hwnd, after, 0, 0, 0, 0, 0x13)
	}
	if !browser.Embed(hwnd) {
		return fmt.Errorf("Не удалось открыть окно WebView2.")
	}
	trace("Embedded")
	view = browser

	browser.NavigationCompletedCallback = func(_ *edge.ICoreWebView2, _ *edge.ICoreWebView2NavigationCompletedEventArgs) {
		browser.Eval(updateUI)
		if check {
			trace("Navigation completed")
			browser.Eval(`window.chrome.webview.postMessage('DOM '+location.href+' '+document.title+' '+document.readyState+' '+document.body.innerText.slice(0,100));` + checkScript)
		}
	}
	_ = browser.AllowExternalDrag(true)
	browser.Resize()
	if err = browser.Show(); err != nil {
		return err
	}
	trace("Navigating")
	assets, err := os.MkdirTemp("", "riverlab-assets-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(assets)
	if err = loadPage(browser, assets); err != nil {
		return err
	}
	user.NewProc("ShowWindow").Call(hwnd, 5)
	user.NewProc("UpdateWindow").Call(hwnd)
	get, translate, dispatch := user.NewProc("GetMessageW"), user.NewProc("TranslateMessage"), user.NewProc("DispatchMessageW")
	var msg message
	for {
		r, _, err := get.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(r) == -1 {
			return err
		}
		if r == 0 {
			if check && !passed {
				os.Exit(3)
			}
			return nil
		}
		translate.Call(uintptr(unsafe.Pointer(&msg)))
		dispatch.Call(uintptr(unsafe.Pointer(&msg)))
	}
}
func main() {
	runtime.LockOSThread()
	if err := run(); err != nil {
		alert(err.Error())
		os.Exit(1)
	}
}
