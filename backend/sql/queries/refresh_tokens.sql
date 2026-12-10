-- name: CreateRefreshToken :one
INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
VALUES ($1, $2, $3)
RETURNING *;

-- name: GetActiveRefreshToken :one
SELECT * FROM refresh_tokens
WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now();

-- name: RevokeRefreshToken :exec
UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1;

-- name: RevokeAllUserRefreshTokens :exec
UPDATE refresh_tokens SET revoked_at = now()
WHERE user_id = $1 AND revoked_at IS NULL;

-- name: RotateRefreshToken :one
WITH revoked AS (
    UPDATE refresh_tokens
    SET revoked_at = now()
    WHERE refresh_tokens.id = sqlc.arg('previous_id') AND revoked_at IS NULL AND expires_at > now()
    RETURNING refresh_tokens.user_id
)
INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
SELECT user_id, sqlc.arg('token_hash'), sqlc.arg('expires_at') FROM revoked
RETURNING refresh_tokens.id;
