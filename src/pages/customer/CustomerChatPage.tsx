import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { ProductImage, getFlashSale } from '../../components/customer/ui';
import ChatProductCard from '../../components/chat/ChatProductCard';
import { customerChatApi, publicStorefrontApi } from '../../lib/api/services';
import type {
  ChatMessage,
  ChatProduct,
  ChatShopRef,
  CustomerChatConversation,
} from '../../lib/api/types';
import { getCustomerSession, type CustomerSession } from '../../lib/customer-auth';
import type { DemoProduct } from '../../lib/customer/demo-data';
import { mapPublicProduct } from '../../lib/customer/public-catalog';
import {
  CHAT_MODERATION_BANNER,
  getChatBlockWarning,
  getChatErrorInfo,
  isChatBlockCode,
} from '../../lib/chat-moderation';

const WIB_TIME_ZONE = 'Asia/Jakarta';
const WARNING_STORAGE_PREFIX = 'ratis.customer.chat.warning.';
const MAX_MESSAGE_LENGTH = 1000;
const QUICK_REPLIES = [
  'Hai, barang ini ready?',
  'Bisa dikirim hari ini?',
  'Terima kasih!',
] as const;

function formatClockWib(iso: string): string {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: WIB_TIME_ZONE,
  }).format(date);
  return `${time} WIB`;
}

function wibDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: WIB_TIME_ZONE,
  }).format(date);
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const key = wibDateKey(date);
  if (key === wibDateKey(now)) return 'Hari ini';
  if (key === wibDateKey(new Date(now.getTime() - 86400000))) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: WIB_TIME_ZONE,
  }).format(date);
}

function formatConversationTime(iso: string): string {
  const date = new Date(iso);
  if (wibDateKey(date) === wibDateKey(new Date())) return formatClockWib(iso);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: WIB_TIME_ZONE,
  }).format(date);
}

function isWarningDismissed(conversationId: string): boolean {
  try {
    return localStorage.getItem(WARNING_STORAGE_PREFIX + conversationId) === '1';
  } catch {
    return false;
  }
}

function ShopAvatar({
  shop,
  className = '',
}: {
  shop: ChatShopRef;
  className?: string;
}) {
  if (shop.photoUrl) {
    return (
      <ProductImage
        src={shop.photoUrl}
        alt=""
        seed={shop.slug}
        className={`shrink-0 rounded-full object-cover ring-1 ring-[#E6DCCB] ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34] ring-1 ring-[#E6DCCB] ${className}`}
    >
      <Store size={20} />
    </span>
  );
}

function toChatProduct(product: DemoProduct): ChatProduct {
  const flashSale = getFlashSale(product);
  return {
    id: product.id,
    name: product.name,
    image: product.image,
    price: flashSale ? flashSale.salePrice : product.price,
    originalPrice: flashSale ? flashSale.originalPrice : null,
    discountPercent: flashSale ? flashSale.discountPercent : null,
    stock: product.stock,
    stockUnit: product.stockUnit,
  };
}

function MessageBubble({
  message,
  mine,
  read,
  shopSlug,
}: {
  message: ChatMessage;
  mine: boolean;
  read: boolean;
  shopSlug?: string | null;
}) {
  if (message.product) {
    const meta = (
      <>
        {formatClockWib(message.createdAt)}
        {mine &&
          (read ? (
            <CheckCheck
              size={14}
              className="text-[#0F766E]"
              aria-label="Sudah dibaca pemilik toko"
            />
          ) : (
            <Check size={14} aria-label="Terkirim" />
          ))}
      </>
    );
    return (
      <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <ChatProductCard
          product={message.product}
          shopSlug={shopSlug}
          showActions
          footer={meta}
        />
        {message.body ? (
          <div className={`mt-2 flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
                mine
                  ? 'rounded-tr-sm bg-[#0B3B34] text-white'
                  : 'rounded-tl-sm bg-white text-[#17231F] ring-1 ring-[#E6DCCB]'
              }`}
            >
              <p className="break-words whitespace-pre-line">{message.body}</p>
            </div>
            <span className="mt-1 flex items-center gap-1 px-1 text-[11px] tabular-nums text-[#68766E]">
              {meta}
            </span>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
          mine
            ? 'rounded-tr-sm bg-[#0B3B34] text-white'
            : 'rounded-tl-sm bg-white text-[#17231F] ring-1 ring-[#E6DCCB]'
        }`}
      >
        <p className="break-words whitespace-pre-line">{message.body}</p>
      </div>
      <span className="mt-1 flex items-center gap-1 px-1 text-[11px] tabular-nums text-[#68766E]">
        {formatClockWib(message.createdAt)}
        {mine &&
          (read ? (
            <CheckCheck
              size={14}
              className="text-[#0F766E]"
              aria-label="Sudah dibaca pemilik toko"
            />
          ) : (
            <Check size={14} aria-label="Terkirim" />
          ))}
      </span>
    </div>
  );
}

function FailedBubble({ message }: { message: ChatMessage }) {
  return (
    <div className="flex flex-col items-end">
      <div className="relative max-w-[85%] rounded-2xl rounded-tr-sm bg-[#F1E8D8] px-4 py-2.5 pr-8 text-sm text-[#17231F] ring-1 ring-red-200 sm:max-w-[70%]">
        <p className="break-words whitespace-pre-line opacity-80">{message.body}</p>
        <span
          className="absolute right-2 bottom-2 inline-flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-white"
          aria-label="Pesan gagal dikirim"
        >
          <AlertCircle size={11} strokeWidth={3} aria-hidden="true" />
        </span>
      </div>
      <span className="mt-1 flex items-center gap-1 px-1 text-[11px] text-red-600">
        Gagal terkirim · {formatClockWib(message.createdAt)}
      </span>
      <div
        role="alert"
        className="mt-1.5 flex max-w-[85%] items-start gap-2 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2.5 text-xs leading-relaxed text-[#92400E] sm:max-w-[70%]"
      >
        <AlertTriangle
          size={15}
          className="mt-0.5 shrink-0 text-[#B45309]"
          aria-hidden="true"
        />
        <span>{getChatBlockWarning(message.violationCode)}</span>
      </div>
    </div>
  );
}

function GuestRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`, {
      replace: true,
    });
  }, [location.pathname, location.search, navigate]);
  return <div className="min-h-screen bg-[#FAF7F1]" />;
}

export default function CustomerChatPage() {
  const [session] = useState<CustomerSession | null>(() => getCustomerSession());
  if (!session) return <GuestRedirect />;
  return <CustomerChatContent session={session} />;
}

function CustomerChatContent({ session }: { session: CustomerSession }) {
  const navigate = useNavigate();
  const params = useParams();
  const shopSlug = params.shopSlug;
  const [searchParams, setSearchParams] = useSearchParams();
  const activeId = searchParams.get('percakapan');
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [startAttempt, setStartAttempt] = useState(0);
  const [phoneGate, setPhoneGate] = useState(false);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const conversationsQuery = useQuery({
    queryKey: ['customer-chat-conversations'],
    queryFn: customerChatApi.conversations,
    refetchInterval: 20000,
  });

  const messagesQuery = useQuery({
    queryKey: ['customer-chat-messages', activeId],
    queryFn: () => customerChatApi.messages(activeId as string),
    enabled: Boolean(activeId),
    refetchInterval: 15000,
  });

  const conversationList: CustomerChatConversation[] = conversationsQuery.data ?? [];
  const messages = messagesQuery.data?.messages ?? [];
  const activeConversation = useMemo(
    () =>
      activeId
        ? conversationList.find((conversation) => conversation.id === activeId) ?? null
        : null,
    [activeId, conversationList],
  );
  const activeShop: ChatShopRef | null =
    messagesQuery.data?.conversation.shop ?? activeConversation?.shop ?? null;
  const productParam = searchParams.get('produk');
  const currentShopSlug = activeShop?.slug ?? shopSlug ?? null;
  // Produk yang mau ditanyakan diambil dari backend (bukan data demo), supaya
  // kotak pesanan di atas input tetap muncul untuk produk asli toko.
  const attachedProductQuery = useQuery({
    queryKey: ['chat-attached-product', currentShopSlug, productParam],
    queryFn: () =>
      publicStorefrontApi.shopProduct(currentShopSlug as string, productParam as string),
    enabled: Boolean(productParam && currentShopSlug),
    retry: false,
  });
  const attachedProduct: DemoProduct | null = useMemo(
    () =>
      productParam && attachedProductQuery.data
        ? mapPublicProduct(attachedProductQuery.data)
        : null,
    [productParam, attachedProductQuery.data],
  );
  const ownerLastReadAt = messagesQuery.data?.conversation.ownerLastReadAt ?? null;
  const unreadTotal = conversationList.reduce(
    (total, conversation) => total + conversation.unreadCount,
    0,
  );

  const messageGroups = useMemo(() => {
    const groups: { label: string; messages: ChatMessage[] }[] = [];
    for (const message of messages) {
      const label = formatDateLabel(message.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.messages.push(message);
      else groups.push({ label, messages: [message] });
    }
    return groups;
  }, [messages]);

  // Mulai percakapan dari halaman toko/produk: /pelanggan/chat/:shopSlug
  useEffect(() => {
    if (!shopSlug) return;
    let cancelled = false;
    setStarting(true);
    setStartError(null);
    customerChatApi
      .startConversation(shopSlug)
      .then((conversation) => {
        if (cancelled) return;
        setStarting(false);
        void queryClient.invalidateQueries({ queryKey: ['customer-chat-conversations'] });
        const nextQuery = new URLSearchParams({ percakapan: conversation.id });
        const productId = new URLSearchParams(window.location.search).get('produk');
        if (productId) nextQuery.set('produk', productId);
        navigate(`/pelanggan/chat?${nextQuery.toString()}`, { replace: true });
      })
      .catch((error) => {
        if (cancelled) return;
        setStarting(false);
        const info = getChatErrorInfo(error);
        if (info.code === 'PHONE_VERIFICATION_REQUIRED') {
          setPhoneGate(true);
          setStartError(info.message ?? 'Lengkapi verifikasi nomor HP terlebih dahulu.');
          return;
        }
        setStartError(
          info.status === 404
            ? 'Toko tidak ditemukan atau sedang tidak aktif.'
            : info.message || 'Gagal membuka percakapan. Coba lagi.',
        );
      });
    return () => {
      cancelled = true;
      setStarting(false);
    };
  }, [shopSlug, startAttempt, navigate, queryClient]);

  useEffect(() => {
    setDraft('');
    setSendError(null);
    setPhoneGate(false);
    setWarningDismissed(activeId ? isWarningDismissed(activeId) : false);
  }, [activeId]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages.length, activeId]);

  useEffect(() => {
    if (!messagesQuery.data || !activeId) return;
    void queryClient.invalidateQueries({ queryKey: ['customer-chat-conversations'] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messagesQuery.data?.messages.length, activeId]);

  // Polling ringan + muat ulang saat tab kembali aktif.
  useEffect(() => {
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['customer-chat-conversations'] });
      if (activeId) {
        void queryClient.invalidateQueries({ queryKey: ['customer-chat-messages', activeId] });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [activeId, queryClient]);

  function selectConversation(id: string) {
    if (shopSlug) {
      navigate(`/pelanggan/chat?percakapan=${encodeURIComponent(id)}`);
      return;
    }
    setSearchParams({ percakapan: id });
  }

  function clearActiveConversation() {
    if (shopSlug) {
      navigate('/pelanggan/chat', { replace: true });
      return;
    }
    setSearchParams({});
  }

  function removeAttachedProduct() {
    const next = new URLSearchParams(searchParams);
    next.delete('produk');
    setSearchParams(next, { replace: true });
  }

  function dismissWarning() {
    if (!activeId) return;
    setWarningDismissed(true);
    try {
      localStorage.setItem(WARNING_STORAGE_PREFIX + activeId, '1');
    } catch {
      // Penyimpanan lokal tidak tersedia: banner tetap ditutup untuk sesi ini.
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !attachedProduct) || !activeId || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const productPayload = attachedProduct ? toChatProduct(attachedProduct) : undefined;
      await customerChatApi.sendMessage(activeId, body, productPayload);
      setDraft('');
      if (productPayload) removeAttachedProduct();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customer-chat-messages', activeId] }),
        queryClient.invalidateQueries({ queryKey: ['customer-chat-conversations'] }),
      ]);
    } catch (error) {
      const info = getChatErrorInfo(error);
      const code = info.code;
      if (isChatBlockCode(code)) {
        // Pelanggaran sudah tersimpan di database; muat ulang riwayat agar bubble
        // gagal kirim bertanda pelanggaran tetap tampil (termasuk setelah reload).
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['customer-chat-messages', activeId] }),
          queryClient.invalidateQueries({ queryKey: ['customer-chat-conversations'] }),
        ]);
      } else if (info.status === 429) {
        setSendError('Terlalu banyak pesan, coba lagi sebentar.');
      } else if (info.code === 'PHONE_VERIFICATION_REQUIRED') {
        setPhoneGate(true);
        setSendError(info.message ?? 'Lengkapi verifikasi nomor HP terlebih dahulu.');
      } else {
        setSendError(info.message || 'Pesan gagal dikirim. Coba lagi.');
      }
    } finally {
      setSending(false);
    }
  }

  const hasActivePanel = Boolean(activeId || starting || startError);

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] text-[#C05621] uppercase">
              Pesan Aman
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#17231F] md:text-3xl">
              Chat dengan Pemilik Toko
            </h1>
          </div>
          {unreadTotal > 0 ? (
            <span className="inline-flex items-center rounded-full bg-[#0B3B34] px-3 py-1 text-xs font-bold text-white">
              {unreadTotal} pesan belum dibaca
            </span>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-[24px] bg-white shadow-[0_18px_40px_rgba(60,45,20,0.08)] ring-1 ring-[#E6DCCB]">
          <div className="grid h-[calc(100dvh-220px)] min-h-[560px] grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
            <aside
              aria-label="Daftar percakapan"
              className={`${hasActivePanel ? 'hidden lg:flex' : 'flex'} min-h-0 flex-col border-r border-[#EFE7D7]`}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#EFE7D7] px-4 py-4">
                <h2 className="text-base font-bold text-[#17231F]">Percakapan</h2>
                <Link
                  to="/"
                  className="text-xs font-bold text-[#0F766E] hover:text-[#115E59]"
                >
                  Jelajahi toko
                </Link>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {conversationsQuery.isPending ? (
                  <div className="flex flex-col gap-2 p-3" role="status" aria-live="polite">
                    <span className="sr-only">Memuat percakapan</span>
                    {[0, 1, 2].map((index) => (
                      <div key={index} className="flex items-start gap-3 p-4">
                        <div className="h-11 w-11 animate-pulse rounded-full bg-[#F1E8D8]" />
                        <div className="flex flex-1 flex-col gap-2">
                          <div className="h-3 w-2/3 animate-pulse rounded bg-[#F1E8D8]" />
                          <div className="h-2.5 w-full animate-pulse rounded bg-[#F5F0E4]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : conversationsQuery.isError ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                    <AlertCircle size={22} className="text-[#68766E]" aria-hidden="true" />
                    <p className="text-sm text-[#68766E]">Gagal memuat percakapan.</p>
                    <button
                      type="button"
                      onClick={() => conversationsQuery.refetch()}
                      className={secondaryButtonClass}
                    >
                      <RotateCcw size={14} aria-hidden="true" /> Coba lagi
                    </button>
                  </div>
                ) : conversationList.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                      <MessageCircle size={22} aria-hidden="true" />
                    </span>
                    <p className="text-sm font-bold text-[#17231F]">Belum ada percakapan</p>
                    <p className="text-xs leading-relaxed text-[#68766E]">
                      Buka halaman produk lalu tekan tombol chat untuk bertanya langsung ke
                      pemilik toko.
                    </p>
                    <Link to="/" className={secondaryButtonClass}>
                      Jelajahi toko
                    </Link>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#EFE7D7]">
                    {conversationList.map((conversation) => {
                      const isActive = conversation.id === activeId;
                      return (
                        <li key={conversation.id}>
                          <button
                            type="button"
                            onClick={() => selectConversation(conversation.id)}
                            aria-current={isActive ? 'true' : undefined}
                            className={`flex w-full items-start gap-3 border-l-4 p-4 text-left transition-colors ${
                              isActive
                                ? 'border-[#0F766E] bg-[#F5F0E4]'
                                : 'border-transparent hover:bg-[#FAF7F1]'
                            }`}
                          >
                            <ShopAvatar shop={conversation.shop} className="h-11 w-11" />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-2">
                                <span
                                  className={`truncate text-sm text-[#17231F] ${
                                    conversation.unreadCount > 0 ? 'font-bold' : 'font-semibold'
                                  }`}
                                >
                                  {conversation.shop.name}
                                </span>
                                <span className="shrink-0 text-[11px] tabular-nums text-[#68766E]">
                                  {formatConversationTime(conversation.lastMessageAt)}
                                </span>
                              </span>
                              <span
                                className={`mt-0.5 block truncate text-xs ${
                                  conversation.unreadCount > 0
                                    ? 'font-semibold text-[#17231F]'
                                    : 'text-[#68766E]'
                                }`}
                              >
                                {conversation.lastMessage
                                  ? `${
                                      conversation.lastMessage.senderId === session.id
                                        ? 'Anda: '
                                        : ''
                                    }${
                                      conversation.lastMessage.body ||
                                      conversation.lastMessage.product?.name ||
                                      'Mengirim produk'
                                    }`
                                  : 'Belum ada pesan'}
                              </span>
                              {conversation.unreadCount > 0 ? (
                                <span className="mt-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C05621] px-1.5 text-[10px] font-bold tabular-nums text-white">
                                  {conversation.unreadCount}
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
            </aside>

            <section
              aria-label="Ruang chat"
              className={`${hasActivePanel ? 'flex' : 'hidden lg:flex'} min-h-0 flex-col`}
            >
              {starting ? (
                <div className="flex h-full items-center justify-center gap-2 text-sm text-[#68766E]" role="status">
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Membuka percakapan…
                </div>
              ) : startError ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#F1E8D8] text-[#C05621]">
                    <AlertCircle size={22} aria-hidden="true" />
                  </span>
                  <p className="max-w-sm text-sm font-semibold text-[#17231F]">{startError}</p>
                  {phoneGate ? (
                    <Link to="/profil?tab=pengaturan" className={primaryButtonClass}>
                      Lengkapi verifikasi nomor HP
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStartAttempt((attempt) => attempt + 1)}
                      className={secondaryButtonClass}
                    >
                      <RotateCcw size={14} aria-hidden="true" /> Coba lagi
                    </button>
                  )}
                  <Link to="/" className="text-xs font-bold text-[#0F766E] hover:underline">
                    Kembali ke beranda
                  </Link>
                </div>
              ) : activeShop ? (
                <>
                  <div className="flex shrink-0 items-center gap-3 border-b border-[#EFE7D7] px-4 py-3 sm:px-5">
                    <button
                      type="button"
                      onClick={clearActiveConversation}
                      aria-label="Kembali ke daftar percakapan"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#44554D] transition hover:bg-[#F1E8D8] lg:hidden"
                    >
                      <ArrowLeft size={19} aria-hidden="true" />
                    </button>
                    <ShopAvatar shop={activeShop} className="h-11 w-11" />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-[#17231F]">
                        {activeShop.name}
                      </h2>
                      <p className="truncate text-[11px] text-[#68766E]">
                        Pemilik toko · balasan tampil di sini
                      </p>
                    </div>
                  </div>

                  {phoneGate ? (
                    <div className="mx-4 mt-3 flex shrink-0 items-start gap-2 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2.5 text-xs leading-relaxed text-[#92400E] sm:mx-5">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span>
                        Lengkapi verifikasi nomor HP di{' '}
                        <Link
                          to="/profil?tab=pengaturan"
                          className="font-bold underline"
                        >
                          Profil Saya
                        </Link>{' '}
                        sebelum melanjutkan chat.
                      </span>
                    </div>
                  ) : null}

                  {!warningDismissed ? (
                    <div className="mx-4 mt-3 flex shrink-0 items-start gap-2.5 rounded-xl border border-[#F6D58F] bg-[#FFFBEB] px-3.5 py-2.5 text-xs leading-relaxed text-[#92400E] sm:mx-5">
                      <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span className="flex-1">{CHAT_MODERATION_BANNER}</span>
                      <button
                        type="button"
                        onClick={dismissWarning}
                        aria-label="Tutup peringatan moderasi"
                        className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition hover:bg-[#FDE9C0]"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}

                  <div
                    ref={scrollRef}
                    className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#FAF7F1] px-4 py-4 sm:px-5"
                  >
                    {messagesQuery.isPending ? (
                      <div className="flex h-full items-center justify-center gap-2 text-xs text-[#68766E]" role="status">
                        <Loader2 size={15} className="animate-spin" aria-hidden="true" /> Memuat pesan…
                      </div>
                    ) : messagesQuery.isError ? (
                      <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                        <AlertCircle size={22} className="text-[#68766E]" aria-hidden="true" />
                        <p className="text-sm text-[#68766E]">Gagal memuat pesan.</p>
                        <button
                          type="button"
                          onClick={() => messagesQuery.refetch()}
                          className={secondaryButtonClass}
                        >
                          <RotateCcw size={14} aria-hidden="true" /> Coba lagi
                        </button>
                      </div>
                    ) : messageGroups.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#0F766E] ring-1 ring-[#E6DCCB]">
                          <MessageCircle size={22} aria-hidden="true" />
                        </span>
                        <p className="text-sm font-bold text-[#17231F]">Belum ada pesan</p>
                        <p className="max-w-xs text-xs leading-relaxed text-[#68766E]">
                          Sapa {activeShop.name} dan tanyakan ketersediaan produk atau pesananmu.
                        </p>
                      </div>
                    ) : (
                      <>
                        {messageGroups.map((group) => (
                          <div key={group.label} className="flex flex-col gap-3">
                            <div className="flex justify-center py-1">
                              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#68766E] ring-1 ring-[#EFE7D7]">
                                {group.label}
                              </span>
                            </div>
                            {group.messages.map((message) =>
                              message.kind === 'violation' ? (
                                <FailedBubble key={message.id} message={message} />
                              ) : (
                                <MessageBubble
                                  key={message.id}
                                  message={message}
                                  shopSlug={activeShop?.slug}
                                  mine={message.senderId === session.id}
                                  read={
                                    Boolean(ownerLastReadAt) &&
                                    new Date(message.createdAt) <= new Date(ownerLastReadAt as string)
                                  }
                                />
                              ),
                            )}
                          </div>
                        ))}
                      </>
                    )}
                  </div>

                  <div className="shrink-0 border-t border-[#EFE7D7] bg-white px-4 pt-3 pb-3 sm:px-5">
                    <div
                      className="mb-2.5 flex gap-2 overflow-x-auto pb-0.5"
                      role="group"
                      aria-label="Pilihan balasan cepat"
                    >
                      {QUICK_REPLIES.map((reply) => (
                        <button
                          key={reply}
                          type="button"
                          disabled={phoneGate}
                          onClick={() => {
                            setDraft(reply);
                            inputRef.current?.focus();
                          }}
                          className="shrink-0 rounded-full border border-[#F5A25D] bg-[#FFF7ED] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[#C05621] transition hover:border-[#C05621] hover:bg-[#FFEDD5] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {reply}
                        </button>
                      ))}
                    </div>
                    {sendError ? (
                      <p
                        role="alert"
                        className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-red-600"
                      >
                        <AlertCircle size={14} aria-hidden="true" /> {sendError}
                      </p>
                    ) : null}
                    {attachedProduct ? (
                      <div className="mb-2 inline-flex w-fit max-w-[80%] items-center gap-3 rounded-2xl bg-white p-2 pr-2.5 shadow-[0_6px_20px_rgba(60,45,20,0.12)] ring-1 ring-[#EFE7D7] sm:max-w-[300px]">
                        <ProductImage
                          src={attachedProduct.image}
                          alt=""
                          seed={attachedProduct.id}
                          className="h-14 w-14 shrink-0 rounded-xl object-cover"
                        />
                        <p className="min-w-0 truncate text-sm font-semibold text-[#17231F]">
                          {attachedProduct.name}
                        </p>
                        <button
                          type="button"
                          onClick={removeAttachedProduct}
                          aria-label={`Hapus ${attachedProduct.name} dari pesan`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F1E8D8] hover:text-[#17231F]"
                        >
                          <X size={18} aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                    <form onSubmit={handleSend} className="flex items-center gap-2">
                      <label className="min-w-0 flex-1">
                        <span className="sr-only">Tulis pesan</span>
                        <input
                          ref={inputRef}
                          type="text"
                          value={draft}
                          maxLength={MAX_MESSAGE_LENGTH}
                          disabled={phoneGate}
                          onChange={(event) => setDraft(event.target.value)}
                          placeholder={`Tulis pesan untuk ${activeShop.name}…`}
                          className="h-12 w-full rounded-2xl border border-[#E6DCCB] bg-[#FFFDF8] px-4 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={(!draft.trim() && !attachedProduct) || sending || phoneGate}
                        className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#0B3B34] px-4 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50 sm:px-5"
                      >
                        {sending ? (
                          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Send size={16} aria-hidden="true" />
                        )}
                        Kirim
                      </button>
                    </form>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#68766E]">
                      <span>Hanya teks · tanpa lampiran</span>
                      <span className="tabular-nums">
                        {draft.length}/{MAX_MESSAGE_LENGTH}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                    <MessageCircle size={26} aria-hidden="true" />
                  </span>
                  <div className="flex max-w-sm flex-col gap-1">
                    <p className="text-base font-bold text-[#17231F]">Pilih percakapan</p>
                    <p className="text-xs leading-relaxed text-[#68766E]">
                      Pilih toko di daftar chat atau buka chat dari halaman produk untuk mulai
                      bertanya kepada pemilik toko.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}

const primaryButtonClass =
  'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-[#0B3B34] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#115E59]';

const secondaryButtonClass =
  'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#E6DCCB] bg-white px-4 py-2 text-xs font-bold text-[#0F766E] transition hover:bg-[#F1E8D8]';
