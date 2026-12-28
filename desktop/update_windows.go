package main

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

//go:embed update-ui.js
var updateUI string

const appGate = `Local\RiverLab.Windows.Running`
const installGate = `Local\RiverLab.Windows.Setup`
const checkGate = `Local\RiverLab.Windows.Downloading`

func gate(name string) (windows.Handle, error) {
	ptr, _ := windows.UTF16PtrFromString(name)
	return windows.CreateMutex(nil, false, ptr)
}
func occupied(name string) bool {
	h, err := gate(name)
	if h != 0 {
		windows.CloseHandle(h)
	}
	return err != nil
}

// The portable executables never download or install anything. Require the
// registered per-user location as well as the expected installation path.
func installed(local string) bool {
	exe, err := os.Executable()
	expected := filepath.Join(local, "Programs", "RiverLab")
	if err != nil || !strings.EqualFold(filepath.Dir(exe), expected) {
		return false
	}
	key, err := registry.OpenKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Uninstall\RiverLab`, registry.QUERY_VALUE|registry.WOW64_32KEY)
	if err != nil {
		return false
	}
	defer key.Close()
	path, _, err := key.GetStringValue("InstallLocation")
	return err == nil && strings.EqualFold(path, expected)
}

type updateState struct {
	Version                  string
	Enabled, Busy, Installed bool
	Message, Ready           string
}
type updateSession struct {
	updater
	running windows.Handle
	mu      sync.Mutex
	state   updateState
	stop    context.CancelFunc
}

func startSession(local string) (*updateSession, error) {
	s := &updateSession{updater: updater{filepath.Join(local, "RiverLab", "Updates"), currentVersion, updateKey, fetch}}
	s.state.Version = s.version
	s.state.Installed = installed(local)
	if !s.state.Installed {
		return s, nil
	}
	running, err := gate(appGate)
	if running == 0 {
		return nil, err
	}
	if occupied(installGate) {
		windows.CloseHandle(running)
		return nil, errors.New("RiverLab обновляется. Откройте программу через несколько секунд.")
	}
	s.running = running
	if check {
		return s, nil
	}
	if os.MkdirAll(s.dir, 0700) != nil {
		s.state.Message = "Не удалось создать папку обновлений."
		return s, nil
	}
	s.clean()
	s.begin(false)
	return s, nil
}

func (u updater) clean() {
	// Never remove a pending newer build used by another window.
	entries, _ := os.ReadDir(u.dir)
	for _, entry := range entries {
		name := entry.Name()
		if strings.HasPrefix(name, "setup-") && strings.HasSuffix(name, ".exe") {
			v := name[6 : len(name)-4]
			if stable.MatchString(v) && !newer(v, u.version) {
				os.Remove(u.path(name))
			}
		}
	}
}

func (s *updateSession) begin(manual bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.state.Busy || !s.auto() {
		return
	}
	lock, err := gate(checkGate)
	if err != nil {
		if lock != 0 {
			windows.CloseHandle(lock)
		}
		s.state.Message = "Другое окно уже проверяет обновления."
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	s.stop = cancel
	s.state.Busy = true
	s.state.Message = "Проверяем версию…"
	go func() {
		defer windows.CloseHandle(lock)
		defer cancel()
		v := s.ready()
		msg := "Проверка при запуске раз в сутки."
		if v == "" && (manual || s.due()) {
			var err error
			v, err = s.stage(ctx, func(version string) {
				s.mu.Lock()
				s.state.Message = "Скачиваем RiverLab " + version + "…"
				s.mu.Unlock()
			})
			switch {
			case errors.Is(err, invalidUpdate):
				msg = "Не удалось подтвердить подлинность обновления. Установка отменена."
			case err != nil:
				msg = "Не удалось получить обновление. Проверьте сеть и свободное место."
			default:
				_ = atomicSave(s.path("checked"), []byte(s.version))
				msg = "Установлена последняя версия."
			}
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		s.stop = nil
		s.state.Busy = false
		if !s.auto() || ctx.Err() == context.Canceled {
			os.Remove(s.path("pending.json"))
			s.state.Ready = ""
			s.state.Message = ""
			return
		}
		s.state.Ready = v
		s.state.Message = msg
	}()
}

// Only called on the WebView thread. Commands and replies contain no URLs,
// paths, shell options or hand data.
func (s *updateSession) command(cmd string) string {
	if s.state.Installed && !check {
		switch cmd {
		case "updates:on":
			if err := os.Remove(s.path("disabled")); err == nil || os.IsNotExist(err) {
				s.begin(true)
			}
		case "updates:off":
			s.mu.Lock()
			if atomicSave(s.path("disabled"), nil) == nil {
				if s.stop != nil {
					s.stop()
				}
				s.state.Ready = ""
				os.Remove(s.path("pending.json"))
			} else {
				s.state.Message = "Не удалось сохранить настройки."
			}
			s.mu.Unlock()
		case "updates:check":
			s.begin(true)
		}
	}
	s.mu.Lock()
	state := s.state
	s.mu.Unlock()
	state.Enabled = state.Installed && s.auto()
	if !state.Enabled {
		state.Ready = ""
	} else if !state.Busy {
		// Another window may have finished downloading since launch.
		if pending, ok := s.pending(); ok && state.Ready != pending.Version {
			state.Ready = s.ready()
		} else if !ok {
			state.Ready = ""
		}
	}
	data, _ := json.Marshal(state)
	return "window.riverUpdate?.(" + string(data) + ")"
}

// Keep the file open with read sharing only across verification and
// CreateProcess. Never run a path from a remote server or a UI message.
func (u updater) launch() (*exec.Cmd, error) {
	m, ok := u.pending()
	if !ok || !u.auto() {
		return nil, nil
	}
	file := u.setup(m.Version)
	path, err := windows.UTF16PtrFromString(file)
	if err != nil {
		return nil, err
	}
	handle, err := windows.CreateFile(path, windows.GENERIC_READ, windows.FILE_SHARE_READ, nil, windows.OPEN_EXISTING, windows.FILE_ATTRIBUTE_NORMAL, 0)
	if err != nil {
		return nil, err
	}
	f := os.NewFile(uintptr(handle), file)
	defer f.Close()
	if !m.matches(f) {
		return nil, invalidUpdate
	}
	cmd := exec.Command(file, "/S", "/AUTOUPDATE")
	cmd.Dir = u.dir
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	return cmd, nil
}

func (s *updateSession) finish() {
	if s.running == 0 {
		return
	}
	windows.CloseHandle(s.running)
	if check || occupied(appGate) || occupied(installGate) {
		return
	}
	if cmd, err := s.launch(); err == nil && cmd != nil {
		cmd.Process.Release()
	}
}
