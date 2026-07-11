'use client';

import { useCallback, useState } from 'react';
import Papa from 'papaparse';
import FileUpload from '@/components/FileUpload';
import PreviewTable from '@/components/PreviewTable';
import ResultsTable from '@/components/ResultsTable';
import type { CrmRecord, ImportResponse, RawRow } from '@/lib/types';

type Step = 'upload' | 'preview' | 'processing' | 'results';

export default function HomePage() {
  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<RawRow[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [dark, setDark] = useState(false);

  const handleFile = useCallback((file: File) => {
    setUploadError(null);

    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setUploadError('Please upload a valid .csv file.');
      return;
    }

    Papa.parse<RawRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        if (res.errors.length > 0 && res.data.length === 0) {
          setUploadError('Could not parse this CSV. Please check the file and try again.');
          return;
        }
        const parsedHeaders = res.meta.fields ?? [];
        if (parsedHeaders.length === 0) {
          setUploadError('No columns detected in this CSV.');
          return;
        }
        setFileName(file.name);
        setHeaders(parsedHeaders);
        setRows(res.data);
        setStep('preview');
      },
      error: () => setUploadError('Failed to read the file. Please try again.')
    });
  }, []);

  const handleConfirm = useCallback(async () => {
    setStep('processing');
    setProcessingError(null);
    try {
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Import failed.');
      }
      setResult(data as ImportResponse);
      setStep('results');
    } catch (err: any) {
      setProcessingError(err?.message || 'Something went wrong while processing your file.');
      setStep('preview');
    }
  }, [rows]);

  const reset = () => {
    setStep('upload');
    setFileName('');
    setHeaders([]);
    setRows([]);
    setResult(null);
    setUploadError(null);
    setProcessingError(null);
  };

  return (
    <div className={dark ? 'dark' : ''}>
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
                G
              </div>
              <span className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                GrowEasy CSV Importer
              </span>
            </div>
            <button
              onClick={() => setDark((d) => !d)}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {dark ? '☀️ Light' : '🌙 Dark'}
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-6 py-10">
          <Stepper step={step} />

          {step === 'upload' && (
            <section className="mt-8">
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Import leads from any CSV</h1>
              <p className="mt-1.5 text-slate-500 dark:text-slate-400">
                Upload a lead export in any format — the columns don&apos;t need to match GrowEasy&apos;s schema. We&apos;ll map it with AI.
              </p>
              <div className="mt-6">
                <FileUpload onFileSelected={handleFile} error={uploadError} />
              </div>
            </section>
          )}

          {step === 'preview' && (
            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Preview: {fileName}</h1>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {rows.length} row{rows.length === 1 ? '' : 's'} detected, {headers.length} column
                    {headers.length === 1 ? '' : 's'}. Nothing has been sent to AI yet.
                  </p>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={reset}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Upload a different file
                  </button>
                  <button
                    onClick={handleConfirm}
                    className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
                  >
                    Confirm &amp; Import
                  </button>
                </div>
              </div>

              {processingError && (
                <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">
                  {processingError}
                </p>
              )}

              <div className="mt-6">
                <PreviewTable headers={headers} rows={rows} />
              </div>
            </section>
          )}

          {step === 'processing' && (
            <section className="mt-24 flex flex-col items-center justify-center text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
              <p className="mt-5 text-base font-medium text-slate-800 dark:text-slate-200">
                AI is mapping your {rows.length} row{rows.length === 1 ? '' : 's'} into GrowEasy CRM format…
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Processing in batches, this usually takes a few seconds to a minute.
              </p>
            </section>
          )}

          {step === 'results' && result && (
            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Import complete</h1>
                <button
                  onClick={reset}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Import another file
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard label="Total rows" value={result.totalInput} />
                <StatCard label="Imported" value={result.totalImported} tone="emerald" />
                <StatCard label="Skipped" value={result.totalSkipped} tone="red" />
                <StatCard
                  label="Batches"
                  value={result.batchStats.length}
                  sub={`${result.batchStats.filter((b) => b.status !== 'failed').length} succeeded`}
                />
              </div>

              <div className="mt-8">
                <ResultsTable imported={result.imported as CrmRecord[]} skipped={result.skipped} />
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function Stepper({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: 'upload', label: 'Upload' },
    { key: 'preview', label: 'Preview' },
    { key: 'processing', label: 'AI Mapping' },
    { key: 'results', label: 'Results' }
  ];
  const order: Step[] = ['upload', 'preview', 'processing', 'results'];
  const currentIdx = order.indexOf(step);

  return (
    <div className="flex items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
              i <= currentIdx
                ? 'bg-brand-600 text-white'
                : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500'
            }`}
          >
            {i + 1}
          </div>
          <span
            className={`text-sm ${
              i <= currentIdx ? 'font-medium text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-600'
            }`}
          >
            {s.label}
          </span>
          {i < steps.length - 1 && <div className="mx-2 h-px w-8 bg-slate-200 dark:bg-slate-800" />}
        </div>
      ))}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  tone
}: {
  label: string;
  value: number;
  sub?: string;
  tone?: 'emerald' | 'red';
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'red'
      ? 'text-red-600 dark:text-red-400'
      : 'text-slate-900 dark:text-white';
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${toneClass}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{sub}</p>}
    </div>
  );
}
