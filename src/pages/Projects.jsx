import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  Plus, X, Pencil, Trash2, FolderKanban, Calendar, Wallet, ArrowRight,
  ChevronDown, SearchX, AlertCircle, Filter, RotateCcw, Loader2,
} from 'lucide-react'
import SearchFilter from '../components/SearchFilter'
import toast from 'react-hot-toast'
import { motion, AnimatePresence } from 'framer-motion'

/* ============================================================
   DESIGN TOKENS — synced with Customers.jsx
   ============================================================ */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950'
const EASE = [0.22, 1, 0.36, 1]
const INPUT =
  'w-full px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all'
const LABEL = 'block text-[13px] font-medium text-zinc-700 dark:text-zinc-300 mb-1.5'
const TH = 'px-4 py-3 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500'
const CARD = 'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card overflow-hidden'

/* ============================================================
   CONSTANTS
   ============================================================ */
const EMPTY_FORM = {
  name: '', description: '', status: 'planning', start_date: '', end_date: '', budget: '',
}

const STATUS_OPTIONS = [
  { value: 'planning', label: 'Planning' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'on_hold', label: 'On hold' },
]

const FILTER_OPTIONS = [{ value: 'all', label: 'All' }, ...STATUS_OPTIONS]

const STATUS_STYLES = {
  planning: {
    badge: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-700/40 dark:text-zinc-300 dark:ring-zinc-500/30',
    dot: 'bg-zinc-400',
  },
  in_progress: {
    badge: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-400/20',
    dot: 'bg-blue-500',
  },
  completed: {
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20',
    dot: 'bg-emerald-500',
  },
  on_hold: {
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20',
    dot: 'bg-amber-500',
  },
}
const DEFAULT_STATUS = {
  badge: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-300',
  dot: 'bg-zinc-400',
}

const statusLabel = (status) =>
  STATUS_OPTIONS.find((o) => o.value === status)?.label ??
  (status ? String(status).replace(/_/g, ' ') : 'Unknown')

/* ============================================================
   DATE & FORMAT HELPERS
   ============================================================ */
function parseDate(value) {
  if (!value) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

const fmtDate = (value) => {
  const d = parseDate(value)
  return d ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
}

const formatBudget = (value) => {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  return Number.isNaN(n) ? '—' : `$${n.toLocaleString()}`
}

function isOverdue(project, today) {
  const end = parseDate(project.end_date)
  return Boolean(end) && end < today && project.status !== 'completed'
}

function timelineProgress(project, today) {
  const start = parseDate(project.start_date)
  const end = parseDate(project.end_date)
  if (!start || !end || end <= start) return null
  if (project.status === 'completed') return 100
  const ratio = (today - start) / (end - start)
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100)
}

/* ============================================================
   PRESENTATIONAL HELPERS
   ============================================================ */
function StatusBadge({ status }) {
  const s = STATUS_STYLES[status] || DEFAULT_STATUS
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  )
}

function ProjectMark({ className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-500/25 ${className}`}
    >
      <FolderKanban size={16} />
    </span>
  )
}

function RowActions({ name, onEdit, onDelete }) {
  return (
    <div className="flex justify-end gap-1">
      <button
        type="button" onClick={onEdit} title="Edit" aria-label={`Edit ${name || 'project'}`}
        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
      >
        <Pencil size={15} />
      </button>
      <button
        type="button" onClick={onDelete} title="Delete" aria-label={`Delete ${name || 'project'}`}
        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}

function TimelineCell({ project, today }) {
  const start = fmtDate(project.start_date)
  const end = fmtDate(project.end_date)
  const overdue = isOverdue(project, today)
  const progress = timelineProgress(project, today)

  return (
    <div className="min-w-[180px]">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap text-[12.5px] text-zinc-600 dark:text-zinc-400">
        <Calendar size={13} className="shrink-0 text-zinc-400" aria-hidden="true" />
        <span className="tabular-nums">{start}</span>
        <ArrowRight size={11} className="shrink-0 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />
        <span className={`tabular-nums ${overdue ? 'font-medium text-rose-600 dark:text-rose-400' : ''}`}>{end}</span>
        {overdue && (
          <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700 dark:bg-rose-500/10 dark:text-rose-400">
            <AlertCircle size={10} aria-hidden="true" />
            Overdue
          </span>
        )}
      </div>
      {progress !== null && (
        <div className="mt-2 flex items-center gap-2">
          <div
            role="progressbar" aria-label="Timeline progress"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
            className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${overdue ? 'bg-rose-500' : 'bg-indigo-500'}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="w-10 text-right text-[10px] font-medium tabular-nums text-zinc-400">{progress}%</span>
        </div>
      )}
    </div>
  )
}

function BudgetCell({ value }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums text-zinc-900 dark:text-white">
      <Wallet size={13} className="shrink-0 text-zinc-400" aria-hidden="true" />
      {formatBudget(value)}
    </span>
  )
}

function SelectField({ id, label, icon: Icon, optional = false, children, ...props }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        <span className="inline-flex items-center gap-1.5">
          {Icon && <Icon size={13} className="text-zinc-400" aria-hidden="true" />}
          {label}
          {optional && <span className="text-zinc-400 font-normal">(optional)</span>}
        </span>
      </label>
      <div className="relative">
        <select id={id} className={`${INPUT} appearance-none pr-9`} {...props}>
          {children}
        </select>
        <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400" />
      </div>
    </div>
  )
}

function LoadingRows() {
  return (
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800" aria-busy="true" aria-label="Loading projects">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-4 p-4">
          <div className="h-9 w-9 shrink-0 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800/60" />
          </div>
          <div className="hidden h-5 w-20 rounded-full bg-zinc-100 sm:block dark:bg-zinc-800" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({ hasAnyProjects, showClear, onClear }) {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
        {hasAnyProjects ? <SearchX size={22} /> : <FolderKanban size={22} />}
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {hasAnyProjects ? 'No projects match your filters' : 'No projects yet'}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {hasAnyProjects ? 'Try a different search term or status.' : 'Create your first project to start tracking delivery.'}
      </p>
      {showClear && (
        <button type="button" onClick={onClear} className={`mt-3 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700 dark:text-indigo-400 dark:hover:bg-indigo-500/10 ${FOCUS}`}>
          <RotateCcw size={13} aria-hidden="true" /> Clear filters
        </button>
      )}
    </div>
  )
}

function PortfolioSummary({ projects, today }) {
  const total = projects.length
  if (total === 0) return null
  const totalBudget = projects.reduce((sum, p) => {
    const n = Number(p.budget)
    return sum + (Number.isNaN(n) ? 0 : n)
  }, 0)
  const overdue = projects.filter((p) => isOverdue(p, today)).length
  const inProgress = projects.filter((p) => p.status === 'in_progress').length
  const completed = projects.filter((p) => p.status === 'completed').length

  return (
    <div className="border-b border-zinc-200/70 bg-zinc-50/40 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-800/20">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
        <span className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Portfolio</span>
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <Wallet size={11} aria-hidden="true" className="text-zinc-400" />
          <span>Total budget</span>
          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{formatBudget(totalBudget)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" aria-hidden="true" />
          <span>In progress</span>
          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{inProgress}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          <span>Completed</span>
          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{completed}</span>
        </span>
        {overdue > 0 && (
          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
            <AlertCircle size={11} aria-hidden="true" />
            <span className="font-medium">{overdue} overdue</span>
          </span>
        )}
      </div>
    </div>
  )
}

/* ============================================================
   MAIN
   ============================================================ */
export default function Projects() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [formData, setFormData] = useState(EMPTY_FORM)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  /* ---------- Data ---------- */
  const fetchProjects = useCallback(async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      setProjects(data || [])
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchProjects()
  }, [fetchProjects])

  /* ---------- Modal: Esc + scroll lock ---------- */
  useEffect(() => {
    const open = isModalOpen || !!deleteTarget
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') { setIsModalOpen(false); setDeleteTarget(null) }
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [isModalOpen, deleteTarget])

  /* ---------- Modal open ---------- */
  function openModal(project = null) {
    if (project) {
      setEditingId(project.id)
      setFormData({
        name: project.name ?? '',
        description: project.description ?? '',
        status: project.status ?? 'planning',
        start_date: project.start_date ?? '',
        end_date: project.end_date ?? '',
        budget: project.budget ?? '',
      })
    } else {
      setEditingId(null)
      setFormData(EMPTY_FORM)
    }
    setIsModalOpen(true)
  }

  const setField = (key) => (e) => {
    const value = e.target.value
    setFormData((f) => ({ ...f, [key]: value }))
  }

  /* ---------- Create / update ---------- */
  async function handleSubmit(e) {
    e.preventDefault()
    try {
      setSubmitting(true)
      const payload = {
        name: formData.name,
        description: formData.description,
        status: formData.status,
        start_date: formData.start_date || null,
        end_date: formData.end_date || null,
        budget: formData.budget ? parseFloat(formData.budget) : null,
      }

      if (editingId) {
        const { error } = await supabase.from('projects').update(payload).eq('id', editingId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('projects').insert([payload])
        if (error) throw error
      }

      setIsModalOpen(false)
      toast.success(editingId ? 'Project updated' : 'Project created')
      fetchProjects()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  /* ---------- Delete ---------- */
  function handleDelete(id, name) {
    setDeleteTarget({ id, name })
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      const { error } = await supabase.from('projects').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('Project deleted')
      setDeleteTarget(null)
      fetchProjects()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(false)
    }
  }

  /* ---------- Derived ---------- */
  const filteredProjects = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (!q) return true
      return [p.name, p.description].some((field) =>
        String(field ?? '').toLowerCase().includes(q)
      )
    })
  }, [projects, searchTerm, statusFilter])

  const statusCounts = useMemo(() => {
    const counts = { all: projects.length }
    STATUS_OPTIONS.forEach((o) => { counts[o.value] = 0 })
    projects.forEach((p) => {
      if (p.status && p.status in counts && p.status !== 'all') counts[p.status]++
    })
    return counts
  }, [projects])

  const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== 'all'
  const clearFilters = () => { setSearchTerm(''); setStatusFilter('all') }

  const today = startOfToday()

  /* ---------- Date cross-validation ---------- */
  const dateError = (() => {
    const s = parseDate(formData.start_date)
    const e = parseDate(formData.end_date)
    if (s && e && e < s) return 'End date must be after start date.'
    return null
  })()

  /* ============================================================
     RENDER
     ============================================================ */
  return (
    <div className="max-w-[1600px] mx-auto space-y-6 pb-10">

      {/* ---------- Header ---------- */}
      <motion.div
        initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4"
      >
        <div>
          <p className="text-[11px] font-mono font-medium uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
            Delivery
          </p>
          <h1 className="text-[26px] md:text-[32px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-1">
            Projects
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{projects.length}</span> total
            {hasActiveFilters && (
              <>
                <span className="text-zinc-300 dark:text-zinc-600">·</span>
                <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{filteredProjects.length}</span> shown
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className={`inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 active:scale-[0.98] transition-all ${FOCUS}`}
        >
          <Plus size={16} strokeWidth={2.5} /> Add Project
        </button>
      </motion.div>

      {/* ---------- Table card ---------- */}
      <section className={CARD}>

        {!loading && projects.length > 0 && (
          <PortfolioSummary projects={projects} today={today} />
        )}

        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-zinc-200/70 p-4 md:flex-row md:items-center md:justify-between dark:border-zinc-800">
          <div className="min-w-0 md:max-w-md md:flex-1">
            <SearchFilter
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              placeholder="Search project name or description..."
            />
          </div>

          <div
            role="group"
            aria-label="Filter by status"
            className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5 md:mx-0 md:px-0"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.value
              return (
                <button
                  key={opt.value} type="button" aria-pressed={active} onClick={() => setStatusFilter(opt.value)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${FOCUS} ${
                    active ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                  }`}
                >
                  {opt.label}
                  <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${active ? 'bg-white/20 dark:bg-zinc-900/10' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'}`}>
                    {statusCounts[opt.value] ?? 0}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <LoadingRows />
        ) : filteredProjects.length === 0 ? (
          <EmptyState
            hasAnyProjects={projects.length > 0}
            showClear={hasActiveFilters}
            onClear={clearFilters}
          />
        ) : (
          <>
            {/* Mobile: stacked cards */}
            <ul className="divide-y divide-zinc-100 md:hidden dark:divide-zinc-800">
              {filteredProjects.map((p) => (
                <li key={p.id} className="p-4">
                  <div className="flex gap-3.5">
                    <ProjectMark className="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{p.name}</p>
                        <RowActions
                          name={p.name}
                          onEdit={() => openModal(p)}
                          onDelete={() => handleDelete(p.id, p.name)}
                        />
                      </div>
                      <div className="mt-1.5">
                        <StatusBadge status={p.status} />
                      </div>
                      {p.description && (
                        <p className="mt-2 line-clamp-2 text-[13px] text-zinc-500 dark:text-zinc-400">
                          {p.description}
                        </p>
                      )}
                      <div className="mt-3 grid grid-cols-1 gap-2.5 xs:grid-cols-2">
                        <BudgetCell value={p.budget} />
                        <TimelineCell project={p} today={today} />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="bg-zinc-50/70 dark:bg-zinc-800/40 border-b border-zinc-200/70 dark:border-zinc-800">
                    <th scope="col" className={`${TH} pl-5`}>Project</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={TH}>Budget</th>
                    <th scope="col" className={TH}>Timeline</th>
                    <th scope="col" className={`${TH} pr-5 text-right`}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredProjects.map((p) => (
                    <tr key={p.id} className="group hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">
                      <td className="py-3 pl-5 pr-4 align-middle">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProjectMark className="h-9 w-9" />
                          <div className="min-w-0">
                            <p className="max-w-[260px] truncate text-sm font-semibold text-zinc-900 dark:text-white" title={p.name}>
                              {p.name}
                            </p>
                            {p.description && (
                              <p className="max-w-[300px] truncate text-xs text-zinc-500 dark:text-zinc-400" title={p.description}>
                                {p.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle"><StatusBadge status={p.status} /></td>
                      <td className="px-4 py-3 align-middle"><BudgetCell value={p.budget} /></td>
                      <td className="px-4 py-3 align-middle"><TimelineCell project={p} today={today} /></td>
                      <td className="py-3 pl-4 pr-5 align-middle">
                        <div className="opacity-100 sm:opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <RowActions
                            name={p.name}
                            onEdit={() => openModal(p)}
                            onDelete={() => handleDelete(p.id, p.name)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ---------- ADD/EDIT MODAL — Customers style (1:1) ---------- */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            key="project-modal"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget && !submitting) setIsModalOpen(false) }}
          >
            <motion.div
              initial={{ scale: 0.97, y: 8, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.97, y: 8, opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE }}
              role="dialog" aria-modal="true"
              className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl shadow-zinc-950/20 w-full max-w-md border border-zinc-200/70 dark:border-zinc-800 max-h-[90vh] flex flex-col"
            >
              {/* Header — with live icon preview */}
              <div className="flex justify-between items-start gap-3 p-5 border-b border-zinc-200/70 dark:border-zinc-800 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <ProjectMark className="h-10 w-10" />
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                      {editingId ? 'Edit Project' : 'Add Project'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {editingId ? 'Update the project details below.' : 'Define scope, budget, and timeline.'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className={`p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0 ${FOCUS}`}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">

                <div>
                  <label htmlFor="proj-name" className={LABEL}>Project Name</label>
                  <input
                    id="proj-name" required autoFocus type="text" value={formData.name}
                    onChange={setField('name')}
                    className={INPUT}
                    placeholder="e.g. Marina Tower Launch"
                  />
                </div>

                <div>
                  <label htmlFor="proj-description" className={LABEL}>
                    Description <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="proj-description" rows="3" value={formData.description}
                    onChange={setField('description')}
                    className={`${INPUT} resize-none`}
                    placeholder="Short summary of the project…"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <SelectField
                    id="proj-status" label="Status"
                    value={formData.status} onChange={setField('status')}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </SelectField>

                  <div>
                    <label htmlFor="proj-budget" className={LABEL}>
                      <span className="inline-flex items-center gap-1.5">
                        <Wallet size={13} className="text-zinc-400" aria-hidden="true" />
                        Budget ($) <span className="text-zinc-400 font-normal">(optional)</span>
                      </span>
                    </label>
                    <input
                      id="proj-budget" type="number" step="any" min="0" inputMode="decimal"
                      value={formData.budget}
                      onChange={setField('budget')}
                      className={`${INPUT} tabular-nums`}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="proj-start" className={LABEL}>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={13} className="text-zinc-400" aria-hidden="true" />
                        Start Date
                      </span>
                    </label>
                    <input
                      id="proj-start" type="date" value={formData.start_date}
                      max={formData.end_date || undefined}
                      onChange={setField('start_date')}
                      className={`${INPUT} tabular-nums ${dateError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="proj-end" className={LABEL}>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={13} className="text-zinc-400" aria-hidden="true" />
                        End Date
                      </span>
                    </label>
                    <input
                      id="proj-end" type="date" value={formData.end_date}
                      min={formData.start_date || undefined}
                      onChange={setField('end_date')}
                      className={`${INPUT} tabular-nums ${dateError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                      aria-invalid={dateError ? 'true' : undefined}
                      aria-describedby={dateError ? 'proj-date-error' : undefined}
                    />
                  </div>
                </div>

                {dateError && (
                  <p id="proj-date-error" className="flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                    <AlertCircle size={12} aria-hidden="true" />
                    {dateError}
                  </p>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className={`flex-1 text-sm font-medium py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors ${FOCUS}`}
                  >
                    Cancel
                  </button>
                  <button
                    disabled={submitting || Boolean(dateError)} type="submit"
                    className={`flex-[2] inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all ${FOCUS}`}
                  >
                    {submitting && <Loader2 size={15} className="animate-spin" />}
                    {submitting ? 'Saving...' : 'Save Project'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- DELETE CONFIRMATION MODAL — Customers style (1:1) ---------- */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            key="delete-modal"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) setDeleteTarget(null) }}
          >
            <motion.div
              initial={{ scale: 0.97, y: 8, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.97, y: 8, opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE }}
              role="alertdialog" aria-modal="true" aria-label="Confirm delete"
              className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl shadow-zinc-950/20 w-full max-w-sm p-5 border border-zinc-200/70 dark:border-zinc-800"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
                <Trash2 size={18} />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">Delete project</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Delete project{' '}
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">"{deleteTarget.name}"</span>?
              </p>
              <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-2">
                This will also delete all associated tasks. This action cannot be undone.
              </p>
              <div className="flex gap-2 mt-5">
                <button
                  onClick={() => setDeleteTarget(null)}
                  className={`flex-1 text-sm font-medium py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors ${FOCUS}`}
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={deleting}
                  className={`flex-1 inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium py-2.5 rounded-xl shadow-sm shadow-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${FOCUS}`}
                >
                  {deleting && <Loader2 size={15} className="animate-spin" />}
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}