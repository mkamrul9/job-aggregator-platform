# service-scraper/Dockerfile
FROM golang:1.23-bookworm AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /scraper-bin .

# Collects from JSON APIs only, so no browser is needed
FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata && mkdir -p /app/data/state && chown -R 1000:1000 /app
WORKDIR /app
COPY --from=builder /scraper-bin /app/scraper-bin
USER 1000
CMD ["/app/scraper-bin"]
