# Cloudflare's Caddy plugin example (listed in the draft's Implementations appendix),
# built from the plugin code at a pinned main commit. On main the example does not
# compile: the dependency bump in ce5e54f (14 Nov 2026) pulls quic-go and go-jose
# versions that Caddy v2.11.9 does not build against. The plugin's Go code is used
# unchanged, with go.mod/go.sum from fea84bf (5 Nov 2026), the last commit that
# builds; its own tests pass that way. A small main package is compiled inside the
# plugin's module so those pinned versions are used.
FROM golang:1.27 AS build
ARG COMMIT=6762be2
ARG GOMOD_COMMIT=fea84bf
RUN git clone https://github.com/cloudflare/web-bot-auth /src && cd /src && git checkout $COMMIT \
 && git checkout $GOMOD_COMMIT -- examples/caddy-plugin/go.mod examples/caddy-plugin/go.sum
WORKDIR /src/examples/caddy-plugin
RUN mkdir -p cmd/caddy && printf 'package main\n\nimport (\n\tcaddycmd "github.com/caddyserver/caddy/v2/cmd"\n\t_ "github.com/caddyserver/caddy/v2/modules/standard"\n\t_ "github.com/cloudflareresearch/web-bot-auth/examples/caddy-plugin"\n)\n\nfunc main() { caddycmd.Main() }\n' > cmd/caddy/main.go \
 && go mod tidy && CGO_ENABLED=0 go build -o /caddy ./cmd/caddy
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY pki/ca.crt /usr/local/share/ca-certificates/wbac-test-ca.crt
RUN update-ca-certificates
COPY --from=build /caddy /usr/local/bin/caddy
COPY caddy/Caddyfile /etc/caddy/Caddyfile
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile"]
