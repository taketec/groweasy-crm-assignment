'use client';

interface Props {
  headers: string[];
  rows: Record<string, string>[];
  maxRows?: number;
}

export default function PreviewTable({ headers, rows, maxRows = 200 }: Props) {
  const shown = rows.slice(0, maxRows);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="max-h-[480px] overflow-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr>
              {headers.map((h) => (
                <th
                  key={h}
                  className="sticky-th whitespace-nowrap border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr
                key={i}
                className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900/60"
              >
                {headers.map((h) => (
                  <td key={h} className="whitespace-nowrap px-4 py-2 text-slate-700 dark:text-slate-300">
                    {row[h] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > maxRows && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Showing first {maxRows} of {rows.length} rows.
        </div>
      )}
    </div>
  );
}
