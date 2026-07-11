'use client';

import { useState } from 'react';
import { CRM_FIELDS, type CrmRecord, type SkippedRow } from '@/lib/types';

interface Props {
  imported: CrmRecord[];
  skipped: SkippedRow[];
}

const STATUS_STYLES: Record<string, string> = {
  GOOD_LEAD_FOLLOW_UP: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  DID_NOT_CONNECT: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  BAD_LEAD: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  SALE_DONE: 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
};

export default function ResultsTable({ imported, skipped }: Props) {
  const [tab, setTab] = useState<'imported' | 'skipped'>('imported');

  return (
    <div>
      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setTab('imported')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'imported'
              ? 'bg-brand-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          Imported ({imported.length})
        </button>
        <button
          onClick={() => setTab('skipped')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'skipped'
              ? 'bg-red-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          Skipped ({skipped.length})
        </button>
      </div>

      {tab === 'imported' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="max-h-[520px] overflow-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr>
                  {CRM_FIELDS.map((f) => (
                    <th
                      key={f}
                      className="sticky-th whitespace-nowrap border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                    >
                      {f}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {imported.map((rec, i) => (
                  <tr
                    key={i}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900/60"
                  >
                    {CRM_FIELDS.map((f) => (
                      <td key={f} className="whitespace-nowrap px-4 py-2 text-slate-700 dark:text-slate-300">
                        {f === 'crm_status' && rec[f] ? (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[rec[f]] ?? ''}`}>
                            {rec[f]}
                          </span>
                        ) : (
                          rec[f] || <span className="text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {imported.length === 0 && (
            <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">No records were imported.</p>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="max-h-[520px] overflow-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="sticky-th whitespace-nowrap border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    Reason
                  </th>
                  <th className="sticky-th whitespace-nowrap border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    Raw Row
                  </th>
                </tr>
              </thead>
              <tbody>
                {skipped.map((s, i) => (
                  <tr
                    key={i}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900/60"
                  >
                    <td className="px-4 py-2 align-top text-red-600 dark:text-red-400">{s.reason}</td>
                    <td className="px-4 py-2 align-top text-slate-600 dark:text-slate-400">
                      <code className="text-xs">{JSON.stringify(s.row)}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {skipped.length === 0 && (
            <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">Nothing was skipped 🎉</p>
          )}
        </div>
      )}
    </div>
  );
}
