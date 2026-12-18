import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowDownToLine,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CircleMinus,
  EyeOff,
  Image as ImageIcon,
  Info,
  Minus,
  Package,
  Pencil,
  Plus,
  PencilLine,
  ShieldAlert,
  ShieldCheck,
  Store,
  TrendingUp,
  X,
} from 'lucide-react'
import StockAdjustModal, {
  type StockAdjustPayload,
} from '../../components/owner/StockAdjustModal'
import { getOwnerSession } from '../../lib/owner-auth'
import {
  fetchOwnerProducts,
  getProductStockStatus,
  stockStatusMeta,
  updateOwnerProduct,
  type OwnerProduct,
} from '../../lib/owner-product-data'
import { ownerApi } from '../../lib/api/services'

type LogCategory = 'penjualan' | 'restock' | 'penyesuaian'

type StockLog = {
  id: string
  date: string
  time: string
  type: string
  delta: number
  before: number
  after: number
  category: LogCategory
  reference: string
  note: string[]
  actor: string
  actorRole: string
}

type LogFilter = 'semua' | LogCategory

const logFilters: { key: LogFilter; label: string }[] = [
  { key: 'semua', label: 'Semua Mutasi' },
  { key: 'penjualan', label: 'Penjualan' },
  { key: 'restock', label: 'Restock Masuk' },
  { key: 'penyesuaian', label: 'Penyesuaian' },
]

/** Bentuk mutasi stok asli dari `GET /owner/products/:id/stock-movements`. */
type ApiStockMovement = {
  id: string
  type: string
  kind?: string | null
  delta: number
  stockBefore: number
  stockAfter: number
  reason?: string | null
  note?: string | null
  actor?: { id: string; name: string; role?: string | null } | null
  actorRole?: string | null
  orderId?: string | null
  orderCode?: string | null
  createdAt: string
}

/**
 * Kategori filter mengikuti `kind` backend; bila backend lama belum
 * mengirimnya, hitung dari orderId/delta/type (logika sama dengan backend).
 */
function categorizeMovement(movement: ApiStockMovement): LogCategory {
  if (
    movement.kind === 'penjualan' ||
    movement.kind === 'restock' ||
    movement.kind === 'penyesuaian'
  ) {
    return movement.kind
  }
  if (movement.orderId) return movement.delta < 0 ? 'penjualan' : 'penyesuaian'
  return movement.type === 'IN' ? 'restock' : 'penyesuaian'
}

function movementTypeLabel(movement: ApiStockMovement, category: LogCategory): string {
  const reason = movement.reason?.trim() ?? ''
  if (reason.startsWith('Pesanan ')) return 'Pesanan Baru'
  if (reason.startsWith('Pembatalan ')) return 'Stok Kembali — Batal'
  if (reason.startsWith('Pembayaran kedaluwarsa')) return 'Stok Kembali — Kedaluwarsa'
  if (reason === 'Stok awal') return 'Stok Awal'
  if (category === 'restock') return 'Restock Masuk'
  if (category === 'penjualan') return 'Penjualan'
  return 'Penyesuaian Stok'
}

function formatLogDateTime(iso: string): { date: string; time: string } {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return { date: '-', time: '' }
  const date = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(parsed)
  const time = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Jakarta',
  })
    .format(parsed)
    .replace(':', '.')
  return { date, time: `${time} WIB` }
}

function actorRoleLabel(movement: ApiStockMovement): string {
  if (movement.actorRole) return movement.actorRole
  switch (movement.actor?.role) {
    case 'OWNER':
      return 'Pemilik'
    case 'STAFF':
      return 'Staf / Kasir'
    case 'CUSTOMER':
      return 'Pelanggan'
    case 'ADMIN':
      return 'Admin'
    default:
      return 'Sistem'
  }
}

function mapApiMovement(movement: ApiStockMovement): StockLog {
  const category = categorizeMovement(movement)
  const { date, time } = formatLogDateTime(movement.createdAt)
  return {
    id: movement.id,
    date,
    time,
    type: movementTypeLabel(movement, category),
    delta: Number(movement.delta ?? 0),
    before: Number(movement.stockBefore ?? 0),
    after: Number(movement.stockAfter ?? 0),
    category,
    reference: movement.reason?.trim() || movement.orderCode || '-',
    note: movement.note?.trim() ? [movement.note.trim()] : [],
    actor: movement.actor?.name ?? 'Sistem Toko',
    actorRole: actorRoleLabel(movement),
  }
}

const logTone: Record<LogCategory, string> = {
  penjualan: 'bg-[#fde7e7] text-[#dc2626]',
  restock: 'bg-[#dce8dc] text-primary',
  penyesuaian: 'bg-[#eef4ff] text-[#4338ca]',
}

const numberFormatter = new Intl.NumberFormat('id-ID')

function formatNumber(value: number) {
  return numberFormatter.format(value)
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('')
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
        checked ? 'bg-primary' : 'bg-slate-300'
      }`}
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  )
}

export default function OwnerProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [session] = useState(getOwnerSession)
  const [product, setProduct] = useState<OwnerProduct | undefined>(undefined)
  useEffect(() => {
    if (!id) return
    fetchOwnerProducts({ limit: 200 }).then((list) => setProduct(list.find((item) => item.id === id))).catch(() => undefined)
  }, [id])
  const [filter, setFilter] = useState<LogFilter>('semua')
  const [stockModal, setStockModal] = useState<'tambah' | 'kurangi' | null>(null)
  const [etalase, setEtalase] = useState(product?.etalase === 'aktif')
  const [stockProtection, setStockProtection] = useState(true)
  const [preOrder, setPreOrder] = useState(true)
  const [toast, setToast] = useState<string | null>(null)

  // Riwayat mutasi asli dari backend (bukan data contoh). Sisa stok per baris
  // memakai stockBefore/stockAfter yang tercatat server, bukan hitung mundur.
  const [stockLogs, setStockLogs] = useState<StockLog[]>([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsLoading, setLogsLoading] = useState(true)
  const [logsError, setLogsError] = useState<string | null>(null)

  const loadStockLogs = useCallback(async () => {
    if (!id) return
    setLogsLoading(true)
    setLogsError(null)
    try {
      const res: any = await ownerApi.stockMovements(id, { page: 1, limit: 50 })
      const list: ApiStockMovement[] = Array.isArray(res?.data) ? res.data : []
      setStockLogs(list.map(mapApiMovement))
      setLogsTotal(Number(res?.meta?.total ?? list.length))
    } catch (err: any) {
      setStockLogs([])
      setLogsTotal(0)
      setLogsError(
        err?.response?.data?.message || 'Gagal memuat riwayat mutasi stok dari server.',
      )
    } finally {
      setLogsLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadStockLogs()
  }, [loadStockLogs])

  const logs = stockLogs
  const filteredLogs = filter === 'semua' ? logs : logs.filter((log) => log.category === filter)

  if (!session) {
    return <Navigate to="/pemilikUMKM-login" replace />
  }

  if (!product) {
    return (
      <div className="rounded-2xl border border-line bg-white p-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-soft/50 text-primary">
          <Package className="size-6" />
        </span>
        <h1 className="mt-4 text-[18px] font-extrabold text-ink">Produk tidak ditemukan</h1>
        <p className="mt-1 text-[12px] text-slate-500">
          Produk mungkin sudah dihapus atau tautannya tidak lagi berlaku.
        </p>
        <Link
          to="/owner/produk"
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-[11.5px] font-semibold text-white transition hover:bg-primary-hover"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Katalog Produk
        </Link>
      </div>
    )
  }

  const status = getProductStockStatus(product)
  const statusMeta = stockStatusMeta[status]
  const hpp = Math.round(product.price * 0.63)
  const margin = product.price > 0 ? ((product.price - hpp) / product.price) * 100 : 0
  const quota = Math.max(product.minStock * 6, product.stock, 1)
  const quotaPercent = Math.min(100, Math.round((product.stock / quota) * 100))
  const locked = Math.min(2, product.stock)
  const available = Math.max(0, product.stock - locked)
  const dailyAverage = (product.sold / 30).toFixed(1)
  const lifetimeRevenue = product.sold * product.price

  const description =
    product.description ??
    `${product.name} dibuat segar setiap hari dengan bahan pilihan dan tanpa pengawet buatan. Tekstur lembut, rasa manis yang pas, cocok untuk hantaran perayaan dan hampers keluarga. Disajikan dalam kemasan ${product.detail}.`

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(null), 3500)
  }

  async function handleAdjustStock({ mode, amount, reason, note }: StockAdjustPayload) {
    if (!product || !session) return
    const delta = mode === 'tambah' ? amount : -amount
    try {
      const res: any = await ownerApi.adjustProductStock(product.id, { mode, amount, reason, note })
      const saved = res?.data ?? res
      const nextProduct = { ...product, ...saved, stock: Number(saved?.stock ?? Math.max(0, product.stock + delta)), category: saved?.category?.name ?? saved?.category ?? product.category }
      setProduct(nextProduct)
      updateOwnerProduct(nextProduct)
      // Muat ulang riwayat asli dari server agar baris baru persis tercatat
      // di backend (tanpa menyisipkan log lokal buatan).
      await loadStockLogs()
      showToast(`Stok ${product.name} diperbarui ${delta > 0 ? '+' : ''}${delta} ${product.stockUnit}.`)
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Gagal menyesuaikan stok.')
    } finally {
      setStockModal(null)
    }
  }

  function handleDownloadLog() {
    if (!product) return
    if (!logs.length) {
      showToast('Belum ada mutasi stok untuk diunduh.')
      return
    }
    const header = ['Tanggal', 'Waktu', 'Aktivitas', 'Perubahan', 'Sisa Stok', 'Referensi', 'Pelaku']
    const rows = logs.map((log) => [
      log.date,
      log.time,
      log.type,
      `${log.delta > 0 ? '+' : ''}${log.delta} ${product.stockUnit}`,
      `${log.after} ${product.stockUnit}`,
      `${log.reference} ${log.note.join(' ')}`.trim(),
      `${log.actor} (${log.actorRole})`,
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

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <Link to="/owner/dashboard" className="transition hover:text-primary">
            Lapaku Bisnis
          </Link>
          <span className="text-slate-300">/</span>
          <Link to="/owner/produk" className="transition hover:text-primary">
            Produk &amp; Stok
          </Link>
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-ink">{product.name}</span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              etalase ? 'bg-[#dce8dc] text-primary' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <span className={`size-1.5 rounded-full ${etalase ? 'bg-primary' : 'bg-slate-400'}`} />
            {etalase ? 'Aktif di Etalase' : 'Nonaktif di Etalase'}
          </span>
          <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[10px] font-medium text-slate-600">
            Kategori: {product.category}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/owner/produk')}
            aria-label="Kembali ke katalog produk"
            className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-slate-50"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-ink sm:text-[26px]">
              {product.name}
            </h1>
            <p className="mt-1 text-[11.5px] text-slate-500">
              Pencatatan {session.storeName} <span className="mx-1 text-slate-300">•</span>
              Terakhir dimutasi: Hari ini, 10.15 WIB
            </p>
            <p className="mt-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
              SKU: {product.sku}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Link
            to="/owner/pratinjau"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-slate-50"
          >
            <ArrowUpRight className="size-4 text-slate-500" />
            Pratinjau di Toko
          </Link>
          <button
            type="button"
            onClick={() => setStockModal('tambah')}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-slate-50"
          >
            <PencilLine className="size-4 text-slate-500" />
            Sesuaikan Stok
          </button>
          <button
            type="button"
            onClick={() => navigate(`/owner/produk?edit=${product.id}`)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0b3b34] px-3.5 text-[11.5px] font-semibold text-white shadow-sm transition hover:bg-primary-hover"
          >
            <Pencil className="size-4" />
            Ubah Produk
          </button>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)] sm:p-5">
            <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
              <div>
                <div className="relative aspect-square overflow-hidden rounded-xl border border-line bg-gradient-to-br from-[#f7e8d2] via-[#eed7b7] to-[#dcc09b]">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={`Foto utama ${product.name}`}
                      className="absolute inset-0 size-full object-cover"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#8a5a2b]">
                      <span className="text-[34px] font-extrabold tracking-tight text-[#7a4a1d]/70">
                        {getInitials(product.name)}
                      </span>
                      <ImageIcon className="size-4 opacity-60" />
                    </div>
                  )}
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-semibold text-ink shadow-sm">
                    Foto Utama
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 rounded-md bg-[#0b3b34]/80 px-2 py-0.5 text-[9px] font-semibold text-white">
                    20 × 20 cm
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  {(product.images ?? []).map((source, index) => (
                    <span
                      key={`${source.slice(0, 24)}-${index}`}
                      className="flex size-16 items-center justify-center overflow-hidden rounded-lg border border-line bg-gradient-to-br from-[#f7e8d2] to-[#e6cba8] text-[10px] font-bold text-[#8a5a2b]"
                    >
                      <img
                        src={source}
                        alt={`Foto tambahan ${index + 1}`}
                        className="size-full object-cover"
                        onError={(event) => {
                          event.currentTarget.style.display = 'none'
                        }}
                      />
                    </span>
                  ))}
                  {1 + (product.images?.length ?? 0) < 3 && (
                    <span className="flex size-16 items-center justify-center rounded-lg border border-dashed border-[#e6dccb] bg-[#faf7f1] text-slate-400">
                      <ImageIcon className="size-4" />
                    </span>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#b45309]">
                    Koleksi {product.category}
                  </p>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6dccb] bg-[#f1e8d8] px-2.5 py-1 text-[9.5px] font-semibold text-primary">
                    <BadgeCheck className="size-3" />
                    Bahan pilihan &amp; higienis
                  </span>
                </div>

                <h2 className="mt-1.5 text-[19px] font-extrabold leading-snug tracking-tight text-ink">
                  {product.name}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[10px] text-slate-500">
                  <span>SKU: {product.sku}</span>
                  <span className="text-slate-300">•</span>
                  <span>Dibuat: 12 Jan 2026</span>
                  <span className="text-slate-300">•</span>
                  <span>Diperbarui: 20 Mei 2026</span>
                </p>

                <div className="mt-3 grid gap-3 rounded-xl border border-[#f5f0e4] bg-[#f8fafc] p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                      Harga Jual Konsumen
                    </p>
                    <p className="mt-1 flex flex-wrap items-baseline gap-1">
                      <span className="text-[11px] font-semibold text-slate-500">Rp</span>
                      <span className="text-[24px] font-extrabold leading-none tracking-tight text-ink">
                        {formatNumber(product.price)}
                      </span>
                      <span className="text-[10.5px] text-slate-500">/ {product.stockUnit}</span>
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-[#e6ecf3] sm:pl-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                      Estimasi HPP Bahan
                    </p>
                    <p className="mt-1 flex items-baseline gap-1">
                      <span className="text-[10.5px] font-semibold text-slate-500">Rp</span>
                      <span className="text-[17px] font-extrabold leading-none tracking-tight text-ink">
                        {formatNumber(hpp)}
                      </span>
                    </p>
                  </div>
                  <span className="inline-flex w-fit items-center gap-1 rounded-lg bg-[#dce8dc] px-2.5 py-1.5 text-[11px] font-bold text-primary">
                    <TrendingUp className="size-3.5" />
                    Margin {margin.toFixed(1)}%
                  </span>
                </div>

                <p className="mt-4 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Deskripsi Produk
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">{description}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[
                    `Satuan jual ${product.stockUnit}`,
                    'Kemasan siap kirim',
                    'Berat bersih: ±1.200 gram',
                  ].map((chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#eef4ff] px-2 py-1 text-[9.5px] font-medium text-[#4338ca]"
                    >
                      <Check className="size-2.5" />
                      {chip}
                    </span>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-[#e6dccb] bg-[#faf7f1] p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                    <Info className="size-3.5 shrink-0 text-primary" />
                    Status Riwayat Penjualan &amp; Kebijakan Audit
                  </p>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-600">
                    Produk ini telah terjual {product.sold} {product.soldUnit} ({product.soldPeriod}).
                    Sesuai standar operasional Lapaku Bisnis, produk dengan riwayat transaksi terkunci
                    dari penghapusan permanen guna menjaga validitas pembukuan kas, rekap pajak, dan
                    jejak audit kasir.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
            <div className="flex flex-col gap-3 border-b border-[#f5f0e4] px-5 pb-4 pt-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h2 className="text-[14px] font-extrabold tracking-tight text-ink">
                  Riwayat Pergerakan Stok
                </h2>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  Seluruh log penambahan, penjualan fisik, dan penyesuaian resep tercatat otomatis
                </p>
              </div>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#e6dccb] bg-[#f1e8d8] px-2.5 py-1 text-[9.5px] font-semibold text-primary">
                <ShieldCheck className="size-3" />
                Audit Mutasi
              </span>
            </div>

            <div className="flex flex-wrap gap-2 px-5 py-3">
              {logFilters.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10.5px] font-semibold transition ${
                    filter === item.key
                      ? 'border-[#0b3b34] bg-[#0b3b34] text-white'
                      : 'border-line bg-white text-slate-600 hover:border-slate-300 hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {logsLoading ? (
              <div className="px-5 py-10 text-center" role="status">
                <p className="text-[12px] font-semibold text-ink">Memuat riwayat mutasi stok…</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Data diambil dari catatan mutasi server untuk produk ini.
                </p>
              </div>
            ) : logsError ? (
              <div className="px-5 py-10 text-center">
                <p className="text-[12px] font-semibold text-ink">Gagal memuat riwayat mutasi</p>
                <p className="mt-1 text-[11px] text-slate-500">{logsError}</p>
                <button
                  type="button"
                  onClick={() => void loadStockLogs()}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-4 text-[11.5px] font-semibold text-white transition hover:bg-primary-hover"
                >
                  Coba Lagi
                </button>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-[12px] font-semibold text-ink">
                  {logs.length === 0
                    ? 'Belum ada riwayat mutasi untuk produk ini'
                    : 'Belum ada mutasi pada kategori ini'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {logs.length === 0
                    ? 'Mutasi tercatat otomatis saat stok awal dibuat, ada pesanan, restock, atau penyesuaian stok.'
                    : 'Coba pilih kategori lain atau lihat semua mutasi.'}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full min-w-[760px] border-collapse">
                    <thead>
                      <tr className="bg-[#faf7f1] text-left text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                        <th className="px-4 py-2.5">Waktu &amp; Tanggal</th>
                        <th className="px-3 py-2.5">Aktivitas / Jenis</th>
                        <th className="px-3 py-2.5">Perubahan</th>
                        <th className="px-3 py-2.5">Sisa Stok Fisik</th>
                        <th className="px-3 py-2.5">Keterangan &amp; Dokumen Referensi</th>
                        <th className="px-3 py-2.5">Penanggung Jawab</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="border-t border-[#f5f0e4] align-top">
                          <td className="px-4 py-4">
                            <p className="text-[11.5px] font-semibold text-ink">{log.date}</p>
                            <p className="mt-0.5 text-[10px] text-slate-500">{log.time}</p>
                          </td>
                          <td className="px-3 py-4">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[9.5px] font-semibold ${logTone[log.category]}`}
                            >
                              {log.type}
                            </span>
                          </td>
                          <td className="px-3 py-4">
                            <span
                              className={`text-[12.5px] font-bold ${
                                log.delta > 0 ? 'text-primary' : 'text-[#dc2626]'
                              }`}
                            >
                              {log.delta > 0 ? '+' : ''}
                              {log.delta} {product.stockUnit}
                            </span>
                          </td>
                          <td className="px-3 py-4">
                            <p className="text-[12.5px] font-bold text-ink">
                              {log.after} {product.stockUnit}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-500">dari {log.before}</p>
                          </td>
                          <td className="px-3 py-4">
                            <p className="text-[10.5px] font-semibold text-[#4338ca]">
                              {log.reference}
                            </p>
                            {log.note.map((line) => (
                              <p key={line} className="text-[10px] leading-relaxed text-slate-500">
                                {line}
                              </p>
                            ))}
                          </td>
                          <td className="px-3 py-4">
                            <p className="text-[10.5px] font-semibold text-ink">{log.actor}</p>
                            <p className="mt-0.5 text-[10px] text-slate-500">({log.actorRole})</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="divide-y divide-[#f5f0e4] lg:hidden">
                  {filteredLogs.map((log) => (
                    <li key={log.id} className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11.5px] font-semibold text-ink">{log.date}</p>
                          <p className="text-[10px] text-slate-500">{log.time}</p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[9.5px] font-semibold ${logTone[log.category]}`}
                        >
                          {log.type}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-3 py-2">
                        <span
                          className={`text-[12.5px] font-bold ${
                            log.delta > 0 ? 'text-primary' : 'text-[#dc2626]'
                          }`}
                        >
                          {log.delta > 0 ? '+' : ''}
                          {log.delta} {product.stockUnit}
                        </span>
                        <span className="text-[10.5px] text-slate-500">
                          Sisa{' '}
                          <span className="font-semibold text-ink">
                            {log.after} {product.stockUnit}
                          </span>{' '}
                          dari {log.before}
                        </span>
                      </div>
                      <p className="mt-2 text-[10.5px] font-semibold text-[#4338ca]">
                        {log.reference}
                      </p>
                      {log.note.map((line) => (
                        <p key={line} className="text-[10px] leading-relaxed text-slate-500">
                          {line}
                        </p>
                      ))}
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        {log.actor} ({log.actorRole})
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <div className="flex flex-col gap-2 border-t border-line px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10.5px] text-slate-500">
                Menampilkan {filteredLogs.length} aktivitas dari {logsTotal} catatan mutasi
                asli di server.
              </p>
              <button
                type="button"
                disabled={!logs.length}
                onClick={handleDownloadLog}
                className="inline-flex w-fit items-center gap-1.5 text-[10.5px] font-semibold text-primary transition hover:text-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ArrowDownToLine className="size-3.5" />
                Unduh Rekap Mutasi (.csv)
              </button>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">
                Kondisi Stok Real-Time
              </h2>
              <span
                className={`rounded-full px-2.5 py-1 text-[9.5px] font-semibold ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
            </div>

            <p className="mt-2.5 flex flex-wrap items-baseline gap-1.5">
              <span className="text-[32px] font-extrabold leading-none tracking-tight text-ink">
                {product.stock}
              </span>
              <span className="text-[12px] font-medium text-slate-500">
                {product.stockUnit} siap
              </span>
            </p>
            <p className="mt-1 text-[10.5px] text-slate-500">
              Batas peringatan minimum: {product.minStock} {product.stockUnit}
            </p>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#f5f0e4]">
              <div
                className={`h-full rounded-full ${statusMeta.barClassName}`}
                style={{ width: `${Math.max(quotaPercent, 3)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500">
              Tingkat Keterisian Kuota{' '}
              <span className="font-semibold text-ink">
                {product.stock}/{quota} {product.stockUnit} ({quotaPercent}%)
              </span>
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#faf7f1] p-2.5">
                <p className="text-[9px] font-semibold text-slate-500">Alokasi Terkunci</p>
                <p className="mt-1 text-[13px] font-extrabold text-ink">
                  {locked} {product.stockUnit}
                </p>
                <p className="mt-0.5 text-[9px] text-slate-500">Pesanan pelanggan</p>
              </div>
              <div className="rounded-xl bg-[#f1e8d8] p-2.5">
                <p className="text-[9px] font-semibold text-slate-500">Bebas Dijual (ATP)</p>
                <p className="mt-1 text-[13px] font-extrabold text-primary">
                  {available} {product.stockUnit}
                </p>
                <p className="mt-0.5 text-[9px] text-slate-500">Tersedia di web/kasir</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStockModal('tambah')}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0b3b34] px-3 text-[10.5px] font-semibold text-white transition hover:bg-primary-hover"
              >
                <Plus className="size-3.5" />
                Tambah Stok
              </button>
              <button
                type="button"
                onClick={() => setStockModal('kurangi')}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[10.5px] font-semibold text-[#dc2626] transition hover:bg-red-50"
              >
                <Minus className="size-3.5" />
                Catat Kurang
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[12.5px] font-extrabold tracking-tight text-ink">
                Etalase &amp; Pemesanan
              </h2>
              <Pencil className="size-3.5 text-slate-400" />
            </div>

            <div className="mt-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-ink">Tampilkan di Etalase</p>
                  <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">
                    Pembeli dapat melihat &amp; memesan kue ini online
                  </p>
                </div>
                <Toggle
                  checked={etalase}
                  onChange={(value) => {
                    const nextProduct: OwnerProduct = {
                      ...product,
                      etalase: value ? 'aktif' : 'nonaktif',
                    }
                    setProduct(nextProduct)
                    updateOwnerProduct(nextProduct)
                    setEtalase(value)
                    showToast(
                      value
                        ? 'Produk ditampilkan di etalase toko.'
                        : 'Produk disembunyikan dari etalase toko.',
                    )
                  }}
                  label="Tampilkan di etalase"
                />
              </div>

              <div className="flex items-start justify-between gap-3 border-t border-[#f5f0e4] pt-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-ink">Proteksi Stok Habis</p>
                  <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">
                    Tandai &quot;Habis&quot; jika saldo fisik mencapai 0
                  </p>
                </div>
                <Toggle
                  checked={stockProtection}
                  onChange={setStockProtection}
                  label="Proteksi stok habis"
                />
              </div>

              <div className="flex items-start justify-between gap-3 border-t border-[#f5f0e4] pt-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-ink">Mode Pre-Order (PO) H-1</p>
                  <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">
                    Terima pesanan khusus hantaran dengan waktu proses
                  </p>
                </div>
                <Toggle checked={preOrder} onChange={setPreOrder} label="Mode pre-order" />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[12.5px] font-extrabold tracking-tight text-ink">
                  Performa Penjualan
                </h2>
                <p className="mt-0.5 text-[9.5px] text-slate-500">Data agregat toko 30 hari</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#dce8dc] px-2 py-0.5 text-[9.5px] font-bold text-primary">
                <TrendingUp className="size-3" />
                +18% bln ini
              </span>
            </div>

            <p className="mt-3 text-[9.5px] text-slate-500">Omzet Sepanjang Masa</p>
            <p className="flex items-baseline gap-1">
              <span className="text-[11px] font-semibold text-slate-500">Rp</span>
              <span className="text-[22px] font-extrabold tracking-tight text-ink">
                {formatNumber(lifetimeRevenue)}
              </span>
            </p>

            <div className="mt-3 flex items-end gap-1.5 rounded-lg bg-[#faf7f1] p-2.5">
              {[38, 46, 30, 52, 44, 34, 78].map((height, index) => (
                <span
                  key={index}
                  className={`flex-1 rounded-sm ${index === 6 ? 'bg-primary' : 'bg-[#e6dccb]'}`}
                  style={{ height: `${height * 0.6}px` }}
                />
              ))}
            </div>
            <div className="mt-1 flex items-center justify-between text-[8.5px] text-slate-500">
              <span>6 Pekan Lalu</span>
              <span>Pekan Berjalan</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#f5f0e4] pt-3">
              <div>
                <p className="text-[9px] text-slate-500">Rata-rata {product.stockUnit}/hari</p>
                <p className="mt-0.5 text-[12px] font-extrabold text-ink">{dailyAverage}</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-500">Kontribusi Omzet</p>
                <p className="mt-0.5 text-[12px] font-extrabold text-ink">32% Toko</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-[#dc2626]" />
              <h2 className="text-[12.5px] font-extrabold tracking-tight text-ink">
                Zona Kebijakan Data
              </h2>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-slate-600">
              Produk tidak dapat dihapus jika telah memiliki riwayat pesanan ({product.sold}{' '}
              transaksi). Anda dapat menonaktifkan kue ini dari etalase pelanggan kapan saja.
            </p>

            <button
              type="button"
              onClick={() => {
                const nextProduct: OwnerProduct = { ...product, etalase: 'nonaktif' }
                setProduct(nextProduct)
                updateOwnerProduct(nextProduct)
                setEtalase(false)
                showToast('Produk dinonaktifkan sementara dari etalase.')
              }}
              className="mt-3 flex w-full items-center gap-2 rounded-xl border border-line bg-[#faf7f1] px-3 py-2.5 text-left text-[10.5px] font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <EyeOff className="size-3.5 text-slate-500" />
              Sembunyikan / Nonaktifkan Sementara
            </button>

            <button
              type="button"
              disabled
              title="Produk dengan riwayat pesanan terkunci dari penghapusan permanen."
              className="mt-2 flex w-full cursor-not-allowed items-center gap-2 rounded-xl border border-line bg-[#f8fafc] px-3 py-2.5 text-left text-[10.5px] font-semibold text-slate-400"
            >
              <CircleMinus className="size-3.5" />
              Hapus Produk Permanen
              <span className="ml-auto rounded bg-slate-200 px-1.5 py-0.5 text-[8px] font-bold tracking-wide text-slate-500">
                TERKUNCI
              </span>
            </button>
          </section>
        </aside>
      </div>

      <section className="mt-4 flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)] sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-[10.5px] leading-relaxed text-slate-500">
          <Store className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
          Perubahan pada halaman ini berlaku untuk etalase {session.storeName}.
        </p>
        <Link
          to="/owner/produk"
          className="inline-flex w-fit items-center gap-1.5 text-[10.5px] font-semibold text-primary transition hover:text-primary-hover"
        >
          <ArrowLeft className="size-3.5" />
          Kembali ke Katalog Produk
        </Link>
      </section>

      {stockModal && product && (
        <StockAdjustModal
          product={product}
          actorName={session.name}
          initialMode={stockModal}
          onClose={() => setStockModal(null)}
          onSave={handleAdjustStock}
        />
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-[60] w-full max-w-sm -translate-x-1/2 px-4 sm:bottom-6">
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-white p-3.5 shadow-xl">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#dce8dc] text-primary">
              <Check className="size-3.5" />
            </span>
            <p className="flex-1 text-[11.5px] font-medium leading-relaxed text-ink">{toast}</p>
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
