# Security Policy & Architecture

CashShield is a 100% client-side, deterministic working-capital survival cockpit. It operates with zero backend servers, zero external API calls, and zero secrets.

## Threat Model & Zero-Secret Posture

- **No Secrets or Credentials:** The application does not collect, store, or transmit API keys, OAuth tokens, passwords, or PII to any third-party service.
- **Zero Network Exfiltration:** All forecast, rescue optimization, buyer risk, and Section 43B(h) calculations run locally in browser memory. Data is persisted solely in the user's browser `localStorage` (`cashshield_state_v1`).
- **Safe Rendering:** The codebase contains zero uses of `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`. React's automatic JSX escaping handles all user-supplied text.

## HTTP Security Headers (`vercel.json`)

Production deployments enforce strict defense-in-depth headers on `/(.*)`:

- **`Content-Security-Policy`**: Restricts scripts, styles, fonts, images, and connections to `'self'` (plus `data:`/`blob:` for local CSV/chart rendering and `'unsafe-inline'` for Vite/Recharts inline styles), blocks plugins (`object-src 'none'`), prevents framing (`frame-ancestors 'none'`), and enforces HTTPS (`upgrade-insecure-requests`).
- **`X-Content-Type-Options: nosniff`**: Prevents MIME-type sniffing.
- **`X-Frame-Options: DENY`**: Blocks clickjacking embeds.
- **`Referrer-Policy: strict-origin-when-cross-origin`**: Minimizes referrer leakage (also reinforced via `<meta name="referrer">` in `index.html`).
- **`Permissions-Policy`**: Explicitly disables `camera`, `microphone`, `geolocation`, and `payment` APIs.
- **`Strict-Transport-Security`**: Enforces HTTPS for 1 year across subdomains.

## `localStorage` & Prototype-Pollution Defense

- Before schema validation, `stripDangerousKeys` recursively removes `__proto__`, `constructor`, and `prototype` own properties from parsed JSON payloads so crafted storage values cannot pollute `Object.prototype`.
- All hydrated state passes through strict `zod` schemas (`ledgerStateSchema`) with bounded numeric ranges and enforced bill non-deferrability guardrails (`payroll`, `rent`, `emi`, `tax`).
- `localStorage` reads and writes are wrapped in `try/catch` blocks to recover cleanly from corrupted JSON, quota errors, or private-browsing storage blocks.

## CSV Import & Export Security

- **Upload Guards:** Enforces `.csv` extension/MIME verification, a `2 MB` max file size (`MAX_CSV_FILE_BYTES`), a `2,000`-row cap (`MAX_CSV_ROWS`), and a `120`-character field length cap (`MAX_TEXT_FIELD_LENGTH`).
- **CSV Formula Injection Neutralization:** Strings matching `/^[\s\t\r]*[=+\-@]/` (including leading whitespace/tab prefixes) or leading tabs/CRs are escaped with a leading single quote (`'`) on export and stripped/sanitized on import.
- **Download Hygiene:** Exported filenames are sanitized to safe characters and temporary Blob URLs are immediately revoked via `URL.revokeObjectURL`.
