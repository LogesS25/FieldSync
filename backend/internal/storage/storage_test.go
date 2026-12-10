package storage_test

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/fieldsync/backend/internal/storage"
)

func TestSaveRemovesPartialFileWhenReaderFails(t *testing.T) {
	dir := t.TempDir()
	store, err := storage.New(dir)
	if err != nil {
		t.Fatal(err)
	}

	interrupted := errors.New("upload interrupted")
	reader := io.MultiReader(strings.NewReader("%PDF-partial"), iotest.ErrReader(interrupted))
	if _, err := store.Save("manuals", ".pdf", reader); !errors.Is(err, interrupted) {
		t.Fatalf("Save returned %v, want reader failure", err)
	}
	files, err := os.ReadDir(filepath.Join(dir, "manuals"))
	if err != nil || len(files) != 0 {
		t.Fatalf("files = %v, err = %v, want no partial upload", files, err)
	}
}
