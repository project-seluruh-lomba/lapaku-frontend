import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  History,
  Info,
  MapPin,
  Package,
  Phone,
  Play,
  Printer,
  RefreshCw,
  ReceiptText,
  Store,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import StaffCancelOrderModal from '../../components/staff/StaffCancelOrderModal'
import { staffApi } from '../../lib/api/services'
import type { OrderStatus, StaffOrderDetail, StaffOrderHistory } from '../../lib/api/types'
import { getStaffCode, getStaffSession } from '../../lib/staff-auth'
import { downloadOrderReceipt } from '../../lib/staff-receipt'

type ToastState = {
  message: string
  tone: 'success' | 'info' | 'danger'
}

const numberFormatter = new Intl.NumberFormat('id-ID')

function formatRupiah(value: number) {
  return `Rp ${numberFormatter.format(value)}`
}

function formatDateWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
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

function minutesSince(value: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
}

/** Samarkan No HP pelanggan: sisakan 4 digit terakhir (konsisten dengan daftar pesanan). */
function maskPhone(phone: string) {
  if (!phone || phone === '-') return '-'
  const digits = [...phone.matchAll(/\d/g)]
  if (digits.length <= 4) return phone
  const cutIndex = digits[digits.length - 4].index ?? phone.length
  return `${phone.slice(0, cutIndex)}xxxx`
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function serviceLabel(order: StaffOrderDetail) {
  const normalized = order.fulfillment.toLowerCase()
  if (normalized.includes('dine')) return 'Dine-in'
  if (normalized.includes('kirim')) return 'Dikirim'
  return 'Pick-up'
}

const statusMeta: Record<
  OrderStatus,
  {
    label: string
    badgeClassName: string
    icon: LucideIcon
    urgencyLabel: string
    urgencyClassName: string
  }
> = {
  pending: {
    label: 'Pending (Menunggu Konfirmasi)',
    badgeClassName: 'border-amber-200 bg-[#fef3c7] text-[#b45309]',
    icon: Clock3,
    urgencyLabel: 'Perlu Diproses Segera',
    urgencyClassName: 'border-red-200 bg-[#fee2e2] text-[#b91c1c]',
  },
  diproses: {
    label: 'Sedang Diproses',
    badgeClassName: 'border-blue-200 bg-[#dbeafe] text-[#1d4ed8]',
    icon: Play,
    urgencyLabel: 'Perlu Diselesaikan',
    urgencyClassName: 'border-blue-200 bg-[#eff6ff] text-[#1d4ed8]',
  },
  selesai: {
    label: 'Selesai',
    badgeClassName: 'border-emerald-200 bg-[#dcfce7] text-[#15803d]',
    icon: CheckCircle2,
    urgencyLabel: 'Pesanan Selesai',
    urgencyClassName: 'border-emerald-200 bg-[#ecfdf5] text-emerald-700',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClassName: 'border-red-200 bg-[#fee2e2] text-[#b91c1c]',
    icon: XCircle,
    urgencyLabel: 'Stok Dikembalikan',
    urgencyClassName: 'border-red-200 bg-[#fef2f2] text-[#b91c1c]',
  },
}

const historyStateMeta: Record<
  OrderStatus,
  { dotClassName: string; icon: LucideIcon; title: string }
> = {
  pending: { dotClassName: 'bg-amber-500', icon: Clock3, title: 'Pesanan Menunggu' },
  diproses: { dotClassName: 'bg-blue-500', icon: Play, title: 'Pesanan Diproses' },
  selesai: { dotClassName: 'bg-emerald-600', icon: CheckCircle2, title: 'Pesanan Selesai' },
  dibatalkan: { dotClassName: 'bg-red-500', icon: XCircle, title: 'Pesanan Dibatalkan' },
}

function HistoryEntry({ entry }: { entry: StaffOrderHistory }) {
  const meta = historyStateMeta[entry.toStatus]
  const Icon = meta.icon

  return (
    <li className="relative flex gap-3 pl-1">
      <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-white ring-4 ring-white">
        <span className={`flex size-8 items-center justify-center rounded-full ${meta.dotClassName}`}>
          <Icon className="size-4" />
        </span>
      </span>
      <div className="min-w-0 flex-1 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[12.5px] font-bold text-ink">{meta.title}</p>
          <span className="text-[10px] text-slate-400">
            {formatDateWib(entry.createdAt)} - {formatTimeWib(entry.createdAt)} WIB
          </span>
        </div>
        <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
          {entry.changedBy?.name ? `Oleh ${entry.changedBy.name}. ` : ''}
          {entry.note || 'Status pesanan diperbarui oleh sistem.'}
        </p>
      </div>
    </li>
  )
}

export default function StaffOrderDetailPage() {
  const session = getStaffSession()
  const { id } = useParams()
  const [order, setOrder] = useState<StaffOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  const loadOrder = useCallback(async () => {
    if (!id) return
    try {
      const result = await staffApi.order(id)
      setOrder(result)
      setError(null)
    } catch (err: any) {
      setError(
        err?.statusCode === 404
          ? 'Pesanan tidak ditemukan'
          : err?.userMessage || 'Gagal memuat detail pesanan.',
      )
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadOrder()
  }, [loadOrder])

  useEffect(() => {
    const handleRefresh = () => void loadOrder()
    window.addEventListener('ratis:staff-refresh', handleRefresh)
    return () => window.removeEventListener('ratis:staff-refresh', handleRefresh)
  }, [loadOrder])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  if (!session) {
    return null
  }

  const readOnly = session.storeStatus !== 'aktif'

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  async function completeOrder() {
    if (!order || readOnly || busy) return
    setBusy(true)
    try {
      const updated = await staffApi.updateOrderStatus(order.id, { status: 'selesai' })
      setOrder(updated)
      showToast(`Pesanan ${order.code} selesai diproses. Pemasukan otomatis dibuat.`)
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
    } catch (err: any) {
      if (err?.statusCode === 409) {
        showToast('Status pesanan sudah berubah. Memuat ulang detail pesanan.', 'info')
        await loadOrder()
      } else {
        showToast(err?.userMessage || 'Gagal menyelesaikan pesanan.', 'danger')
      }
    } finally {
      setBusy(false)
    }
  }

  async function markOrderPaid() {
    if (!order || readOnly || busy) return
    setBusy(true)
    try {
      const updated = await staffApi.markOrderPaid(order.id)
      setOrder(updated)
      showToast(`Pembayaran pesanan ${order.code} ditandai lunas.`)
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
    } catch (err: any) {
      if (err?.statusCode === 409) {
        showToast('Pembayaran pesanan ini sudah tercatat. Memuat ulang detail pesanan.', 'info')
        await loadOrder()
      } else {
        showToast(err?.userMessage || 'Gagal menandai pembayaran lunas.', 'danger')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmCancel(reason: string) {
    if (!order || readOnly) return
    try {
      const updated = await staffApi.updateOrderStatus(order.id, {
        status: 'dibatalkan',
        reason,
      })
      setOrder(updated)
      setCancelOpen(false)
      showToast(`Pesanan ${order.code} dibatalkan. Stok sudah dikembalikan.`, 'danger')
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
    } catch (err: any) {
      setCancelOpen(false)
      if (err?.statusCode === 409) {
        showToast('Status pesanan sudah berubah. Memuat ulang detail pesanan.', 'info')
        await loadOrder()
      } else {
        showToast(err?.userMessage || 'Gagal membatalkan pesanan.', 'danger')
      }
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-5 py-8 sm:px-8">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 h-10 w-80 max-w-full animate-pulse rounded bg-slate-200" />
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white" />
          <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white" />
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-[720px] px-5 py-10 sm:px-8">
        <div className="rounded-2xl border border-line bg-white p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <AlertTriangle className="mx-auto size-8 text-amber-500" />
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-ink">{error}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            Data pesanan yang Anda buka tidak tersedia atau sudah tidak aktif.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              to="/staff/pesanan"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-[12.5px] font-semibold text-slate-700 hover:border-primary/30 hover:text-primary"
            >
              <ArrowLeft className="size-4" />
              Kembali
            </Link>
            <button
              type="button"
              onClick={() => void loadOrder()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12.5px] font-semibold text-white hover:bg-[#115E59]"
            >
              <RefreshCw className="size-4" />
              Coba Lagi
            </button>
          </div>
        </div>
      </div>
    )
  }

  const badge = statusMeta[order.status]
  const StatusIcon = badge.icon
  const isActionable = order.status === 'pending' || order.status === 'diproses'
  const subtotal = order.items.reduce((sum, item) => sum + item.subtotal, 0)
  const totalPortions = order.items.reduce((sum, item) => sum + item.qty, 0)

  return (
    <div className="mx-auto w-full max-w-[1320px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
      <nav className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500">
        <span>Operasional Toko</span>
        <span className="text-slate-300">/</span>
        <Link to="/staff/pesanan" className="transition hover:text-primary">
          Pesanan
        </Link>
        <span className="text-slate-300">/</span>
        <span className="font-semibold text-ink">{order.code}</span>
      </nav>

      <header className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex shrink-0 items-center gap-2.5 sm:pt-1">
          <Link
            to="/staff/pesanan"
            aria-label="Kembali ke daftar pesanan"
            className="flex size-11 items-center justify-center rounded-xl border border-line bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-primary/30 hover:text-primary"
          >
            <ArrowLeft className="size-5" />
          </Link>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink sm:text-[32px]">
              Detail Pesanan {order.code}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${badge.badgeClassName}`}
            >
              <StatusIcon className="size-3.5" />
              {badge.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${badge.urgencyClassName}`}
            >
              {badge.urgencyLabel}
            </span>
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-slate-500">
            Dibuat {formatDateWib(order.createdAt)} pukul {formatTimeWib(order.createdAt)} WIB
            {isActionable && ` - ${minutesSince(order.createdAt)} menit lalu`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrder()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[12px] font-semibold text-slate-700 transition hover:border-primary/30 hover:text-primary"
          >
            <RefreshCw className="size-4" />
            Muat Ulang
          </button>
          {order.status === 'pending' && (
            <Link
              to={`/staff/pesanan/${order.id}/proses`}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[12px] font-semibold text-white transition hover:bg-[#115E59]"
            >
              <Play className="size-4" />
              Proses Pesanan
            </Link>
          )}
          {order.status === 'diproses' && (
            <button
              type="button"
              disabled={readOnly || busy}
              onClick={() => void completeOrder()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[12px] font-semibold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              <Check className="size-4" />
              {busy ? 'Menyimpan...' : 'Selesaikan'}
            </button>
          )}
          {isActionable && (
            <button
              type="button"
              disabled={readOnly}
              onClick={() => setCancelOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 text-[12px] font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <XCircle className="size-4" />
              Batalkan
            </button>
          )}
        </div>
      </header>

      {readOnly && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11.5px] text-amber-900">
          <AlertTriangle className="size-4 shrink-0" />
          Toko sedang tidak aktif. Aksi perubahan pesanan dinonaktifkan.
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_356px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#DCE8DC] text-primary">
                <UserRound className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[20px] font-extrabold leading-tight tracking-tight text-ink">
                  Informasi Pelanggan
                </h2>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  {serviceLabel(order)} - {order.fulfillment}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#eef4ff] px-3 py-1.5 text-[10.5px] font-bold text-[#2563eb]">
                <Store className="size-3.5" />
                {order.paymentStatus}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-line/70 bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  Nama Pelanggan
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-bold text-slate-600 ring-1 ring-line">
                    {initials(order.customerName)}
                  </span>
                  <p className="min-w-0 truncate text-[14px] font-bold leading-snug text-ink">
                    {order.customerName}
                  </p>
                </div>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                  <Phone className="size-3" />
                  {maskPhone(order.customerPhone)}
                </p>
              </div>
              <div className="rounded-xl border border-line/70 bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  Waktu Pemesanan
                </p>
                <p className="mt-1.5 text-[14px] font-bold leading-snug text-ink">
                  {formatTimeWib(order.createdAt)} WIB
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[#c2842b]">
                  <Clock3 className="size-3" />
                  {formatDateWib(order.createdAt)}
                </p>
              </div>
              <div className="rounded-xl border border-line/70 bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  Alamat / Pengambilan
                </p>
                <p className="mt-1.5 line-clamp-2 text-[12.5px] font-bold leading-snug text-ink">
                  {order.address || 'Ambil langsung di toko'}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <MapPin className="size-3" />
                  {order.fulfillment}
                </p>
              </div>
            </div>

            {order.note && (
              <div className="mt-4 flex gap-3 rounded-xl border border-[#fde9b8] bg-[#fffbeb] p-4">
                <Info className="mt-0.5 size-4 shrink-0 text-[#d9a441]" />
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#b45309]">
                    Catatan Pelanggan
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-700">{order.note}</p>
                </div>
              </div>
            )}

            {order.cancelReason && (
              <div className="mt-4 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
                <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-red-700">
                    Alasan Pembatalan
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-red-800">
                    {order.cancelReason}
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#DCE8DC] text-primary">
                <Package className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[20px] font-extrabold leading-tight tracking-tight text-ink">
                  Item Pesanan
                </h2>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  Total {order.items.length} menu ({totalPortions} porsi)
                </p>
              </div>
              <span className="rounded-lg bg-[#eef4ff] px-3 py-1.5 text-[10.5px] font-bold text-[#2563eb]">
                {order.itemCount} item
              </span>
            </div>

            <div className="mt-5 divide-y divide-line">
              {order.items.map((item) => (
                <div key={item.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#f5e7d7] text-[#9a6a3f]">
                    <Package className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold leading-snug text-ink">{item.name}</p>
                        <p className="mt-0.5 text-[10.5px] text-slate-500">
                          {item.qty} x {formatRupiah(item.unitPrice)}
                        </p>
                        {item.note && (
                          <p className="mt-1 text-[10.5px] italic text-slate-500">{item.note}</p>
                        )}
                      </div>
                      <p className="shrink-0 text-[13px] font-extrabold text-ink">
                        {formatRupiah(item.subtotal)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft/60 text-primary">
                <History className="size-5" />
              </span>
              <div>
                <h2 className="text-[20px] font-extrabold leading-tight tracking-tight text-ink">
                  Riwayat Status
                </h2>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  Jejak perubahan status pesanan oleh sistem dan staf.
                </p>
              </div>
            </div>

            <ol className="relative mt-5 space-y-0 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-line">
              {order.statusHistory.length === 0 && (
                <li className="relative flex gap-3 pl-1">
                  <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white ring-4 ring-white">
                    <Clock3 className="size-4" />
                  </span>
                  <div className="pb-4">
                    <p className="text-[12.5px] font-bold text-ink">Pesanan Dibuat</p>
                    <p className="mt-0.5 text-[10.5px] text-slate-500">
                      {formatDateWib(order.createdAt)} - {formatTimeWib(order.createdAt)} WIB
                    </p>
                  </div>
                </li>
              )}
              {order.statusHistory.map((entry) => (
                <HistoryEntry key={entry.id} entry={entry} />
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft/60 text-primary">
                <ReceiptText className="size-4" />
              </span>
              <h2 className="min-w-0 flex-1 text-[16px] font-extrabold leading-snug tracking-tight text-ink">
                Ringkasan Pembayaran
              </h2>
              <span className="max-w-[120px] shrink-0 break-all rounded-lg bg-[#eef4ff] px-2 py-1.5 text-[10px] font-bold leading-snug text-[#2563eb]">
                {order.code}
              </span>
            </div>

            <dl className="mt-4 space-y-3 text-[11.5px]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="font-bold text-ink">{formatRupiah(subtotal)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-slate-500">Metode Pembayaran</dt>
                <dd className="flex items-center gap-1 text-right font-bold text-ink">
                  <CreditCard className="size-3" />
                  {order.paymentMethod || '-'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-slate-500">Status Pembayaran</dt>
                <dd className="text-right font-bold capitalize text-emerald-600">
                  {order.paymentStatus}
                </dd>
              </div>
            </dl>

            <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line pt-3">
              <p className="text-[12.5px] font-bold text-ink">Total Tagihan</p>
              <p className="text-[24px] font-extrabold leading-none tracking-tight text-primary">
                {formatRupiah(order.total)}
              </p>
            </div>

            <div className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#ecfdf5] px-3 text-[10px] font-bold uppercase text-emerald-700">
              <CheckCircle2 className="size-3.5" />
              {order.paymentStatus} - {order.paymentMethod}
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft/60 text-primary">
                <Printer className="size-4" />
              </span>
              <h2 className="min-w-0 flex-1 text-[16px] font-extrabold leading-snug tracking-tight text-ink">
                Aksi Pesanan
              </h2>
            </div>

            <button
              type="button"
              onClick={() => void downloadOrderReceipt(order, session.storeName, session.name)}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white text-[12px] font-bold text-ink transition hover:border-primary/30 hover:text-primary"
            >
              <Printer className="size-4" />
              Cetak Tiket Pesanan / Dapur
            </button>

            {isActionable && ['belum', 'menunggu', 'gagal'].includes(order.paymentStatus) && (
              <button
                type="button"
                disabled={readOnly || busy}
                onClick={() => void markOrderPaid()}
                className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 text-[12px] font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="size-4" />
                {busy ? 'Menyimpan...' : 'Tandai Sudah Dibayar'}
              </button>
            )}

            {order.status === 'pending' && (
              <Link
                to={`/staff/pesanan/${order.id}/proses`}
                className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B3B34] text-[12px] font-bold text-white transition hover:bg-[#115E59]"
              >
                <Play className="size-4" />
                Proses Pesanan
              </Link>
            )}

            {order.status === 'diproses' && (
              <button
                type="button"
                disabled={readOnly || busy}
                onClick={() => void completeOrder()}
                className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B3B34] text-[12px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
              >
                <Check className="size-4" />
                {busy ? 'Menyimpan...' : 'Selesaikan Pesanan'}
              </button>
            )}

            {isActionable && (
              <button
                type="button"
                disabled={readOnly}
                onClick={() => setCancelOpen(true)}
                className="mt-2.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#fecaca] bg-white text-[11.5px] font-semibold text-[#dc2626] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <XCircle className="size-3.5" />
                Batalkan Pesanan Ini
              </button>
            )}

            {!isActionable && (
              <div
                className={`mt-4 flex gap-2 rounded-lg border p-3 text-[10.5px] leading-relaxed ${
                  order.status === 'selesai'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {order.status === 'selesai' ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0" />
                )}
                {order.status === 'selesai'
                  ? 'Pesanan sudah selesai dan tidak dapat diubah lagi.'
                  : 'Pesanan sudah dibatalkan dan stok telah dikembalikan.'}
              </div>
            )}

            <p className="mt-2 text-center text-[9.5px] leading-relaxed text-slate-400">
              Perubahan status dicatat pada riwayat audit pesanan.
            </p>
          </section>
        </aside>
      </div>

      {cancelOpen && (
        <StaffCancelOrderModal
          order={{
            code: order.code,
            customer: order.customerName,
            serviceType: serviceLabel(order),
            spot: order.address || session.storeName,
            paymentMethod: order.paymentMethod,
            paymentStatus: order.paymentStatus,
            total: order.total,
            items: order.items.map((item) => ({ qty: item.qty, name: item.name })),
          }}
          staffName={session.name}
          staffCode={getStaffCode(session)}
          staffRole={session.staffRole}
          onClose={() => setCancelOpen(false)}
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
