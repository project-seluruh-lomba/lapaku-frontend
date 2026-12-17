import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock3,
  Loader2,
  MessageCircle,
  Package,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { customerNotificationsApi } from '../../lib/api/services';
import type { CustomerNotification } from '../../lib/api/types';

const WIB_TIME_ZONE = 'Asia/Jakarta';

type NotificationFilter = 'semua' | 'belum';

const NOTIFICATION_ICONS: Record<string, typeof Bell> = {
  chat_message: MessageCircle,
  order_new: Package,
  order_created: Package,
  order_processed: Clock3,
  order_completed: CheckCircle2,
  order_cancelled: XCircle,
};

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: WIB_TIME_ZONE,
  }).format(date);
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: WIB_TIME_ZONE,
  }).format(date);
  return `${day}, ${time} WIB`;
}

export default function CustomerNotificationBell({ isLoggedIn }: { isLoggedIn: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>('semua');
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const unreadQuery = useQuery({
    queryKey: ['customer-notifications-unread'],
    queryFn: () => customerNotificationsApi.list({ unreadOnly: true, limit: 1 }),
    enabled: isLoggedIn,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
  });
  const unreadCount = isLoggedIn ? (unreadQuery.data?.summary.unread ?? 0) : 0;

  const notificationsQuery = useQuery({
    queryKey: ['customer-notifications', filter],
    queryFn: () =>
      customerNotificationsApi.list({ unreadOnly: filter === 'belum', limit: 50 }),
    enabled: isLoggedIn && open,
    refetchInterval: open ? 30000 : false,
  });

  // Tutup panel saat pindah halaman.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  // Escape, kunci scroll, dan refresh saat tab aktif selama panel terbuka.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['customer-notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['customer-notifications-unread'] });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [open, queryClient]);

  function handleBellClick() {
    if (!isLoggedIn) {
      navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    setActionError(null);
    setOpen((previous) => !previous);
  }

  async function refreshNotifications() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['customer-notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-notifications-unread'] }),
    ]);
  }

  async function handleOpen(notification: CustomerNotification) {
    if (markingId) return;
    setActionError(null);
    if (!notification.isRead) {
      setMarkingId(notification.id);
      try {
        await customerNotificationsApi.markRead(notification.id);
        await refreshNotifications();
      } catch {
        setActionError('Gagal menandai notifikasi dibaca. Coba lagi.');
        setMarkingId(null);
        return;
      }
      setMarkingId(null);
    }

    if (notification.type === 'chat_message') {
      const conversationId =
        notification.conversationId ?? notification.data?.conversationId ?? null;
      setOpen(false);
      navigate(
        conversationId
          ? `/pelanggan/chat?percakapan=${encodeURIComponent(conversationId)}`
          : '/pelanggan/chat',
      );
      return;
    }
    if (notification.type.startsWith('order') || notification.orderId) {
      setOpen(false);
      const orderId = notification.orderId ?? notification.data?.orderId ?? null;
      navigate(orderId ? `/pelanggan/pesanan/${orderId}` : '/profil?tab=pesanan');
    }
  }

  async function handleMarkAll() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setActionError(null);
    try {
      await customerNotificationsApi.markAllRead();
      await refreshNotifications();
    } catch {
      setActionError('Gagal menandai semua notifikasi dibaca. Coba lagi.');
    } finally {
      setMarkingAll(false);
    }
  }

  const items = notificationsQuery.data?.data ?? [];
  const unreadInList = notificationsQuery.data?.summary.unread ?? 0;
  const total = notificationsQuery.data?.meta.total ?? 0;

  return (
    <>
      <button
        type="button"
        aria-label={`Notifikasi${unreadCount > 0 ? `, ${unreadCount} belum dibaca` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="customer-notification-panel"
        onClick={handleBellClick}
        className={`relative inline-flex h-11 w-11 items-center justify-center rounded-full text-[#17231F] transition hover:bg-[#F1E8D8] ${
          open ? 'bg-[#F1E8D8]' : ''
        }`}
      >
        <Bell size={20} />
        {unreadCount > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C05621] px-1 text-[10px] font-bold text-white ring-2 ring-[#FFFDF8]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open
        ? createPortal(
        <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Notifikasi">
          <button
            type="button"
            aria-label="Tutup notifikasi"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="ratis-notif-backdrop absolute inset-0 cursor-default bg-[#17231F]/35 backdrop-blur-[2px]"
          />
          <aside
            id="customer-notification-panel"
            className="ratis-notif-panel absolute top-0 right-0 flex h-full w-full max-w-[400px] flex-col bg-[#FAF7F1] shadow-[-16px_0_48px_rgba(23,35,31,0.22)] ring-1 ring-[#E6DCCB]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E6DCCB] bg-[#FFFDF8] px-4 pt-4 pb-3">
              <div>
                <p className="text-[10px] font-bold tracking-[0.18em] text-[#C05621] uppercase">
                  Kotak Masuk
                </p>
                <h2 className="font-display mt-0.5 text-xl font-semibold text-[#17231F]">
                  Notifikasi
                </h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleMarkAll()}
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
              <div
                role="group"
                aria-label="Filter notifikasi"
                className="inline-flex rounded-full bg-[#F1E8D8] p-1"
              >
                {(
                  [
                    { id: 'semua', label: 'Semua' },
                    { id: 'belum', label: `Belum dibaca${unreadInList > 0 ? ` (${unreadInList})` : ''}` },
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
              {unreadCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C05621]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C05621]" /> {unreadCount} belum dibaca
                </span>
              ) : null}
            </div>

            {actionError ? (
              <p
                role="alert"
                className="mx-4 mb-3 flex items-center gap-1.5 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200"
              >
                <AlertCircle size={14} aria-hidden="true" /> {actionError}
              </p>
            ) : null}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6DCCB]">
                {notificationsQuery.isPending ? (
                  <div className="flex flex-col" role="status" aria-live="polite">
                    <span className="sr-only">Memuat notifikasi</span>
                    {[0, 1, 2, 3].map((index) => (
                      <div
                        key={index}
                        className="flex items-start gap-3 border-b border-[#EFE7D7] p-4 last:border-b-0"
                      >
                        <div className="h-10 w-10 animate-pulse rounded-full bg-[#F1E8D8]" />
                        <div className="flex flex-1 flex-col gap-2">
                          <div className="h-3 w-1/2 animate-pulse rounded bg-[#F1E8D8]" />
                          <div className="h-2.5 w-full animate-pulse rounded bg-[#F5F0E4]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : notificationsQuery.isError ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                    <AlertCircle size={24} className="text-[#68766E]" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#17231F]">Gagal memuat notifikasi.</p>
                    <button
                      type="button"
                      onClick={() => notificationsQuery.refetch()}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#E6DCCB] bg-white px-4 text-xs font-bold text-[#0F766E] transition hover:bg-[#F1E8D8]"
                    >
                      <RotateCcw size={14} aria-hidden="true" /> Coba lagi
                    </button>
                  </div>
                ) : items.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                      <Bell size={22} aria-hidden="true" />
                    </span>
                    <p className="text-sm font-bold text-[#17231F]">
                      {filter === 'belum' ? 'Semua notifikasi sudah dibaca' : 'Belum ada notifikasi'}
                    </p>
                    <p className="max-w-xs text-xs leading-relaxed text-[#68766E]">
                      {filter === 'belum'
                        ? 'Notifikasi baru tentang pesanan atau chat akan muncul di sini.'
                        : 'Info pesanan dan chat masuk dari pemilik toko akan tampil di kotak ini.'}
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#EFE7D7]">
                    {items.map((notification) => {
                      const Icon = NOTIFICATION_ICONS[notification.type] ?? Bell;
                      const isMarking = markingId === notification.id;
                      return (
                        <li key={notification.id}>
                          <button
                            type="button"
                            onClick={() => void handleOpen(notification)}
                            disabled={isMarking}
                            className={`flex w-full items-start gap-3 p-4 text-left transition disabled:cursor-wait ${
                              notification.isRead
                                ? 'bg-white hover:bg-[#FAF7F1]'
                                : 'bg-[#FFFDF8] hover:bg-[#F7EFE0]'
                            }`}
                          >
                            <span
                              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ${
                                notification.type === 'chat_message'
                                  ? 'bg-[#E7F5F2] text-[#0F766E] ring-[#BFE5DE]'
                                  : notification.type === 'order_cancelled'
                                    ? 'bg-red-50 text-red-600 ring-red-200'
                                    : notification.type === 'order_completed'
                                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                      : 'bg-[#F1E8D8] text-[#0B3B34] ring-[#E6DCCB]'
                              }`}
                            >
                              {isMarking ? (
                                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                              ) : (
                                <Icon size={18} aria-hidden="true" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                <span
                                  className={`text-sm text-[#17231F] ${
                                    notification.isRead ? 'font-semibold' : 'font-bold'
                                  }`}
                                >
                                  {notification.title}
                                </span>
                                <span className="text-[10px] tabular-nums text-[#68766E]">
                                  {formatNotificationTime(notification.createdAt)}
                                </span>
                              </span>
                              <span className="mt-0.5 block text-sm leading-relaxed text-[#44554D]">
                                {notification.message}
                              </span>
                              {!notification.isRead ? (
                                <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C05621]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#C05621]" />
                                  Belum dibaca
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {total > items.length ? (
                <p className="mt-3 text-center text-[11px] text-[#68766E]">
                  Menampilkan {items.length} dari {total} notifikasi terbaru.
                </p>
              ) : null}
            </div>
          </aside>
        </div>,
        document.body,
      )
        : null}
    </>
  );
}
