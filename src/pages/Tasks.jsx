import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  Plus, X, Pencil, Trash2, CheckSquare, FolderKanban, Calendar, Flag,
  ChevronDown, SearchX, AlertCircle, Filter, RotateCcw, Check, Clock, Loader2,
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
  project_id: '', title: '', description: '', status: 'todo', priority: 'medium', due_date: '',
}

const STATUS_OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
]

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

const FILTER_OPTIONS = [{ value: 'all', label: 'All' }, ...STATUS_OPTIONS]

const STATUS_STYLES = {
  todo: { badge: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-700/40 dark:text-zinc-300 dark:ring-zinc-500/30', dot: 'bg-zinc-400' },
  in_progress: { badge: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-400/20', dot: 'bg-blue-500' },
  review: { badge: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20', dot: 'bg-amber-500' },
  done: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20', dot: 'bg-emerald-500' },
}
const DEFAULT_STATUS = {
  badge: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-300',
  dot: 'bg-zinc-400',
}

const PRIORITY_STYLES = {
  low: { dot: 'bg-zinc-400', text: 'text-zinc-600 dark:text-zinc-400', badge: 'bg-zinc-100 text-zinc-700 ring-zinc-500/15 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700' },
  medium: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400', badge: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20' },
  high: { dot: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-400', badge: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-400/20' },
}

const TAG_TONES = {
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
}

const statusLabel = (status) =>
  STATUS_OPTIONS.find((o) => o.value === status)?.label ??
  (status ? String(status).replace(/_/g, ' ') : 'Unknown')

const priorityLabel = (priority) =>
  PRIORITY_OPTIONS.find((o) => o.value === priority)?.label ?? 'Low'

/* ============================================================
   DATE HELPERS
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

function isOverdue(task, today) {
  const due = parseDate(task.due_date)
  return Boolean(due) && task.status !== 'done' && due < today
}

function toISO(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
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

function PriorityBadge({ priority }) {
  if (!priority) return <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
  const s = PRIORITY_STYLES[priority] || PRIORITY_STYLES.low
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {priorityLabel(priority)}
    </span>
  )
}

function Tag({ tone, children }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${TAG_TONES[tone]}`}>
      {children}
    </span>
  )
}

function TaskCheck({ done, onToggle, disabled = false, title }) {
  const interactive = typeof onToggle === 'function'
  const base = 'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors'
  const state = done
    ? 'border-emerald-500 bg-emerald-500 text-white'
    : 'border-zinc-300 text-transparent dark:border-zinc-600'
  const inner = <CheckSquare size={11} strokeWidth={3} />

  if (!interactive) return <span aria-hidden="true" className={`${base} ${state}`}>{inner}</span>

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      title={title || (done ? 'Mark as to do' : 'Mark as done')}
      aria-label={title || (done ? 'Mark as to do' : 'Mark as done')}
      aria-pressed={done}
      className={`${base} ${state} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-zinc-900`}
    >
      {inner}
    </button>
  )
}

function TaskTitle({ task, className = '' }) {
  const done = task.status === 'done'
  return (
    <p
      className={`truncate text-sm font-semibold ${
        done ? 'text-zinc-400 line-through dark:text-zinc-500' : 'text-zinc-900 dark:text-white'
      } ${className}`}
      title={task.title}
    >
      {task.title}
    </p>
  )
}

function DueCell({ task, today }) {
  if (!task.due_date) return <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>

  const due = parseDate(task.due_date)
  const done = task.status === 'done'
  const overdue = isOverdue(task, today)
  const dueToday = !done && due && due.getTime() === today.getTime()

  return (
    <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
      <span className={`inline-flex items-center gap-1.5 text-[12.5px] tabular-nums ${overdue ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-zinc-600 dark:text-zinc-400'}`}>
        <Calendar size={13} aria-hidden="true" className={`shrink-0 ${overdue ? 'text-rose-500' : 'text-zinc-400'}`} />
        {fmtDate(task.due_date)}
      </span>
      {overdue && <Tag tone="rose"><AlertCircle size={10} aria-hidden="true" /> Overdue</Tag>}
      {dueToday && <Tag tone="amber">Today</Tag>}
    </div>
  )
}

function ProjectCell({ name }) {
  if (!name) return <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
  return (
    <span className="inline-flex max-w-[220px] items-center gap-1.5 text-[13px] text-zinc-600 dark:text-zinc-400">
      <FolderKanban size={13} className="shrink-0 opacity-60" aria-hidden="true" />
      <span className="truncate" title={name}>{name}</span>
    </span>
  )
}

function RowActions({ name, onEdit, onDelete }) {
  return (
    <div className="flex justify-end gap-1">
      <button
        type="button" onClick={onEdit} title="Edit" aria-label={`Edit task ${name || ''}`.trim()}
        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
      >
        <Pencil size={15} />
      </button>
      <button
        type="button" onClick={onDelete} title="Delete" aria-label={`Delete task ${name || ''}`.trim()}
        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
      >
        <Trash2 size={15} />
      </button>
    </div>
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
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800" aria-busy="true" aria-label="Loading tasks">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-4 p-4">
          <div className="h-5 w-5 shrink-0 rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-1/4 rounded bg-zinc-100 dark:bg-zinc-800/60" />
          </div>
          <div className="hidden h-5 w-20 rounded-full bg-zinc-100 sm:block dark:bg-zinc-800" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({ hasAnyTasks, showClear, onClear }) {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
        {hasAnyTasks ? <SearchX size={22} /> : <CheckSquare size={22} />}
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {hasAnyTasks ? 'No tasks match your filters' : 'No tasks yet'}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {hasAnyTasks ? 'Try a different search term or status.' : 'Add your first task to start tracking execution.'}
      </p>
      {showClear && (
        <button type="button" onClick={onClear} className={`mt-3 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700 dark:text-indigo-400 dark:hover:bg-indigo-500/10 ${FOCUS}`}>
          <RotateCcw size={13} aria-hidden="true" /> Clear filters
        </button>
      )}
    </div>
  )
}

function ExecutionSummary({ tasks, today }) {
  const total = tasks.length
  if (total === 0) return null
  const overdue = tasks.filter((t) => isOverdue(t, today)).length
  const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000)
  const doneThisWeek = tasks.filter((t) => {
    if (t.status !== 'done') return false
    const due = parseDate(t.due_date)
    return due && due >= weekAgo && due <= today
  }).length
  const unassigned = tasks.filter((t) => !t.project_id).length

  return (
    <div className="border-b border-zinc-200/70 bg-zinc-50/40 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-800/20">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
        <span className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Execution</span>
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <Check size={11} aria-hidden="true" className="text-zinc-400" />
          <span>Total</span>
          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{total}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <Clock size={11} aria-hidden="true" className="text-emerald-500" />
          <span>Done this week</span>
          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{doneThisWeek}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <FolderKanban size={11} aria-hidden="true" className="text-zinc-400" />
          <span>Unassigned</span>
          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{unassigned}</span>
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
export default function Tasks() {
  const [tasks, setTasks] = useState([])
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

  const [togglingId, setTogglingId] = useState(null)

  /* ---------- Data ---------- */
  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('tasks')
        .select(`*, projects (name)`)
        .order('created_at', { ascending: false })
      if (error) throw error
      setTasks(data || [])
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchProjects = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('projects').select('id, name')
      if (error) throw error
      setProjects(data || [])
    } catch (error) {
      toast.error(error.message)
    }
  }, [])

  useEffect(() => {
    fetchTasks()
    fetchProjects()
  }, [fetchTasks, fetchProjects])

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
  function openModal(task = null) {
    if (task) {
      setEditingId(task.id)
      setFormData({
        project_id: task.project_id ?? '',
        title: task.title ?? '',
        description: task.description ?? '',
        status: task.status ?? 'todo',
        priority: task.priority ?? 'medium',
        due_date: task.due_date ?? '',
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
        project_id: formData.project_id || null,
        title: formData.title,
        description: formData.description,
        status: formData.status,
        priority: formData.priority,
        due_date: formData.due_date || null,
      }

      if (editingId) {
        const { error } = await supabase.from('tasks').update(payload).eq('id', editingId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('tasks').insert([payload])
        if (error) throw error
      }

      setIsModalOpen(false)
      toast.success(editingId ? 'Task updated' : 'Task created')
      fetchTasks()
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
      const { error } = await supabase.from('tasks').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('Task deleted')
      setDeleteTarget(null)
      fetchTasks()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(false)
    }
  }

  /* ---------- Quick-toggle done ---------- */
  async function handleToggleDone(task) {
    if (togglingId) return
    const next = task.status === 'done' ? 'todo' : 'done'
    try {
      setTogglingId(task.id)
      setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, status: next } : t)))
      const { error } = await supabase.from('tasks').update({ status: next }).eq('id', task.id)
      if (error) throw error
      toast.success(next === 'done' ? 'Marked done' : 'Moved back to to do')
      fetchTasks()
    } catch (error) {
      toast.error(error.message)
      setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)))
    } finally {
      setTogglingId(null)
    }
  }

  /* ---------- Derived ---------- */
  const today = startOfToday()

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false
      if (!q) return true
      return [t.title, t.description, t.projects?.name].some((field) =>
        String(field ?? '').toLowerCase().includes(q)
      )
    })
  }, [tasks, searchTerm, statusFilter])

  const statusCounts = useMemo(() => {
    const counts = { all: tasks.length }
    STATUS_OPTIONS.forEach((o) => { counts[o.value] = 0 })
    tasks.forEach((t) => {
      if (t.status && t.status in counts && t.status !== 'all') counts[t.status]++
    })
    return counts
  }, [tasks])

  const overdueCount = useMemo(
    () => tasks.filter((t) => isOverdue(t, today)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, today.getTime()]
  )

  const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== 'all'
  const clearFilters = () => { setSearchTerm(''); setStatusFilter('all') }

  /* ---------- Due-date quick chips ---------- */
  const setDueDate = (isoOrEmpty) => setFormData((f) => ({ ...f, due_date: isoOrEmpty }))
  const todayISO = toISO(today)
  const tomorrowISO = toISO(new Date(today.getTime() + 24 * 60 * 60 * 1000))
  const nextWeekISO = toISO(new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000))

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
            Execution
          </p>
          <h1 className="text-[26px] md:text-[32px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-1">
            Tasks
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5 flex-wrap">
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{tasks.length}</span> total
            {hasActiveFilters && (
              <>
                <span className="text-zinc-300 dark:text-zinc-600">·</span>
                <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{filteredTasks.length}</span> shown
              </>
            )}
            {overdueCount > 0 && (
              <>
                <span className="text-zinc-300 dark:text-zinc-600">·</span>
                <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400">{overdueCount} overdue</span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className={`inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 active:scale-[0.98] transition-all ${FOCUS}`}
        >
          <Plus size={16} strokeWidth={2.5} /> Add Task
        </button>
      </motion.div>

      {/* ---------- Table card ---------- */}
      <section className={CARD}>

        {!loading && tasks.length > 0 && (
          <ExecutionSummary tasks={tasks} today={today} />
        )}

        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-zinc-200/70 p-4 md:flex-row md:items-center md:justify-between dark:border-zinc-800">
          <div className="min-w-0 md:max-w-md md:flex-1">
            <SearchFilter
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              placeholder="Search title, description, or project..."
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
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            hasAnyTasks={tasks.length > 0}
            showClear={hasActiveFilters}
            onClear={clearFilters}
          />
        ) : (
          <>
            {/* Mobile: stacked cards */}
            <ul className="divide-y divide-zinc-100 md:hidden dark:divide-zinc-800">
              {filteredTasks.map((t) => (
                <li key={t.id} className="p-4">
                  <div className="flex gap-3.5">
                    <div className="pt-0.5">
                      <TaskCheck
                        done={t.status === 'done'}
                        onToggle={() => handleToggleDone(t)}
                        disabled={togglingId === t.id}
                        title={t.status === 'done' ? `Mark "${t.title}" as to do` : `Mark "${t.title}" as done`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <TaskTitle task={t} />
                        <RowActions
                          name={t.title}
                          onEdit={() => openModal(t)}
                          onDelete={() => handleDelete(t.id, t.title)}
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                      </div>
                      {t.description && (
                        <p className="mt-2 line-clamp-2 text-[13px] text-zinc-500 dark:text-zinc-400">
                          {t.description}
                        </p>
                      )}
                      <div className="mt-3 grid grid-cols-1 gap-2 xs:grid-cols-2">
                        <ProjectCell name={t.projects?.name} />
                        <DueCell task={t} today={today} />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] border-collapse text-left">
                <thead>
                  <tr className="bg-zinc-50/70 dark:bg-zinc-800/40 border-b border-zinc-200/70 dark:border-zinc-800">
                    <th scope="col" className={`${TH} pl-5`}>Task</th>
                    <th scope="col" className={TH}>Project</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={TH}>Priority</th>
                    <th scope="col" className={TH}>Due date</th>
                    <th scope="col" className={`${TH} pr-5 text-right`}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredTasks.map((t) => {
                    const overdue = isOverdue(t, today)
                    const done = t.status === 'done'
                    return (
                      <tr
                        key={t.id}
                        className={`group hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors ${done ? 'opacity-75' : ''}`}
                      >
                        <td className={`relative py-3 pl-5 pr-4 align-middle ${overdue ? 'before:absolute before:left-0 before:top-0 before:h-full before:w-0.5 before:bg-rose-500/70' : ''}`}>
                          <div className="flex items-center gap-3 min-w-0">
                            <TaskCheck
                              done={done}
                              onToggle={() => handleToggleDone(t)}
                              disabled={togglingId === t.id}
                              title={done ? `Mark "${t.title}" as to do` : `Mark "${t.title}" as done`}
                            />
                            <div className="min-w-0">
                              <TaskTitle task={t} className="max-w-[300px]" />
                              {t.description && (
                                <p className="max-w-[320px] truncate text-xs text-zinc-500 dark:text-zinc-400" title={t.description}>
                                  {t.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 align-middle"><ProjectCell name={t.projects?.name} /></td>
                        <td className="px-4 py-3 align-middle"><StatusBadge status={t.status} /></td>
                        <td className="px-4 py-3 align-middle"><PriorityBadge priority={t.priority} /></td>
                        <td className="px-4 py-3 align-middle"><DueCell task={t} today={today} /></td>

                        <td className="py-3 pl-4 pr-5 align-middle">
                          <div className="opacity-100 sm:opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <RowActions
                              name={t.title}
                              onEdit={() => openModal(t)}
                              onDelete={() => handleDelete(t.id, t.title)}
                            />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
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
            key="task-modal"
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
              {/* Header — with icon preview */}
              <div className="flex justify-between items-start gap-3 p-5 border-b border-zinc-200/70 dark:border-zinc-800 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm ${formData.status === 'done' ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/25' : 'bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/25'}`}>
                    <CheckSquare size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                      {editingId ? 'Edit Task' : 'Add Task'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {editingId ? 'Update the task details below.' : 'Define a task and assign it to a project.'}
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
                  <label htmlFor="task-title" className={LABEL}>Task Title</label>
                  <input
                    id="task-title" required autoFocus type="text" value={formData.title}
                    onChange={setField('title')}
                    className={INPUT}
                    placeholder="e.g. Finalize listing photos"
                  />
                </div>

                <SelectField
                  id="task-project" label="Project" icon={FolderKanban} optional
                  value={formData.project_id} onChange={setField('project_id')}
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </SelectField>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <SelectField
                    id="task-status" label="Status"
                    value={formData.status} onChange={setField('status')}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </SelectField>

                  <SelectField
                    id="task-priority" label="Priority" icon={Flag}
                    value={formData.priority} onChange={setField('priority')}
                  >
                    {PRIORITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </SelectField>
                </div>

                <div>
                  <label htmlFor="task-due" className={LABEL}>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={13} className="text-zinc-400" aria-hidden="true" />
                      Due Date
                    </span>
                  </label>
                  <input
                    id="task-due" type="date" value={formData.due_date}
                    onChange={setField('due_date')}
                    className={`${INPUT} tabular-nums`}
                  />
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button" onClick={() => setDueDate(todayISO)}
                      className={`rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 ${FOCUS}`}
                    >
                      Today
                    </button>
                    <button
                      type="button" onClick={() => setDueDate(tomorrowISO)}
                      className={`rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 ${FOCUS}`}
                    >
                      Tomorrow
                    </button>
                    <button
                      type="button" onClick={() => setDueDate(nextWeekISO)}
                      className={`rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 ${FOCUS}`}
                    >
                      +1 week
                    </button>
                    {formData.due_date && (
                      <button
                        type="button" onClick={() => setDueDate('')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 ${FOCUS}`}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="task-description" className={LABEL}>
                    Description <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="task-description" rows="3" value={formData.description}
                    onChange={setField('description')}
                    className={`${INPUT} resize-none`}
                    placeholder="Add details, acceptance criteria, or notes…"
                  />
                </div>

                {editingId && formData.status === 'done' && (
                  <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                    <Check size={12} aria-hidden="true" /> This task is currently marked done.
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
                    disabled={submitting} type="submit"
                    className={`flex-[2] inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all ${FOCUS}`}
                  >
                    {submitting && <Loader2 size={15} className="animate-spin" />}
                    {submitting ? 'Saving...' : 'Save Task'}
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
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">Delete task</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Delete task{' '}
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">"{deleteTarget.name}"</span>?
              </p>
              <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-2">This action cannot be undone.</p>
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