// Package config loads runtime configuration from environment variables.
package config

import (
	"fmt"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	Port            string
	DatabaseURL     string
	Env             string
	JWTSecret       string
	AccessTokenTTL  time.Duration
	RefreshTokenTTL time.Duration
	StorageDir      string
	AllowedOrigins  []string
}

func Load() (*Config, error) {
	// Local dev convenience: load backend/.env if present. In production,
	// real environment variables are set by the deploy environment and this
	// is a no-op (godotenv.Load returns an error when the file is missing,
	// which we deliberately ignore).
	_ = godotenv.Load()

	cfg := &Config{
		Port:            getEnv("PORT", "8080"),
		DatabaseURL:     os.Getenv("DATABASE_URL"),
		Env:             getEnv("APP_ENV", "development"),
		JWTSecret:       os.Getenv("JWT_SECRET"),
		AccessTokenTTL:  15 * time.Minute,
		RefreshTokenTTL: 30 * 24 * time.Hour,
		StorageDir:      getEnv("STORAGE_DIR", "./data/uploads"),
	}

	if cfg.DatabaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is required")
	}

	if cfg.JWTSecret == "" {
		return nil, fmt.Errorf("JWT_SECRET is required")
	}
	if cfg.Env == "production" && (len(cfg.JWTSecret) < 32 || cfg.JWTSecret == "dev-only-insecure-secret-change-me") {
		return nil, fmt.Errorf("production requires a distinct JWT_SECRET of at least 32 bytes")
	}

	for _, raw := range strings.Split(os.Getenv("CORS_ALLOWED_ORIGINS"), ",") {
		origin := strings.TrimSpace(raw)
		if origin == "" {
			continue
		}
		parsed, err := url.Parse(origin)
		if err != nil || parsed.Hostname() == "" || parsed.User != nil || parsed.String() != parsed.Scheme+"://"+parsed.Host ||
			(parsed.Scheme != "https" && (parsed.Scheme != "http" || cfg.Env == "production")) ||
			strings.Contains(parsed.Host, "*") {
			return nil, fmt.Errorf("CORS_ALLOWED_ORIGINS must contain explicit origins without paths; production requires HTTPS")
		}
		cfg.AllowedOrigins = append(cfg.AllowedOrigins, origin)
	}
	if cfg.Env == "production" && len(cfg.AllowedOrigins) == 0 {
		return nil, fmt.Errorf("CORS_ALLOWED_ORIGINS is required in production")
	}
	return cfg, nil
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
