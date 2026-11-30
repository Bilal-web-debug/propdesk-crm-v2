import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Plus, X, Upload, Pencil, Trash2, Building2, SearchX, Loader2, MapPin } from 'lucide-react'
import SearchFilter from '../components/SearchFilter'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { motion, AnimatePresence } from 'framer-motion'

/* ============================================================
   DESIGN TOKENS — synced with Dashboard.jsx
   Status colors now match the Dashboard's DOT_COLORS map
   (sold: zinc→indigo, rented: blue→sky) so a status is the
   same color everywhere in the app.
   ============================================================ */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950'
const EASE = [0.22, 1, 0.36, 1]

const STATUS_STYLES = {
  available: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 ring-emerald-600/20',
  sold:      'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400 ring-indigo-600/20',
  rented:    'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400 ring-sky-600/20',
  pending:   'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 ring-amber-600/20',
}
const STATUS_DOTS = { available: '#10b981', sold: '#6366f1', rented: '#0ea5e9', pending: '#f59e0b' }

const StatusBadge = ({ status }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize ring-1 ring-inset whitespace-nowrap ${
      STATUS_STYLES[status] || 'bg-zinc-100 text-zinc-700 dark:bg-zinc-700/40 dark:text-zinc-300 ring-zinc-500/20'
    }`}
  >
    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: STATUS_DOTS[status] || '#a1a1aa' }} />
    {status}
  </span>
)

const INPUT =
  'w-full px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all'
const LABEL = 'block text-[13px] font-medium text-zinc-700 dark:text-zinc-300 mb-1.5'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'sold', label: 'Sold' },
  { value: 'rented', label: 'Rented' },
  { value: 'pending', label: 'Pending' },
]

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

export default function Properties() {
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const { role } = useAuth()

  // 🔍 Search & Filter states — unchanged
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [formData, setFormData] = useState({
    title: '', location: '', price: '', property_type: 'Apartment', status: 'available'
  })
  const [imageFile, setImageFile] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Additive state: current-image preview while editing, selected-file preview,
  // and the in-app delete confirmation
  const [existingImage, setExistingImage] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    fetchProperties()
  }, [])

  // Local object-URL preview for the newly selected file (no upload happens here)
  useEffect(() => {
    if (!imageFile) { setImagePreview(null); return }
    const url = URL.createObjectURL(imageFile)
    setImagePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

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

  async function fetchProperties() {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      setProperties(data || [])
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  function openModal(property = null) {
    if (property) {
      setEditingId(property.id)
      setFormData({
        title: property.title,
        location: property.location,
        price: property.price,
        property_type: property.property_type,
        status: property.status,
      })
      setExistingImage(property.image_url || null)
      setImageFile(null)
    } else {
      setEditingId(null)
      setFormData({ title: '', location: '', price: '', property_type: 'Apartment', status: 'available' })
      setExistingImage(null)
      setImageFile(null)
    }
    setIsModalOpen(true)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    try {
      setSubmitting(true)
      let image_url = undefined

      if (imageFile) {
        const fileExt = imageFile.name.split('.').pop()
        const fileName = `${Math.random()}.${fileExt}`
        const { error: uploadError } = await supabase.storage
          .from('property-images')
          .upload(fileName, imageFile)
        if (uploadError) throw uploadError

        const { data: { publicUrl } } = supabase.storage
          .from('property-images')
          .getPublicUrl(fileName)
        image_url = publicUrl
      }

      if (editingId) {
        const updateData = {
          title: formData.title,
          location: formData.location,
          price: parseFloat(formData.price),
          property_type: formData.property_type,
          status: formData.status,
        }
        if (image_url) updateData.image_url = image_url
        const { error } = await supabase.from('properties').update(updateData).eq('id', editingId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('properties').insert([{
          title: formData.title,
          location: formData.location,
          price: parseFloat(formData.price),
          property_type: formData.property_type,
          status: formData.status,
          image_url: image_url || null,
        }])
        if (error) throw error
      }

      setIsModalOpen(false)
      toast.success('Property saved successfully!')
      fetchProperties()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Opens the confirm modal (same signature as before: id, title)
  function handleDelete(id, title) {
    setDeleteTarget({ id, title })
  }

  // The actual delete — same Supabase call as before, with the toast-order
  // bug fixed: success only fires after the error check passes.
  async function confirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      const { error } = await supabase.from('properties').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('Property deleted!')
      setDeleteTarget(null)
      fetchProperties()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(false)
    }
  }

  // 🔍 Filter logic — unchanged
  const filteredProperties = properties.filter((prop) => {
    const matchesSearch =
      prop.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      prop.location?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || prop.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const isEmpty = !loading && filteredProperties.length === 0
  const noMatches = !loading && properties.length > 0 && filteredProperties.length === 0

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
            Inventory
          </p>
          <h1 className="text-[26px] md:text-[32px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-1">
            Properties
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{properties.length}</span> total
            <span className="text-zinc-300 dark:text-zinc-600">·</span>
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{filteredProperties.length}</span> shown
          </p>
        </div>
        <button
          onClick={() => openModal()}
          className={`inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm shadow-indigo-500/20 active:scale-[0.98] transition-all ${FOCUS}`}
        >
          <Plus size={16} strokeWidth={2.5} /> Add Property
        </button>
      </motion.div>

      {/* ---------- Search & Filter Bar ---------- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <SearchFilter
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            placeholder="Search by title or location..."
          />
        </div>

        {/* Status filter — same state/values as the old <select>, now segmented pills */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const active = statusFilter === f.value
            return (
              <button
                key={f.value}
                onClick={() => setStatusFilter(f.value)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-[12.5px] font-medium border transition-colors ${FOCUS} ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {f.value !== 'all' && (
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: STATUS_DOTS[f.value] }} />
                )}
                {f.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* ---------- Content ---------- */}
      {loading ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card p-5 space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="w-16 h-12 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 rounded bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
                <div className="h-3 w-1/4 rounded bg-zinc-100 dark:bg-zinc-800/60 animate-pulse" />
              </div>
              <div className="h-6 w-16 rounded-full bg-zinc-200/70 dark:bg-zinc-800 animate-pulse hidden sm:block" />
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card">
          <EmptyState icon={Building2} title="No properties yet" sub="Add your first property to get started.">
            {(searchTerm || statusFilter !== 'all') && (
              <button
                onClick={() => { setSearchTerm(''); setStatusFilter('all') }}
                className={`mt-3 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline ${FOCUS} rounded`}
              >
                Clear filters
              </button>
            )}
          </EmptyState>
        </div>
      ) : noMatches ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card">
          <EmptyState icon={SearchX} title="No properties match your search" sub="Try adjusting your search or filter.">
            <button
              onClick={() => { setSearchTerm(''); setStatusFilter('all') }}
              className={`mt-3 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline ${FOCUS} rounded`}
            >
              Clear filters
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
                    {['Image', 'Title', 'Location', 'Price', 'Status'].map((h) => (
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
                  {filteredProperties.map((prop) => (
                    <tr key={prop.id} className="group hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">
                      <td className="px-4 py-3">
                        {prop.image_url ? (
                          <img
                            src={prop.image_url}
                            alt={prop.title}
                            loading="lazy"
                            className="w-16 h-12 object-cover rounded-lg ring-1 ring-zinc-200 dark:ring-zinc-700 bg-zinc-100 dark:bg-zinc-800"
                          />
                        ) : (
                          <div className="w-16 h-12 bg-zinc-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center text-zinc-400 dark:text-zinc-500 ring-1 ring-zinc-200 dark:ring-zinc-700">
                            <Building2 size={16} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-zinc-900 dark:text-white max-w-[200px] truncate">
                        {prop.title}
                      </td>
                      <td className="px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400 max-w-[180px] truncate">
                        {prop.location}
                      </td>
                      <td className="px-4 py-3 text-sm font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                        ${prop.price?.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={prop.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1 opacity-100 sm:opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            onClick={() => openModal(prop)}
                            className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
                            title="Edit"
                            aria-label={`Edit ${prop.title}`}
                          >
                            <Pencil size={15} />
                          </button>
                          {role === 'admin' && (
                            <button
                              onClick={() => handleDelete(prop.id, prop.title)}
                              className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
                              title="Delete"
                              aria-label={`Delete ${prop.title}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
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
            {filteredProperties.map((prop) => (
              <div key={prop.id} className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-card p-3.5 flex gap-3.5">
                {prop.image_url ? (
                  <img
                    src={prop.image_url}
                    alt={prop.title}
                    loading="lazy"
                    className="w-20 h-[60px] object-cover rounded-lg ring-1 ring-zinc-200 dark:ring-zinc-700 bg-zinc-100 dark:bg-zinc-800 flex-shrink-0"
                  />
                ) : (
                  <div className="w-20 h-[60px] bg-zinc-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center text-zinc-400 dark:text-zinc-500 ring-1 ring-zinc-200 dark:ring-zinc-700 flex-shrink-0">
                    <Building2 size={18} />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">{prop.title}</h3>
                    <StatusBadge status={prop.status} />
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mt-1 min-w-0">
                    <MapPin size={11} className="flex-shrink-0" />
                    <span className="truncate">{prop.location}</span>
                  </p>
                  <div className="flex items-center justify-between mt-2.5">
                    <p className="text-sm font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                      ${prop.price?.toLocaleString()}
                    </p>
                    <div className="flex gap-1">
                      <button
                        onClick={() => openModal(prop)}
                        className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors ${FOCUS}`}
                        aria-label={`Edit ${prop.title}`}
                      >
                        <Pencil size={15} />
                      </button>
                      {role === 'admin' && (
                        <button
                          onClick={() => handleDelete(prop.id, prop.title)}
                          className={`p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors ${FOCUS}`}
                          aria-label={`Delete ${prop.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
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
            key="form-modal"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false) }}
          >
            <motion.div
              initial={{ scale: 0.97, y: 8, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.97, y: 8, opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE }}
              className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl shadow-zinc-950/20 w-full max-w-lg max-h-[90vh] overflow-y-auto border border-zinc-200/70 dark:border-zinc-800"
            >
              {/* Modal Header */}
              <div className="flex justify-between items-center p-5 border-b border-zinc-200/70 dark:border-zinc-800 sticky top-0 bg-white/90 dark:bg-zinc-900/90 backdrop-blur z-10">
                <div>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                    {editingId ? 'Edit Property' : 'Add New Property'}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {editingId ? 'Update property details below.' : 'Fill in the details to list a new property.'}
                  </p>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className={`p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors ${FOCUS}`}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div>
                  <label htmlFor="prop-title" className={LABEL}>Property Title</label>
                  <input
                    id="prop-title" required autoFocus type="text" value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className={INPUT}
                    placeholder="e.g. Sunset Villa"
                  />
                </div>
                <div>
                  <label htmlFor="prop-location" className={LABEL}>Location</label>
                  <input
                    id="prop-location" required type="text" value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className={INPUT}
                    placeholder="e.g. Dubai Marina"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prop-price" className={LABEL}>Price ($)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-zinc-400 pointer-events-none">$</span>
                      <input
                        id="prop-price" required type="number" value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        className={`${INPUT} pl-7 font-mono tabular-nums`}
                        placeholder="0"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="prop-status" className={LABEL}>Status</label>
                    <select
                      id="prop-status"
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className={INPUT}
                    >
                      <option value="available">Available</option>
                      <option value="sold">Sold</option>
                      <option value="rented">Rented</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={LABEL}>Property Image</label>
                  <div className="relative border-2 border-dashed border-zinc-200 dark:border-zinc-700 rounded-xl p-4 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition-colors">
                    <input
                      type="file" accept="image/*" aria-label="Upload property image"
                      onChange={(e) => setImageFile(e.target.files[0])}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    {imagePreview ? (
                      <div className="flex items-center gap-3 text-left">
                        <img src={imagePreview} alt="Selected preview" className="w-16 h-12 object-cover rounded-lg ring-1 ring-zinc-200 dark:ring-zinc-700 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">{imageFile.name}</p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {Math.max(1, Math.round(imageFile.size / 1024))} KB · click to replace
                          </p>
                        </div>
                      </div>
                    ) : existingImage ? (
                      <div className="flex items-center gap-3 text-left">
                        <img src={existingImage} alt="Current property" className="w-16 h-12 object-cover rounded-lg ring-1 ring-zinc-200 dark:ring-zinc-700 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">Current image</p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Click to upload a replacement</p>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-1">
                        <Upload className="mx-auto h-5 w-5 text-zinc-400 dark:text-zinc-500 mb-1.5" />
                        <p className="text-[13px] text-zinc-600 dark:text-zinc-400 truncate px-2">
                          Click to upload new image
                        </p>
                      </div>
                    )}
                    {imageFile && (
                      <button
                        type="button"
                        onClick={() => setImageFile(null)}
                        className={`absolute top-2 right-2 z-10 p-1.5 rounded-lg bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors ${FOCUS}`}
                        aria-label="Remove selected image"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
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
                    {submitting ? 'Saving...' : editingId ? 'Update Property' : 'Save Property'}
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
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">Delete property</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Kya aap waqai{' '}
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">"{deleteTarget.title}"</span>{' '}
                ko delete karna chahte hain?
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