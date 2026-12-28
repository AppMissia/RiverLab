package main

import (
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

//go:embed release.pub
var updateKey string

//go:embed version
var buildVersion string

var currentVersion = strings.TrimSpace(buildVersion)

const latestURL = "https://api.github.com/repos/AppMissia/RiverLab/releases/latest"
const rawRoot = "https://raw.githubusercontent.com/AppMissia/RiverLab/refs/tags/v"
const setupFile = "RiverLab-Setup-x64.exe"
const maxSetup = 64 << 20

var stable = regexp.MustCompile(`^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$`)

func newer(candidate, current string) bool {
	if !stable.MatchString(candidate) || !stable.MatchString(current) {
		return false
	}
	a, b := strings.Split(candidate, "."), strings.Split(current, ".")
	for i := range a {
		x, _ := strconv.Atoi(a[i])
		y, _ := strconv.Atoi(b[i])
		if x != y {
			return x > y
		}
	}
	return false
}

type manifest struct {
	Version   string `json:"version"`
	SHA       string `json:"sha256"`
	Signature string `json:"signature"`
}

func (m manifest) message() []byte {
	return []byte("RiverLab/windows-x64/v1\n" + m.Version + "\n" + m.SHA + "\n")
}
func (m manifest) valid(key string) bool {
	pub, err := base64.StdEncoding.DecodeString(strings.TrimSpace(key))
	if err != nil || len(pub) != ed25519.PublicKeySize || !stable.MatchString(m.Version) {
		return false
	}
	digest, err := hex.DecodeString(m.SHA)
	if err != nil || len(digest) != sha256.Size {
		return false
	}
	sig, err := base64.StdEncoding.DecodeString(m.Signature)
	return err == nil && ed25519.Verify(pub, m.message(), sig)
}

type fetchFunc func(context.Context, string, int64) ([]byte, error)

func fetch(ctx context.Context, url string, limit int64) ([]byte, error) {
	client := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "RiverLab-Update/"+currentVersion)
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 || res.ContentLength > limit {
		return nil, fmt.Errorf("HTTP %d or oversized response", res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil || int64(len(data)) > limit {
		return nil, errors.New("incomplete or oversized response")
	}
	return data, nil
}

func atomicSave(path string, data []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".stage-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(data)
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

type updater struct {
	dir, version, key string
	get               fetchFunc
}

func (u updater) path(name string) string { return filepath.Join(u.dir, name) }
func (u updater) setup(v string) string   { return u.path("setup-" + v + ".exe") }
func (u updater) auto() bool {
	_, err := os.Stat(u.path("disabled"))
	return os.IsNotExist(err)
}
func (u updater) due() bool {
	fi, err := os.Stat(u.path("checked"))
	if err != nil {
		return true
	}
	age := time.Since(fi.ModTime())
	return age < 0 || age >= 24*time.Hour
}

// Only a valid signed manifest can name a file for execution. Recheck both
// signature and content on every launch of the installer, including offline.
func (u updater) pending() (manifest, bool) {
	var m manifest
	data, err := os.ReadFile(u.path("pending.json"))
	if err != nil || json.Unmarshal(data, &m) != nil || !newer(m.Version, u.version) || !m.valid(u.key) {
		return manifest{}, false
	}
	return m, true
}
func (m manifest) matches(f io.Reader) bool {
	hash := sha256.New()
	n, err := io.Copy(hash, io.LimitReader(f, maxSetup+1))
	return err == nil && n > 0 && n <= maxSetup && hex.EncodeToString(hash.Sum(nil)) == m.SHA
}
func (u updater) ready() string {
	m, ok := u.pending()
	if !ok {
		return ""
	}
	f, err := os.Open(u.setup(m.Version))
	if err != nil {
		return ""
	}
	defer f.Close()
	if !m.matches(f) {
		return ""
	}
	return m.Version
}

var invalidUpdate = errors.New("invalid release metadata or signature")

func (u updater) stage(ctx context.Context, downloading func(string)) (string, error) {
	var release struct {
		Tag               string `json:"tag_name"`
		Draft, Prerelease bool
	}
	data, err := u.get(ctx, latestURL, 512<<10)
	if err != nil {
		return "", err
	}
	if json.Unmarshal(data, &release) != nil || release.Draft || release.Prerelease || !strings.HasPrefix(release.Tag, "v") {
		return "", invalidUpdate
	}
	version := release.Tag[1:]
	if !stable.MatchString(version) {
		return "", invalidUpdate
	}
	if !newer(version, u.version) {
		return "", nil
	}
	base := rawRoot + version + "/"
	data, err = u.get(ctx, base+"update.json", 4096)
	if err != nil {
		return "", err
	}
	var m manifest
	if json.Unmarshal(data, &m) != nil || m.Version != version || !m.valid(u.key) {
		return "", invalidUpdate
	}
	downloading(version)
	binary, err := u.get(ctx, base+setupFile, maxSetup)
	if err != nil {
		return "", err
	}
	if len(binary) == 0 || len(binary) > maxSetup || fmt.Sprintf("%x", sha256.Sum256(binary)) != m.SHA {
		return "", invalidUpdate
	}
	if err = ctx.Err(); err != nil {
		return "", err
	}
	if err = atomicSave(u.setup(version), binary); err != nil {
		return "", err
	}
	if err = atomicSave(u.path("pending.json"), data); err != nil {
		return "", err
	}
	return version, nil
}
