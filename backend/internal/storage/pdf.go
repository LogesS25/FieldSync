package storage

import (
	"errors"
	"io"
	"mime/multipart"
)

var ErrInvalidPDF = errors.New("file must be a PDF")

// OpenPDF checks the file signature and returns a reader positioned at the
// start, so clients can upload PDFs even if their file picker supplies a
// generic media type.
func OpenPDF(header *multipart.FileHeader) (multipart.File, error) {
	file, err := header.Open()
	if err != nil {
		return nil, err
	}

	var signature [5]byte
	if _, err := io.ReadFull(file, signature[:]); err != nil || string(signature[:]) != "%PDF-" {
		_ = file.Close()
		return nil, ErrInvalidPDF
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		_ = file.Close()
		return nil, err
	}
	return file, nil
}
