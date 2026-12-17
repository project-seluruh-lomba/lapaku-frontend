import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Coffee,
  Croissant,
  Info,
  Package,
  Play,
  RefreshCw,
  ShoppingCart,
  SlidersHorizontal,
  SquareCheck,
  type LucideIcon,
} from 'lucide-react'
import { staffApi } from '../../lib/api/services'
import type { StaffDashboardData, StaffOrder } from '../../lib/api/types'
import { getStaffSession } from '../../lib/staff-auth'

type ToastState = {
  message: string
  tone: 'success' | 'info' | 'danger'
}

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

function formatDateTimeWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function minutesSince(value: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function fulfillmentLabel(order: StaffOrder) {
  const method = order.fulfillment || 'ambil'
  const normalized = method.toLowerCase()
  const methodLabel = normalized.includes('dine')
    ? 'Dine-in'
    : normalized.includes('kirim')
      ? 'Dikirim'
      : normalized.includes('pick')
        ? 'Pick-up'
        : 'Ambil di Toko'
  return order.address ? `${methodLabel} - ${order.address}` : methodLabel
}

function itemSummary(order: StaffOrder) {
  return order.items.map((item) => `${item.name} x${item.qty}`).join(', ')
}

function KpiCard({
  eyebrow,
  title,
  value,
  unit,
  icon: Icon,
  iconClassName,
  chips,
  to,
}: {
  eyebrow: string
  title: string
  value: number
  unit: string
  icon: LucideIcon
  iconClassName: string
  chips: { label: string; className: string }[]
  to: string
}) {
  return (
    <Link
      to={to}
      className="group rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-primary/30"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            {eyebrow}
          </p>
          <p className="mt-1 text-[13.5px] font-semibold leading-snug text-ink">{title}</p>
        </div>
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}>
          <Icon className="size-[18px]" />
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="text-[34px] font-extrabold leading-none tracking-tight text-ink">{value}</p>
        <p className="text-xs text-slate-500">{unit}</p>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <span
            key={chip.label}
            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold leading-snug ${chip.className}`}
          >
            {chip.label}
          </span>
        ))}
      </div>
    </Link>
  )
}

function OrderStatusBadge({ status }: { status: StaffOrder['status'] }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fef3c7] px-2.5 py-1 text-[10.5px] font-bold text-[#b45309]">
        <Clock3 className="size-3" />
        Menunggu
      </span>
    )
  }

  if (status === 'diproses') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#dbeafe] px-2.5 py-1 text-[10.5px] font-bold text-[#1d4ed8]">
        <Play className="size-3" />
        Diproses
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2.5 py-1 text-[10.5px] font-bold text-[#15803d]">
      <CheckCircle2 className="size-3" />
      Selesai
    </span>
  )
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-5 py-6 sm:px-8 lg:py-8">
      <div className="h-4 w-64 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 h-9 w-96 max-w-full animate-pulse rounded bg-slate-200" />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-[178px] animate-pulse rounded-2xl border border-line bg-white" />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="h-[460px] animate-pulse rounded-2xl border border-line bg-white" />
        <div className="h-[460px] animate-pulse rounded-2xl border border-line bg-white" />
      </div>
      <p className="mt-4 text-center text-[12px] text-slate-500">Menyiapkan data, mohon tunggu</p>
    </div>
  )
}

export default function StaffDashboardPage() {
  const session = getStaffSession()
  const [data, setData] = useState<StaffDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true)
    try {
      const result = await staffApi.dashboard()
      setData(result)
      setError(null)
    } catch (err: any) {
      setError(err?.userMessage || 'Gagal memuat data dashboard. Periksa koneksi lalu coba lagi.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard(true)
  }, [loadDashboard])

  useEffect(() => {
    const handleRefresh = () => void loadDashboard()
    window.addEventListener('ratis:staff-refresh', handleRefresh)
    window.addEventListener('ratis:staff-data-changed', handleRefresh)
    return () => {
      window.removeEventListener('ratis:staff-refresh', handleRefresh)
      window.removeEventListener('ratis:staff-data-changed', handleRefresh)
    }
  }, [loadDashboard])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  if (!session) {
    return <Navigate to="/staff/login" replace />
  }

  const readOnly = session.storeStatus !== 'aktif'

  const greeting = (() => {
    const hour = new Date().getHours()
    if (hour < 11) return 'Selamat Pagi'
    if (hour < 15) return 'Selamat Siang'
    if (hour < 19) return 'Selamat Sore'
    return 'Selamat Malam'
  })()

  const today = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  async function completeOrder(order: StaffOrder) {
    if (readOnly || busyOrderId) return
    setBusyOrderId(order.id)
    try {
      await staffApi.updateOrderStatus(order.id, { status: 'selesai' })
      showToast(`Pesanan ${order.code} selesai diproses. Pemasukan otomatis dibuat.`)
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
      await loadDashboard(true)
    } catch (err: any) {
      showToast(err?.userMessage || 'Gagal menyelesaikan pesanan. Muat ulang data.', 'danger')
      await loadDashboard(true)
    } finally {
      setBusyOrderId(null)
    }
  }

  if (loading && !data) {
    return <DashboardSkeleton />
  }

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-[720px] px-5 py-10 sm:px-8">
        <div className="rounded-2xl border border-line bg-white p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <AlertTriangle className="mx-auto size-8 text-amber-500" />
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-ink">
            Dashboard gagal dimuat
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12.5px] font-semibold text-white transition hover:bg-[#115E59]"
          >
            <RefreshCw className="size-4" />
            Coba Lagi
          </button>
        </div>
      </div>
    )
  }

  const { summary, recentOrders, lowStockItems } = data
  const pendingCount = summary.pendingOrders
  const lowStockCount = summary.lowStockCount

  return (
    <div className="mx-auto w-full max-w-[1280px] px-5 py-6 sm:px-8 lg:py-8">
      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-slate-500">
        <CalendarDays className="size-4 text-slate-400" />
        <span>{today}</span>
        <span aria-hidden className="text-slate-300">•</span>
        <span>Zona Waktu: WIB (GMT+7)</span>
        {data.summary.generatedAt && (
          <>
            <span aria-hidden className="text-slate-300">•</span>
            <span>Diperbarui {formatDateTimeWib(data.summary.generatedAt)} WIB</span>
          </>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-[760px]">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink sm:text-[32px]">
            {greeting}, {session.name}
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-500">
            Berikut ringkasan operasional toko {data.shop.name} hari ini. Fokus proses pesanan
            masuk dan pastikan ketersediaan stok fisik terjaga dengan prima.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={refreshing}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[12.5px] font-semibold text-slate-700 transition hover:border-primary/30 hover:text-primary disabled:opacity-60"
          >
            <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          <Link
            to="/staff/pesanan"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-[#115E59]"
          >
            <ClipboardList className="size-4" />
            Antrean Kasir
          </Link>
        </div>
      </div>

      {readOnly && (
        <div className="mt-5 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="text-[13.5px] font-bold">Toko sedang tidak aktif</p>
            <p className="mt-1 text-[12px] leading-relaxed">
              Aksi perubahan pesanan dan stok dinonaktifkan sampai pemilik atau admin
              mengaktifkan kembali toko.
            </p>
          </div>
        </div>
      )}

      {pendingCount > 0 && (
        <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-[#fdf3d8] p-4 sm:p-5 xl:flex-row xl:items-center">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#f59e0b] text-white">
            <AlertTriangle className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[18px] font-extrabold leading-snug tracking-tight text-ink sm:text-[19px]">
                {pendingCount} Pesanan Baru Menunggu Diproses Segera!
              </p>
              <span className="rounded-md bg-amber-200/70 px-2 py-1 text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-amber-900">
                Tindakan Prioritas
              </span>
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-amber-900/80">
              Pelanggan sudah menyelesaikan checkout. Periksa rincian pesanan dan ubah status
              menjadi Diproses sebelum batas waktu kedaluwarsa.
            </p>
          </div>
          <Link
            to="/staff/pesanan?status=pending"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-[#115E59]"
          >
            Lihat {pendingCount} Pesanan Menunggu
            <ArrowRight className="size-4" />
          </Link>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          eyebrow="Antrean Masuk"
          title="Perlu Diproses"
          value={summary.needAction}
          unit="pesanan"
          icon={ClipboardList}
          iconClassName="bg-[#fef3c7] text-[#b45309]"
          chips={[
            { label: `${pendingCount} menunggu kasir`, className: 'bg-[#fde9b8] text-[#b45309]' },
            {
              label: `${summary.processingOrders} sedang diproses`,
              className: 'bg-[#fef8e7] text-[#b45309]',
            },
          ]}
          to="/staff/pesanan"
        />
        <KpiCard
          eyebrow="Aktivitas Toko"
          title="Masuk Hari Ini"
          value={summary.todayOrders}
          unit="tiket total"
          icon={ShoppingCart}
          iconClassName="bg-[#e0edff] text-[#2563eb]"
          chips={[
            { label: 'Total hari ini', className: 'bg-[#dbeafe] text-[#1d4ed8]' },
            {
              label: `${summary.needAction} perlu tindakan`,
              className: 'bg-[#eef4ff] text-[#1d4ed8]',
            },
          ]}
          to="/staff/pesanan?range=today"
        />
        <KpiCard
          eyebrow="Performa Pelayanan"
          title="Selesai Hari Ini"
          value={summary.completedTodayOrders}
          unit="terlayani"
          icon={CheckCircle2}
          iconClassName="bg-[#dcfce7] text-[#16a34a]"
          chips={[
            {
              label: `${summary.statusCounts.selesai ?? 0} total selesai`,
              className: 'bg-[#dcfce7] text-[#15803d]',
            },
            {
              label: `${summary.statusCounts.dibatalkan ?? 0} dibatalkan`,
              className: 'bg-[#eefbf2] text-[#15803d]',
            },
          ]}
          to="/staff/pesanan?status=selesai"
        />
        <KpiCard
          eyebrow="Pantauan Bar"
          title="Stok Menipis / Kritis"
          value={lowStockCount}
          unit="item perlu restock"
          icon={Package}
          iconClassName="bg-[#fee2e2] text-[#ef4444]"
          chips={[
            { label: 'Perlu Penyesuaian', className: 'bg-[#fee2e2] text-[#b91c1c]' },
            { label: 'Di bawah batas min.', className: 'bg-[#fef0f0] text-[#b91c1c]' },
          ]}
          to="/staff/produk"
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft/60 text-primary">
                <ClipboardList className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[20px] font-extrabold leading-tight tracking-tight text-ink">
                    Pesanan Perlu Ditindak
                  </h2>
                  <span className="rounded-md bg-[#fde9b8] px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
                    {recentOrders.length} Perlu Aksi
                  </span>
                </div>
                <p className="mt-1 max-w-[430px] text-[12px] leading-relaxed text-slate-500">
                  Daftar pesanan aktif yang membutuhkan perubahan status cepat oleh kasir.
                </p>
              </div>
              <Link
                to="/staff/pesanan"
                className="inline-flex shrink-0 items-center gap-1 text-[12px] font-bold text-primary transition hover:text-primary-hover hover:underline"
              >
                Buka Semua Pesanan ({summary.todayOrders})
                <ArrowRight className="size-4" />
              </Link>
            </div>

            <div className="mt-5 space-y-4">
              {recentOrders.length === 0 && (
                <div className="rounded-xl border border-dashed border-line bg-[#FAF7F1] p-6 text-center">
                  <CheckCircle2 className="mx-auto size-7 text-emerald-500" />
                  <p className="mt-2 text-sm font-bold text-ink">
                    Tidak ada pesanan yang perlu ditindak
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Semua pesanan hari ini sudah diproses. Pesanan baru akan muncul di sini.
                  </p>
                </div>
              )}

              {recentOrders.map((order) => {
                const minutes = minutesSince(order.createdAt)
                const busy = busyOrderId === order.id

                return (
                  <article
                    key={order.id}
                    className="rounded-xl border border-[#e9e7f5] bg-[#f7f6fd] p-4"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <p className="text-[12.5px] font-extrabold tracking-tight text-ink">
                        {order.code}
                      </p>
                      {order.isNew && (
                        <span className="rounded bg-[#DCE8DC] px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-primary">
                          Baru
                        </span>
                      )}
                      <span aria-hidden className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-500">
                        <Clock3 className="size-3" />
                        {formatTimeWib(order.createdAt)} WIB ({minutes} mnt lalu)
                      </span>
                      <span className="ml-auto">
                        <OrderStatusBadge status={order.status} />
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[170px_minmax(0,1fr)_auto] md:items-center">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-[10.5px] font-bold text-slate-600">
                          {getInitials(order.customerName)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-ink">
                            {order.customerName}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            {fulfillmentLabel(order)}
                          </p>
                        </div>
                      </div>

                      <div className="min-w-0 rounded-lg border border-white bg-white/70 p-2.5">
                        <div className="flex items-center gap-2">
                          <Package className="size-4 shrink-0 text-slate-400" />
                          <p className="truncate text-[11.5px] font-semibold text-ink">
                            {order.itemCount} item ({itemSummary(order)})
                          </p>
                        </div>
                        <p className="mt-1 truncate pl-6 text-[10.5px] text-slate-500">
                          Catatan: {order.note || 'Tidak ada catatan'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 md:justify-end">
                        <Link
                          to={`/staff/pesanan/${order.id}`}
                          className="flex h-9 items-center rounded-lg border border-line bg-white px-3.5 text-[11.5px] font-bold text-ink transition hover:border-primary/30 hover:text-primary"
                        >
                          Detail
                        </Link>
                        {order.status === 'pending' ? (
                          <Link
                            to={`/staff/pesanan/${order.id}/proses`}
                            className="flex h-9 items-center gap-1.5 rounded-lg bg-[#0B3B34] px-3.5 text-[11.5px] font-bold text-white transition hover:bg-[#115E59]"
                          >
                            <Play className="size-3.5" />
                            Proses Pesanan
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled={readOnly || busy}
                            onClick={() => void completeOrder(order)}
                            className="flex h-9 items-center gap-1.5 rounded-lg bg-[#0B3B34] px-3.5 text-[11.5px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                          >
                            <Check className="size-4" />
                            {busy ? 'Menyimpan...' : 'Selesaikan Pesanan'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-1.5 text-[10.5px] text-slate-500">
                      <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                      Metode: {order.paymentMethod} ({order.paymentStatus}) • Total{' '}
                      {formatRupiah(order.total)}
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="mt-4 flex gap-2.5 rounded-xl bg-[#FBF3E4] p-3.5 text-[11px] leading-relaxed text-slate-600">
              <Info className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <p>
                <span className="font-bold text-ink">Tips Staf:</span> Gunakan tombol pintas di
                atas untuk memproses pesanan tanpa membuka rincian penuh.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft/60 text-primary">
                <ClipboardList className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-extrabold tracking-tight text-ink">
                  Ringkasan Status Pesanan
                </h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                  Akumulasi seluruh pesanan toko yang tercatat di sistem.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(['pending', 'diproses', 'selesai', 'dibatalkan'] as const).map((status) => (
                <div key={status} className="rounded-xl bg-[#f8fafc] p-3 text-center">
                  <p className="text-[20px] font-extrabold leading-none text-ink">
                    {summary.statusCounts[status] ?? 0}
                  </p>
                  <p className="mt-1.5 text-[10px] font-semibold capitalize text-slate-500">
                    {status}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <p className="text-[10.5px] text-slate-500">
                Diperbarui {formatDateTimeWib(summary.generatedAt)} WIB
              </p>
              <Link
                to="/staff/pesanan"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
              >
                Buka halaman pesanan
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#fee2e2] text-[#ef4444]">
                <AlertTriangle className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[17px] font-extrabold leading-tight tracking-tight text-ink">
                    Peringatan Stok Menipis
                  </h2>
                  <span className="rounded-full bg-[#fee2e2] px-2 py-0.5 text-[9.5px] font-bold text-[#b91c1c]">
                    {lowStockItems.length} Produk
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Item berikut mendekati atau di bawah batas minimum persediaan.
                </p>
              </div>
              <Link
                to="/staff/produk"
                className="shrink-0 text-[11px] font-bold text-primary transition hover:text-primary-hover hover:underline"
              >
                Katalog
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {lowStockItems.length === 0 && (
                <div className="rounded-xl border border-dashed border-line bg-[#FAF7F1] p-5 text-center">
                  <CheckCircle2 className="mx-auto size-6 text-emerald-500" />
                  <p className="mt-2 text-[12px] font-bold text-ink">Semua stok aman</p>
                  <p className="mt-1 text-[10.5px] text-slate-500">
                    Tidak ada produk di bawah batas minimum.
                  </p>
                </div>
              )}

              {lowStockItems.map((item) => {
                const isCoffee =
                  /minum|kopi|teh|coffee|tea/i.test(item.category) ||
                  /kopi|teh|coffee|tea|latte/i.test(item.name)
                const ratio = Math.max(
                  Math.min((item.remaining / Math.max(item.minimum, 1)) * 100, 100),
                  8,
                )

                return (
                  <div key={item.id} className="rounded-xl border border-[#e9e7f5] bg-[#f7f6fd] p-3">
                    <div className="flex gap-3">
                      <span
                        className={`flex size-14 shrink-0 items-center justify-center rounded-lg ${
                          isCoffee
                            ? 'bg-[#f5e7d7] text-[#9a6a3f]'
                            : 'bg-[#f3ead8] text-[#a8793d]'
                        }`}
                      >
                        {isCoffee ? (
                          <Coffee className="size-6" />
                        ) : (
                          <Croissant className="size-6" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <p className="min-w-0 flex-1 text-[12px] font-bold leading-snug text-ink">
                            {item.name}
                          </p>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-bold ${
                              item.level === 'kritis'
                                ? 'bg-[#fee2e2] text-[#b91c1c]'
                                : 'bg-[#fef3c7] text-[#b45309]'
                            }`}
                          >
                            {item.level === 'kritis' ? 'Stok Kritis' : 'Hampir Habis'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[9.5px] leading-snug text-slate-500">
                          Kategori: {item.category}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[10px] text-slate-500">
                            Sisa Stok:{' '}
                            <span className="font-bold text-ink">
                              {item.remaining} {item.unit}
                            </span>{' '}
                            <span className="text-slate-400">
                              (Min: {item.minimum} {item.unit})
                            </span>
                          </p>
                          <Link
                            to="/staff/produk"
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-white px-2 text-[9.5px] font-bold text-ink transition hover:border-primary/30 hover:text-primary"
                          >
                            <SlidersHorizontal className="size-3" />
                            Sesuaikan Stok
                          </Link>
                        </div>

                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                          <div
                            className={`h-full rounded-full ${
                              item.level === 'kritis' ? 'bg-[#ef4444]' : 'bg-[#f59e0b]'
                            }`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="mt-3 flex gap-2 text-[9.5px] leading-relaxed text-slate-500">
              <Info className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              Setiap penyesuaian stok oleh staf tercatat pada riwayat audit toko.
            </p>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft/60 text-primary">
                <CalendarDays className="size-4" />
              </span>
              <h2 className="min-w-0 flex-1 text-[17px] font-extrabold leading-tight tracking-tight text-ink">
                Panduan Operasional
              </h2>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-bold ${
                  session.storeStatus === 'aktif'
                    ? 'bg-[#dcfce7] text-emerald-700'
                    : 'bg-[#fee2e2] text-red-700'
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${
                    session.storeStatus === 'aktif' ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                {session.storeStatus === 'aktif' ? 'Aktif (Buka)' : 'Mode Baca-saja'}
              </span>
            </div>

            <div className="mt-4 flex gap-2.5 rounded-xl border border-[#e9e7f5] bg-[#f7f6fd] p-3.5">
              <Info className="mt-0.5 size-4 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <p className="text-[12px] font-bold leading-snug text-ink">
                  Penanggung Jawab Counter: {session.name}
                </p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  {session.staffRole} • {session.storeName}
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {[
                'Proses pesanan pending menjadi diproses, lalu selesaikan setelah pesanan diserahkan.',
                'Pembatalan pesanan wajib menyertakan alasan 10 sampai 300 karakter.',
                'Penyesuaian stok memerlukan alasan 5 sampai 200 karakter dan tercatat permanen.',
              ].map((text) => (
                <li key={text} className="flex gap-2.5">
                  <SquareCheck className="mt-0.5 size-4 shrink-0 text-slate-400" />
                  <p className="text-[10.5px] leading-relaxed text-slate-600">{text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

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
          ) : (
            <AlertTriangle className="size-4 shrink-0 text-red-500" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  )
}
