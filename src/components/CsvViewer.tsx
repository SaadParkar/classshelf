import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Table2, X } from 'lucide-react';

interface CsvViewerProps {
  url: string;
  title: string;
}

function detectDelimiter(sample: string): ',' | ';' | '\t' {
  const firstLines = sample.split(/\r?\n/).slice(0, 5).join('\n');
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLines.length; i += 1) {
    const ch = firstLines[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semis += 1;
      else if (ch === '\t') tabs += 1;
    }
  }
  if (tabs > commas && tabs >= semis) return '\t';
  if (semis > commas && semis > 0) return ';';
  return ',';
}

function parseCsv(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return [];
  const delimiter = detectDelimiter(cleaned);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  // Drop trailing completely empty row
  while (rows.length > 0 && rows[rows.length - 1].every((c) => c.trim() === '')) {
    rows.pop();
  }

  return rows;
}

const MAX_RENDERED_ROWS = 500;

const CsvViewer = React.memo(function CsvViewer({ url, title }: CsvViewerProps) {
  const [rows, setRows] = useState<string[][]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [reloadSeq, setReloadSeq] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error('load');
        return res.text();
      })
      .then((text) => {
        if (cancelled) return;
        const parsed = parseCsv(text);
        setRows(parsed);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Could not open this CSV table right now.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [url, reloadSeq]);

  const headers = useMemo(() => {
    if (rows.length === 0) return [];
    const maxCols = Math.max(...rows.slice(0, 200).map((r) => r.length));
    return Array.from({ length: maxCols }, (_, idx) => rows[0][idx]?.trim() || `Column ${idx + 1}`);
  }, [rows]);

  const bodyRows = useMemo(() => rows.slice(1), [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bodyRows;
    return bodyRows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)));
  }, [bodyRows, search]);

  const visibleRows = useMemo(
    () => filteredRows.slice(0, MAX_RENDERED_ROWS),
    [filteredRows]
  );

  if (loading) {
    return (
      <div className="p-6 space-y-3 bg-[#FFFDF8]">
        <div className="h-10 rounded-xl bg-[#EFE7D5]" />
        <div className="h-96 rounded-xl bg-[#F6F1E4]" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-10 text-center space-y-3 bg-[#FFFDF8]">
        <Table2 className="w-8 h-8 text-light-error mx-auto" aria-hidden="true" />
        <p className="font-fraunces text-lg font-semibold text-navy-ink">{loadError}</p>
        <button
          type="button"
          onClick={() => setReloadSeq((n) => n + 1)}
          className="min-h-10 px-4 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="p-12 text-center bg-[#FFFDF8] text-[#5A5243]">
        <p className="font-fraunces text-lg font-semibold text-navy-ink">{title}</p>
        <p className="text-sm mt-1">This CSV file contains no rows.</p>
      </div>
    );
  }

  return (
    <div className="bg-[#FFFDF8]">
      {/* Searchable Ledger Bar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#DFD5C0] bg-[#F6F0E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-[#7D725D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rows and values..."
            aria-label="Search CSV table"
            className="cs-input w-full h-9 pl-9 pr-8 rounded-lg text-sm font-medium"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear table search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D725D] hover:text-navy-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="font-mono text-xs font-medium text-[#5A5243] tabular-nums">
          {filteredRows.length} {filteredRows.length === 1 ? 'row' : 'rows'} · {headers.length} columns
        </p>
      </div>

      {/* Scrollable Table */}
      <div className="overflow-auto max-h-[640px]">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-[#F5EFE0] border-b border-[#D8CEB8] text-xs font-semibold text-[#5A5243]">
            <tr>
              <th className="py-2.5 px-3.5 font-mono text-[11px] text-[#7D725D] border-r border-[#E6DEC8] w-12 tabular-nums">
                #
              </th>
              {headers.map((head, idx) => (
                <th
                  key={idx}
                  className="py-2.5 px-4 whitespace-nowrap border-r last:border-r-0 border-[#E6DEC8] text-navy-ink"
                >
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-[#DFD5C0] font-inter">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={headers.length + 1}
                  className="py-10 px-4 text-center text-sm text-[#6B5F4B]"
                >
                  No rows matched &ldquo;{search}&rdquo;.
                </td>
              </tr>
            ) : (
              visibleRows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#FAF5E7] transition-colors">
                  <td className="py-2.5 px-3.5 font-mono text-xs text-[#7D725D] border-r border-[#EDE4D2] tabular-nums">
                    {rIdx + 1}
                  </td>
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="py-2.5 px-4 text-navy-ink border-r last:border-r-0 border-[#EDE4D2] whitespace-nowrap max-w-[320px] truncate tabular-nums"
                      title={r[cIdx] || ''}
                    >
                      {r[cIdx] ?? ''}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filteredRows.length > MAX_RENDERED_ROWS && (
        <div className="px-5 py-2.5 bg-[#FAF5E7] border-t border-dashed border-[#DFD5C0] text-xs text-[#6B5F4B] tabular-nums">
          Showing the first {MAX_RENDERED_ROWS} matching rows. Use search above to narrow down rows, or download the CSV file.
        </div>
      )}
    </div>
  );
});

export default CsvViewer;
