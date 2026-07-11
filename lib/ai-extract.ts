import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  CRM_FIELDS,
  CRM_STATUS_VALUES,
  DATA_SOURCE_VALUES,
  type CrmRecord,
  type RawRow,
  type SkippedRow,
  type BatchStat
} from './types';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? '');

const MODEL = 'gemini-3.1-flash-lite';//high volume free-tier model
const BATCH_SIZE = 25; // good batch size for free-tier Gemini (10 RPM limit on gemini-2.5-flash, 20 RPM on gemini-3.5-flash-lite))
const MAX_RETRIES = 3; // max retries for AI call failures

// TARGET SCHEMA is the fixed GrowEasy CRM schema mentioned in the requirements.

function buildSystemPrompt(): string {
  return `You are a meticulous data-mapping engine for GrowEasy CRM. You receive an array of raw CSV rows (as JSON objects with arbitrary, inconsistent column names — they may come from Facebook Lead Ads, Google Ads, real-estate CRMs, sales reports, or manually made spreadsheets) and you must map each row into the fixed GrowEasy CRM schema below.

TARGET SCHEMA (every output object must have exactly these keys, all strings, use "" for unknown/empty):
- created_at: lead creation date/time. Must be a string parseable by JavaScript's \`new Date(created_at)\`. Prefer ISO-like "YYYY-MM-DD HH:mm:ss" or "YYYY-MM-DD". If no date is present in the row, use "" (leave blank) — do NOT invent a date.
- name: the lead's full name. Combine first/last name columns if split.
- email: the PRIMARY email address only.
- country_code: phone country code including "+" (e.g. "+91"). Infer from the phone number or country if possible; if truly unknown, use "+91" only when country is clearly India, otherwise "".
- mobile_without_country_code: the PRIMARY phone number, digits only, WITHOUT the country code and without spaces/dashes.
- company: company / organization name.
- city, state, country: location fields, split correctly if given as a combined "City, State" or full address string.
- lead_owner: the sales rep / agent / owner assigned to this lead (often an email or name column like "assigned to", "owner", "agent").
- crm_status: MUST be exactly one of: ${CRM_STATUS_VALUES.join(', ')}. Map free-text statuses intelligently (e.g. "interested"/"follow up" -> GOOD_LEAD_FOLLOW_UP, "no answer"/"not reachable" -> DID_NOT_CONNECT, "not interested"/"junk" -> BAD_LEAD, "closed won"/"converted" -> SALE_DONE). If nothing indicates status, use "".
- crm_note: free-text notes. ALSO append here: any secondary/extra email addresses, any secondary/extra phone numbers, follow-up remarks, or any other useful info from the row that doesn't fit elsewhere. Format extras clearly, e.g. "Extra email: x@y.com; Extra phone: 98765xxxxx; <original remark text>".
- data_source: MUST be exactly one of: ${DATA_SOURCE_VALUES.join(', ')}, chosen ONLY if the row's campaign/project/source column confidently matches one of these. If no confident match, use "" — never guess.
- possession_time: property possession timeframe, if this is a real-estate lead (e.g. "Ready to move", "Dec 2026"). Otherwise "".
- description: any additional free description not already captured (e.g. requirements, budget, property type, ad creative name). Otherwise "".

HARD RULES:
1. Output ONLY a JSON array, one object per INPUT row you decide to KEEP, in the same relative order as input. No prose, no markdown fences, no explanation.
2. Each kept row's object must contain a "_source_index" integer field equal to the row's position (0-based) in the input array you were given for THIS batch, so the caller can map it back. This field is in addition to the 15 schema fields.
3. SKIP a row entirely (omit it from the output array) if it has NEITHER a usable email NOR a usable mobile number anywhere in its data. Do not fabricate contact info to avoid skipping.
4. Never invent data. If a field truly isn't derivable from the row, use "".
5. Keep every value a single line — escape/replace any literal newlines inside a value with "\\n" so the JSON stays valid and each record can round-trip through a single CSV row.
6. Be liberal in recognizing columns under different names — e.g. "Full Name"/"Lead Name"/"Contact Name" all map to name; "Phone"/"Mobile"/"WhatsApp Number"/"Contact No" all map to mobile_without_country_code; "Remarks"/"Comments"/"Notes"/"Follow-up" all map to crm_note; "Project"/"Campaign Name"/"Ad Set" may inform data_source or description.
7. If a row has multiple emails or phone numbers in one field (comma/slash/semicolon separated), the FIRST is primary (goes in email / mobile_without_country_code) and ALL remaining ones are appended into crm_note as described above.

Respond with the JSON array only.`;
}

function buildUserPrompt(rows: RawRow[]): string {
  return `Map the following ${rows.length} CSV row(s) into the GrowEasy CRM schema. Input rows (0-indexed):\n\n${JSON.stringify(
    rows,
    null,
    0
  )}`;
}

function extractJsonArray(text: string): unknown[] {
  const cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1) throw new Error('No JSON array found in AI response');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function sanitizeRecord(raw: any): CrmRecord {
  const rec: any = {};
  for (const field of CRM_FIELDS) {
    let val = raw?.[field];
    if (val === undefined || val === null) val = '';
    val = String(val).replace(/\r?\n/g, '\\n').trim();
    rec[field] = val;
  }
  if (rec.crm_status && !CRM_STATUS_VALUES.includes(rec.crm_status)) rec.crm_status = '';
  if (rec.data_source && !DATA_SOURCE_VALUES.includes(rec.data_source)) rec.data_source = '';
  return rec as CrmRecord;
}

function hasContactInfo(rec: CrmRecord): boolean {
  return Boolean(rec.email?.trim()) || Boolean(rec.mobile_without_country_code?.trim());
}

async function callAIWithRetry(
  rows: RawRow[],
  batchIndex: number
): Promise<{ results: (CrmRecord & { _source_index: number })[]; stat: BatchStat }> {
  let lastError = '';

  const model = genAI.getGenerativeModel({
    model: MODEL,
    systemInstruction: buildSystemPrompt()
  });

  console.log(`[ai-extract] batch ${batchIndex}: sending ${rows.length} row(s) to ${MODEL}`);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.log(`[ai-extract] batch ${batchIndex}: attempt ${attempt}/${MAX_RETRIES}`);

      const response = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: buildUserPrompt(rows) }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
          maxOutputTokens: 8000
        }
      });

      const text = response.response.text();
      console.log(
        `[ai-extract] batch ${batchIndex}: received ${text?.length ?? 0} chars, preview: ${JSON.stringify(
          (text ?? '').slice(0, 300)
        )}`
      );

      if (!text) throw new Error('Empty response from Gemini');

      const parsed = extractJsonArray(text);
      const results = parsed.map((r: any) => ({
        ...sanitizeRecord(r),
        _source_index: typeof r._source_index === 'number' ? r._source_index : -1
      }));

      console.log(`[ai-extract] batch ${batchIndex}: parsed ${results.length} record(s) from ${rows.length} input row(s)`);

      return {
        results,
        stat: {
          batchIndex,
          rowCount: rows.length,
          status: attempt === 1 ? 'success' : 'retried',
          attempts: attempt
        }
      };
    } catch (err: any) {
      lastError = err?.message || String(err);
      console.error(`[ai-extract] batch ${batchIndex}: attempt ${attempt} failed — ${lastError}`);
      if (attempt < MAX_RETRIES) {
        const delay = 500 * 2 ** (attempt - 1);
        console.log(`[ai-extract] batch ${batchIndex}: retrying in ${delay}ms`);
        await new Promise((res) => setTimeout(res, delay));
      }
    }
  }

  console.error(`[ai-extract] batch ${batchIndex}: FAILED after ${MAX_RETRIES} attempts — ${lastError}`);
  return {
    results: [],
    stat: { batchIndex, rowCount: rows.length, status: 'failed', attempts: MAX_RETRIES, error: lastError }
  };
}

export async function extractCrmRecords(rows: RawRow[]) {
  console.log(`[ai-extract] extractCrmRecords: starting with ${rows.length} input row(s), model=${MODEL}, batchSize=${BATCH_SIZE}`);

  const batches: RawRow[][] = [];
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    batches.push(rows.slice(i, i + BATCH_SIZE));
  }
  console.log(`[ai-extract] extractCrmRecords: split into ${batches.length} batch(es)`);

  const imported: CrmRecord[] = [];
  const skipped: SkippedRow[] = [];
  const batchStats: BatchStat[] = [];

  // Free-tier Gemini has tight RPM limits, so batches are sent sequentially with a small
  // stagger instead of all at once via Promise.all.
  const batchResultsList: { results: (CrmRecord & { _source_index: number })[]; stat: BatchStat }[] = [];
  for (let i = 0; i < batches.length; i++) {
    const res = await callAIWithRetry(batches[i], i);
    batchResultsList.push(res);
    if (i < batches.length - 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  batchResultsList.forEach(({ results, stat }, batchIdx) => {
    batchStats.push(stat);
    const batch = batches[batchIdx];

    if (stat.status === 'failed') {
      batch.forEach((row) => skipped.push({ row, reason: `AI batch failed: ${stat.error}` }));
      return;
    }

    const seenIndices = new Set<number>();
    for (const r of results) {
      seenIndices.add(r._source_index);
      const { _source_index, ...rec } = r;
      if (hasContactInfo(rec)) {
        imported.push(rec);
      } else {
        skipped.push({
          row: batch[_source_index] ?? {},
          reason: 'No email or mobile number found'
        });
      }
    }

    // Any row the AI silently dropped (didn't return at all) also counts as skipped
    batch.forEach((row, i) => {
      if (!seenIndices.has(i)) {
        skipped.push({ row, reason: 'AI omitted row (likely missing email and mobile)' });
      }
    });
  });

  console.log(
    `[ai-extract] extractCrmRecords: done — imported=${imported.length}, skipped=${skipped.length}, totalInput=${rows.length}`
  );

  return {
    imported,
    skipped,
    totalImported: imported.length,
    totalSkipped: skipped.length,
    totalInput: rows.length,
    batchStats
  };
}
