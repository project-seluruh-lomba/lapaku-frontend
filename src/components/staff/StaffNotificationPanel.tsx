import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  Loader2,
  RefreshCw,
  ShoppingBag,
  X,
} from 'lucide-react'
import { staffApi } from '../../lib/api/services'
import type { StaffNotification } from '../../lib/api/types'

type NotificationFilter = 'semua' | 'belum'

function formatRelativeTime(value: string) {
  const diff = Date.now() - new Date(value).getTime()
  const minutes = Math.max(0, Math.floor(diff / 60000))
  if (minutes < 1) return 'Baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} hari lalu`
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function notificationVisual(type: string) {
  if (type.includes('order')) {
    return { icon: ShoppingBag, className: 'bg-[#eef4ff] text-[#2563eb]' }
  }
  return { icon: Bell, className: 'bg-[#fef3c7] text-[#b45309]' }
}

/**
 * Panel notifikasi staf di header (bukan halaman): lonceng membuka drawer
 * berisi notifikasi terbaru, filter belum dibaca, dan aksi tandai dibaca.
 */
export default function StaffNotificationPanel({ unreadCount }: { unreadCount: number }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<NotificationFilter>('semua')
  const [notifications, setNotifications] = useState<StaffNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Tutup panel saat pindah halaman.
  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search])

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    try {
      const result = await staffApi.notifications({
        unreadOnly: filter === 'belum' ? 'true' : undefined,
        page: 1,
        limit: 30,
      })
      setNotifications(result.data)
      setError(null)
    } catch (err: any) {
      setError(err?.userMessage || 'Gagal memuat notifikasi.')
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    if (open) void loadNotifications()
  }, [open, loadNotifications])

  // Escape + kunci scroll selama panel terbuka.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  async function openNotification(notification: StaffNotification) {
    if (busyId) return
    if (!notification.isRead) {
      setBusyId(notification.id)
      try {
        await staffApi.markNotificationRead(notification.id)
        setNotifications((current) =>
          current.map((item) => (item.id === notification.id ? { ...item, isRead: true } : item)),
        )
        window.dispatchEvent(new Event('ratis:staff-data-changed'))
      } catch {
        setBusyId(null)
        setError('Gagal menandai notifikasi sebagai dibaca.')
        return
      }
      setBusyId(null)
    }
    setOpen(false)
    if (notification.orderId) navigate(`/staff/pesanan/${notification.orderId}`)
    else navigate('/staff/pesanan')
  }

  async function markAllRead() {
    if (markingAll || unreadCount === 0) return
    setMarkingAll(true)
    try {
      await staffApi.markAllNotificationsRead()
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })))
      window.dispatchEvent(new Event('ratis:staff-data-changed'))
      if (filter === 'belum') await loadNotifications()
    } catch (err: any) {
      setError(err?.userMessage || 'Gagal menandai semua notifikasi.')
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Notifikasi${unreadCount > 0 ? `, ${unreadCount} belum dibaca` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="staff-notification-panel"
        onClick={() => setOpen((current) => !current)}
        className={`relative flex size-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-[#F1E8D8] hover:text-[#0B3B34] ${
          open ? 'bg-[#F1E8D8] text-[#0B3B34]' : ''
        }`}
      >
        <Bell className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C05621] px-1 text-[9px] font-bold text-white ring-2 ring-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open
        ? createPortal(
            <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Notifikasi">
              <button
                type="button"
                aria-label="Tutup notifikasi"
                tabIndex={-1}
                onClick={() => setOpen(false)}
                className="absolute inset-0 cursor-default bg-[#17231F]/35 backdrop-blur-[2px]"
              />
              <aside
                id="staff-notification-panel"
                className="absolute top-0 right-0 flex h-full w-full max-w-[400px] flex-col bg-[#FAF7F1] shadow-[-16px_0_48px_rgba(23,35,31,0.22)] ring-1 ring-[#E6DCCB]"
              >
                <div className="flex items-start justify-between gap-3 border-b border-[#E6DCCB] bg-[#FFFDF8] px-4 pt-4 pb-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.18em] text-[#C05621] uppercase">
                      Kotak Masuk
                    </p>
                    <h2 className="mt-0.5 text-xl font-semibold text-[#17231F]">Notifikasi</h2>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void markAllRead()}
                      disabled={markingAll || unreadCount === 0}
                      title="Tandai semua dibaca"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#E6DCCB] bg-white px-3 text-[11px] font-bold text-[#0B3B34] transition hover:bg-[#F1E8D8] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {markingAll ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCheck size={14} aria-hidden="true" />
                      )}
                      Tandai semua
                    </button>
                    <button
                      type="button"
                      aria-label="Tutup notifikasi"
                      onClick={() => setOpen(false)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F1E8D8] hover:text-[#17231F]"
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div role="group" aria-label="Filter notifikasi" className="inline-flex rounded-full bg-[#F1E8D8] p-1">
                    {(
                      [
                        { id: 'semua', label: 'Semua' },
                        { id: 'belum', label: `Belum dibaca${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilter(tab.id)}
                        aria-pressed={filter === tab.id}
                        className={`inline-flex h-8 items-center rounded-full px-3.5 text-xs font-bold transition ${
                          filter === tab.id
                            ? 'bg-white text-[#0B3B34] shadow-sm'
                            : 'text-[#44554D] hover:text-[#0B3B34]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadNotifications()}
                    disabled={loading}
                    aria-label="Muat ulang notifikasi"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F1E8D8] hover:text-[#0B3B34] disabled:opacity-50"
                  >
                    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                  </button>
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="mx-4 mb-3 flex items-center gap-1.5 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200"
                  >
                    <AlertTriangle size={14} aria-hidden="true" /> {error}
                  </p>
                ) : null}

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
                  <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6DCCB]">
                    {loading ? (
                      <div className="flex flex-col" role="status" aria-live="polite">
                        <span className="sr-only">Memuat notifikasi</span>
                        {[0, 1, 2, 3].map((index) => (
                          <div key={index} className="flex items-start gap-3 border-b border-[#EFE7D7] p-4 last:border-b-0">
                            <div className="h-10 w-10 animate-pulse rounded-full bg-[#F1E8D8]" />
                            <div className="flex flex-1 flex-col gap-2">
                              <div className="h-3 w-1/2 animate-pulse rounded bg-[#F1E8D8]" />
                              <div className="h-2.5 w-full animate-pulse rounded bg-[#F5F0E4]" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                          <Bell size={22} aria-hidden="true" />
                        </span>
                        <p className="text-sm font-bold text-[#17231F]">
                          {filter === 'belum' ? 'Semua notifikasi sudah dibaca' : 'Belum ada notifikasi'}
                        </p>
                        <p className="max-w-xs text-xs leading-relaxed text-[#68766E]">
                          Notifikasi pesanan baru dan pembaruan operasional toko akan muncul di sini.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#EFE7D7]">
                        {notifications.map((notification) => {
                          const visual = notificationVisual(notification.type)
                          const Icon = visual.icon
                          const busy = busyId === notification.id
                          return (
                            <li key={notification.id}>
                              <button
                                type="button"
                                onClick={() => void openNotification(notification)}
                                disabled={busy}
                                className={`flex w-full items-start gap-3 p-4 text-left transition disabled:cursor-wait ${
                                  notification.isRead
                                    ? 'bg-white hover:bg-[#FAF7F1]'
                                    : 'bg-[#FFFDF8] hover:bg-[#F7EFE0]'
                                }`}
                              >
                                <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-[#E6DCCB] ${visual.className}`}>
                                  {busy ? (
                                    <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Icon size={18} aria-hidden="true" />
                                  )}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                    <span className={`text-sm text-[#17231F] ${notification.isRead ? 'font-semibold' : 'font-bold'}`}>
                                      {notification.title}
                                    </span>
                                    <span className="text-[10px] tabular-nums text-[#68766E]">
                                      {formatRelativeTime(notification.createdAt)}
                                    </span>
                                  </span>
                                  <span className="mt-0.5 block text-sm leading-relaxed text-[#44554D]">
                                    {notification.message}
                                  </span>
                                  <span className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-[#0B3B34]">
                                    {notification.orderCode
                                      ? `Lihat pesanan ${notification.orderCode}`
                                      : 'Buka daftar pesanan'}
                                    <ChevronRight className="size-3" aria-hidden="true" />
                                  </span>
                                </span>
                                {notification.isRead && (
                                  <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                                    <Check className="size-3" aria-hidden="true" />
                                  </span>
                                )}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </aside>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
