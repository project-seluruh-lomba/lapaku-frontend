import { useEffect } from 'react'
import {
  Check,
  CheckCircle2,
  Clock3,
  Coffee,
  RefreshCw,
  StickyNote,
  User,
  X,
} from 'lucide-react'

export type StaffConfirmProcessOrderSummary = {
  code: string
  customer: string
  fulfillment: string
  spot: string
  paymentMethod: string
  paymentStatus: string
  total: number
  itemCount: number
  note: string | null
  createdAt: string
}

type StaffConfirmProcessOrderModalProps = {
  order: StaffConfirmProcessOrderSummary
  submitting?: boolean
  onClose: () => void
  onConfirm: () => void
}

const numberFormatter = new Intl.NumberFormat('id-ID')

const automationItems = [
  'Status pesanan diperbarui menjadi Diproses dan dicatat pada riwayat.',
  'Pesanan masuk ke antrean pengerjaan barista/dapur.',
  'Stok bahan baku tidak dipotong ulang karena sudah terpotong saat pesanan dibuat.',
]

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

function formatDateShortWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function relativeTimeLabel(value: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60000),
  )
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  return `${days} hari lalu`
}

function isPaidStatus(value: string) {
  return ['dibayar', 'lunas', 'paid', 'settled', 'sukses', 'berhasil'].includes(
    value.toLowerCase(),
  )
}

function paymentSummary(order: StaffConfirmProcessOrderSummary) {
  const method = order.paymentMethod.trim()
  if (isPaidStatus(order.paymentStatus)) {
    return method ? `Lunas ${method}` : 'Lunas'
  }
  const status = order.paymentStatus.trim()
  if (!status || status.toLowerCase() === 'belum') {
    return method ? `Belum bayar ${method}` : 'Belum bayar'
  }
  return method ? `${status} ${method}` : status
}

export default function StaffConfirmProcessOrderModal({
  order,
  submitting = false,
  onClose,
  onConfirm,
}: StaffConfirmProcessOrderModalProps) {
  const paid = isPaidStatus(order.paymentStatus)
  const payment = paymentSummary(order)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, submitting])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={() => {
          if (!submitting) onClose()
        }}
        aria-hidden
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-process-title"
        aria-busy={submitting}
        className="relative max-h-[calc(100vh-2rem)] w-full max-w-[700px] overflow-y-auto rounded-2xl border border-line bg-white shadow-[0_24px_64px_rgba(15,23,42,0.24)]"
      >
        <div className="h-1 bg-gradient-to-r from-[#0f766e] via-[#14b8a6] to-[#5eead4]" />

        <div className="p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#DCE8DC] text-primary">
              <Coffee className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2
                id="confirm-process-title"
                className="text-[19px] font-extrabold leading-snug tracking-tight text-ink sm:text-[20px]"
              >
                Konfirmasi Proses Pesanan
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                Pesanan <span className="font-bold text-ink">{order.code}</span> akan
                dialihkan ke status{' '}
                <span className="font-bold text-primary">&ldquo;Diproses&rdquo;</span>{' '}
                dan tiket antrean diteruskan ke tim barista/dapur.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Tutup dialog"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl bg-[#F5F0E4] px-4 py-3.5">
            <User className="size-4 shrink-0 text-slate-500" />
            <p className="text-[11.5px] font-bold text-ink">{order.customer}</p>
            <span className="text-[10px] text-slate-400">•</span>
            <p className="min-w-0 text-[11px] font-semibold text-slate-600">
              {order.fulfillment}
            </p>
            <p className="min-w-0 max-w-[240px] truncate text-[10.5px] text-slate-500">
              ({order.spot})
            </p>
            <span
              className={`ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9.5px] font-bold ${
                paid
                  ? 'bg-[#dcfce7] text-[#15803d]'
                  : 'bg-[#fef3c7] text-[#b45309]'
              }`}
            >
              {paid ? (
                <CheckCircle2 className="size-3" />
              ) : (
                <Clock3 className="size-3" />
              )}
              {payment}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#f8fafc] p-4">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
                Total Tagihan
              </p>
              <p className="mt-2 text-[26px] font-extrabold leading-none tracking-tight text-ink">
                {formatRupiah(order.total)}
              </p>
              <p className="mt-1.5 text-[10.5px] text-slate-500">
                {order.itemCount} Item Pesanan
              </p>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-4">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
                Waktu Pemesanan
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-[18px] font-extrabold leading-none tracking-tight text-ink">
                {formatTimeWib(order.createdAt)} WIB
                <Clock3 className="size-4 text-slate-500" />
              </p>
              <p className="mt-1.5 text-[10.5px] text-slate-500">
                {formatDateShortWib(order.createdAt)} •{' '}
                {relativeTimeLabel(order.createdAt)}
              </p>
            </div>
          </div>

          <div
            className={`mt-4 rounded-xl border p-4 ${
              order.note
                ? 'border-[#fde9b8] bg-[#fffbeb]'
                : 'border-line bg-[#f8fafc]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <StickyNote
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
                  Catatan Racikan Khusus
                </p>
                <p className="mt-1 text-[11.5px] italic leading-relaxed text-slate-700">
                  &ldquo;{order.note || 'Tidak ada catatan racikan khusus untuk pesanan ini.'}&rdquo;
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
              Otomasi Alur Operasional
            </p>
            <ul className="mt-3 space-y-2.5">
              {automationItems.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-[11px] leading-relaxed text-slate-600"
                >
                  <span className="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded bg-primary text-white">
                    <Check className="size-3" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-11 rounded-xl px-4 text-[11.5px] font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Kembali / Batal
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={submitting}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-5 text-[11.5px] font-bold text-white shadow-sm transition hover:bg-[#115e59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {submitting ? (
                <RefreshCw className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {submitting ? 'Memproses...' : 'Ya, Proses Pesanan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
