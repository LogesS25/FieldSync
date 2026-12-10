FROM golang:1.26.4-alpine AS build
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download
RUN go install github.com/sqlc-dev/sqlc/cmd/sqlc@v1.31.1

COPY . .
RUN sqlc generate
RUN CGO_ENABLED=0 go build -trimpath -o /out/api ./cmd/api && \
    CGO_ENABLED=0 go build -trimpath -o /out/migrate ./cmd/migrate && \
    CGO_ENABLED=0 go build -trimpath -o /out/provision ./cmd/provision

FROM alpine:3.23
RUN apk add --no-cache ca-certificates && \
    addgroup -g 10001 fieldsync && \
    adduser -D -H -u 10001 -G fieldsync fieldsync && \
    mkdir -p /data/uploads && chown fieldsync:fieldsync /data/uploads
COPY --from=build /out/* /usr/local/bin/
ENV APP_ENV=production PORT=8080 STORAGE_DIR=/data/uploads
EXPOSE 8080
USER fieldsync
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s \
    CMD wget -q -T 3 -O /dev/null "http://127.0.0.1:${PORT}/health" || exit 1
CMD ["/usr/local/bin/api"]
