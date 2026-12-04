# Original-site access from the sandbox — 2026-12-02T15:24:54Z

## Direct egress (Playwright/Chromium would share this network path)
$ curl -sS -o /dev/null -w "%{http_code}" --max-time 15 https://a24.raviklaassens.com/
curl: (35) OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to a24.raviklaassens.com:443 
HTTP 000
$ curl -sS -o /dev/null -w "%{http_code}" --max-time 10 "https://raviklaassens.b-cdn.net/a24/films/backrooms/disc.webp?v=7"
curl: (35) OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to raviklaassens.b-cdn.net:443 
HTTP 000

## Fetch proxy (Arena-side) — succeeds; used for content/structure evidence
status=success for https://a24.raviklaassens.com/ (title: A24 — Films)
