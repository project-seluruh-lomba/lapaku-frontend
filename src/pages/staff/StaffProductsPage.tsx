import { type ReactNode, useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CakeSlice,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Croissant,
  Gift,
  History,
  Info,
  Lock,
  Package,
  PackagePlus,
  PackageX,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  UserRound,
  X,
  XCircle,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import StaffStockAdjustModal from '../../components/staff/StaffStockAdjustModal'
import { staffApi } from '../../lib/api/services'
import type {
  StaffCategory,
  StaffProduct,
  StaffProductSummary,
  StaffStockMovement,
} from '../../lib/api/types'
import { getStaffCode, getStaffSession } from '../../lib/staff-auth'

type ToastState = {
  message: string
  tone: 'success' | 'info' | 'danger'
}

type StockFilter = 'semua' | 'menipis' | 'habis' | 'aman'
type StatusFilter = 'semua' | 'aktif' | 'nonaktif'

const pageSize = 6
const numberFormatter = new Intl.NumberFormat('id-ID')

function formatRupiah(value: number) {
  return `Rp ${numberFormatter.format(value)}`
}

function formatDateTimeWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function getOperationalShift() {
  const hour =
    Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        hour: 'numeric',
        hour12: false,
      }).format(new Date()),
    ) % 24

  if (hour >= 7 && hour < 15) {
    return { name: 'Pagi', range: '07.00 - 15.00 WIB' }
  }
  if (hour >= 15 && hour < 23) {
    return { name: 'Siang', range: '15.00 - 23.00 WIB' }
  }
  return { name: 'Malam', range: '23.00 - 07.00 WIB' }
}

function stockBadge(product: StaffProduct) {
  if (product.isOutOfStock) {
    return {
      label: 'Stok Habis',
      className: 'bg-[#fee2e2] text-[#b91c1c]',
      dot: 'bg-[#dc2626]',
      bar: 'bg-[#dc2626]',
    }
  }
  if (product.isLowStock) {
    return {
      label: 'Stok Menipis',
      className: 'bg-[#fef3c7] text-[#b45309]',
      dot: 'bg-[#f59e0b]',
      bar: 'bg-[#f59e0b]',
    }
  }
  return {
    label: 'Stok Aman',
    className: 'bg-[#dcfce7] text-[#15803d]',
    dot: 'bg-[#16a34a]',
    bar: 'bg-[#16a34a]',
  }
}

function menuStatus(product: StaffProduct) {
  if (product.isOutOfStock) {
    return {
      label: 'Terkunci Otomatis',
      className: 'bg-slate-100 text-slate-500',
      dot: 'bg-slate-400',
      locked: true,
    }
  }
  if (!product.isActive) {
    return {
      label: 'Nonaktif',
      className: 'bg-slate-100 text-slate-500',
      dot: 'bg-slate-400',
      locked: false,
    }
  }
  return {
    label: 'Aktif',
    className: 'bg-[#dcfce7] text-[#15803d]',
    dot: 'bg-[#16a34a]',
    locked: false,
  }
}

function stockBarPercent(product: StaffProduct) {
  if (product.stock <= 0) return 0
  return Math.min(
    100,
    Math.max(
      4,
      Math.round((product.stock / Math.max(product.minStock * 3, 1)) * 100),
    ),
  )
}

function productSubtitle(product: StaffProduct) {
  if (!product.isActive) return 'Tidak tampil di katalog'
  if (product.isOutOfStock) return 'Display showcase etalase kosong'
  return product.detail || 'Tanpa detail varian'
}

function etalaseLabel(product: StaffProduct) {
  if (!product.isActive) return 'Tidak tampil'
  if (product.isOutOfStock) return 'Etalase kosong'
  return `Etalase ${product.etalase || 'aktif'}`
}

function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  const pages = new Set<number>([1, total, current - 1, current, current + 1])
  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b)
  const result: (number | 'ellipsis')[] = []
  let previous = 0

  for (const page of sorted) {
    if (previous && page - previous > 1) result.push('ellipsis')
    result.push(page)
    previous = page
  }

  return result
}

function ProductThumb({ product }: { product: StaffProduct }) {
  const className =
    'flex size-12 shrink-0 items-center justify-center rounded-xl'
  const slug = product.categorySlug ?? ''

  if (slug === 'minuman') {
    return (
      <span className={`${className} bg-[#e0f2fe] text-[#0284c7]`}>
        <Coffee className="size-5" />
      </span>
    )
  }
  if (slug === 'pastry-roti') {
    return (
      <span className={`${className} bg-[#fef3c7] text-[#b45309]`}>
        <Croissant className="size-5" />
      </span>
    )
  }
  if (slug === 'kue-basah-tradisional') {
    return (
      <span className={`${className} bg-[#fce7f3] text-[#be185d]`}>
        <CakeSlice className="size-5" />
      </span>
    )
  }
  if (slug === 'hampers-paket') {
    return (
      <span className={`${className} bg-[#ede9fe] text-[#6d28d9]`}>
        <Gift className="size-5" />
      </span>
    )
  }

  return (
    <span className={`${className} bg-[#e2e8f0] text-[#475569]`}>
      <Package className="size-5" />
    </span>
  )
}

function StockBadge({ product }: { product: StaffProduct }) {
  const badge = stockBadge(product)

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${badge.className}`}
    >
      <span className={`size-1 rounded-full ${badge.dot}`} />
      {badge.label}
    </span>
  )
}

function MenuStatusBadge({ product }: { product: StaffProduct }) {
  const status = menuStatus(product)

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${status.className}`}
    >
      {status.locked ? (
        <Lock className="size-3" />
      ) : (
        <span className={`size-1 rounded-full ${status.dot}`} />
      )}
      {status.label}
    </span>
  )
}

function StockBar({ product }: { product: StaffProduct }) {
  const badge = stockBadge(product)

  return (
    <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full ${badge.bar}`}
        style={{ width: `${stockBarPercent(product)}%` }}
      />
      <span
        className="absolute left-1/3 top-0 h-full w-px bg-white/70"
        aria-hidden
      />
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  description,
  icon,
  iconClassName,
  accentClassName = '',
}: {
  label: string
  value: number
  hint: string
  description: string
  icon: ReactNode
  iconClassName: string
  accentClassName?: string
}) {
  return (
    <div
      className={`rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${accentClassName}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[8.5px] font-bold uppercase leading-relaxed tracking-[0.08em] text-slate-400">
          {label}
        </p>
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${iconClassName}`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-2 text-[28px] font-extrabold leading-none tracking-tight text-ink">
        {value}
      </p>
      <p className="mt-1.5 text-[10.5px] font-semibold text-slate-600">{hint}</p>
      <p className="mt-1 text-[9.5px] leading-relaxed text-slate-400">
        {description}
      </p>
    </div>
  )
}

function FilterSelect({
  value,
  onChange,
  label,
  children,
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="h-10 w-full appearance-none rounded-xl border border-line bg-white pl-3 pr-9 text-[11px] font-semibold text-slate-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
    </div>
  )
}

function ProductActions({
  product,
  readOnly,
  compact = false,
  onAdjust,
  onHistory,
}: {
  product: StaffProduct
  readOnly: boolean
  compact?: boolean
  onAdjust: (product: StaffProduct) => void
  onHistory: (product: StaffProduct) => void
}) {
  const primaryLabel = product.isOutOfStock ? 'Input Stok' : 'Sesuaikan'

  return (
    <div
      className={
        compact
          ? 'flex items-center gap-2'
          : 'flex items-center justify-end gap-1.5'
      }
    >
      <button
        type="button"
        disabled={readOnly}
        onClick={() => onAdjust(product)}
        className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0B3B34] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 ${
          compact ? 'h-10 flex-1 text-[11px]' : 'h-8 px-3 text-[10px]'
        }`}
      >
        {product.isOutOfStock ? (
          <PackagePlus className="size-3.5" />
        ) : (
          <SlidersHorizontal className="size-3.5" />
        )}
        {primaryLabel}
      </button>
      <button
        type="button"
        onClick={() => onHistory(product)}
        aria-label={`Riwayat stok ${product.name}`}
        title="Lihat riwayat stok"
        className={`flex items-center justify-center rounded-full border border-line bg-white text-slate-500 transition hover:border-primary/30 hover:text-primary ${
          compact ? 'size-10' : 'size-8'
        }`}
      >
        <History className={compact ? 'size-4' : 'size-3.5'} />
      </button>
    </div>
  )
}

const movementKindMeta: Record<
  StaffStockMovement['kind'],
  { label: string; className: string }
> = {
  penjualan: { label: 'Penjualan', className: 'bg-[#fee2e2] text-[#b91c1c]' },
  pembatalan: { label: 'Pembatalan', className: 'bg-[#dcfce7] text-[#15803d]' },
  stok_awal: { label: 'Stok Awal', className: 'bg-[#e0e7ff] text-[#4f46e5]' },
  penyesuaian: { label: 'Penyesuaian', className: 'bg-[#fef3c7] text-[#b45309]' },
}

export default function StaffProductsPage() {
  const navigate = useNavigate()
  const session = getStaffSession()
  const shift = getOperationalShift()
  const [products, setProducts] = useState<StaffProduct[]>([])
  const [categories, setCategories] = useState<StaffCategory[]>([])
  const [summary, setSummary] = useState<StaffProductSummary | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [stockFilter, setStockFilter] = useState<StockFilter>('semua')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('semua')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  const [selected, setSelected] = useState<StaffProduct | null>(null)
  const [history, setHistory] = useState<StaffStockMovement[]>([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyType, setHistoryType] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const [adjustOpen, setAdjustOpen] = useState(false)

  const readOnly = session?.storeStatus !== 'aktif'
  const staffCode = session ? getStaffCode(session) : '-'

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadProducts = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const result = await staffApi.products({
          q: query || undefined,
          categoryId: categoryId || undefined,
          stockStatus: stockFilter === 'semua' ? undefined : stockFilter,
          isActive:
            statusFilter === 'semua'
              ? undefined
              : statusFilter === 'aktif'
                ? 'true'
                : 'false',
          page,
          limit: pageSize,
        })
        setProducts(result.data)
        setTotal(result.meta.total)
        setSummary(result.summary)
        setError(null)
      } catch (err: any) {
        setError(err?.userMessage || 'Gagal memuat produk.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [categoryId, page, query, statusFilter, stockFilter],
  )

  useEffect(() => {
    setLoading(true)
    void loadProducts(true)
  }, [loadProducts])

  useEffect(() => {
    staffApi
      .categories()
      .then((result) => setCategories(result))
      .catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    const handleRefresh = () => {
      void loadProducts()
      if (selected) void loadHistory(selected.id, historyPage, historyType)
    }
    window.addEventListener('ratis:staff-refresh', handleRefresh)
    return () => window.removeEventListener('ratis:staff-refresh', handleRefresh)
  }, [loadProducts, selected, historyPage, historyType])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  async function loadHistory(productId: string, nextPage: number, type: string) {
    setHistoryLoading(true)
    try {
      const result = await staffApi.stockMovements(productId, {
        type: type || undefined,
        page: nextPage,
        limit: 10,
      })
      setHistory(result.data)
      setHistoryTotal(result.meta.total)
      setHistoryError(null)
    } catch (err: any) {
      setHistoryError(err?.userMessage || 'Gagal memuat riwayat stok.')
    } finally {
      setHistoryLoading(false)
    }
  }

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  async function openDetail(product: StaffProduct) {
    setSelected(product)
    setHistoryPage(1)
    setHistoryType('')
    setHistory([])
    setHistoryTotal(0)
    await loadHistory(product.id, 1, '')
  }

  function changeHistoryType(type: string) {
    if (!selected) return
    setHistoryType(type)
    setHistoryPage(1)
    void loadHistory(selected.id, 1, type)
  }

  function changeHistoryPage(next: number) {
    if (!selected) return
    setHistoryPage(next)
    void loadHistory(selected.id, next, historyType)
  }

  function openAdjust(product: StaffProduct) {
    setSelected(product)
    setAdjustOpen(true)
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const end = Math.min(safePage * pageSize, total)
  const historyTotalPages = Math.max(1, Math.ceil(historyTotal / 10))
  const pageNumbers = buildPageNumbers(safePage, totalPages)
  const summaryData: StaffProductSummary = summary ?? {
    totalProducts: total,
    totalActive: total,
    lowStock: 0,
    outOfStock: 0,
    safeStock: 0,
    adjustmentsToday: 0,
    generatedAt: '',
  }
  const hasFilters =
    search.trim().length > 0 ||
    query.length > 0 ||
    categoryId !== '' ||
    stockFilter !== 'semua' ||
    statusFilter !== 'semua'

  function resetFilters() {
    setSearch('')
    setQuery('')
    setCategoryId('')
    setStockFilter('semua')
    setStatusFilter('semua')
    setPage(1)
  }

  if (!session) {
    return null
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink sm:text-[30px]">
            Produk & Stok Fisik
          </h1>
          <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-slate-500 sm:text-[12.5px]">
            Lihat katalog produk dan pantau ketersediaan stok fisik toko secara
            real-time untuk operasional kasir.
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:min-w-[245px]">
          <div>
            <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
              Shift Operasional
            </p>
            <p className="mt-0.5 text-[11.5px] font-extrabold text-ink">
              {shift.name}{' '}
              <span className="font-semibold text-slate-500">({shift.range})</span>
            </p>
          </div>
          <span className="flex size-9 items-center justify-center rounded-full bg-[#eef4ff] text-[#2563eb]">
            <Clock3 className="size-4" />
          </span>
        </div>
      </div>

      {readOnly && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11.5px] text-amber-900">
          <AlertTriangle className="size-4 shrink-0" />
          Toko sedang tidak aktif. Penyesuaian stok dinonaktifkan.
        </div>
      )}

      <section className="mt-4 flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:flex-row lg:items-center">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F0E4] text-[#4f46e5]">
          <ShoppingBag className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold leading-relaxed text-ink">
            Mode Baca Katalog: Penambahan, penghapusan, atau penyesuaian harga
            produk hanya dapat dikelola oleh Akun Pemilik Toko.
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
            Staf kasir memiliki izin terbatas: Pemantauan ketersediaan dan
            Penyesuaian Jumlah Stok Fisik Toko.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[9.5px] font-bold ${
              error
                ? 'bg-red-50 text-red-700'
                : 'bg-[#ecfdf5] text-emerald-700'
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                error ? 'bg-red-500' : 'bg-emerald-500'
              }`}
            />
            {error
              ? 'Gagal sinkron'
              : refreshing
                ? 'Menyegarkan...'
                : 'Katalog Tersinkronisasi'}
          </span>
          <button
            type="button"
            onClick={() => void loadProducts()}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[10px] font-bold text-slate-700 transition hover:border-primary/30 hover:text-primary disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Segarkan Stok
          </button>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Total Produk Aktif"
          value={summaryData.totalActive}
          hint="Item Siap Jual"
          description="Katalog aktif toko"
          icon={<Package className="size-4" />}
          iconClassName="bg-[#F5F0E4] text-[#4f46e5]"
        />
        <StatCard
          label="Stok Kritis / Menipis"
          value={summaryData.lowStock}
          hint="Perlu Restock"
          description="Di bawah ambang batas minimal"
          icon={<AlertTriangle className="size-4" />}
          iconClassName="bg-[#fef3c7] text-[#b45309]"
          accentClassName="border-l-[3px] border-l-[#f59e0b]"
        />
        <StatCard
          label="Stok Habis (Kosong)"
          value={summaryData.outOfStock}
          hint="Item Kosong"
          description="Otomatis nonaktif di tablet kasir"
          icon={<PackageX className="size-4" />}
          iconClassName="bg-[#fee2e2] text-[#b91c1c]"
          accentClassName="border-l-[3px] border-l-[#dc2626]"
        />
        <StatCard
          label="Penyesuaian Hari Ini"
          value={summaryData.adjustmentsToday}
          hint="Kali Audit"
          description={`Tercatat di log audit shift ${shift.name.toLowerCase()}`}
          icon={<History className="size-4" />}
          iconClassName="bg-[#e0e7ff] text-[#4f46e5]"
          accentClassName="border-l-[3px] border-l-[#6366f1]"
        />
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama produk, kode SKU, atau kategori..."
              aria-label="Cari produk"
              className="h-10 w-full rounded-xl border border-line bg-[#f8fafc] pl-10 pr-3 text-[11.5px] text-ink outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <FilterSelect
              value={categoryId}
              onChange={(value) => {
                setCategoryId(value)
                setPage(1)
              }}
              label="Filter kategori"
              className="col-span-2 w-full sm:w-[190px] xl:w-[210px]"
            >
              <option value="">Semua Kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              value={statusFilter}
              onChange={(value) => {
                setStatusFilter(value as StatusFilter)
                setPage(1)
              }}
              label="Filter status menu"
              className="w-full sm:w-[145px]"
            >
              <option value="semua">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </FilterSelect>

            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[10.5px] font-semibold text-slate-600 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-slate-400">
            Filter Cepat:
          </span>
          {[
            {
              key: 'semua' as StockFilter,
              label: 'Semua Produk',
              count: summaryData.totalProducts,
              dot: 'bg-primary',
            },
            {
              key: 'menipis' as StockFilter,
              label: 'Stok Menipis',
              count: summaryData.lowStock,
              dot: 'bg-[#f59e0b]',
            },
            {
              key: 'habis' as StockFilter,
              label: 'Stok Habis',
              count: summaryData.outOfStock,
              dot: 'bg-[#dc2626]',
            },
            {
              key: 'aman' as StockFilter,
              label: 'Stok Aman (> Min)',
              count: summaryData.safeStock,
              dot: 'bg-[#16a34a]',
            },
          ].map((chip) => {
            const active = stockFilter === chip.key
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setStockFilter(chip.key)
                  setPage(1)
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-bold transition ${
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-white text-slate-600 hover:border-primary/30'
                }`}
              >
                <span className={`size-1.5 rounded-full ${chip.dot}`} />
                {chip.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                    active
                      ? 'bg-white/70 text-primary'
                      : 'bg-[#f1f5f9] text-slate-500'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="mt-4 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-xl bg-[#FAF7F1]" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <AlertTriangle className="mx-auto size-8 text-amber-500" />
            <p className="mt-2 text-sm font-bold text-ink">Gagal memuat produk</p>
            <p className="mt-1 text-xs text-slate-500">{error}</p>
            <button
              type="button"
              onClick={() => void loadProducts()}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[12px] font-semibold text-white hover:bg-[#115E59]"
            >
              <RefreshCw className="size-4" />
              Coba Lagi
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="mx-auto size-8 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-ink">Tidak ada produk</p>
            <p className="mt-1 text-xs text-slate-500">
              Belum ada produk yang cocok dengan filter saat ini.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block">
              <div className="grid grid-cols-[minmax(0,2.4fr)_1fr_0.8fr_1.3fr_0.9fr_1.1fr] gap-3 border-b border-line bg-[#f8fafc] px-4 py-2.5 text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                <span>Produk & Varian</span>
                <span>Kategori</span>
                <span>Harga Kasir</span>
                <span>Ketersediaan Stok Fisik</span>
                <span>Status Menu</span>
                <span className="text-right">Aksi Staf</span>
              </div>

              {products.map((product) => {
                return (
                  <div
                    key={product.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/staff/produk/${product.id}`)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        navigate(`/staff/produk/${product.id}`)
                      }
                    }}
                    className="grid cursor-pointer grid-cols-[minmax(0,2.4fr)_1fr_0.8fr_1.3fr_0.9fr_1.1fr] items-center gap-3 border-b border-line px-4 py-3.5 last:border-0 hover:bg-[#fafbff] focus-visible:bg-[#fafbff] focus-visible:outline-none"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ProductThumb product={product} />
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-extrabold text-ink">
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-[9.5px] text-slate-400">
                          SKU: {product.sku}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500">
                          {productSubtitle(product)}
                        </p>
                      </div>
                    </div>

                    <div>
                      <span className="inline-flex rounded-md bg-[#F5F0E4] px-2 py-1 text-[9.5px] font-semibold text-slate-600">
                        {product.category}
                      </span>
                    </div>

                    <div>
                      <p className="text-[9px] font-semibold text-slate-400">Rp</p>
                      <p className="text-[12px] font-extrabold text-ink">
                        {numberFormatter.format(product.price)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p
                          className={`text-[14px] font-extrabold ${
                            product.isOutOfStock
                              ? 'text-[#dc2626]'
                              : product.isLowStock
                                ? 'text-[#b45309]'
                                : 'text-ink'
                          }`}
                        >
                          {product.stock}{' '}
                          <span className="text-[9.5px] font-semibold text-slate-500">
                            {product.stockUnit}
                          </span>
                        </p>
                        <StockBadge product={product} />
                      </div>
                      <StockBar product={product} />
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[8.5px] text-slate-400">
                        <span>
                          Ambang min. {product.minStock} {product.stockUnit}
                        </span>
                        <span>{etalaseLabel(product)}</span>
                      </div>
                    </div>

                    <div>
                      <MenuStatusBadge product={product} />
                    </div>

                    <div onClick={(event) => event.stopPropagation()}>
                      <ProductActions
                        product={product}
                        readOnly={readOnly}
                        onAdjust={openAdjust}
                        onHistory={(item) => void openDetail(item)}
                      />
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="divide-y divide-line lg:hidden">
              {products.map((product) => (
                <article
                  key={product.id}
                  onClick={() => navigate(`/staff/produk/${product.id}`)}
                  className="cursor-pointer p-4"
                >
                  <div className="flex items-start gap-3">
                    <ProductThumb product={product} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12.5px] font-extrabold leading-snug text-ink">
                          {product.name}
                        </p>
                        <StockBadge product={product} />
                      </div>
                      <p className="mt-0.5 text-[9.5px] text-slate-400">
                        SKU: {product.sku}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {productSubtitle(product)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-[#f8fafc] p-2.5">
                      <p className="text-[8px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        Kategori
                      </p>
                      <span className="mt-1 inline-flex rounded-md border border-line bg-white px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600">
                        {product.category}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#f8fafc] p-2.5">
                      <p className="text-[8px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        Harga Kasir
                      </p>
                      <p className="mt-0.5 text-[12px] font-extrabold text-ink">
                        {formatRupiah(product.price)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 rounded-xl bg-[#f8fafc] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-[18px] font-extrabold leading-none ${
                          product.isOutOfStock
                            ? 'text-[#dc2626]'
                            : product.isLowStock
                              ? 'text-[#b45309]'
                              : 'text-ink'
                        }`}
                      >
                        {product.stock}{' '}
                        <span className="text-[10px] font-semibold text-slate-500">
                          {product.stockUnit}
                        </span>
                      </p>
                      <MenuStatusBadge product={product} />
                    </div>
                    <StockBar product={product} />
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[9px] text-slate-400">
                      <span>
                        Ambang min. {product.minStock} {product.stockUnit}
                      </span>
                      <span>{etalaseLabel(product)}</span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div onClick={(event) => event.stopPropagation()}>
                      <ProductActions
                        product={product}
                        readOnly={readOnly}
                        compact
                        onAdjust={openAdjust}
                        onHistory={(item) => void openDetail(item)}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="flex flex-col gap-3 border-t border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10.5px] text-slate-500">
                Menampilkan{' '}
                <span className="font-bold text-ink">
                  {start}-{end}
                </span>{' '}
                dari <span className="font-bold text-ink">{total}</span> produk
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={safePage === 1}
                  aria-label="Halaman sebelumnya"
                  className="flex size-8 items-center justify-center rounded-lg border border-line bg-white text-slate-500 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                {pageNumbers.map((item, index) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${index}`}
                      className="px-1 text-[10px] text-slate-400"
                    >
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      aria-label={`Halaman ${item}`}
                      aria-current={item === safePage ? 'page' : undefined}
                      className={`flex size-8 items-center justify-center rounded-lg text-[10.5px] font-bold transition ${
                        item === safePage
                          ? 'bg-[#0B3B34] text-white'
                          : 'border border-line bg-white text-slate-600 hover:border-primary/30 hover:text-primary'
                      }`}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  disabled={safePage === totalPages}
                  aria-label="Halaman berikutnya"
                  className="flex size-8 items-center justify-center rounded-lg border border-line bg-white text-slate-500 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#fef3c7] text-[#b45309]">
            <ShieldCheck className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[12px] font-extrabold text-ink">
              Kebijakan Operasional Penyesuaian Stok Kasir
            </h2>
            <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
              Setiap perubahan stok fisik (penambahan restock maupun pengurangan
              akibat basi/rusak/sampel) wajib disertai alasan yang valid dan akan
              otomatis dicatat ke dalam log audit trail toko bersangkutan. Data
              ini diverifikasi harian oleh Manajer Toko dan Pemilik saat
              penutupan kasir shift.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[9.5px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                Audit Trail Otomatis
              </span>
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="size-3.5 text-slate-400" />
                Tercatat ID Staf:{' '}
                <span className="font-bold text-ink">{staffCode}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="size-3.5 text-slate-400" />
                Waktu Tercatat WIB
              </span>
            </div>
          </div>
        </div>
      </section>

      {selected && !adjustOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setSelected(null)}
            aria-hidden
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-detail-title"
            className="relative max-h-[calc(100vh-2rem)] w-full max-w-[760px] overflow-y-auto rounded-2xl border border-line bg-white shadow-[0_24px_64px_rgba(15,23,42,0.24)]"
          >
            <div className="flex items-start gap-3 border-b border-line p-5">
              <ProductThumb product={selected} />
              <div className="min-w-0 flex-1">
                <h2
                  id="product-detail-title"
                  className="text-[18px] font-extrabold leading-snug tracking-tight text-ink"
                >
                  {selected.name}
                </h2>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  {selected.sku} - {selected.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Tutup detail produk"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: 'Harga', value: formatRupiah(selected.price) },
                  { label: 'Stok', value: `${selected.stock} ${selected.stockUnit}` },
                  { label: 'Minimum', value: `${selected.minStock} ${selected.stockUnit}` },
                  { label: 'Terjual', value: `${selected.sold} ${selected.soldUnit}` },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-[#f8fafc] p-3">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                      {item.label}
                    </p>
                    <p className="mt-1 text-[13px] font-extrabold text-ink">{item.value}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  Deskripsi
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-slate-600">
                  {selected.description || 'Belum ada deskripsi produk.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${stockBadge(selected).className}`}
                >
                  {stockBadge(selected).label}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    selected.isActive
                      ? 'bg-[#dcfce7] text-[#15803d]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {selected.isActive ? 'Produk aktif' : 'Produk nonaktif'}
                </span>
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => openAdjust(selected)}
                  className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B3B34] px-3 text-[11px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                >
                  <SlidersHorizontal className="size-3.5" />
                  Sesuaikan Stok
                </button>
              </div>

              <div className="rounded-xl border border-line">
                <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
                  <History className="size-4 text-slate-500" />
                  <p className="min-w-0 flex-1 text-[12.5px] font-bold text-ink">
                    Riwayat Stok
                  </p>
                  <select
                    value={historyType}
                    onChange={(event) => changeHistoryType(event.target.value)}
                    className="h-8 rounded-lg border border-line bg-white px-2 text-[10.5px] font-semibold text-slate-700 outline-none focus:border-primary"
                  >
                    <option value="">Semua jenis</option>
                    <option value="penjualan">Penjualan</option>
                    <option value="pembatalan">Pembatalan</option>
                    <option value="stok_awal">Stok awal</option>
                    <option value="penyesuaian">Penyesuaian</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadHistory(selected.id, historyPage, historyType)}
                    className="flex size-8 items-center justify-center rounded-lg border border-line text-slate-500 hover:border-primary/30 hover:text-primary"
                    aria-label="Muat ulang riwayat"
                  >
                    <RefreshCw className={`size-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {historyLoading ? (
                  <div className="space-y-2 p-3">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div key={index} className="h-12 animate-pulse rounded-lg bg-[#FAF7F1]" />
                    ))}
                  </div>
                ) : historyError ? (
                  <p className="p-4 text-center text-[11px] text-red-600">{historyError}</p>
                ) : history.length === 0 ? (
                  <p className="p-5 text-center text-[11px] text-slate-500">
                    Belum ada riwayat stok untuk produk ini.
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {history.map((movement) => {
                      const meta = movementKindMeta[movement.kind]
                      return (
                        <div key={movement.id} className="p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${meta.className}`}>
                              {meta.label}
                            </span>
                            <span
                              className={`text-[11px] font-extrabold ${
                                movement.delta > 0 ? 'text-emerald-600' : 'text-red-600'
                              }`}
                            >
                              {movement.delta > 0 ? '+' : ''}
                              {movement.delta} {selected.stockUnit}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {movement.stockBefore} menjadi {movement.stockAfter}
                            </span>
                            <span className="ml-auto text-[9.5px] text-slate-400">
                              {formatDateTimeWib(movement.createdAt)} WIB
                            </span>
                          </div>
                          <p className="mt-1 text-[10.5px] leading-relaxed text-slate-600">
                            {movement.reason}
                            {movement.orderCode ? ` - Pesanan ${movement.orderCode}` : ''}
                            {movement.actor?.name ? ` - oleh ${movement.actor.name}` : ''}
                          </p>
                          {movement.note && (
                            <p className="mt-0.5 text-[10px] italic text-slate-400">
                              {movement.note}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-line px-3 py-2">
                  <p className="text-[9.5px] text-slate-500">
                    {historyTotal} pergerakan stok
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => changeHistoryPage(historyPage - 1)}
                      disabled={historyPage <= 1}
                      className="flex size-7 items-center justify-center rounded-md border border-line text-slate-500 disabled:opacity-40"
                      aria-label="Riwayat sebelumnya"
                    >
                      <ChevronLeft className="size-3.5" />
                    </button>
                    <span className="px-1 text-[9.5px] font-semibold text-slate-600">
                      {historyPage} / {historyTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => changeHistoryPage(historyPage + 1)}
                      disabled={historyPage >= historyTotalPages}
                      className="flex size-7 items-center justify-center rounded-md border border-line text-slate-500 disabled:opacity-40"
                      aria-label="Riwayat berikutnya"
                    >
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && adjustOpen && (
        <StaffStockAdjustModal
          product={selected}
          readOnly={readOnly}
          onClose={() => {
            setAdjustOpen(false)
            setSelected(null)
          }}
          onSaved={(message) => {
            setAdjustOpen(false)
            setSelected(null)
            showToast(message)
            window.dispatchEvent(new Event('ratis:staff-data-changed'))
            void loadProducts(true)
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-4 z-[80] flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border px-4 py-3 text-[12.5px] font-medium shadow-lg lg:bottom-6 lg:right-6 ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : toast.tone === 'danger'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-sky-200 bg-sky-50 text-sky-800'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          ) : toast.tone === 'danger' ? (
            <XCircle className="size-4 shrink-0 text-red-500" />
          ) : (
            <Info className="size-4 shrink-0 text-sky-600" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  )
}
