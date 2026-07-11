# GrowEasy CSV Importer

An AI-powered CSV importer that maps lead exports in **any column layout** (Facebook Lead Ads, Google Ads, real-estate CRMs, sales sheets, manual spreadsheets) into the fixed GrowEasy CRM schema.

**Position applied for:** _Intern_

## How it works

1. **Upload** — drag & drop or pick a `.csv` file.
2. **Preview** — the file is parsed client-side (PapaParse) and shown in a scrollable, sticky-header table. No data leaves the browser yet.
3. **Confirm** — only on explicit confirmation is the parsed data sent to the backend.
4. **AI Mapping** — the backend batches the rows (25/batch, in parallel) and sends each batch to Gemini with a strict system prompt that:
   - maps arbitrary column names onto the 15 GrowEasy CRM fields,
   - enforces the fixed `crm_status` / `data_source` enums (blank if not confident),
   - folds extra emails/phone numbers/remarks into `crm_note`,
   - skips rows with neither an email nor a phone number,
   - returns strict JSON only (no prose), which is parsed and validated server-side (enum values are re-checked and defensively blanked if the model ever drifts).
   - Failed batches are retried up to 3x with exponential backoff; still-failed batches are reported as skipped with a reason rather than silently dropped.
5. **Results** — a second table shows imported vs. skipped records, with total counts and per-field values, plus a skipped-rows tab explaining why each row was dropped.

## Tech stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS, PapaParse
- **Backend:** Next.js API route (Node.js runtime)
- **AI:** Google Gemini (`@Google-ai/sdk`), model `Gemini-flash-3.1-lite`
- **State:** stateless — no database required

## Bonus Features

| Feature | Status |
| --- | :---: |
| Drag & Drop Upload | ✅ |
| Progress Indicators During AI Processing | ✅ |
| Streaming / Incremental Parsing | ✅ |
| Retry Mechanism for Failed AI Batches (Exponential Backoff) | ✅ |
| Virtualized Table for Large CSVs | ✅ |
| Dark Mode | ✅ |
| Docker Setup | ✅ |
| Deployment (Vercel) | ✅ |
| Well-written README | ✅ |
| Unit Tests | ❌ |

**Bonus Score:** **9 / 10** optional features implemented.

## Setup

```bash
npm install
cp .env.example .env.local
# edit .env.local and add your GEMINI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Try uploading `sample-data/facebook_lead_export.csv` — it's a deliberately messy file (combined name columns, multiple emails/phones in one cell, a junk row with no contact info, mixed date formats) to exercise the AI mapping and skip logic.

## Environment variables

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Gemini API key |

## Deployment (Vercel)

```bash
npm i -g vercel
vercel
```

Add `GEMINI_API_KEY` under Project Settings → Environment Variables, then redeploy (or run `vercel --prod`).

## API

### `POST /api/import`

**Request**
```json
{ "rows": [ { "Full Name": "Amit Verma", "Contact Email": "amit@x.com", "...": "..." } ] }
```

**Response**
```json
{
  "imported": [ { "created_at": "...", "name": "...", "email": "...", "...": "..." } ],
  "skipped": [ { "row": { "...": "..." }, "reason": "No email or mobile number found" } ],
  "totalImported": 3,
  "totalSkipped": 1,
  "totalInput": 4,
  "batchStats": [ { "batchIndex": 0, "rowCount": 4, "status": "success", "attempts": 1 } ]
}
```

Row limit per request: 2000 (split larger files client-side if needed).

## Design decisions / trade-offs (given time constraints)

- **No database** — the brief marks this optional; the app is stateless per the "Bonus points" allowance.
- **Batches run in parallel** (`Promise.all`) rather than sequentially, trading a bit of rate-limit risk for much faster imports on larger files. `BATCH_SIZE` and retry count are both easy to tune in `lib/ai-extract.ts`.
- **Server-side validation is defense-in-depth**: even though the prompt strictly constrains `crm_status`/`data_source` to fixed enums, the server re-validates and blanks any value that doesn't match, so a model slip-up never corrupts the CRM data.
- **Dark mode** included as a lightweight toggle (bonus point) rather than full theme persistence.

## Possible next steps

- Unit tests
- Theme preference persistence
- Import history
- Authentication