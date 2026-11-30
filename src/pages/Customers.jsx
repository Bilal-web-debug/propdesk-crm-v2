import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Plus, X, Pencil, Trash2, Mail, Phone, Users, SearchX, Loader2 } from 'lucide-react'
import SearchFilter from '../components/SearchFilter'
import toast from 'react-hot-toast'
import { motion, AnimatePresence } from 'framer-motion'

/* ============================================================
   DESIGN TOKENS — synced with Dashboard.jsx / Properties.jsx
   ============================================================ */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950'
const EASE = [0.22, 1, 0.36, 1]
const INPUT =
  'w-full px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all'
const LABEL = 'block text-[13px] font-medium text-zinc-700 dark:text-zinc-300 mb-1.5'

/* ---------- avatar helpers (presentational only) — preserved 1:1 ---------- */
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

const Avatar = ({ name, size = 'w-9 h-9 text-xs' }) => (
  <div className={`${size} rounded-full bg-gradient-to-br ${avatarGradient(name)} ring-1 ring-inset ring-white/25 flex items-center justify-center text-white font-semibold shadow-sm flex-shrink-0`}>
    {initials(name)}
  </div>
)

const EmptyState = ({ icon: Icon, title, sub, children }) => (
  <div className="p-16 text-center">
    <div className="w-12 h-12 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 mx-auto flex items-center justify-center text-zinc-400 dark:text-zinc-500 mb-4">
      <Icon size={20} />
    </div>
    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{title}</p>
    {sub && <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{sub}</p>}
    {children}
  </div>
)

export default function Customers() {
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Additive state: client-side search + in-app delete confirmation
  const [searchTerm, setSearchTerm] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [formData, setFormData] = useState({
    full_name: '', email: '', phone: '', requirements: ''
  })

  useEffect(() => {
    fetchCustomers()
  }, [])

  // Escape closes any open modal + body scroll lock while one is open
  useEffect(() => {
    const open = isModalOpen || !!deleteTarget
    if (!open) return
    const h = (e) => { if (e.key === 'Escape') { setIsModalOpen(false); setDeleteTarget(null) } }
    window.addEventListener('keydown', h)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev }
  }, [isModalOpen, deleteTarget])

  async function fetchCustomers() {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      setCustomers(data || [])
    } catch (error) {
      toast.error(error.message) // was: alert(error.message)
    } finally {
      setLoading(false)
    }
  }

  function openModal(customer = null) {
    if (customer) {
      setEditingId(customer.id)
      setFormData({
        full_name: customer.full_name || '',
        email: customer.email || '',
        phone: customer.phone || '',
        requirements: customer.requirements || ''
      })
    } else {
      setEditingId(null)
      setFormData({ full_name: '', email: '', phone: '', requirements: '' })
    }
    setIsModalOpen(true)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    try {
      setSubmitting(true)

      const payload = {
        full_name: formData.full_name,
        email: formData.email,
        phone: formData.phone,
        requirements: formData.requirements
      }

      if (editingId) {
        const { error } = await supabase.from('customers').update(payload).eq('id', editingId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('customers').insert([payload])
        if (error) throw error
      }

      setIsModalOpen(false)
      toast.success('Customer saved successfully!') // additive feedback (matches Properties)
      fetchCustomers()
    } catch (error) {
      toast.error(error.message) // was: alert(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Opens the confirm modal (same signature as before: id, name)
  function handleDelete(id, name) {
    setDeleteTarget({ id, name })
  }

  // The actual delete — same Supabase call as before
  async function confirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      const { error } = await supabase.from('customers').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('Customer deleted!') // additive feedback
      setDeleteTarget(null)
      fetchCustomers()
    } catch (error) {
      toast.error(error.message) // was: alert(error.message)
    } finally {
      setDeleting(false)
    }
  }

  // 🔍 Additive client-side filter — no query changes; same full dataset in memory
  const filteredCustomers = customers.filter((c) => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return true
    return (
      c.full_name?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.phone?.toLowerCase().includes(q) ||
      c.requirements?.toLowerCase().includes(q)
    )
  })

  const isFiltering = searchTerm.trim() !== ''
  const isEmpty = !loading && filteredCustomers.length === 0
  const noMatches = !loading && customers.length > 0 && filteredCustomers.length === 0

  const contactLink = 'flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors rounded'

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
            Contacts
          </p>
          <h1 className="text-[26px] md:text-[32px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-1">
            Customers
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{customers.length}</span> total
            {isFiltering && (
              <>
                <span className="text-zinc-300 dark:text-zinc-600">·</span>
                <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{filteredCustomers.length}</span> shown
              </>
            )}
          </p>
        </div>
        <button
          onClick={() => openModal()}
          className={`inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 active:scale-[0.98] transition-all ${FOCUS}`}
        >
          <Plus size={16} strokeWidth={2.5} /> Add Customer
        </button>
      </motion.div>

      {/* ---------- Search (additive, reuses existing SearchFilter) ---------- */}
      <div className="flex-1 min-w-0">
        <SearchFilter
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          placeholder="Search by name, email, phone, or requirements..."
        />
      </div>

      {/* ---------- Content ---------- */}
      {loading ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card p-5 space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-zinc-200/70 dark:bg-zinc-800 flex-shrink-0 animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 rounded bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800/60 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card">
          <EmptyState icon={Users} title="No customers yet" sub="Add your first customer to start tracking relationships.">
            <button
              onClick={() => openModal()}
              className={`mt-4 inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-xl shadow-sm shadow-indigo-500/20 transition-colors ${FOCUS}`}
            >
              <Plus size={15} strokeWidth={2.5} /> Add Customer
            </button>
          </EmptyState>
        </div>
      ) : noMatches ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card">
          <EmptyState icon={SearchX} title="No customers match your search" sub="Try a different name, email, or phone.">
            <button
              onClick={() => setSearchTerm('')}
              className={`mt-3 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline ${FOCUS} rounded`}
            >
              Clear search
            </button>
          </EmptyState>
        </div>
      ) : (
        <>
          {/* ---------- Table (md and up) ---------- */}
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: 0.08 }}
            className="hidden md:block bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="bg-zinc-50/70 dark:bg-zinc-800/40 border-b border-zinc-200/70 dark:border-zinc-800">
                    {['Name', 'Contact', 'Requirements'].map((h) => (
                      <th key={h} scope="col" className="px-4 py-3 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
                        {h}
                      </th>
                    ))}
                    <th scope="col" className="px-4 py-3 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredCustomers.map((c) => (
                    <tr key={c.id} className="group hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">

                      {/* Name + avatar */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={c.full_name} />
                          <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate max-w-[200px]">
                            {c.full_name || 'Unnamed'}
                          </span>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 text-[13px]">
                          {c.email ? (
                            <a
                              href={`mailto:${c.email}`}
                              className={`${contactLink} truncate max-w-[240px] ${FOCUS}`}
                            >
                              <Mail size={13} className="flex-shrink-0 opacity-70" />
                              <span className="truncate">{c.email}</span>
                            </a>
                          ) : null}
                          {c.phone ? (
                            <a
                              href={`tel:${c.phone}`}
                              className={`${contactLink} tabular-nums ${FOCUS}`}
                            >
                              <Phone size={13} className="flex-shrink-0 opacity-70" />
                              <span>{c.phone}</span>
                            </a>
                          ) : null}
                          {!c.email && !c.phone && (
                            <span className="text-zinc-400 dark:text-zinc-500 text-xs">No contact info</span>
                          )}
                        </div>
                      </td>

                      {/* Requirements */}
                      <td className="px-4 py-3">
                        {c.requirements ? (
                          <p className="text-[13px] text-zinc-600 dark:text-zinc-400 max-w-xs truncate" title={c.requirements}>
                            {c.requirements}
                          </p>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500 text-xs">—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1 opacity-100 sm:opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            onClick={() => openModal(c)}
                            className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
                            title="Edit"
                            aria-label={`Edit ${c.full_name || 'customer'}`}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            onClick={() => handleDelete(c.id, c.full_name)}
                            className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
                            title="Delete"
                            aria-label={`Delete ${c.full_name || 'customer'}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>

          {/* ---------- Cards (mobile) — same data, same handlers ---------- */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: 0.08 }} className="md:hidden space-y-3">
            {filteredCustomers.map((c) => (
              <div key={c.id} className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={c.full_name} size="w-10 h-10 text-xs" />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {c.full_name || 'Unnamed'}
                    </h3>
                    <div className="flex flex-col gap-0.5 mt-1.5 text-[12px]">
                      {c.email && (
                        <a href={`mailto:${c.email}`} className={`${contactLink} truncate ${FOCUS}`}>
                          <Mail size={12} className="flex-shrink-0 opacity-70" />
                          <span className="truncate">{c.email}</span>
                        </a>
                      )}
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className={`${contactLink} tabular-nums ${FOCUS}`}>
                          <Phone size={12} className="flex-shrink-0 opacity-70" />
                          <span>{c.phone}</span>
                        </a>
                      )}
                      {!c.email && !c.phone && (
                        <span className="text-zinc-400 dark:text-zinc-500 text-xs">No contact info</span>
                      )}
                    </div>
                    {c.requirements && (
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-2 line-clamp-2" title={c.requirements}>
                        {c.requirements}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 flex-shrink-0">
                    <button
                      onClick={() => openModal(c)}
                      className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
                      aria-label={`Edit ${c.full_name || 'customer'}`}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(c.id, c.full_name)}
                      className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
                      aria-label={`Delete ${c.full_name || 'customer'}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </motion.div>
        </>
      )}

      {/* ---------- Add/Edit Modal ---------- */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            key="customer-modal"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false) }}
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
                  <Avatar name={formData.full_name} size="w-10 h-10 text-xs" />
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                      {editingId ? 'Edit Customer' : 'Add Customer'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {editingId ? 'Update customer details below.' : 'Enter contact information.'}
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
                  <label htmlFor="cust-name" className={LABEL}>Full Name</label>
                  <input
                    id="cust-name" required autoFocus type="text" value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    className={INPUT}
                    placeholder="e.g. Ali Khan"
                  />
                </div>

                <div>
                  <label htmlFor="cust-email" className={LABEL}>
                    Email <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="cust-email" type="email" value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={INPUT}
                    placeholder="name@example.com"
                  />
                </div>

                <div>
                  <label htmlFor="cust-phone" className={LABEL}>Phone</label>
                  <input
                    id="cust-phone" required type="text" value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className={`${INPUT} tabular-nums`}
                    placeholder="+92 300 1234567"
                  />
                </div>

                <div>
                  <label htmlFor="cust-req" className={LABEL}>Requirements</label>
                  <textarea
                    id="cust-req" rows="3" value={formData.requirements}
                    onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
                    className={`${INPUT} resize-none`}
                    placeholder="e.g. Looking for 3 bed house in DHA"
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
                    {submitting ? 'Saving...' : 'Save Customer'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- Delete Confirmation Modal ---------- */}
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
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">Delete customer</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Delete customer{' '}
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