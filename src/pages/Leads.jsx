import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  Plus, X, Pencil, Trash2, Target, User, Building2, Flag, ChevronDown, SearchX, Loader2
} from 'lucide-react'
import SearchFilter from '../components/SearchFilter'
import toast from 'react-hot-toast'
import { motion, AnimatePresence } from 'framer-motion'

/* ============================================================
   STYLE TOKENS — synced with Customers.jsx
   ============================================================ */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950'
const EASE = [0.22, 1, 0.36, 1]
const INPUT =
  'w-full px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all'
const LABEL = 'block text-[13px] font-medium text-zinc-700 dark:text-zinc-300 mb-1.5'

/* ============================================================
   CONSTANTS
   ============================================================ */
const EMPTY_FORM = { customer_id: '', property_id: '', status: 'new', priority: 'medium', notes: '' }

const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'follow_up', label: 'Follow up' },
  { value: 'closed_won', label: 'Closed won' },
  { value: 'closed_lost', label: 'Closed lost' },
]

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

const FILTER_OPTIONS = [{ value: 'all', label: 'All' }, ...STATUS_OPTIONS]

const STATUS_STYLES = {
  new: { badge: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-400/20', dot: 'bg-blue-500' },
  contacted: { badge: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20', dot: 'bg-amber-500' },
  follow_up: { badge: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-400 dark:ring-violet-400/20', dot: 'bg-violet-500' },
  closed_won: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20', dot: 'bg-emerald-500' },
  closed_lost: { badge: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-400/20', dot: 'bg-rose-500' },
}
const DEFAULT_STATUS = { badge: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-300', dot: 'bg-zinc-400' }

const PRIORITY_STYLES = {
  low: { dot: 'bg-zinc-400', text: 'text-zinc-600 dark:text-zinc-400' },
  medium: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
  high: { dot: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-400' },
}

/* ---------- avatar helpers (same as Customers) ---------- */
const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-blue-500 to-cyan-500',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-fuchsia-500 to-purple-600',
]
function avatarGradient(name = '') {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length]
}
const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || '?'

const statusLabel = (status) =>
  STATUS_OPTIONS.find((o) => o.value === status)?.label ?? (status ? String(status).replace(/_/g, ' ') : 'Unknown')
const priorityLabel = (priority) =>
  PRIORITY_OPTIONS.find((o) => o.value === priority)?.label ?? 'Low'

/* ============================================================
   PRESENTATIONAL HELPERS (same style as Customers)
   ============================================================ */
const Avatar = ({ name, size = 'w-9 h-9 text-xs' }) => (
  <div className={`${size} rounded-full bg-gradient-to-br ${avatarGradient(name)} ring-1 ring-inset ring-white/25 flex items-center justify-center text-white font-semibold shadow-sm flex-shrink-0`}>
    {initials(name)}
  </div>
)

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
  const s = PRIORITY_STYLES[priority] || PRIORITY_STYLES.low
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-medium ${s.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {priorityLabel(priority)}
    </span>
  )
}

function RowActions({ name, onEdit, onDelete }) {
  return (
    <div className="flex justify-end gap-1">
      <button
        type="button" onClick={onEdit} title="Edit" aria-label={`Edit lead for ${name}`}
        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
      >
        <Pencil size={15} />
      </button>
      <button
        type="button" onClick={onDelete} title="Delete" aria-label={`Delete lead for ${name}`}
        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}

/* Select field — Customers-style input (with chevron) */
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
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800" aria-busy="true" aria-label="Loading leads">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-4 p-4">
          <div className="h-10 w-10 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/4 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-1/3 rounded bg-zinc-100 dark:bg-zinc-800/60" />
          </div>
          <div className="hidden h-5 w-20 rounded-full bg-zinc-100 sm:block dark:bg-zinc-800" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({ hasAnyLeads, showClear, onClear }) {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
        {hasAnyLeads ? <SearchX size={22} /> : <Target size={22} />}
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {hasAnyLeads ? 'No leads match your filters' : 'No leads yet'}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {hasAnyLeads ? 'Try a different search term or stage.' : 'Add your first lead to start building your pipeline.'}
      </p>
      {showClear && (
        <button type="button" onClick={onClear} className={`mt-3 rounded-lg px-2 py-1 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700 dark:text-indigo-400 dark:hover:bg-indigo-500/10 ${FOCUS}`}>
          Clear filters
        </button>
      )}
    </div>
  )
}

/* ============================================================
   MAIN
   ============================================================ */
export default function Leads() {
  const [leads, setLeads] = useState([])
  const [customers, setCustomers] = useState([])
  const [properties, setProperties] = useState([])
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
  const fetchLeads = useCallback(async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('leads')
        .select(`*, customers (full_name), properties (title)`)
        .order('created_at', { ascending: false })
      if (error) throw error
      setLeads(data || [])
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchDropdownData = useCallback(async () => {
    try {
      const [custRes, propRes] = await Promise.all([
        supabase.from('customers').select('id, full_name'),
        supabase.from('properties').select('id, title'),
      ])
      if (custRes.error) throw custRes.error
      if (propRes.error) throw propRes.error
      setCustomers(custRes.data || [])
      setProperties(propRes.data || [])
    } catch (error) {
      toast.error(error.message)
    }
  }, [])

  useEffect(() => {
    fetchLeads()
    fetchDropdownData()
  }, [fetchLeads, fetchDropdownData])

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
  function openModal(lead = null) {
    if (lead) {
      setEditingId(lead.id)
      setFormData({
        customer_id: lead.customer_id || '',
        property_id: lead.property_id || '',
        status: lead.status || 'new',
        priority: lead.priority || 'medium',
        notes: lead.notes || '',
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
        customer_id: formData.customer_id || null,
        property_id: formData.property_id || null,
        status: formData.status,
        priority: formData.priority,
        notes: formData.notes,
      }
      if (editingId) {
        const { error } = await supabase.from('leads').update(payload).eq('id', editingId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('leads').insert([payload])
        if (error) throw error
      }
      setIsModalOpen(false)
      toast.success(editingId ? 'Lead updated' : 'Lead added')
      fetchLeads()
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
      const { error } = await supabase.from('leads').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('Lead deleted')
      setDeleteTarget(null)
      fetchLeads()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(false)
    }
  }

  /* ---------- Derived ---------- */
  const filteredLeads = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return leads.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false
      if (!q) return true
      return [lead.customers?.full_name, lead.properties?.title, lead.notes].some((field) =>
        String(field ?? '').toLowerCase().includes(q)
      )
    })
  }, [leads, searchTerm, statusFilter])

  const statusCounts = useMemo(() => {
    const counts = { all: leads.length }
    STATUS_OPTIONS.forEach((o) => { counts[o.value] = 0 })
    leads.forEach((l) => {
      if (l.status && l.status in counts && l.status !== 'all') counts[l.status]++
    })
    return counts
  }, [leads])

  const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== 'all'
  const clearFilters = () => { setSearchTerm(''); setStatusFilter('all') }

  const selectedCustomerName = customers.find((c) => c.id === formData.customer_id)?.full_name || 'Lead'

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
            Pipeline
          </p>
          <h1 className="text-[26px] md:text-[32px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-1">
            Leads
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{leads.length}</span> total
            {hasActiveFilters && (
              <>
                <span className="text-zinc-300 dark:text-zinc-600">·</span>
                <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{filteredLeads.length}</span> shown
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className={`inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 active:scale-[0.98] transition-all ${FOCUS}`}
        >
          <Plus size={16} strokeWidth={2.5} /> Add Lead
        </button>
      </motion.div>

      {/* ---------- Table card ---------- */}
      <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-zinc-200/70 p-4 lg:flex-row lg:items-center lg:justify-between dark:border-zinc-800">
          <div className="min-w-0 lg:max-w-md lg:flex-1">
            <SearchFilter searchTerm={searchTerm} setSearchTerm={setSearchTerm} placeholder="Search customer, property, or notes..." />
          </div>
          <div role="group" aria-label="Filter by stage" className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5 lg:mx-0 lg:px-0">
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
        ) : filteredLeads.length === 0 ? (
          <EmptyState hasAnyLeads={leads.length > 0} showClear={hasActiveFilters} onClear={clearFilters} />
        ) : (
          <>
            {/* Mobile cards */}
            <ul className="divide-y divide-zinc-100 md:hidden dark:divide-zinc-800">
              {filteredLeads.map((lead) => {
                const name = lead.customers?.full_name || 'Unknown customer'
                return (
                  <li key={lead.id} className="flex gap-3.5 p-4">
                    <Avatar name={name} size="w-10 h-10 text-xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{name}</p>
                        <RowActions name={name} onEdit={() => openModal(lead)} onDelete={() => handleDelete(lead.id, name)} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <StatusBadge status={lead.status} />
                        <PriorityBadge priority={lead.priority} />
                      </div>
                      {lead.properties?.title && (
                        <p className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] text-zinc-600 dark:text-zinc-400">
                          <Building2 size={13} className="shrink-0 opacity-70" aria-hidden="true" />
                          <span className="truncate">{lead.properties.title}</span>
                        </p>
                      )}
                      {lead.notes && <p className="mt-1.5 line-clamp-2 text-[13px] text-zinc-500 dark:text-zinc-400">{lead.notes}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="bg-zinc-50/70 dark:bg-zinc-800/40 border-b border-zinc-200/70 dark:border-zinc-800">
                    {['Customer', 'Interested property', 'Status', 'Priority'].map((h) => (
                      <th key={h} scope="col" className="px-4 py-3 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500 first:pl-5">
                        {h}
                      </th>
                    ))}
                    <th scope="col" className="px-4 py-3 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500 text-right pr-5">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredLeads.map((lead) => {
                    const name = lead.customers?.full_name || 'Unknown customer'
                    return (
                      <tr key={lead.id} className="group hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">
                        <td className="py-3 pl-5 pr-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={name} size="w-9 h-9 text-xs" />
                            <div className="min-w-0">
                              <p className="max-w-[220px] truncate text-sm font-semibold text-zinc-900 dark:text-white" title={name}>{name}</p>
                              {lead.notes && <p className="max-w-[260px] truncate text-xs text-zinc-500 dark:text-zinc-400" title={lead.notes}>{lead.notes}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {lead.properties?.title ? (
                            <span className="inline-flex max-w-[240px] items-center gap-1.5 text-[13px] text-zinc-600 dark:text-zinc-400">
                              <Building2 size={13} className="shrink-0 opacity-60" aria-hidden="true" />
                              <span className="truncate" title={lead.properties.title}>{lead.properties.title}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
                        <td className="px-4 py-3"><PriorityBadge priority={lead.priority} /></td>
                        <td className="py-3 pl-4 pr-5">
                          <div className="opacity-100 sm:opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <RowActions name={name} onEdit={() => openModal(lead)} onDelete={() => handleDelete(lead.id, name)} />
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
            key="lead-modal"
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
              {/* Header — with live avatar preview */}
              <div className="flex justify-between items-start gap-3 p-5 border-b border-zinc-200/70 dark:border-zinc-800 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={selectedCustomerName} size="w-10 h-10 text-xs" />
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                      {editingId ? 'Edit Lead' : 'Add Lead'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {editingId ? 'Update lead details below.' : 'Link a customer to a property opportunity.'}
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
                  <SelectField
                    id="lead-customer"
                    label="Customer"
                    icon={User}
                    required
                    value={formData.customer_id}
                    onChange={setField('customer_id')}
                  >
                    <option value="">Select a customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.full_name}</option>
                    ))}
                  </SelectField>
                  {customers.length === 0 && (
                    <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                      No customers yet. Add one on the Customers page first.
                    </p>
                  )}
                </div>

                <SelectField
                  id="lead-property"
                  label="Interested property"
                  icon={Building2}
                  optional
                  value={formData.property_id}
                  onChange={setField('property_id')}
                >
                  <option value="">No property selected</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </SelectField>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <SelectField
                    id="lead-status"
                    label="Status"
                    value={formData.status}
                    onChange={setField('status')}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </SelectField>

                  <SelectField
                    id="lead-priority"
                    label="Priority"
                    icon={Flag}
                    value={formData.priority}
                    onChange={setField('priority')}
                  >
                    {PRIORITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </SelectField>
                </div>

                <div>
                  <label htmlFor="lead-notes" className={LABEL}>Notes</label>
                  <textarea
                    id="lead-notes" rows="3" value={formData.notes}
                    onChange={setField('notes')}
                    className={`${INPUT} resize-none`}
                    placeholder="Add context, next steps, or follow-up details…"
                  />
                </div>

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
                    {submitting ? 'Saving...' : 'Save Lead'}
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
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">Delete lead</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Delete lead for{' '}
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