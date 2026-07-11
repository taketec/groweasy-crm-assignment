import { NextRequest, NextResponse } from 'next/server';
import { extractCrmRecords } from '@/lib/ai-extract';
import type { RawRow } from '@/lib/types';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rows: RawRow[] = body?.rows;

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json(
        { error: 'Request body must include a non-empty "rows" array.' },
        { status: 400 }
      );
    }

    if (rows.length > 2000) {
      return NextResponse.json(
        { error: 'Too many rows in a single request. Please split into smaller uploads (max 2000).' },
        { status: 400 }
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'Server is missing GEMINI_API_KEY. Set it in your environment.' },
        { status: 500 }
      );
    }

    const result = await extractCrmRecords(rows);
    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    console.error('Import API error:', err);
    return NextResponse.json(
      { error: 'Unexpected server error while processing the import.', detail: err?.message },
      { status: 500 }
    );
  }
}
