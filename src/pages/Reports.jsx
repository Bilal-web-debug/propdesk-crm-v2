import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  Download, Building2, Target, FileText, Loader2, FileDown, CheckCircle2,
  Layers, Clock, Circle, PackageCheck,
} from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import toast from 'react-hot-toast'

/* ============================================================
   STYLE TOKENS
   ============================================================ */
const CARD =
  'rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-zinc-800/80 dark:bg-zinc-900'

/* ============================================================
   REPORT CONFIG
   `countQuery` is a lightweight COUNT(*) used only for the row-
   count badge in the UI. It is NOT used during PDF generation.
   ============================================================ */
const REPORTS = [
  {
    key: 'properties',
    title: 'Properties report',
    description: 'Export every property listing as a formatted PDF.',
    fileName: 'Properties_Report.pdf',
    pdfTitle: 'PropDesk CRM - Property Report',
    headColor: [59, 130, 246],
    icon: Building2,
    includes: ['Title', 'Location', 'Type', 'Price', 'Status'],
    accent: 'from-blue-500 to-cyan-500',
    tone: {
      icon: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400',
      button:
        'bg-blue-600 shadow-blue-500/20 hover:bg-blue-700 active:bg-blue-800 focus-visible:ring-blue-500',
      accentSoft: 'text-blue-600 dark:text-blue-400',
    },
    query: () => supabase.from('properties').select('*'),
    countQuery: () =>
      supabase.from('properties').select('*', { count: 'exact', head: true }),
    columns: ['Title', 'Location', 'Type', 'Price ($)', 'Status'],
    toRow: (prop) => [
      prop.title,
      prop.location,
      prop.property_type || '-',
      prop.price ? prop.price.toLocaleString() : '0',
      prop.status ? prop.status.toUpperCase() : '-',
    ],
  },
  {
    key: 'leads',
    title: 'Leads report',
    description: 'Export your sales pipeline, with customers and notes, as a PDF.',
    fileName: 'Leads_Report.pdf',
    pdfTitle: 'PropDesk CRM - Leads Report',
    headColor: [139, 92, 246],
    icon: Target,
    includes: ['Customer', 'Status', 'Priority', 'Notes'],
    accent: 'from-violet-500 to-purple-600',
    tone: {
      icon: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400',
      button:
        'bg-violet-600 shadow-violet-500/20 hover:bg-violet-700 active:bg-violet-800 focus-visible:ring-violet-500',
      accentSoft: 'text-violet-600 dark:text-violet-400',
    },
    query: () => supabase.from('leads').select(`*, customers (full_name)`),
    countQuery: () => supabase.from('leads').select('*', { count: 'exact', head: true }),
    columns: ['Customer Name', 'Status', 'Priority', 'Notes'],
    toRow: (lead) => [
      lead.customers?.full_name || 'N/A',
      lead.status ? lead.status.replace(/_/g, ' ').toUpperCase() : '-',
      lead.priority ? lead.priority.toUpperCase() : '-',
      lead.notes || '-',
    ],
  },
]

/* ============================================================
   PDF BUILDER (unchanged)
   ============================================================ */
function buildPdf({ title, columns, rows, headColor }) {
  const doc = new jsPDF()

  doc.setFontSize(18)
  doc.setTextColor(40)
  doc.text(title, 14, 22)

  doc.setFontSize(10)
  doc.setTextColor(100)
  doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30)

  autoTable(doc, {
    head: [columns],
    body: rows,
    startY: 36,
    theme: 'grid',
    headStyles: { fillColor: headColor },
    styles: { fontSize: 9 },
  })

  return doc
}

/* ============================================================
   PRESENTATIONAL HELPERS
   ============================================================ */
function IncludesList({ items }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {item}
        </li>
      ))}
    </ul>
  )
}

function RowCountBadge({ count, loading }) {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
        <Circle size={6} className="animate-pulse" aria-hidden="true" />
        counting…
      </span>
    )
  }
  if (count == null) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
      ~{count.toLocaleString()} rows
    </span>
  )
}

function ReportCard({ report, generating, lastExported, rowCount, countingRows, onExport }) {
  const Icon = report.icon
  const isThisGenerating = generating === report.key
  const anyGenerating = generating !== null

  return (
    <article
      className={`group relative overflow-hidden ${CARD} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}
    >
      {/* Top accent gradient */}
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${report.accent} opacity-70 transition-opacity duration-200 group-hover:opacity-100`}
      />

      <div className="flex h-full flex-col gap-5 p-6">
        {/* Header */}
        <div className="flex items-start gap-4">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${report.tone.icon}`}>
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-tight text-zinc-900 dark:text-white">
                {report.title}
              </h2>
              <RowCountBadge count={rowCount} loading={countingRows} />
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {report.description}
            </p>
          </div>
          <FileDown
            size={16}
            aria-hidden="true"
            className="mt-1 shrink-0 text-zinc-300 transition-colors group-hover:text-zinc-500 dark:text-zinc-600 dark:group-hover:text-zinc-400"
          />
        </div>

        {/* Includes */}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500">
            Includes
          </p>
          <IncludesList items={report.includes} />
        </div>

        {/* Footer */}
        <div className="mt-auto space-y-4 border-t border-zinc-100 pt-5 dark:border-zinc-800">
          <p
            className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400"
            aria-live="polite"
          >
            {lastExported ? (
              <>
                <CheckCircle2 size={13} className="shrink-0 text-emerald-500" aria-hidden="true" />
                <span>
                  Exported at{' '}
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">{lastExported}</span>{' '}
                  this session
                </span>
              </>
            ) : (
              <>
                <Clock size={13} className="shrink-0 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />
                <span>Not exported this session</span>
              </>
            )}
          </p>

          <button
            type="button"
            onClick={() => onExport(report)}
            disabled={anyGenerating}
            aria-busy={isThisGenerating}
            aria-disabled={anyGenerating}
            className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 ${report.tone.button}`}
          >
            {isThisGenerating ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                Generating…
              </>
            ) : (
              <>
                <Download size={16} aria-hidden="true" />
                Download PDF
              </>
            )}
          </button>
        </div>
      </div>

      {/* Progress bar during generation */}
      {isThisGenerating && (
        <div
          role="progressbar"
          aria-label={`Generating ${report.title}`}
          aria-valuetext="Generating"
          className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-zinc-100 dark:bg-zinc-800"
        >
          <div
            className={`h-full w-1/3 bg-gradient-to-r ${report.accent} animate-[shimmer_1.2s_ease-in-out_infinite]`}
          />
        </div>
      )}
    </article>
  )
}

/* ============================================================
   MAIN
   ============================================================ */
export default function Reports() {
  const [generating, setGenerating] = useState(null) // report key or null
  const [lastExported, setLastExported] = useState({}) // { [key]: 'h:mm AM' }

  // Row counts (optional enhancement; renders badges only)
  const [rowCounts, setRowCounts] = useState({})
  const [countingRows, setCountingRows] = useState(true)

  // Fetch row counts once on mount
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const results = await Promise.all(
          REPORTS.map(async (r) => {
            const { count } = await r.countQuery()
            return [r.key, count ?? 0]
          })
        )
        if (!cancelled) setRowCounts(Object.fromEntries(results))
      } catch {
        // silent — the badge simply won't render
      } finally {
        if (!cancelled) setCountingRows(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  /* ---------- Single export (payload/flow unchanged) ---------- */
  async function runExport(report) {
    setGenerating(report.key)
    try {
      const { data, error } = await report.query()
      if (error) throw error

      const rows = (data || []).map(report.toRow)
      const doc = buildPdf({
        title: report.pdfTitle,
        columns: report.columns,
        rows,
        headColor: report.headColor,
      })
      doc.save(report.fileName)

      setLastExported((prev) => ({
        ...prev,
        [report.key]: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      }))
      toast.success('PDF Downloaded Successfully!')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setGenerating(null)
    }
  }

  /* ---------- Export all ---------- */
  const [exportingAll, setExportingAll] = useState(false)
  async function exportAll() {
    if (exportingAll || generating) return
    setExportingAll(true)
    try {
      // Sequential to keep toast ordering sensible
      for (const r of REPORTS) {
        // eslint-disable-next-line no-await-in-loop
        await runExport(r)
      }
    } finally {
      setExportingAll(false)
    }
  }

  const exportedCount = useMemo(
    () => Object.keys(lastExported).length,
    [lastExported]
  )

  /* ============================================================
     RENDER
     ============================================================ */
  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-12 animate-fade-up">

      {/* ---------- Header ---------- */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-600 dark:text-indigo-400">
            Output
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 md:text-3xl dark:text-white">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            Export your data as formatted PDF reports.
            {exportedCount > 0 && (
              <>
                {' '}
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                  <PackageCheck size={10} aria-hidden="true" />
                  {exportedCount}/{REPORTS.length} exported
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={exportAll}
          disabled={exportingAll || generating !== null}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-offset-zinc-950"
        >
          {exportingAll ? (
            <>
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              Exporting…
            </>
          ) : (
            <>
              <Layers size={15} aria-hidden="true" />
              Export all
            </>
          )}
        </button>
      </header>

      {/* ---------- Report cards ---------- */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {REPORTS.map((report) => (
          <ReportCard
            key={report.key}
            report={report}
            generating={generating}
            lastExported={lastExported[report.key]}
            rowCount={rowCounts[report.key]}
            countingRows={countingRows}
            onExport={runExport}
          />
        ))}
      </div>

      {/* ---------- Info strip ---------- */}
      <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200/70 bg-white/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
        <FileText size={15} className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
        <p className="text-[12.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          Reports are built in your browser from live data and saved as{' '}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">.pdf</span> files.
          Each export includes a generated timestamp and a formatted table.
        </p>
      </div>

      {/* Keyframe for progress bar (scoped via Tailwind arbitrary) */}
      <style>{`
        @keyframes shimmer {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
      `}</style>
    </div>
  )
}