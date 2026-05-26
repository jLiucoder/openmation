# Openmation Playwright Sidecar

Local automation engine for Playwright-backed Openmation replay.

This package is intentionally separate from `backend/`. It runs on the user's machine, owns Playwright browser control, and exposes a small localhost API that the extension can call.

## Scripts

```bash
npm install
npm run build
npm test
npm start
```

Default server:

```text
http://127.0.0.1:32123
```

Override the port with `SIDECAR_PORT` or `PORT`.

## Endpoints

`GET /health`

Returns sidecar availability:

```json
{
  "ok": true,
  "service": "playwright-sidecar",
  "version": "0.1.0"
}
```

`POST /replay`

Runs a manual Playwright replay request:

```json
{
  "startUrl": "https://example.com",
  "headless": true,
  "trace": true,
  "actions": [
    { "type": "click", "locator": "text=Docs" }
  ]
}
```

Supported first-pass actions:

- `click`
- `fill`
- `press`
- `select`
- `navigate`
- `wait`

The `/local/playwright/health` and `/local/playwright/replay` aliases are also available for extension-facing routing.
