import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Coffee,
  Copy,
  Flame,
  History,
  Info,
  Lock,
  MapPin,
  MessageCircle,
  Play,
  Printer,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  UtensilsCrossed,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import StaffCancelOrderModal from '../../components/staff/StaffCancelOrderModal'
import StaffConfirmProcessOrderModal from '../../components/staff/StaffConfirmProcessOrderModal'
import { staffApi } from '../../lib/api/services'
import type {
  OrderStatus,
  StaffOrderDetail,
  StaffOrderHistory,
} from '../../lib/api/types'
import { getStaffCode, getStaffSession } from '../../lib/staff-auth'
import { downloadOrderReceipt } from '../../lib/staff-receipt'

type ToastState = {
  message: string
  tone: 'success' | 'info' | 'danger'
}

type TimelineState = 'done' | 'active' | 'pending' | 'cancelled'

type TimelineStep = {
  key: 'created' | 'queued' | 'processing' | 'completed' | 'cancelled'
  title: string
  description: string
  time: string | null
  state: TimelineState
  badge?: string
}

const numberFormatter = new Intl.NumberFormat('id-ID')

function formatRupiah(value: number) {
  return `Rp${numberFormatter.format(value)}`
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

function formatDateLongWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function formatDateShortWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function minutesSince(value: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
}

function relativeTimeLabel(value: string) {
  const minutes = minutesSince(value)
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  return `${days} hari lalu`
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 8) return phone || '-'
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-XXXX`
}

function whatsappHref(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return null
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`
  return `https://wa.me/${normalized}`
}

function fulfillmentLabel(value: string) {
  const normalized = value.toLowerCase()
  if (normalized.includes('dine')) return 'Dine-in'
  if (normalized.includes('kurir-instan')) return 'Kurir Instan'
  if (normalized.includes('kurir-toko')) return 'Kurir Toko'
  if (normalized.includes('kirim')) return 'Dikirim'
  if (normalized.includes('ambil') || normalized.includes('pick')) return 'Ambil di Toko'
  return value || 'Ambil di Toko'
}

function isPaidStatus(value: string) {
  return ['dibayar', 'lunas', 'paid', 'settled', 'sukses', 'berhasil'].includes(value.toLowerCase())
}

function paymentLabel(order: StaffOrderDetail) {
  const method = order.paymentMethod?.trim()
  if (isPaidStatus(order.paymentStatus)) {
    return method ? `Lunas via ${method}` : 'Lunas'
  }
  const status = order.paymentStatus?.trim()
  if (!status || status.toLowerCase() === 'belum') {
    return method ? `Belum dibayar via ${method}` : 'Belum dibayar'
  }
  return method ? `${status} via ${method}` : status
}

const statusMeta: Record<
  OrderStatus,
  {
    label: string
    badgeClassName: string
    urgencyLabel: string
    urgencyClassName: string
    icon: LucideIcon
    urgencyIcon: LucideIcon
  }
> = {
  pending: {
    label: 'Pending (Menunggu Konfirmasi)',
    badgeClassName: 'border-amber-200 bg-[#fef3c7] text-[#b45309]',
    urgencyLabel: 'Perlu Diproses Segera',
    urgencyClassName: 'border-red-200 bg-[#fee2e2] text-[#b91c1c]',
    icon: Clock3,
    urgencyIcon: Flame,
  },
  diproses: {
    label: 'Sedang Diproses',
    badgeClassName: 'border-blue-200 bg-[#dbeafe] text-[#1d4ed8]',
    urgencyLabel: 'Perlu Diselesaikan',
    urgencyClassName: 'border-blue-200 bg-[#eff6ff] text-[#1d4ed8]',
    icon: Play,
    urgencyIcon: RefreshCw,
  },
  selesai: {
    label: 'Selesai',
    badgeClassName: 'border-emerald-200 bg-[#dcfce7] text-[#15803d]',
    urgencyLabel: 'Pesanan Selesai',
    urgencyClassName: 'border-emerald-200 bg-[#ecfdf5] text-emerald-700',
    icon: CheckCircle2,
    urgencyIcon: CheckCircle2,
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClassName: 'border-red-200 bg-[#fee2e2] text-[#b91c1c]',
    urgencyLabel: 'Stok Dikembalikan',
    urgencyClassName: 'border-red-200 bg-[#fef2f2] text-[#b91c1c]',
    icon: XCircle,
    urgencyIcon: XCircle,
  },
}

const timelineIcons: Record<TimelineStep['key'], LucideIcon> = {
  created: ReceiptText,
  queued: RefreshCw,
  processing: Coffee,
  completed: CheckCircle2,
  cancelled: XCircle,
}

const timelineStateMeta: Record<
  TimelineState,
  { circleClassName: string; titleClassName: string; descriptionClassName: string; badgeClassName: string }
> = {
  done: {
    circleClassName: 'bg-[#16a34a] text-white',
    titleClassName: 'text-ink',
    descriptionClassName: 'text-slate-500',
    badgeClassName: 'bg-[#dcfce7] text-[#15803d]',
  },
  active: {
    circleClassName: 'bg-[#0f766e] text-white',
    titleClassName: 'text-ink',
    descriptionClassName: 'text-slate-500',
    badgeClassName: 'bg-[#dcfce7] text-[#15803d]',
  },
  pending: {
    circleClassName: 'border border-line bg-white text-slate-400',
    titleClassName: 'text-slate-400',
    descriptionClassName: 'text-slate-400',
    badgeClassName: 'bg-slate-100 text-slate-500',
  },
  cancelled: {
    circleClassName: 'bg-red-500 text-white',
    titleClassName: 'text-red-700',
    descriptionClassName: 'text-red-600',
    badgeClassName: 'bg-red-100 text-red-700',
  },
}

function historyDescription(entry: StaffOrderHistory | undefined, fallback: string) {
  if (!entry) return fallback
  const actor = entry.changedBy?.name ? `Oleh ${entry.changedBy.name}. ` : ''
  return `${actor}${entry.note || fallback}`
}

function buildTimeline(order: StaffOrderDetail, staffName: string): TimelineStep[] {
  const pendingEntry = order.statusHistory.find((entry) => entry.toStatus === 'pending')
  const processingEntry = order.statusHistory.find((entry) => entry.toStatus === 'diproses')
  const completedEntry = order.statusHistory.find((entry) => entry.toStatus === 'selesai')
  const cancelledEntry = order.statusHistory.find((entry) => entry.toStatus === 'dibatalkan')
  const fulfillment = fulfillmentLabel(order.fulfillment)
  const isDelivery = fulfillment.includes('Kurir') || fulfillment === 'Dikirim'
  const handover = isDelivery
    ? 'Pesanan siap dikirim dan diserahkan kepada kurir.'
    : 'Pesanan siap diambil dan diserahkan kepada pelanggan.'

  const created: TimelineStep = {
    key: 'created',
    title: 'Pesanan Berhasil Dibuat',
    description: historyDescription(
      pendingEntry,
      'Pelanggan membuat pesanan melalui sistem. Sistem memotong stok sementara.',
    ),
    time: pendingEntry?.createdAt ?? order.createdAt,
    state: 'done',
  }

  const queued: TimelineStep = {
    key: 'queued',
    title: 'Masuk Antrean Kasir',
    description: `Notifikasi diterima oleh staf kasir on-duty (${staffName}). Menunggu verifikasi persiapan.`,
    time: pendingEntry?.createdAt ?? order.createdAt,
    state: order.status === 'pending' ? 'active' : 'done',
    badge: order.status === 'pending' ? 'Aktif Saat Ini' : undefined,
  }

  const processing: TimelineStep = {
    key: 'processing',
    title: 'Proses Racikan & Dapur',
    description: historyDescription(
      processingEntry,
      'Barista mulai meracik pesanan dan menyiapkan produk sesuai instruksi pelanggan.',
    ),
    time: processingEntry?.createdAt ?? null,
    state:
      order.status === 'diproses'
        ? 'active'
        : order.status === 'selesai'
          ? 'done'
          : 'pending',
    badge:
      order.status === 'diproses'
        ? 'Aktif Saat Ini'
        : order.status === 'pending'
          ? 'Menunggu Tindakan'
          : undefined,
  }

  const completed: TimelineStep = {
    key: 'completed',
    title: 'Pesanan Selesai & Diserahkan',
    description: historyDescription(completedEntry, handover),
    time: completedEntry?.createdAt ?? order.completedAt,
    state: order.status === 'selesai' ? 'done' : 'pending',
  }

  if (order.status === 'dibatalkan') {
    const actor = cancelledEntry?.changedBy?.name
      ? `Oleh ${cancelledEntry.changedBy.name}. `
      : ''
    const reason =
      order.cancelReason ||
      cancelledEntry?.note ||
      'Pesanan dibatalkan dan stok dikembalikan.'
    const cancelled: TimelineStep = {
      key: 'cancelled',
      title: 'Pesanan Dibatalkan',
      description: `${actor}${reason}`,
      time: cancelledEntry?.createdAt ?? order.cancelledAt,
      state: 'cancelled',
    }
    return processingEntry
      ? [created, queued, { ...processing, state: 'done', badge: undefined }, cancelled]
      : [created, queued, cancelled]
  }

  return [created, queued, processing, completed]
}

export default function StaffProcessOrderPage() {
  const session = getStaffSession()
  const { id } = useParams()

  const [order, setOrder] = useState<StaffOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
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
          : err?.userMessage || 'Gagal memuat pesanan.',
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
    return <Navigate to="/staff/login" replace />
  }

  const readOnly = session.storeStatus !== 'aktif'

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  async function processOrder() {
    if (!order || readOnly || busy) return
    setBusy(true)
    try {
      const updated = await staffApi.updateOrderStatus(order.id, { status: 'diproses' })
      setOrder(updated)
      setConfirmOpen(false)
      showToast(`Pesanan ${order.code} berhasil diproses dan dikirim ke stasiun kerja.`)
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
    } catch (err: any) {
      setConfirmOpen(false)
      if (err?.statusCode === 409) {
        showToast('Status pesanan sudah berubah. Memuat ulang data.', 'info')
        await loadOrder()
      } else {
        showToast(err?.userMessage || 'Gagal memproses pesanan.', 'danger')
      }
    } finally {
      setBusy(false)
    }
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
        showToast('Status pesanan sudah berubah. Memuat ulang data.', 'info')
        await loadOrder()
      } else {
        showToast(err?.userMessage || 'Gagal menyelesaikan pesanan.', 'danger')
      }
    } finally {
      setBusy(false)
    }
  }

  function handlePrimaryAction() {
    if (!order || readOnly || busy) return
    if (order.status === 'pending') {
      setConfirmOpen(true)
      return
    }
    if (order.status === 'diproses') {
      void completeOrder()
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
        showToast('Status pesanan sudah berubah. Memuat ulang data.', 'info')
        await loadOrder()
      } else {
        showToast(err?.userMessage || 'Gagal membatalkan pesanan.', 'danger')
      }
    }
  }

  async function copyCode() {
    if (!order) return
    try {
      await navigator.clipboard.writeText(order.code)
      showToast('Kode pesanan disalin.', 'info')
    } catch {
      showToast('Gagal menyalin kode pesanan.', 'danger')
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1320px] px-5 py-8 sm:px-8">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5">
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" />
            <div className="h-80 animate-pulse rounded-2xl border border-line bg-white" />
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" />
          </div>
          <div className="space-y-5">
            <div className="h-72 animate-pulse rounded-2xl border border-line bg-white" />
            <div className="h-40 animate-pulse rounded-2xl border border-line bg-white" />
          </div>
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-[720px] px-5 py-10 sm:px-8">
        <div className="rounded-2xl border border-line bg-white p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <TriangleAlert className="mx-auto size-8 text-amber-500" />
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-ink">
            {error || 'Pesanan tidak ditemukan'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            Data pesanan yang Anda buka tidak tersedia atau sudah tidak aktif.
          </p>
          <Link
            to="/staff/pesanan"
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12.5px] font-semibold text-white transition hover:bg-[#115E59]"
          >
            <ArrowLeft className="size-4" />
            Kembali ke Daftar Pesanan
          </Link>
        </div>
      </div>
    )
  }

  const badge = statusMeta[order.status]
  const StatusIcon = badge.icon
  const UrgencyIcon = badge.urgencyIcon
  const isActionable = order.status === 'pending' || order.status === 'diproses'
  const totalPortions = order.items.reduce((total, item) => total + item.qty, 0)
  const subtotal = order.items.reduce((total, item) => total + item.subtotal, 0)
  const adjustment = order.total - subtotal
  const paid = isPaidStatus(order.paymentStatus)
  const payment = paymentLabel(order)
  const fulfillment = fulfillmentLabel(order.fulfillment)
  const waHref = whatsappHref(order.customerPhone)
  const phoneDisplay =
    order.customerPhone && order.customerPhone !== '-'
      ? maskPhone(order.customerPhone)
      : 'Belum tersedia'
  const timeline = buildTimeline(order, session.name)

  const primaryLabel =
    order.status === 'pending'
      ? 'Proses Pesanan Sekarang'
      : order.status === 'diproses'
        ? 'Selesaikan Pesanan'
        : order.status === 'selesai'
          ? 'Pesanan Selesai'
          : 'Pesanan Dibatalkan'

  return (
    <div className="mx-auto w-full max-w-[1320px] px-5 pb-32 pt-6 sm:px-8 lg:pb-8 lg:pt-7">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Link
          to="/staff/pesanan"
          className="inline-flex w-fit shrink-0 items-center gap-2.5 rounded-xl border border-line bg-white px-3.5 py-2.5 text-[11px] font-semibold leading-tight text-ink shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-primary/30 hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          <span>
            Kembali ke
            <br />
            Daftar Pesanan
          </span>
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <h1 className="text-[26px] font-extrabold leading-none tracking-tight text-ink sm:text-[30px]">
              {order.code}
            </h1>
            <button
              type="button"
              onClick={() => void copyCode()}
              aria-label="Salin kode pesanan"
              title="Salin kode pesanan"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-primary"
            >
              <Copy className="size-4" />
            </button>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10.5px] font-semibold ${badge.badgeClassName}`}
            >
              <StatusIcon className="size-3.5" />
              {badge.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10.5px] font-semibold ${badge.urgencyClassName}`}
            >
              <UrgencyIcon className="size-3.5" />
              {badge.urgencyLabel}
            </span>
          </div>
          <p className="mt-2 text-[11.5px] text-slate-500">
            {formatDateLongWib(order.createdAt)}
            <span className="px-1.5 text-slate-300">•</span>
            {formatTimeWib(order.createdAt)} WIB ({relativeTimeLabel(order.createdAt)})
          </p>
        </div>
      </header>

      {readOnly && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11.5px] text-amber-900">
          <AlertTriangle className="size-4 shrink-0" />
          Toko sedang tidak aktif. Aksi proses dan pembatalan dinonaktifkan.
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line border-l-4 border-l-[#0f766e] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#DCE8DC] text-primary">
                <MapPin className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] font-extrabold leading-tight tracking-tight text-ink sm:text-[20px]">
                  Informasi Pelanggan & Pengambilan
                </h2>
              </div>
              <span className="inline-flex max-w-[200px] items-center gap-1.5 rounded-full bg-[#d9f4ef] px-3 py-1.5 text-[10.5px] font-bold text-primary">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{order.address || session.storeName}</span>
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f8fafc] p-4">
                <p className="text-[10px] font-semibold text-slate-500">Nama Pelanggan</p>
                <div className="mt-2 flex items-center gap-2.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-[11px] font-bold text-white">
                    {initials(order.customerName) || '?'}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-ink">
                      {order.customerName}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium text-emerald-700">
                      <CheckCircle2 className="size-3" />
                      Pesanan terverifikasi sistem
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#f8fafc] p-4">
                <p className="text-[10px] font-semibold text-slate-500">
                  Nomor WhatsApp / Kontak
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-bold text-ink">{phoneDisplay}</p>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-[#dcfce7] px-2 py-1 text-[10px] font-bold text-[#15803d] transition hover:bg-[#bbf7d0]"
                    >
                      <MessageCircle className="size-3" />
                      Hubungi
                    </a>
                  )}
                </div>
                <p className="mt-1 text-[10.5px] text-slate-500">
                  {waHref
                    ? 'Koordinasi pesanan & perubahan racikan'
                    : 'Nomor kontak belum diisi pelanggan'}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8fafc] p-4">
                <p className="text-[10px] font-semibold text-slate-500">
                  Tipe Pengambilan & Lokasi
                </p>
                <p className="mt-2 text-[13px] font-bold text-ink">{fulfillment}</p>
                <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-slate-500">
                  {order.address || session.storeName}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8fafc] p-4">
                <p className="text-[10px] font-semibold text-slate-500">
                  Waktu Pemesanan
                </p>
                <p className="mt-2 flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <Clock3 className="size-3.5 text-primary" />
                  {formatTimeWib(order.createdAt)} WIB
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-500">
                  {formatDateShortWib(order.createdAt)} • {relativeTimeLabel(order.createdAt)}
                </p>
              </div>
            </div>

            <div
              className={`mt-3 flex gap-3 rounded-xl border p-4 ${
                order.note
                  ? 'border-[#fde9b8] bg-[#fffbeb]'
                  : 'border-line bg-[#f8fafc]'
              }`}
            >
              <Info
                className={`mt-0.5 size-4 shrink-0 ${
                  order.note ? 'text-[#d9a441]' : 'text-slate-400'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[10px] font-extrabold uppercase tracking-[0.08em] ${
                    order.note ? 'text-[#b45309]' : 'text-slate-500'
                  }`}
                >
                  Catatan Khusus Pelanggan
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-slate-700">
                  {order.note || 'Tidak ada catatan khusus untuk pesanan ini.'}
                </p>
              </div>
            </div>

            {order.cancelReason && (
              <div className="mt-3 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
                <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-red-700">
                    Alasan Pembatalan
                  </p>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-red-800">
                    {order.cancelReason}
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#DCE8DC] text-primary">
                <UtensilsCrossed className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] font-extrabold leading-tight tracking-tight text-ink sm:text-[20px]">
                  Rincian Item Menu ({order.items.length} Menu)
                </h2>
              </div>
              <span className="inline-flex items-center rounded-full bg-[#F5F0E4] px-3 py-1.5 text-[10.5px] font-bold text-[#0B3B34]">
                {order.itemCount} Item • {totalPortions} Porsi
              </span>
            </div>

            <div className="mt-5 space-y-2.5">
              {order.items.map((item) => (
                <div key={item.id} className="rounded-xl bg-[#f8fafc] p-3.5 sm:p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#f5e7d7] text-[#9a6a3f]">
                      <Coffee className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-bold leading-snug text-ink">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">
                            Menu pesanan
                          </p>
                          {item.note && (
                            <p className="mt-1 text-[10.5px] font-medium leading-relaxed text-[#b45309]">
                              Catatan: {item.note}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[13px] font-extrabold text-ink">
                            {formatRupiah(item.subtotal)}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">
                            {item.qty} x @{formatRupiah(item.unitPrice)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl bg-[#f8fafc] p-4">
              <div className="space-y-2 text-[11.5px]">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-slate-500">
                    Subtotal Produk ({order.items.length} menu)
                  </p>
                  <p className="font-bold text-ink">{formatRupiah(subtotal)}</p>
                </div>
                {adjustment !== 0 && (
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-slate-500">Penyesuaian</p>
                    <p className="font-bold text-ink">{formatRupiah(adjustment)}</p>
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-end justify-between gap-3 border-t border-line pt-3">
                <div>
                  <p className="text-[12.5px] font-bold text-ink">Total Pembayaran</p>
                  <p
                    className={`mt-0.5 text-[10.5px] font-semibold ${
                      paid ? 'text-[#15803d]' : 'text-[#b45309]'
                    }`}
                  >
                    {payment}
                  </p>
                </div>
                <p
                  className={`text-[24px] font-extrabold leading-none tracking-tight ${
                    paid ? 'text-[#0f766e]' : 'text-ink'
                  }`}
                >
                  {formatRupiah(order.total)}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#F5F0E4] px-3 py-2.5 text-[10.5px] leading-relaxed text-[#0B3B34]">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              Staf tidak dapat mengubah item atau total nominal pembayaran setelah pesanan
              tercatat.
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#DCE8DC] text-primary">
                <History className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] font-extrabold leading-tight tracking-tight text-ink sm:text-[20px]">
                  Riwayat & Alur Status Pesanan
                </h2>
              </div>
              <span className="text-[10.5px] font-medium text-slate-400">
                Audit Log Real-time
              </span>
            </div>

            <ol className="relative mt-5 space-y-0 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-line">
              {timeline.map((step, index) => {
                const Icon = step.state === 'done' ? Check : timelineIcons[step.key]
                const meta = timelineStateMeta[step.state]
                return (
                  <li key={step.key} className="relative flex gap-3 pl-1">
                    <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full bg-white ring-4 ring-white">
                      <span
                        className={`flex size-8 items-center justify-center rounded-full ${meta.circleClassName}`}
                      >
                        <Icon className="size-4" />
                      </span>
                    </span>
                    <div
                      className={`min-w-0 flex-1 ${
                        index === timeline.length - 1 ? '' : 'pb-5'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`text-[12.5px] font-bold ${meta.titleClassName}`}>
                          {step.title}
                        </p>
                        {step.badge && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${meta.badgeClassName}`}
                          >
                            {step.badge}
                          </span>
                        )}
                        {step.time && (
                          <span className="text-[10px] text-slate-400">
                            {formatTimeWib(step.time)} WIB
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-[10.5px] leading-relaxed ${meta.descriptionClassName}`}
                      >
                        {step.description}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center gap-2">
              <h2 className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
                Aksi Operasional
              </h2>
              <span className="ml-auto size-2 rounded-full bg-orange-500" />
            </div>

            <div className="mt-4 rounded-xl bg-[#f8fafc] p-5 text-center">
              <p className="text-[11px] font-semibold text-slate-500">
                Total Tagihan Pesanan
              </p>
              <p className="mt-1.5 text-[32px] font-extrabold leading-none tracking-tight text-ink">
                {formatRupiah(order.total)}
              </p>
              <span
                className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10.5px] font-bold ${
                  paid
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-[#fef3c7] text-[#b45309]'
                }`}
              >
                {paid ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <Clock3 className="size-3.5" />
                )}
                {payment}
              </span>
            </div>

            <button
              type="button"
              onClick={handlePrimaryAction}
              disabled={!isActionable || readOnly || busy}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0B3B34] px-4 text-[12.5px] font-bold text-white shadow-sm transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {order.status === 'selesai' ? (
                <CheckCircle2 className="size-4" />
              ) : order.status === 'dibatalkan' ? (
                <XCircle className="size-4" />
              ) : order.status === 'pending' ? (
                <Play className="size-4" />
              ) : (
                <Check className="size-4" />
              )}
              {busy ? 'Menyimpan...' : primaryLabel}
            </button>

            {!isActionable && (
              <div
                className={`mt-3 flex gap-2 rounded-lg border p-3 text-[10.5px] leading-relaxed ${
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

            {isActionable && (
              <button
                type="button"
                disabled={readOnly}
                onClick={() => setCancelOpen(true)}
                className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#fee2e2] px-4 text-[11.5px] font-bold text-[#b91c1c] transition hover:bg-[#fecaca] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <XCircle className="size-4" />
                Batalkan Pesanan
              </button>
            )}

            <button
              type="button"
              onClick={() => void downloadOrderReceipt(order, session.storeName, session.name)}
              className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-[11.5px] font-semibold text-ink transition hover:border-primary/30 hover:text-primary"
            >
              <Printer className="size-4" />
              Cetak Tiket Pesanan / Dapur
            </button>

            <div className="mt-4 flex gap-3 rounded-xl bg-[#F5F0E4] p-4">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#0B3B34]" />
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#0B3B34]">
                  Wewenang Kasir
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Peran staf kasir berwenang memproses, menyelesaikan, atau membatalkan
                  pesanan ini sesuai SOP operasional toko.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h2 className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
              Detail Sesi Kasir
            </h2>
            <dl className="mt-4 space-y-3 text-[11.5px]">
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Staf Bertugas</dt>
                <dd className="text-right font-semibold text-ink">
                  {session.name}
                  <span className="font-normal text-slate-500"> ({session.staffRole})</span>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Terminal POS</dt>
                <dd className="text-right font-semibold text-ink">Portal Staf Web</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Metode Order</dt>
                <dd className="text-right font-semibold text-ink">{fulfillment}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {isActionable && (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <button
            type="button"
            disabled={readOnly || busy}
            onClick={handlePrimaryAction}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B3B34] text-[12.5px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            {order.status === 'pending' ? (
              <Play className="size-4" />
            ) : (
              <Check className="size-4" />
            )}
            {busy ? 'Menyimpan...' : primaryLabel}
          </button>
        </div>
      )}

      {confirmOpen && (
        <StaffConfirmProcessOrderModal
          order={{
            code: order.code,
            customer: order.customerName,
            fulfillment,
            spot: order.address || session.storeName,
            paymentMethod: order.paymentMethod,
            paymentStatus: order.paymentStatus,
            total: order.total,
            itemCount: order.itemCount,
            note: order.note,
            createdAt: order.createdAt,
          }}
          submitting={busy}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => void processOrder()}
        />
      )}

      {cancelOpen && (
        <StaffCancelOrderModal
          order={{
            code: order.code,
            customer: order.customerName,
            serviceType: fulfillment,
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
          className={`fixed bottom-36 right-4 z-[60] flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border px-4 py-3 text-[12.5px] font-medium shadow-lg sm:bottom-20 lg:bottom-6 lg:right-6 ${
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
