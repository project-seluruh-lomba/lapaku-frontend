import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Barcode,
  CakeSlice,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock3,
  Coffee,
  Croissant,
  Gift,
  History,
  Info,
  Package,
  Printer,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Thermometer,
  X,
} from 'lucide-react'
import { staffApi } from '../../lib/api/services'
import type { StaffProduct, StaffStockMovement } from '../../lib/api/types'
import { getStaffSession } from '../../lib/staff-auth'
import StaffStockAdjustModal from '../../components/staff/StaffStockAdjustModal'

type MovementFilter = '' | 'penjualan' | 'penyesuaian' | 'stok_awal' | 'pembatalan'

type ToastState = { message: string; tone: 'success' | 'danger' }

const numberFormatter = new Intl.NumberFormat('id-ID')
const historyPageSize = 5

const filterChips: { key: MovementFilter; label: string; dot: string }[] = [
  { key: '', label: 'Semua Mutasi', dot: 'bg-primary' },
  { key: 'penjualan', label: 'Penjualan / Kasir', dot: 'bg-[#2563eb]' },
  { key: 'penyesuaian', label: 'Penyesuaian Staf', dot: 'bg-[#f59e0b]' },
  { key: 'stok_awal', label: 'Restock / Stok Awal', dot: 'bg-[#16a34a]' },
  { key: 'pembatalan', label: 'Pembatalan', dot: 'bg-[#dc2626]' },
]

const movementMeta: Record<
  StaffStockMovement['kind'],
  { label: string; className: string; dot: string }
> = {
  penjualan: {
    label: 'Penjualan (Checkout)',
    className: 'bg-[#e0edff] text-[#2563eb]',
    dot: 'bg-[#2563eb]',
  },
  penyesuaian: {
    label: 'Penyesuaian Staf',
    className: 'bg-[#fef3c7] text-[#b45309]',
    dot: 'bg-[#f59e0b]',
  },
  stok_awal: {
    label: 'Restock Masuk',
    className: 'bg-[#dcfce7] text-[#15803d]',
    dot: 'bg-[#16a34a]',
  },
  pembatalan: {
    label: 'Pembatalan',
    className: 'bg-[#fee2e2] text-[#b91c1c]',
    dot: 'bg-[#dc2626]',
  },
}

function formatRupiah(value: number) {
  return `Rp ${numberFormatter.format(value)}`
}

function formatDateWib(value: string | Date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function formatTimeWib(value: string | Date) {
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))} WIB`
}

function formatNumber(value: number) {
  return numberFormatter.format(value)
}

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)))
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('')
}

function productArt(product: StaffProduct) {
  switch (product.categorySlug) {
    case 'minuman':
      return {
        Icon: Coffee,
        gradient: 'from-[#f6ead4] via-[#ecd9b8] to-[#d9bd90]',
        text: 'text-[#7a4a1d]',
      }
    case 'pastry-roti':
      return {
        Icon: Croissant,
        gradient: 'from-[#fdf0d2] via-[#f8e2b4] to-[#e9c98d]',
        text: 'text-[#8a5a12]',
      }
    case 'kue-basah-tradisional':
      return {
        Icon: CakeSlice,
        gradient: 'from-[#fde5ef] via-[#f8cfdf] to-[#eab0c7]',
        text: 'text-[#9d174d]',
      }
    case 'hampers-paket':
      return {
        Icon: Gift,
        gradient: 'from-[#ece9fe] via-[#ddd6fe] to-[#c4b5fd]',
        text: 'text-[#5b21b6]',
      }
    default:
      return {
        Icon: Package,
        gradient: 'from-[#eef2f7] via-[#e2e8f0] to-[#cbd5e1]',
        text: 'text-[#475569]',
      }
  }
}

function stationInfo(product: StaffProduct) {
  switch (product.categorySlug) {
    case 'minuman':
      return {
        station: 'Chiller Depan (Area Kasir)',
        rack: '#A2',
        range: '2.0°C - 4.0°C',
        shelfLifeDays: 3,
      }
    case 'pastry-roti':
      return {
        station: 'Rak Etalase Kering (Area Kasir)',
        rack: '#B1',
        range: '18°C - 24°C',
        shelfLifeDays: 2,
      }
    case 'kue-basah-tradisional':
      return {
        station: 'Chiller Display Kue',
        rack: '#C3',
        range: '4.0°C - 8.0°C',
        shelfLifeDays: 3,
      }
    case 'hampers-paket':
      return {
        station: 'Rak Hampers (Area Depan)',
        rack: '#D1',
        range: 'Suhu Ruang',
        shelfLifeDays: 14,
      }
    default:
      return {
        station: 'Rak Etalase Umum',
        rack: '#E1',
        range: 'Suhu Ruang',
        shelfLifeDays: 7,
      }
  }
}

function pseudoBarcode(sku: string) {
  const digits = sku.replace(/\D/g, '')
  return `899${digits.padEnd(10, '0').slice(0, 10)}`
}

export default function StaffProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const session = getStaffSession()
  const readOnly = session?.storeStatus !== 'aktif'

  const [product, setProduct] = useState<StaffProduct | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [syncedAt, setSyncedAt] = useState<Date>(() => new Date())

  const [movements, setMovements] = useState<StaffStockMovement[]>([])
  const [movementTotal, setMovementTotal] = useState(0)
  const [movementFilter, setMovementFilter] = useState<MovementFilter>('')
  const [movementLimit, setMovementLimit] = useState(historyPageSize)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const [adjustOpen, setAdjustOpen] = useState(false)

  const [sopOpen, setSopOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  const loadProduct = useCallback(async () => {
    if (!id) return
    try {
      const result: any = await staffApi.product(id)
      const data: StaffProduct = result?.data ?? result
      setProduct(data)
      setSyncedAt(new Date())
      setError(null)
    } catch (err: any) {
      setError(err?.userMessage || 'Gagal memuat detail produk.')
    } finally {
      setLoading(false)
    }
  }, [id])

  const loadMovements = useCallback(
    async (filter: MovementFilter, limit: number) => {
      if (!id) return
      setHistoryLoading(true)
      try {
        const result = await staffApi.stockMovements(id, {
          type: filter || undefined,
          page: 1,
          limit,
        })
        setMovements(result.data)
        setMovementTotal(result.meta.total)
        setHistoryError(null)
      } catch (err: any) {
        setHistoryError(err?.userMessage || 'Gagal memuat riwayat stok.')
      } finally {
        setHistoryLoading(false)
      }
    },
    [id],
  )

  useEffect(() => {
    setLoading(true)
    void loadProduct()
  }, [loadProduct])

  useEffect(() => {
    void loadMovements('', historyPageSize)
  }, [loadMovements])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  function changeFilter(filter: MovementFilter) {
    setMovementFilter(filter)
    setMovementLimit(historyPageSize)
    void loadMovements(filter, historyPageSize)
  }

  function refreshAll() {
    void loadProduct()
    void loadMovements(movementFilter, movementLimit)
    setSyncedAt(new Date())
  }

  function openAdjust() {
    setAdjustOpen(true)
  }

  function handleDownloadCsv() {
    if (!product) return
    const header = ['Tanggal', 'Waktu', 'Aktivitas', 'Perubahan', 'Sisa Stok', 'Catatan', 'Pelaku']
    const rows = movements.map((movement) => [
      formatDateWib(movement.createdAt),
      formatTimeWib(movement.createdAt),
      movementMeta[movement.kind]?.label ?? movement.kind,
      `${movement.delta > 0 ? '+' : ''}${movement.delta} ${product.stockUnit}`,
      `${movement.stockAfter} ${product.stockUnit}`,
      [
        movement.reason,
        movement.orderCode ? `Pesanan ${movement.orderCode}` : '',
        movement.note ?? '',
      ]
        .filter(Boolean)
        .join(' - '),
      movement.actor?.name ?? 'Sistem',
    ])
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';'))
      .join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `rekap-mutasi-${product.sku.toLowerCase()}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    showToast('Rekap mutasi stok berhasil diunduh.')
  }

  if (!session) {
    return null
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1320px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
        <div className="h-6 w-52 animate-pulse rounded-lg bg-slate-200/70" />
        <div className="mt-4 h-10 w-2/3 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <div className="h-[320px] animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-[380px] animate-pulse rounded-2xl bg-slate-100" />
          </div>
          <div className="space-y-4">
            <div className="h-[280px] animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-[240px] animate-pulse rounded-2xl bg-slate-100" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="mx-auto w-full max-w-[1320px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
        <div className="rounded-2xl border border-line bg-white p-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#fee2e2] text-[#b91c1c]">
            <AlertTriangle className="size-6" />
          </span>
          <h1 className="mt-4 text-[18px] font-extrabold text-ink">
            {error ? 'Gagal memuat detail produk' : 'Produk tidak ditemukan'}
          </h1>
          <p className="mt-1 text-[12px] text-slate-500">
            {error || 'Produk mungkin sudah dihapus atau tautannya tidak lagi berlaku.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[11.5px] font-semibold text-white transition hover:bg-[#115E59]"
            >
              <RefreshCw className="size-4" />
              Coba Lagi
            </button>
            <Link
              to="/staff/produk"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[11.5px] font-semibold text-slate-700 transition hover:bg-[#FAF7F1]"
            >
              <ArrowLeft className="size-4" />
              Kembali ke Katalog Produk
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const art = productArt(product)
  const station = stationInfo(product)
  const barcode = pseudoBarcode(product.sku)
  const isActiveInMenu = product.isActive && !product.isOutOfStock

  const capacityTarget = Math.max(product.minStock * 3, product.stock, 1)
  const capacityPercent = clampPercent((product.stock / capacityTarget) * 100)
  const capacityLeft = Math.max(0, 100 - capacityPercent)
  const locked = Math.min(2, product.stock)
  const available = Math.max(0, product.stock - locked)

  const batchDate = new Date(product.updatedAt)
  const batchLot = `LOT-${new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Jakarta',
  })
    .format(batchDate)
    .replaceAll('-', '')}-A`
  const expiryDate = new Date(batchDate.getTime() + station.shelfLifeDays * 86400000)

  const stockTone = product.isOutOfStock
    ? {
        label: 'Stok Habis',
        className: 'bg-[#fee2e2] text-[#b91c1c]',
        bar: 'bg-[#dc2626]',
        value: 'text-[#dc2626]',
      }
    : product.isLowStock
      ? {
          label: 'Stok Menipis',
          className: 'bg-[#fef3c7] text-[#b45309]',
          bar: 'bg-[#f59e0b]',
          value: 'text-[#b45309]',
        }
      : {
          label: 'Stok Aman',
          className: 'bg-[#dcfce7] text-[#15803d]',
          bar: 'bg-[#16a34a]',
          value: 'text-ink',
        }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          to="/staff/produk"
          className="inline-flex w-fit items-center gap-2 text-[12px] font-semibold text-slate-600 transition hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Katalog Produk
        </Link>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[10.5px] font-semibold text-slate-600">
          <Clock3 className="size-3.5 text-slate-400" />
          Sinkronisasi Terakhir: Hari ini, {formatTimeWib(syncedAt)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${
            isActiveInMenu
              ? 'bg-[#dcfce7] text-[#15803d]'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${isActiveInMenu ? 'bg-[#16a34a]' : 'bg-slate-400'}`}
          />
          {isActiveInMenu
            ? 'Aktif di Menu'
            : product.isOutOfStock
              ? 'Terkunci Otomatis'
              : 'Nonaktif'}
        </span>
        <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          SKU: <span className="font-bold text-ink">{product.sku}</span>
        </span>
      </div>

      <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
        {product.category} / {product.detail}
      </p>

      <div className="mt-1 flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink sm:text-[28px]">
          Detail Produk: {product.name}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-[#FAF7F1]"
          >
            <Printer className="size-4 text-slate-500" />
            Cetak Kartu Stok / Label
          </button>
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-[#FAF7F1]"
          >
            <RefreshCw className={`size-4 text-slate-500 ${historyLoading ? 'animate-spin' : ''}`} />
            Muat Ulang Riwayat
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={openAdjust}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3B34] px-3.5 text-[11.5px] font-semibold text-white shadow-sm transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            <SlidersHorizontal className="size-4" />
            Sesuaikan Stok Fisik
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#fde8c0] bg-[#fffaf0] px-4 py-3.5 sm:flex-row sm:items-center">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#fef3c7] text-[#b45309]">
          <Info className="size-4" />
        </span>
        <p className="min-w-0 flex-1 text-[11px] font-medium leading-relaxed text-slate-700">
          <span className="font-bold text-ink">
            Katalog &amp; Penetapan Harga dikelola oleh Pemilik Toko.
          </span>{' '}
          Staf kasir berwenang memeriksa fisik, mencatat mutasi berkala, dan mencocokkan stok
          aktual sebelum pergantian shift.
        </p>
        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[10px] font-semibold text-slate-600">
          <ShieldCheck className="size-3.5 text-primary" />
          Hak Akses: Staf Kasir Operasional
        </span>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)]">
              <div
                className={`relative aspect-square overflow-hidden rounded-xl border border-line bg-gradient-to-br ${art.gradient}`}
              >
                <div className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 ${art.text}`}>
                  <span className="text-[30px] font-extrabold leading-none opacity-80">
                    {getInitials(product.name)}
                  </span>
                  <art.Icon className="size-7 opacity-60" />
                </div>
                <span className="absolute bottom-2.5 left-2.5 rounded-md bg-white/90 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-ink shadow-sm">
                  {product.detail}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    <Barcode className="size-3.5 text-slate-400" />
                    Barcode EAN-13:
                    <span className="font-bold tracking-wide text-ink">{barcode}</span>
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F5F0E4] px-2 py-1 text-[9.5px] font-semibold text-[#4338ca]">
                    <Package className="size-3" />
                    {product.category}
                  </span>
                </div>

                <h2 className="mt-2 text-[19px] font-extrabold leading-snug tracking-tight text-ink">
                  {product.name}
                </h2>
                <p className="mt-1.5 flex flex-wrap items-baseline gap-1">
                  <span className="text-[26px] font-extrabold leading-none tracking-tight text-primary">
                    {formatRupiah(product.price)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    /{product.stockUnit} (Net Pajak)
                  </span>
                </p>

                <p className="mt-3 text-[11.5px] leading-relaxed text-slate-600">
                  {product.description ||
                    `${product.name} disiapkan segar setiap hari oleh dapur toko dengan bahan pilihan. Dikemas dalam ${product.detail} dan siap dijual langsung di etalase kasir.`}
                </p>

                <div className="mt-4 grid gap-3 rounded-xl border border-[#eef2f6] bg-[#f8fafc] p-3.5 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    {
                      label: 'Satuan Dasar',
                      value: `${product.stockUnit} (Pcs)`,
                      hint: product.detail,
                    },
                    {
                      label: 'Etalase Display',
                      value: product.etalase === 'aktif' ? 'Tampil' : 'Tidak Tampil',
                      hint: `Etalase ${product.etalase}`,
                    },
                    {
                      label: 'Ambang Minimum',
                      value: `${product.minStock} ${product.stockUnit}`,
                      hint: 'Peringatan restock',
                    },
                    {
                      label: 'Total Terjual',
                      value: `${formatNumber(product.sold)} ${product.soldUnit}`,
                      hint: 'Sejak produk aktif',
                    },
                  ].map((item) => (
                    <div key={item.label}>
                      <p className="text-[8.5px] font-bold uppercase tracking-[0.06em] text-slate-400">
                        {item.label}
                      </p>
                      <p className="mt-1 text-[11.5px] font-extrabold leading-tight text-ink">
                        {item.value}
                      </p>
                      <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">
                        {item.hint}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-col gap-3 border-b border-line px-5 pb-4 pt-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[14px] font-extrabold tracking-tight text-ink">
                    Riwayat Pergerakan &amp; Audit Stok
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#cfe8e3] bg-[#eaf7f4] px-2 py-0.5 text-[9px] font-semibold text-primary">
                    <ShieldCheck className="size-2.5" />
                    Audit Trail Aktif
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  Seluruh mutasi kuantitas dicatat otomatis dari kasir POS dan penyesuaian staf
                  operasional.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-line bg-[#f8fafc] px-3 py-2">
                <span className="text-[8.5px] font-bold uppercase leading-tight tracking-[0.06em] text-slate-400">
                  Per Baris
                </span>
                <span className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-ink">
                  {movementLimit} Data Terbaru
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 px-5 py-3">
              {filterChips.map((chip) => {
                const active = movementFilter === chip.key
                return (
                  <button
                    key={chip.key || 'semua'}
                    type="button"
                    onClick={() => changeFilter(chip.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10.5px] font-semibold transition ${
                      active
                        ? 'border-primary bg-primary-soft text-primary'
                        : 'border-line bg-white text-slate-600 hover:border-primary/30'
                    }`}
                  >
                    <span className={`size-1.5 rounded-full ${chip.dot}`} />
                    {chip.label}
                    {chip.key === '' && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                          active ? 'bg-white/70 text-primary' : 'bg-[#f1f5f9] text-slate-500'
                        }`}
                      >
                        {movementTotal}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {historyLoading ? (
              <div className="space-y-2 px-5 pb-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-14 animate-pulse rounded-xl bg-[#FAF7F1]" />
                ))}
              </div>
            ) : historyError ? (
              <div className="px-5 py-10 text-center">
                <AlertTriangle className="mx-auto size-7 text-amber-500" />
                <p className="mt-2 text-[12px] font-semibold text-ink">Gagal memuat riwayat</p>
                <p className="mt-1 text-[11px] text-slate-500">{historyError}</p>
                <button
                  type="button"
                  onClick={() => void loadMovements(movementFilter, movementLimit)}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-slate-700 transition hover:bg-[#FAF7F1]"
                >
                  <RefreshCw className="size-3.5" />
                  Coba Lagi
                </button>
              </div>
            ) : movements.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <History className="mx-auto size-7 text-slate-300" />
                <p className="mt-2 text-[12px] font-semibold text-ink">
                  Belum ada mutasi pada kategori ini
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Coba pilih kategori lain atau lihat semua mutasi.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full min-w-[720px] border-collapse">
                    <thead>
                      <tr className="bg-[#f8fafc] text-left text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        <th className="px-5 py-2.5">Waktu Mutasi</th>
                        <th className="px-3 py-2.5">Tipe &amp; Aktivitas</th>
                        <th className="px-3 py-2.5">Perubahan</th>
                        <th className="px-3 py-2.5">Sisa Stok</th>
                        <th className="px-3 py-2.5">Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movements.map((movement) => {
                        const meta = movementMeta[movement.kind] ?? movementMeta.penyesuaian
                        return (
                          <tr key={movement.id} className="border-t border-line align-top">
                            <td className="px-5 py-3.5">
                              <p className="text-[11px] font-bold text-ink">
                                {formatDateWib(movement.createdAt)}
                              </p>
                              <p className="mt-0.5 text-[10px] text-slate-500">
                                {formatTimeWib(movement.createdAt)}
                              </p>
                            </td>
                            <td className="px-3 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-bold ${meta.className}`}
                              >
                                <span className={`size-1.5 rounded-full ${meta.dot}`} />
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-3 py-3.5">
                              <span
                                className={`text-[11.5px] font-extrabold ${
                                  movement.delta > 0 ? 'text-[#15803d]' : 'text-[#dc2626]'
                                }`}
                              >
                                {movement.delta > 0 ? '+' : ''}
                                {movement.delta} {product.stockUnit}
                              </span>
                            </td>
                            <td className="px-3 py-3.5">
                              <p className="text-[11px] font-bold text-[#b45309]">
                                {movement.stockAfter} {product.stockUnit}
                              </p>
                              <p className="mt-0.5 text-[9.5px] text-slate-400">
                                dari {movement.stockBefore}
                              </p>
                            </td>
                            <td className="px-3 py-3.5">
                              <p className="text-[10.5px] font-semibold text-[#4338ca]">
                                {movement.orderCode
                                  ? `Pesanan ${movement.orderCode}`
                                  : movement.actor?.name || 'Staf Operasional'}
                              </p>
                              <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                                {movement.reason}
                                {movement.note ? ` - ${movement.note}` : ''}
                              </p>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <ul className="divide-y divide-line lg:hidden">
                  {movements.map((movement) => {
                    const meta = movementMeta[movement.kind] ?? movementMeta.penyesuaian
                    return (
                      <li key={movement.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-bold text-ink">
                              {formatDateWib(movement.createdAt)}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {formatTimeWib(movement.createdAt)}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[9.5px] font-bold ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-3 py-2">
                          <span
                            className={`text-[11.5px] font-extrabold ${
                              movement.delta > 0 ? 'text-[#15803d]' : 'text-[#dc2626]'
                            }`}
                          >
                            {movement.delta > 0 ? '+' : ''}
                            {movement.delta} {product.stockUnit}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Sisa{' '}
                            <span className="font-bold text-[#b45309]">
                              {movement.stockAfter} {product.stockUnit}
                            </span>{' '}
                            dari {movement.stockBefore}
                          </span>
                        </div>
                        <p className="mt-2 text-[10.5px] font-semibold text-[#4338ca]">
                          {movement.orderCode
                            ? `Pesanan ${movement.orderCode}`
                            : movement.actor?.name || 'Staf Operasional'}
                        </p>
                        <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                          {movement.reason}
                          {movement.note ? ` - ${movement.note}` : ''}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}

            <div className="flex flex-col gap-3 border-t border-line px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10.5px] text-slate-500">
                Menampilkan{' '}
                <span className="font-bold text-ink">{movements.length}</span> mutasi terkini dari
                total <span className="font-bold text-ink">{movementTotal}</span> catatan audit.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={movements.length === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[10.5px] font-bold text-slate-700 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ArrowDownToLine className="size-3.5" />
                  Unduh Rekap CSV
                </button>
                <button
                  type="button"
                  disabled={movementLimit >= movementTotal}
                  onClick={() => {
                    const next = Math.max(movementTotal, historyPageSize)
                    setMovementLimit(next)
                    void loadMovements(movementFilter, next)
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[10.5px] font-bold text-slate-700 transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Buka Arsip Penuh
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[13px] font-extrabold tracking-tight text-ink">
                <Package className="size-4 text-slate-500" />
                Kondisi Stok Fisik
              </h2>
              <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${stockTone.className}`}>
                {stockTone.label}
              </span>
            </div>

            <div className="mt-3 rounded-xl bg-[#F5F0E4] p-3.5">
              <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                Total Fisik di Display
              </p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className={`text-[30px] font-extrabold leading-none tracking-tight ${stockTone.value}`}>
                  {formatNumber(product.stock)}
                </span>
                <span className="text-[12px] font-semibold text-slate-500">{product.stockUnit}</span>
                <span className="ml-auto text-[9.5px] font-medium text-slate-500">
                  Target Minimum: {product.minStock} {product.stockUnit}
                </span>
              </p>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className={`h-full rounded-full ${stockTone.bar}`}
                  style={{ width: `${Math.max(capacityPercent, 3)}%` }}
                />
              </div>

              <p className="mt-2 flex items-start gap-1.5 text-[9.5px] leading-relaxed text-slate-500">
                <AlertTriangle className="mt-0.5 size-3 shrink-0 text-[#d97706]" />
                <span>
                  Kapasitas sisa <span className="font-bold text-ink">{capacityLeft}%</span>
                  {capacityLeft > 50
                    ? ' — stok display masih memadai untuk shift ini.'
                    : ' — segera minta batch tambahan dari kitchen.'}
                </span>
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#F5F0E4] p-3">
                <p className="text-[9px] font-semibold text-slate-500">Terkunci di Antrean</p>
                <p className="mt-1 text-[15px] font-extrabold leading-none text-ink">
                  {locked} <span className="text-[10px] font-semibold text-slate-500">{product.stockUnit}</span>
                </p>
                <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
                  Pesanan sedang disiapkan
                </p>
              </div>
              <div className="rounded-xl bg-[#ecfdf5] p-3">
                <p className="text-[9px] font-semibold text-slate-500">Siap Jual Efektif</p>
                <p className="mt-1 text-[15px] font-extrabold leading-none text-[#0B3B34]">
                  {available}{' '}
                  <span className="text-[10px] font-semibold text-slate-500">{product.stockUnit}</span>
                </p>
                <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
                  Bisa di-checkout kasir
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#F5F0E4] p-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-ink">Ambang Peringatan Restock</p>
                <p className="mt-0.5 text-[9px] leading-relaxed text-slate-500">
                  Pemberitahuan otomatis ke WhatsApp dapur
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-extrabold text-[#4338ca]">
                {product.minStock}{' '}
                <span className="text-[9px] font-semibold text-slate-500">{product.stockUnit}</span>
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h2 className="flex items-center gap-1.5 text-[13px] font-extrabold tracking-tight text-ink">
              <Snowflake className="size-4 text-[#0284c7]" />
              Stasiun &amp; Pengendalian Suhu
            </h2>

            <div className="mt-3 space-y-2">
              <div className="rounded-xl bg-[#F5F0E4] p-3">
                <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Stasiun Penyimpanan
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
                    <Thermometer className="size-3.5 text-slate-500" />
                    {station.station}
                  </p>
                  <span className="shrink-0 rounded-md border border-line bg-white px-2 py-0.5 text-[9px] font-bold text-slate-600">
                    RAK {station.rack}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#F5F0E4] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                    Temperatur Standar
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-[9px] font-bold text-[#15803d]">
                    <span className="size-1.5 rounded-full bg-[#16a34a]" />
                    Suhu Optimal
                  </span>
                </div>
                <p className="mt-1 flex items-baseline gap-1">
                  <span className="text-[16px] font-extrabold leading-none text-ink">
                    {station.range}
                  </span>
                </p>
              </div>

              <div className="rounded-xl bg-[#F5F0E4] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Batch Produksi Aktif
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
                      <CalendarClock className="size-3.5 text-slate-500" />
                      {batchLot}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Kedaluwarsa
                    </p>
                    <p className="mt-1 text-[11.5px] font-extrabold text-[#dc2626]">
                      {formatDateWib(expiryDate)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h2 className="flex items-center gap-1.5 text-[13px] font-extrabold tracking-tight text-ink">
              <ClipboardList className="size-4 text-slate-500" />
              Prosedur Mutasi Fisik
            </h2>
            <p className="mt-2 text-[10.5px] leading-relaxed text-slate-600">
              Setiap penyingkiran stok dilakukan kasir POS (seperti botol pecah, tester pelanggan,
              atau susu sampel) wajib disertai{' '}
              <span className="font-semibold text-ink">catatan alasan minimal 5 karakter</span>.
              Seluruh log tersinkronisasi langsung ke sistem audit pemilik toko.
            </p>

            {sopOpen && (
              <ul className="mt-2.5 space-y-1.5 rounded-xl bg-[#f8fafc] p-3 text-[10px] leading-relaxed text-slate-600">
                {[
                  'Hitung fisik display sebelum melakukan koreksi.',
                  'Pilih jenis mutasi dan masukkan jumlah yang disesuaikan.',
                  'Tuliskan alasan yang dapat diverifikasi manajer toko.',
                  'Cocokkan kembali saldo sistem setelah penyimpanan.',
                ].map((step, index) => (
                  <li key={step} className="flex gap-2">
                    <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[8px] font-bold text-primary">
                      {index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={openAdjust}
                disabled={readOnly}
                className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-600 transition hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="size-3.5" />
                Form Penyesuaian Offline?
              </button>
              <button
                type="button"
                onClick={() => setSopOpen((current) => !current)}
                className="inline-flex items-center gap-1 text-[10.5px] font-bold text-primary transition hover:text-primary-hover"
              >
                {sopOpen ? 'Tutup Panduan' : 'Panduan SOP'}
                <ChevronDown className={`size-3.5 transition ${sopOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </section>
        </aside>
      </div>

      {adjustOpen && product && (
        <StaffStockAdjustModal
          product={product}
          readOnly={readOnly}
          onClose={() => setAdjustOpen(false)}
          onSaved={(message) => {
            setAdjustOpen(false)
            showToast(message)
            window.dispatchEvent(new Event('ratis:staff-data-changed'))
            void loadProduct()
            void loadMovements(movementFilter, movementLimit)
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-[60] w-full max-w-sm -translate-x-1/2 px-4 sm:bottom-6">
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-white p-3.5 shadow-xl">
            <span
              className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
                toast.tone === 'success'
                  ? 'bg-[#dcf7ee] text-primary'
                  : 'bg-[#fee2e2] text-[#b91c1c]'
              }`}
            >
              {toast.tone === 'success' ? (
                <Check className="size-3.5" />
              ) : (
                <AlertTriangle className="size-3.5" />
              )}
            </span>
            <p className="flex-1 text-[11.5px] font-medium leading-relaxed text-ink">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Tutup notifikasi"
              className="text-slate-400 transition hover:text-slate-600"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
