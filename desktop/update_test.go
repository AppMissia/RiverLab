package main

import (
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"
)

func TestStable(t *testing.T) {
	for _, tc := range []struct {
		next, old string
		yes       bool
	}{
		{"0.10.0", "0.9.99", true}, {"1.0.0", "0.90.0", true}, {"1.0.1", "1.0.0", true},
		{"0.7.0", "0.8.0", false}, {"1.0.1", "1.0.1", false}, {"2.0.0-rc1", "1.0.0", false},
		{"1.0.2/path", "1.0.1", false}, {"1.0.00", "1.0.0", false}, {"2.1", "1.0.0", false},
	} {
		if newer(tc.next, tc.old) != tc.yes {
			t.Errorf("%+v", tc)
		}
	}
}

func fixture(t *testing.T) (updater, map[string][]byte) {
	t.Helper()
	pub, priv, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	setup := []byte("test payload")
	m := manifest{Version: "0.9.0", SHA: fmt.Sprintf("%x", sha256.Sum256(setup))}
	m.Signature = base64.StdEncoding.EncodeToString(ed25519.Sign(priv, m.message()))
	data, _ := json.Marshal(m)
	files := map[string][]byte{latestURL: []byte(`{"tag_name":"v0.9.0"}`), rawRoot + "0.9.0/update.json": data, rawRoot + "0.9.0/" + setupFile: setup}
	u := updater{t.TempDir(), "0.8.0", base64.StdEncoding.EncodeToString(pub), func(ctx context.Context, url string, limit int64) ([]byte, error) {
		f, ok := files[url]
		if !ok || int64(len(f)) > limit {
			return nil, errors.New("no file")
		}
		return f, nil
	}}
	return u, files
}
func TestVerifiedStaging(t *testing.T) {
	u, _ := fixture(t)
	if got, err := u.stage(context.Background(), func(string) {}); err != nil || got != "0.9.0" || u.ready() != got {
		t.Fatal(got, err)
	}
	upgraded := u
	upgraded.version = "0.9.0"
	if upgraded.ready() != "" {
		t.Fatal("replayed installer")
	}
	if err := os.WriteFile(u.setup("0.9.0"), []byte("modified"), 0600); err != nil {
		t.Fatal(err)
	}
	if u.ready() != "" {
		t.Fatal("corrupt cache")
	}
}
func TestRejectBadReleases(t *testing.T) {
	for _, mode := range []string{"draft", "prerelease", "older", "equal", "invalid", "other key", "signature", "hash", "interrupted", "wrong tag", "cancel"} {
		t.Run(mode, func(t *testing.T) {
			u, files := fixture(t)
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			switch mode {
			case "draft", "prerelease":
				files[latestURL] = []byte(`{"tag_name":"v0.9.0","` + mode + `":true}`)
			case "older":
				u.version = "0.10.0"
			case "equal":
				u.version = "0.9.0"
			case "invalid":
				files[latestURL] = []byte(`{"tag_name":"v1.1.1/../test"}`)
			case "other key":
				other, _ := fixture(t)
				u.key = other.key
			case "signature", "wrong tag":
				k := rawRoot + "0.9.0/update.json"
				var m manifest
				json.Unmarshal(files[k], &m)
				if mode == "signature" {
					m.Signature = "invalid"
				} else {
					m.Version = "0.9.1"
				}
				files[k], _ = json.Marshal(m)
			case "hash":
				files[rawRoot+"0.9.0/"+setupFile] = []byte("changed")
			case "interrupted":
				delete(files, rawRoot+"0.9.0/"+setupFile)
			case "cancel":
				cancel()
			}
			v, err := u.stage(ctx, func(string) {})
			if v != "" || u.ready() != "" {
				t.Fatal("staged unexpected update")
			}
			if mode != "equal" && mode != "older" && err == nil {
				t.Fatal("expected error")
			}
			if _, err := os.Stat(u.path("pending.json")); !os.IsNotExist(err) {
				t.Fatal("pending marker")
			}
		})
	}
}
func TestDaily(t *testing.T) {
	u, _ := fixture(t)
	if !u.auto() || !u.due() {
		t.Fatal("first check")
	}
	if err := atomicSave(u.path("checked"), []byte(u.version)); err != nil {
		t.Fatal(err)
	}
	if u.due() {
		t.Fatal("double check")
	}
	then := time.Now().Add(-25 * time.Hour)
	if err := os.Chtimes(u.path("checked"), then, then); err != nil || !u.due() {
		t.Fatal("expected daily check", err)
	}
	if err := atomicSave(u.path("disabled"), nil); err != nil || u.auto() {
		t.Fatal("disabled", err)
	}
}
func TestSignedRelease(t *testing.T) {
	if os.Getenv("RIVERLAB_VERIFY") != "1" {
		t.Skip("run after packaging")
	}
	dir := os.Getenv("RIVERLAB_RELEASE_DIR")
	if dir == "" {
		dir = ".."
	}
	u := updater{dir: dir, version: "0.7.0", key: updateKey}
	data, err := os.ReadFile(u.path("update.json"))
	if err != nil {
		t.Fatal(err)
	}
	var m manifest
	if json.Unmarshal(data, &m) != nil || !m.valid(updateKey) || m.Version != currentVersion {
		t.Fatal("release signature or version")
	}
	f, err := os.Open(u.path(setupFile))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if !m.matches(f) {
		t.Fatal("installer hash")
	}
}
func TestPublishedRelease(t *testing.T) {
	if os.Getenv("RIVERLAB_ONLINE_TEST") != "1" {
		t.Skip("live smoke test after release")
	}
	u := updater{t.TempDir(), "0.7.0", updateKey, fetch}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	v, err := u.stage(ctx, func(v string) { t.Log("Downloading", v) })
	if err != nil || v != currentVersion || u.ready() != v {
		t.Fatal("live feed", v, err)
	}
}
