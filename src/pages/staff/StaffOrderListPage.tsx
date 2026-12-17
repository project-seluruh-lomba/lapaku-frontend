import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  Bike,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Eye,
  Filter,
  Hourglass,
  Info,
  MoreVertical,
  Phone,
  QrCode,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UtensilsCrossed,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import StaffCancelOrderModal from '../../components/staff/StaffCancelOrderModal'
import { staffApi } from '../../lib/api/services'
import type { OrderStatus, StaffOrder, StaffStatusCounts } from '../../lib/api/types'
import { getStaffCode, getStaffSession } from '../../lib/staff-auth'

type StatusFilter = 'semua' | OrderStatus
type DateRange = 'today' | '7' | '30'
type FulfillmentFilter = 'semua' | 'ambil' | 'kurir-instan' | 'kurir-toko' | 'dikirim'

type ToastState = {
  message: string
  tone: 'success' | 'info' | 'danger'
}

type RowMenuState = {
  order: StaffOrder
  top: number
  left: number
}

const pageSize = 10
const numberFormatter = new Intl.NumberFormat('id-ID')

function formatRupiah(value: number) {
  return `Rp ${numberFormatter.format(value)}`
}

function formatTimeWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })
    .format(new Date(value))
    .replace(':', '.')
}

function formatDateWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function formatShortDate(value: Date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(value)
}

function minutesSince(value: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
}

function relativeTimeLabel(value: string) {
  const minutes = minutesSince(value)
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return `${minutes} mnt lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  return `${days} hari lalu`
}

function wibDateString(daysBack = 0) {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  wib.setUTCDate(wib.getUTCDate() - daysBack)
  return wib.toISOString().slice(0, 10)
}

function PaymentMethodIcon({
  method,
  className,
}: {
  method: string
  className?: string
}) {
  const normalized = method.toLowerCase()
  if (normalized.includes('qris')) return <QrCode className={className} />
  if (normalized.includes('tunai') || normalized.includes('kas')) {
    return <Banknote className={className} />
  }
  return <CreditCard className={className} />
}

function ServiceIcon({
  fulfillment,
  className,
}: {
  fulfillment: string
  className?: string
}) {
  const normalized = fulfillment.toLowerCase()
  if (normalized.includes('dine')) return <UtensilsCrossed className={className} />
  if (normalized.includes('kurir-instan')) return <Bike className={className} />
  if (normalized.includes('kurir-toko') || normalized.includes('kirim')) {
    return <Truck className={className} />
  }
  return <ShoppingBag className={className} />
}

function serviceLabel(fulfillment: string) {
  const normalized = fulfillment.toLowerCase()
  if (normalized.includes('dine')) return 'Dine-in'
  if (normalized.includes('kurir-instan')) return 'Kurir Instan'
  if (normalized.includes('kurir-toko')) return 'Kurir Toko'
  if (normalized.includes('kirim')) return 'Delivery'
  return 'Takeaway'
}

function spotLabel(order: StaffOrder) {
  if (order.address) return order.address
  if (order.fulfillment.toLowerCase().includes('dine')) return 'Meja toko'
  return 'Ambil di toko'
}

function maskPhone(phone: string) {
  if (!phone || phone === '-') return '-'
  const digits = [...phone.matchAll(/\d/g)]
  if (digits.length <= 4) return phone
  const cutIndex = digits[digits.length - 4].index ?? phone.length
  return `${phone.slice(0, cutIndex)}xxxx`
}

function formatAveragePrep(value: number | null) {
  if (value === null || value === undefined) return 'belum tersedia'
  if (value >= 60) {
    const hours = Math.floor(value / 60)
    const minutes = Math.round(value % 60)
    return minutes > 0 ? `${hours} jam ${minutes} mnt` : `${hours} jam`
  }
  return `${value.toFixed(1).replace('.', ',')} Menit`
}

const statusMeta: Record<
  OrderStatus,
  { label: string; badgeClassName: string; icon: LucideIcon }
> = {
  pending: {
    label: 'Menunggu Kasir',
    badgeClassName: 'bg-[#fef3c7] text-[#b45309]',
    icon: Clock3,
  },
  diproses: {
    label: 'Sedang Diproses',
    badgeClassName: 'bg-[#dbeafe] text-[#1d4ed8]',
    icon: RefreshCw,
  },
  selesai: {
    label: 'Selesai',
    badgeClassName: 'bg-[#dcfce7] text-[#15803d]',
    icon: Check,
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClassName: 'bg-[#fee2e2] text-[#b91c1c]',
    icon: XCircle,
  },
}

const statusTabs: {
  key: StatusFilter
  label: string
  icon: LucideIcon
  iconClassName: string
  countClassName: string
}[] = [
  {
    key: 'semua',
    label: 'Semua Pesanan',
    icon: ReceiptText,
    iconClassName: 'text-[#4f46e5]',
    countClassName: 'bg-[#e0e7ff] text-[#4f46e5]',
  },
  {
    key: 'pending',
    label: 'Menunggu / Pending',
    icon: Clock3,
    iconClassName: 'text-[#b45309]',
    countClassName: 'bg-[#fef3c7] text-[#b45309]',
  },
  {
    key: 'diproses',
    label: 'Sedang Diproses',
    icon: RefreshCw,
    iconClassName: 'text-[#2563eb]',
    countClassName: 'bg-[#dbeafe] text-[#1d4ed8]',
  },
  {
    key: 'selesai',
    label: 'Selesai Hari Ini',
    icon: CheckCircle2,
    iconClassName: 'text-[#16a34a]',
    countClassName: 'bg-[#dcfce7] text-[#15803d]',
  },
  {
    key: 'dibatalkan',
    label: 'Dibatalkan',
    icon: XCircle,
    iconClassName: 'text-[#dc2626]',
    countClassName: 'bg-[#fee2e2] text-[#b91c1c]',
  },
]

const fulfillmentOptions: { key: FulfillmentFilter; label: string }[] = [
  { key: 'semua', label: 'Semua Tipe (Ambil, Kurir)' },
  { key: 'ambil', label: 'Ambil / Takeaway' },
  { key: 'kurir-instan', label: 'Kurir Instan' },
  { key: 'kurir-toko', label: 'Kurir Toko' },
  { key: 'dikirim', label: 'Dikirim' },
]

const dateOptions: { key: DateRange; label: string }[] = [
  { key: 'today', label: `Hari Ini (${formatShortDate(new Date())})` },
  { key: '7', label: '7 Hari Terakhir' },
  { key: '30', label: '30 Hari Terakhir' },
]

function isStatusFilter(value: string | null): value is StatusFilter {
  return (
    value === 'semua' ||
    value === 'pending' ||
    value === 'diproses' ||
    value === 'selesai' ||
    value === 'dibatalkan'
  )
}

function isFulfillmentFilter(value: string | null): value is FulfillmentFilter {
  return fulfillmentOptions.some((option) => option.key === value)
}

function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = statusMeta[status]
  const Icon = meta.icon

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-bold ${meta.badgeClassName}`}
    >
      <Icon className="size-3" />
      {meta.label}
    </span>
  )
}

function PaymentPill({ order }: { order: StaffOrder }) {
  if (order.status === 'dibatalkan') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#f1f5f9] px-2.5 py-1 text-[10px] font-semibold text-slate-600">
        <RotateCcw className="size-3" />
        Pengembalian Tunai
      </span>
    )
  }

  const status = order.paymentStatus.toLowerCase()
  const paid = status === 'dibayar' || status === 'lunas'
  const pending = status === 'belum' || status === 'pending'
  const toneClassName = paid
    ? 'border-emerald-200 bg-[#ecfdf5] text-[#15803d]'
    : pending
      ? 'border-amber-200 bg-[#fffbeb] text-[#b45309]'
      : 'border-slate-200 bg-[#f8fafc] text-slate-600'
  const statusLabel = paid ? 'Lunas' : pending ? 'Belum Bayar' : order.paymentStatus

  return (
    <span
      className={`inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${toneClassName}`}
    >
      <PaymentMethodIcon method={order.paymentMethod} className="size-3 shrink-0" />
      <span className="truncate">{order.paymentMethod || 'Pembayaran'}</span>
      <span aria-hidden className="size-1 rounded-full bg-current opacity-50" />
      <span className="whitespace-nowrap">{statusLabel}</span>
    </span>
  )
}

function SkeletonRows() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="h-[108px] animate-pulse rounded-xl border border-line bg-[#FAF7F1]"
        />
      ))}
    </div>
  )
}

function OrderItemSummary({ order, compact = false }: { order: StaffOrder; compact?: boolean }) {
  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      {order.items.map((item) => (
        <div key={item.id}>
          <p className="text-[11.5px] leading-snug text-ink">
            <span className="font-bold">{item.qty}x</span> {item.name}
          </p>
          {item.note && (
            <p className="mt-0.5 text-[10.5px] leading-snug text-[#b45309]">
              <span className="font-semibold">Catatan:</span> {item.note}
            </p>
          )}
        </div>
      ))}
      {order.note && (
        <p className="text-[10.5px] leading-snug text-[#b45309]">
          <span className="font-semibold">Catatan:</span> {order.note}
        </p>
      )}
    </div>
  )
}

function OrderTimeMeta({ order, showDate }: { order: StaffOrder; showDate?: boolean }) {
  const relative =
    order.status === 'pending' || order.status === 'diproses'
      ? relativeTimeLabel(order.createdAt)
      : order.status === 'selesai'
        ? 'Selesai'
        : 'Batal'
  const relativeClassName =
    order.status === 'pending'
      ? 'text-[#b45309]'
      : order.status === 'diproses'
        ? 'text-[#2563eb]'
        : order.status === 'selesai'
          ? 'text-slate-400'
          : 'text-[#b91c1c]'

  return (
    <div className="mt-2 space-y-1">
      {showDate && (
        <p className="text-[10px] font-medium text-slate-400">{formatDateWib(order.createdAt)}</p>
      )}
      <p className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-500">
        <Clock3 className="size-3 shrink-0" />
        <span>{formatTimeWib(order.createdAt)} WIB</span>
        <span className={`font-medium ${relativeClassName}`}>({relative})</span>
      </p>
    </div>
  )
}

export default function StaffOrderListPage() {
  const session = getStaffSession()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialStatus = searchParams.get('status')
  const initialRange = searchParams.get('range')
  const initialFulfillment = searchParams.get('tipe')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    isStatusFilter(initialStatus) ? initialStatus : 'semua',
  )
  const [dateRange, setDateRange] = useState<DateRange>(
    initialRange === '7' || initialRange === '30' ? initialRange : 'today',
  )
  const [fulfillmentFilter, setFulfillmentFilter] = useState<FulfillmentFilter>(
    isFulfillmentFilter(initialFulfillment) ? initialFulfillment : 'semua',
  )
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [orders, setOrders] = useState<StaffOrder[]>([])
  const [counts, setCounts] = useState<StaffStatusCounts>({
    semua: 0,
    pending: 0,
    diproses: 0,
    selesai: 0,
    dibatalkan: 0,
  })
  const [averagePrepMinutes, setAveragePrepMinutes] = useState<number | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [cancelTarget, setCancelTarget] = useState<StaffOrder | null>(null)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [rowMenu, setRowMenu] = useState<RowMenuState | null>(null)

  const readOnly = session?.storeStatus !== 'aktif'

  useEffect(() => {
    const nextQuery = search.trim()
    if (nextQuery === query) return
    const timer = window.setTimeout(() => {
      setLoading(true)
      setQuery(nextQuery)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, query])

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const days = dateRange === 'today' ? 0 : Number(dateRange) - 1
        const result = await staffApi.orders({
          status: statusFilter === 'semua' ? undefined : statusFilter,
          fulfillment: fulfillmentFilter === 'semua' ? undefined : fulfillmentFilter,
          q: query || undefined,
          from: wibDateString(days),
          to: wibDateString(0),
          page,
          limit: pageSize,
        })
        setOrders(result.data)
        setCounts(result.summary.statusCounts)
        setAveragePrepMinutes(result.summary.averagePrepMinutes ?? null)
        setLastSyncedAt(result.summary.generatedAt ?? new Date().toISOString())
        setTotal(result.meta.total)
        setError(null)
      } catch (err: any) {
        setError(err?.userMessage || 'Gagal memuat daftar pesanan.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [dateRange, fulfillmentFilter, page, query, statusFilter],
  )

  useEffect(() => {
    void loadOrders(true)
  }, [loadOrders])

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadOrders(true)
    }, 30000)
    return () => window.clearInterval(interval)
  }, [loadOrders])

  useEffect(() => {
    const handleRefresh = () => void loadOrders()
    window.addEventListener('ratis:staff-refresh', handleRefresh)
    window.addEventListener('ratis:staff-data-changed', handleRefresh)
    return () => {
      window.removeEventListener('ratis:staff-refresh', handleRefresh)
      window.removeEventListener('ratis:staff-data-changed', handleRefresh)
    }
  }, [loadOrders])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!cancelTarget) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setCancelTarget(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cancelTarget])

  useEffect(() => {
    if (!rowMenu) return
    function closeMenu() {
      setRowMenu(null)
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeMenu()
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', closeMenu)
    window.addEventListener('scroll', closeMenu, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', closeMenu)
      window.removeEventListener('scroll', closeMenu, true)
    }
  }, [rowMenu])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const end = Math.min(safePage * pageSize, total)
  const hasActiveFilters =
    statusFilter !== 'semua' ||
    dateRange !== 'today' ||
    fulfillmentFilter !== 'semua' ||
    search.trim().length > 0
  const hasUrgentOrders = counts.pending > 0
  const showDateInRows = dateRange !== 'today'
  const averagePrepLabel = formatAveragePrep(averagePrepMinutes)

  const visiblePages = useMemo(() => {
    const pages: number[] = []
    const first = Math.max(1, safePage - 2)
    const last = Math.min(totalPages, first + 4)
    for (let current = first; current <= last; current += 1) pages.push(current)
    return pages
  }, [safePage, totalPages])

  if (!session) {
    return null
  }

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  function syncParams(next: {
    status?: StatusFilter
    range?: DateRange
    tipe?: FulfillmentFilter
  }) {
    const nextParams = new URLSearchParams(searchParams)
    if (next.status !== undefined) {
      if (next.status === 'semua') nextParams.delete('status')
      else nextParams.set('status', next.status)
    }
    if (next.range !== undefined) {
      if (next.range === 'today') nextParams.delete('range')
      else nextParams.set('range', next.range)
    }
    if (next.tipe !== undefined) {
      if (next.tipe === 'semua') nextParams.delete('tipe')
      else nextParams.set('tipe', next.tipe)
    }
    setSearchParams(nextParams, { replace: true })
  }

  function changeStatusFilter(next: StatusFilter) {
    if (next === statusFilter) {
      syncParams({ status: next })
      return
    }
    setStatusFilter(next)
    setPage(1)
    setLoading(true)
    syncParams({ status: next })
  }

  function changeDateRange(next: DateRange) {
    if (next === dateRange) return
    setDateRange(next)
    setPage(1)
    setLoading(true)
    syncParams({ range: next })
  }

  function changeFulfillmentFilter(next: FulfillmentFilter) {
    if (next === fulfillmentFilter) return
    setFulfillmentFilter(next)
    setPage(1)
    setLoading(true)
    syncParams({ tipe: next })
  }

  function resetFilters() {
    const willReload =
      query !== '' ||
      statusFilter !== 'semua' ||
      dateRange !== 'today' ||
      fulfillmentFilter !== 'semua'
    setStatusFilter('semua')
    setDateRange('today')
    setFulfillmentFilter('semua')
    setSearch('')
    setQuery('')
    setPage(1)
    if (willReload) setLoading(true)
    setSearchParams({}, { replace: true })
  }

  function goToPage(nextPage: number) {
    if (nextPage === page) return
    setLoading(true)
    setPage(nextPage)
  }

  function openCashierQueue() {
    changeStatusFilter('pending')
    window.requestAnimationFrame(() => {
      document.getElementById('staff-order-list')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }

  async function completeOrder(order: StaffOrder) {
    if (readOnly || busyOrderId) return
    setBusyOrderId(order.id)
    try {
      const updated = await staffApi.updateOrderStatus(order.id, { status: 'selesai' })
      setOrders((current) =>
        current.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item,
        ),
      )
      showToast(`Pesanan ${order.code} selesai diproses. Pemasukan otomatis dibuat.`)
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
      await loadOrders(true)
    } catch (err: any) {
      showToast(err?.userMessage || 'Gagal menyelesaikan pesanan. Muat ulang data.', 'danger')
      await loadOrders(true)
    } finally {
      setBusyOrderId(null)
    }
  }

  async function confirmCancel(reason: string) {
    if (!cancelTarget || readOnly) return
    const target = cancelTarget
    try {
      const updated = await staffApi.updateOrderStatus(target.id, {
        status: 'dibatalkan',
        reason,
      })
      setOrders((current) =>
        current.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item,
        ),
      )
      showToast(`Pesanan ${target.code} dibatalkan. Stok sudah dikembalikan.`, 'danger')
      setCancelTarget(null)
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
      await loadOrders(true)
    } catch (err: any) {
      showToast(err?.userMessage || 'Gagal membatalkan pesanan. Muat ulang data.', 'danger')
      setCancelTarget(null)
      await loadOrders(true)
    }
  }

  function openRowMenu(event: ReactMouseEvent<HTMLButtonElement>, order: StaffOrder) {
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    const width = 208
    const left = Math.min(
      window.innerWidth - width - 12,
      Math.max(12, rect.right - width),
    )
    const top = Math.min(window.innerHeight - 140, rect.bottom + 8)
    setRowMenu({ order, top, left })
  }

  function openCancelFromMenu() {
    if (!rowMenu) return
    const target = rowMenu.order
    setRowMenu(null)
    setCancelTarget(target)
  }

  function canCancel(order: StaffOrder) {
    return (
      !readOnly && (order.status === 'pending' || order.status === 'diproses')
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
      <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
              hasUrgentOrders ? 'bg-[#fef3c7] text-[#b45309]' : 'bg-[#dcfce7] text-[#15803d]'
            }`}
          >
            {hasUrgentOrders ? (
              <Hourglass className="size-[19px]" />
            ) : (
              <CheckCircle2 className="size-[19px]" />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[14.5px] font-bold leading-snug text-ink">
                {hasUrgentOrders
                  ? `${counts.pending} Pesanan Memerlukan Tindakan Cepat`
                  : 'Semua Pesanan Sudah Tertangani'}
              </p>
              <span
                className={`rounded-md px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${
                  hasUrgentOrders
                    ? 'bg-[#fee2e2] text-[#b91c1c]'
                    : 'bg-[#dcfce7] text-[#15803d]'
                }`}
              >
                {hasUrgentOrders ? 'Prioritas Tinggi' : 'Kondisi Stabil'}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
              Waktu rata-rata persiapan saat ini{' '}
              <span className="font-semibold text-ink">{averagePrepLabel}</span>
              <span aria-hidden className="mx-1.5 text-slate-300">
                •
              </span>
              Mode Antrean POS Aktif
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 xl:justify-end">
            <div className="text-left xl:text-right">
              <p className="text-[11px] font-medium text-slate-500">
                Pembaruan data otomatis setiap 30 detik
              </p>
              {lastSyncedAt && (
                <p className="mt-0.5 text-[10px] text-slate-400">
                  Terakhir sinkron {formatTimeWib(lastSyncedAt)} WIB
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={refreshing}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-semibold text-slate-700 transition hover:border-primary/30 hover:text-primary disabled:opacity-60"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
              Sinkron
            </button>
          </div>
        </div>
      </section>

      <div className="mt-6 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="max-w-[720px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink sm:text-[30px]">
              Kelola Pesanan Masuk
            </h1>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                hasUrgentOrders
                  ? 'bg-[#fef3c7] text-[#b45309]'
                  : 'bg-[#dcfce7] text-[#15803d]'
              }`}
            >
              {hasUrgentOrders ? `${counts.pending} Menunggu` : 'Antrean Bersih'}
            </span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
            Pantau antrean, proses tiket pesanan baru, dan selesaikan transaksi mereka
            secara langsung tanpa hambatan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={refreshing}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[12px] font-semibold text-slate-700 transition hover:border-primary/30 hover:text-primary disabled:opacity-60"
          >
            <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            Segarkan Daftar
          </button>
          <button
            type="button"
            onClick={openCashierQueue}
            title="Tampilkan pesanan yang menunggu diproses"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[12px] font-semibold text-white shadow-sm transition hover:bg-[#115E59]"
          >
            <ShoppingCart className="size-4" />
            Antrean Kasir (POS Mode)
          </button>
        </div>
      </div>

      <section className="mt-5 rounded-2xl border border-line bg-white p-1.5">
        <div className="flex items-center gap-1 overflow-x-auto">
          {statusTabs.map(({ key, label, icon: Icon, iconClassName, countClassName }) => {
            const active = statusFilter === key
            const tabLabel =
              key === 'selesai' && dateRange !== 'today' ? 'Selesai' : label
            return (
              <button
                key={key}
                type="button"
                onClick={() => changeStatusFilter(key)}
                aria-pressed={active}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-[11.5px] font-semibold transition ${
                  active
                    ? 'bg-[#F5F0E4] text-ink shadow-[inset_0_0_0_1px_rgba(15,23,42,0.04)]'
                    : 'text-slate-600 hover:bg-[#FAF7F1]'
                }`}
              >
                <Icon className={`size-4 ${iconClassName}`} />
                <span className="whitespace-nowrap">{tabLabel}</span>
                <span
                  className={`ml-0.5 flex min-w-[24px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${countClassName}`}
                >
                  {counts[key] ?? 0}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-line bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-3.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nomor/resi / kode pesanan, nama pelanggan..."
              aria-label="Cari pesanan"
              className="h-11 w-full rounded-xl border border-line bg-[#f8fafc] pl-10 pr-3 text-[12px] text-ink outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:w-auto">
            <div className="relative">
              <select
                value={fulfillmentFilter}
                onChange={(event) =>
                  changeFulfillmentFilter(event.target.value as FulfillmentFilter)
                }
                aria-label="Filter tipe pesanan"
                className="h-11 w-full appearance-none rounded-xl border border-line bg-[#f8fafc] pl-3.5 pr-9 text-[11.5px] font-medium text-slate-700 outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15 lg:w-[220px]"
              >
                {fulfillmentOptions.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            </div>

            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <select
                value={dateRange}
                onChange={(event) => changeDateRange(event.target.value as DateRange)}
                aria-label="Filter tanggal"
                className="h-11 w-full appearance-none rounded-xl border border-line bg-[#f8fafc] pl-10 pr-9 text-[11.5px] font-medium text-slate-700 outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15 lg:w-[200px]"
              >
                {dateOptions.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            </div>

            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              aria-label="Reset semua filter"
              title="Reset semua filter"
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-semibold text-slate-600 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2 lg:w-11 lg:px-0"
            >
              <Filter className="size-4" />
              <span className="lg:hidden">Reset Filter</span>
            </button>
          </div>
        </div>
      </section>

      <section
        id="staff-order-list"
        className="mt-3 rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        {readOnly && (
          <div className="flex items-center gap-2 rounded-t-2xl border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-[11.5px] text-amber-900">
            <AlertTriangle className="size-4 shrink-0" />
            Toko sedang tidak aktif. Aksi proses, selesai, dan batalkan dinonaktifkan.
          </div>
        )}

        {loading ? (
          <SkeletonRows />
        ) : error ? (
          <div className="p-8 text-center">
            <AlertTriangle className="mx-auto size-8 text-amber-500" />
            <p className="mt-2 text-sm font-bold text-ink">Gagal memuat pesanan</p>
            <p className="mt-1 text-xs text-slate-500">{error}</p>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[12px] font-semibold text-white hover:bg-[#115E59]"
            >
              <RefreshCw className="size-4" />
              Coba Lagi
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center">
            <ReceiptText className="mx-auto size-8 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-ink">Belum ada pesanan</p>
            <p className="mt-1 text-xs text-slate-500">
              Pesanan akan muncul di sini setelah pelanggan checkout atau setelah filter
              direset.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[12px] font-semibold text-slate-700 hover:border-primary/30 hover:text-primary"
              >
                <RotateCcw className="size-4" />
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden xl:block">
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[148px]" />
                  <col className="w-[184px]" />
                  <col />
                  <col className="w-[158px]" />
                  <col className="w-[124px]" />
                  <col className="w-[182px]" />
                </colgroup>
                <thead>
                  <tr className="bg-[#F5F0E4] text-left">
                    <th
                      className={`px-4 py-3 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500 ${
                        readOnly ? '' : 'rounded-tl-2xl'
                      }`}
                    >
                      Kode &amp; Waktu
                    </th>
                    <th className="px-4 py-3 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
                      Pelanggan &amp; Meja
                    </th>
                    <th className="px-4 py-3 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
                      Rincian Item
                    </th>
                    <th className="px-4 py-3 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
                      Total &amp; Pembayaran
                    </th>
                    <th className="px-4 py-3 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
                      Status
                    </th>
                    <th
                      className={`px-4 py-3 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500 ${
                        readOnly ? '' : 'rounded-tr-2xl'
                      }`}
                    >
                      Aksi Cepat
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const busy = busyOrderId === order.id

                    return (
                      <tr
                        key={order.id}
                        className="border-t border-line align-top transition hover:bg-[#fafbff]"
                      >
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/staff/pesanan/${order.id}`}
                              className="text-[12px] font-extrabold tracking-tight text-ink hover:text-primary"
                            >
                              {order.code}
                            </Link>
                            {order.isNew && (
                              <span className="rounded bg-[#DCE8DC] px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-primary">
                                Baru
                              </span>
                            )}
                          </div>
                          <OrderTimeMeta order={order} showDate={showDateInRows} />
                        </td>

                        <td className="px-4 py-4">
                          <p className="truncate text-[12px] font-bold text-ink">
                            {order.customerName}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-slate-500">
                            <ServiceIcon
                              fulfillment={order.fulfillment}
                              className="size-3 shrink-0"
                            />
                            <span className="shrink-0">{serviceLabel(order.fulfillment)}</span>
                            <span aria-hidden className="text-slate-300">
                              •
                            </span>
                            <span className="min-w-0 truncate" title={spotLabel(order)}>
                              {spotLabel(order)}
                            </span>
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-slate-500">
                            <Phone className="size-3 shrink-0" />
                            <span className="truncate">{maskPhone(order.customerPhone)}</span>
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <OrderItemSummary order={order} />
                        </td>

                        <td className="px-4 py-4">
                          <p className="text-[12.5px] font-extrabold text-ink">
                            {formatRupiah(order.total)}
                          </p>
                          <div className="mt-1.5">
                            <PaymentPill order={order} />
                          </div>
                          {order.cancelReason && (
                            <p className="mt-1.5 text-[10px] leading-snug text-red-600">
                              <span className="font-semibold">Alasan:</span>{' '}
                              {order.cancelReason}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <OrderStatusBadge status={order.status} />
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <div className="min-w-0 flex-1">
                              {order.status === 'pending' && (
                                <Link
                                  to={`/staff/pesanan/${order.id}/proses`}
                                  className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B3B34] px-2.5 text-center text-[10.5px] font-bold leading-tight text-white transition hover:bg-[#115E59]"
                                >
                                  <CheckCircle2 className="size-3.5 shrink-0" />
                                  Proses Pesanan
                                </Link>
                              )}
                              {order.status === 'diproses' && (
                                <button
                                  type="button"
                                  disabled={readOnly || busy}
                                  onClick={() => void completeOrder(order)}
                                  className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B3B34] px-2.5 text-center text-[10.5px] font-bold leading-tight text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                                >
                                  <Check className="size-3.5 shrink-0" />
                                  {busy ? 'Menyimpan...' : 'Selesaikan Pesanan'}
                                </button>
                              )}
                              {order.status === 'selesai' && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/staff/pesanan/${order.id}`)}
                                  className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[10.5px] font-bold text-slate-700 transition hover:border-primary/30 hover:text-primary"
                                >
                                  <Eye className="size-3.5 shrink-0" />
                                  Detail
                                </button>
                              )}
                              {order.status === 'dibatalkan' && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/staff/pesanan/${order.id}`)}
                                  className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[10.5px] font-bold text-slate-700 transition hover:border-primary/30 hover:text-primary"
                                >
                                  <Eye className="size-3.5 shrink-0" />
                                  Lihat Alasan
                                </button>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(event) => openRowMenu(event, order)}
                              aria-label={`Aksi lain untuk pesanan ${order.code}`}
                              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-slate-500 transition hover:border-primary/30 hover:text-primary"
                            >
                              <MoreVertical className="size-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line xl:hidden">
              {orders.map((order) => {
                const busy = busyOrderId === order.id

                return (
                  <article
                    key={order.id}
                    className={`p-4 ${order.isNew ? 'border-l-4 border-l-primary' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/staff/pesanan/${order.id}`}
                            className="text-[12.5px] font-extrabold tracking-tight text-ink hover:text-primary"
                          >
                            {order.code}
                          </Link>
                          {order.isNew && (
                            <span className="rounded bg-[#DCE8DC] px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-primary">
                              Baru
                            </span>
                          )}
                        </div>
                        <OrderTimeMeta order={order} showDate={showDateInRows} />
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <div className="mt-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-bold text-ink">
                          {order.customerName}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-slate-500">
                          <ServiceIcon
                            fulfillment={order.fulfillment}
                            className="size-3 shrink-0"
                          />
                          <span className="shrink-0">{serviceLabel(order.fulfillment)}</span>
                          <span aria-hidden className="text-slate-300">
                            •
                          </span>
                          <span className="truncate">{spotLabel(order)}</span>
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-slate-500">
                          <Phone className="size-3 shrink-0" />
                          {maskPhone(order.customerPhone)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[13px] font-extrabold text-ink">
                          {formatRupiah(order.total)}
                        </p>
                        <div className="mt-1.5">
                          <PaymentPill order={order} />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-line bg-[#f8fafc] px-3 py-2.5">
                      <OrderItemSummary order={order} compact />
                      {order.cancelReason && (
                        <p className="mt-1.5 text-[10px] leading-snug text-red-600">
                          <span className="font-semibold">Alasan:</span> {order.cancelReason}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {order.status === 'pending' && (
                        <Link
                          to={`/staff/pesanan/${order.id}/proses`}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B3B34] px-3 text-[11px] font-bold text-white transition hover:bg-[#115E59]"
                        >
                          <CheckCircle2 className="size-3.5" />
                          Proses Pesanan
                        </Link>
                      )}
                      {order.status === 'diproses' && (
                        <button
                          type="button"
                          disabled={readOnly || busy}
                          onClick={() => void completeOrder(order)}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B3B34] px-3 text-[11px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                        >
                          <Check className="size-3.5" />
                          {busy ? 'Menyimpan...' : 'Selesaikan Pesanan'}
                        </button>
                      )}
                      {canCancel(order) && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(order)}
                          className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-[11px] font-bold text-red-600 transition hover:bg-red-50"
                        >
                          <XCircle className="size-3.5" />
                          Batalkan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`/staff/pesanan/${order.id}`)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[11px] font-bold text-slate-700 transition hover:border-primary/30 hover:text-primary"
                      >
                        <Eye className="size-3.5" />
                        {order.status === 'dibatalkan' ? 'Lihat Alasan' : 'Detail'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}

        <div className="flex flex-col gap-3 border-t border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500">
            Menampilkan{' '}
            <span className="font-bold text-ink">
              {start}-{end}
            </span>{' '}
            dari <span className="font-bold text-ink">{total}</span> pesanan{' '}
            {dateRange === 'today' ? 'hari ini' : 'pada rentang ini'}
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToPage(Math.max(1, safePage - 1))}
              disabled={safePage === 1}
              aria-label="Halaman sebelumnya"
              className="flex size-9 items-center justify-center rounded-lg border border-line bg-white text-slate-500 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>

            {visiblePages.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                onClick={() => goToPage(pageNumber)}
                aria-current={safePage === pageNumber ? 'page' : undefined}
                className={`flex size-9 items-center justify-center rounded-lg text-[12px] font-bold transition ${
                  safePage === pageNumber
                    ? 'bg-primary text-white'
                    : 'border border-line bg-white text-slate-600 hover:border-primary/30 hover:text-primary'
                }`}
              >
                {pageNumber}
              </button>
            ))}

            <button
              type="button"
              onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage === totalPages}
              aria-label="Halaman berikutnya"
              className="flex size-9 items-center justify-center rounded-lg border border-line bg-white text-slate-500 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#dfe5f5] bg-[#F5F0E4] p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#4f46e5]">
            <ShieldCheck className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">Kebijakan Pemrosesan Tiket Kasir</p>
            <p className="mt-1 max-w-[920px] text-[11px] leading-relaxed text-slate-600">
              Hak akses staf terbatas pada pemrosesan antrean dan update status penyajian.
              Pembatalan tiket pesanan yang sudah lunas wajib disertai memo penjelasan tertulis
              minimal 10 karakter untuk keperluan audit stok pergantian shift.
            </p>
          </div>
        </div>
        <span className="self-start whitespace-nowrap rounded-lg border border-white bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          SOP Versi 2.4
        </span>
      </section>

      {rowMenu && (
        <>
          <button
            type="button"
            aria-label="Tutup menu aksi"
            onClick={() => setRowMenu(null)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <div
            role="menu"
            className="fixed z-50 w-52 rounded-xl border border-line bg-white p-1.5 shadow-[0_16px_40px_rgba(15,23,42,0.16)]"
            style={{ top: rowMenu.top, left: rowMenu.left }}
          >
            <p className="truncate px-2.5 py-1.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
              {rowMenu.order.code}
            </p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const targetId = rowMenu.order.id
                setRowMenu(null)
                navigate(`/staff/pesanan/${targetId}`)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-slate-700 transition hover:bg-[#FAF7F1]"
            >
              <Eye className="size-4 text-slate-400" />
              Lihat Detail
            </button>
            {canCancel(rowMenu.order) && (
              <button
                type="button"
                role="menuitem"
                onClick={openCancelFromMenu}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-red-600 transition hover:bg-red-50"
              >
                <XCircle className="size-4" />
                Batalkan Pesanan
              </button>
            )}
          </div>
        </>
      )}

      {cancelTarget && (
        <StaffCancelOrderModal
          order={{
            code: cancelTarget.code,
            customer: cancelTarget.customerName,
            serviceType: serviceLabel(cancelTarget.fulfillment),
            spot: cancelTarget.address || session.storeName,
            paymentMethod: cancelTarget.paymentMethod,
            paymentStatus: cancelTarget.paymentStatus,
            total: cancelTarget.total,
            items: cancelTarget.items.map((item) => ({ qty: item.qty, name: item.name })),
          }}
          staffName={session.name}
          staffCode={getStaffCode(session)}
          staffRole={session.staffRole}
          onClose={() => setCancelTarget(null)}
          onConfirm={(reason) => void confirmCancel(reason)}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border px-4 py-3 text-[12.5px] font-medium shadow-lg lg:bottom-6 lg:right-6 ${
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
