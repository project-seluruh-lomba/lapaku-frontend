import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  ReceiptText,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react'
import ChatProductCard from '../../components/chat/ChatProductCard'
import { ownerApi } from '../../lib/api/services'
import type {
  ChatMessage,
  ChatOrderRef,
  CustomerOrderStatus,
  OwnerChatConversation,
} from '../../lib/api/types'
import {
  getChatBlockWarning,
  getChatErrorInfo,
  isChatBlockCode,
} from '../../lib/chat-moderation'

const MAX_MESSAGE_LENGTH = 1000
const QUICK_REPLIES = [
  'Pesanan sedang diproses',
  'Stok masih tersedia',
  'Sudah siap diambil',
  'Terima kasih telah memesan',
]

type ConversationFilter = 'semua' | 'belum' | 'pesanan'

const ORDER_STATUS_META: Record<CustomerOrderStatus, { label: string; className: string }> = {
  pending: { label: 'Menunggu', className: 'bg-amber-100 text-amber-700' },
  diproses: { label: 'Diproses', className: 'bg-blue-100 text-blue-700' },
  selesai: { label: 'Selesai', className: 'bg-green-100 text-green-700' },
  dibatalkan: { label: 'Dibatalkan', className: 'bg-red-100 text-red-700' },
}

const AVATAR_TONES = [
  'bg-[#d8f5ec] text-primary',
  'bg-[#e2e7ff] text-[#3b5bdb]',
  'bg-[#dbe1ff] text-[#003ea8]',
  'bg-[#bdece2] text-[#224e47]',
]

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'P'
  )
}

function avatarTone(name: string): string {
  const total = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return AVATAR_TONES[total % AVATAR_TONES.length]
}

function formatRupiah(value: number): string {
  return `Rp${value.toLocaleString('id-ID')}`
}

function formatClock(iso: string): string {
  const date = new Date(iso)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} WIB`
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (sameDay(date, today)) return 'Hari ini'
  if (sameDay(date, yesterday)) return 'Kemarin'
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

function formatConversationTime(iso: string): string {
  const date = new Date(iso)
  if (sameDay(date, new Date())) return formatClock(iso)
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(date)
}

function orderItemsSummary(order: ChatOrderRef): string {
  const list = order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')
  const more = order.itemCount > order.items.length ? ', …' : ''
  return `${order.itemCount} item: ${list}${more}`
}

function CustomerAvatar({
  conversation,
  className = '',
}: {
  conversation: OwnerChatConversation
  className?: string
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTone(
        conversation.customer.name,
      )} ${className}`}
      aria-hidden="true"
    >
      {getInitials(conversation.customer.name)}
    </span>
  )
}

function MessageBubble({
  message,
  mine,
  read,
  shopSlug,
}: {
  message: ChatMessage
  mine: boolean
  read: boolean
  shopSlug?: string | null
}) {
  if (message.product) {
    const meta = (
      <>
        {formatClock(message.createdAt)}
        {mine &&
          (read ? (
            <CheckCheck className="size-3.5 text-primary" aria-label="Sudah dibaca pelanggan" />
          ) : (
            <Check className="size-3.5" aria-label="Terkirim" />
          ))}
      </>
    )
    return (
      <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <ChatProductCard product={message.product} shopSlug={shopSlug} footer={meta} />
        {message.body ? (
          <div className={`mt-2 flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
                mine
                  ? 'rounded-tr-sm bg-primary text-white'
                  : 'rounded-tl-sm border border-line/60 bg-[#f2f3ff] text-ink'
              }`}
            >
              <p className="whitespace-pre-line break-words">{message.body}</p>
            </div>
            <span className="mt-1 flex items-center gap-1 px-1 text-[11px] tabular-nums text-muted">
              {meta}
            </span>
          </div>
        ) : null}
      </div>
    )
  }
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
          mine
            ? 'rounded-tr-sm bg-primary text-white'
            : 'rounded-tl-sm border border-line/60 bg-[#f2f3ff] text-ink'
        }`}
      >
        <p className="whitespace-pre-line break-words">{message.body}</p>
      </div>
      <span className="mt-1 flex items-center gap-1 px-1 text-[11px] tabular-nums text-muted">
        {formatClock(message.createdAt)}
        {mine &&
          (read ? (
            <CheckCheck className="size-3.5 text-primary" aria-label="Sudah dibaca pelanggan" />
          ) : (
            <Check className="size-3.5" aria-label="Terkirim" />
          ))}
      </span>
    </div>
  )
}

function FailedMessageBubble({ message }: { message: ChatMessage }) {
  return (
    <div className="flex flex-col items-end">
      <div className="relative max-w-[85%] rounded-2xl rounded-tr-sm bg-[#f2f3ff] px-4 py-2.5 pr-8 text-sm text-ink ring-1 ring-red-200 sm:max-w-[70%]">
        <p className="whitespace-pre-line break-words opacity-80">{message.body}</p>
        <span
          className="absolute right-2 bottom-2 inline-flex size-4 items-center justify-center rounded-full bg-red-600 text-white"
          aria-label="Pesan gagal dikirim"
        >
          <AlertCircle className="size-3" aria-hidden="true" />
        </span>
      </div>
      <span className="mt-1 flex items-center gap-1 px-1 text-[11px] text-red-600">
        Gagal terkirim · {formatClock(message.createdAt)}
      </span>
      <div
        role="alert"
        className="mt-1.5 flex max-w-[85%] items-start gap-2 rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 sm:max-w-[70%]"
      >
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{getChatBlockWarning(message.violationCode)}</span>
      </div>
    </div>
  )
}

export default function OwnerChatPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const activeId = searchParams.get('percakapan')

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<ConversationFilter>('semua')
  const [processing, setProcessing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const conversationsQuery = useQuery({
    queryKey: ['owner-chat-conversations'],
    queryFn: ownerApi.chatConversations,
    refetchInterval: 5000,
  })

  const messagesQuery = useQuery({
    queryKey: ['owner-chat-messages', activeId],
    queryFn: () => ownerApi.chatMessages(activeId as string),
    enabled: Boolean(activeId),
    refetchInterval: 4000,
  })

  const conversationList = conversationsQuery.data ?? []
  const messages = messagesQuery.data?.messages ?? []
  const activeConversation = useMemo(() => {
    if (!activeId) return null
    return conversationList.find((conversation) => conversation.id === activeId) ?? null
  }, [conversationList, activeId])
  const activeCustomer =
    messagesQuery.data?.conversation.customer ?? activeConversation?.customer ?? null
  const activeShopSlug = messagesQuery.data?.conversation.shop.slug ?? null
  const latestOrder =
    messagesQuery.data?.conversation.latestOrder ?? activeConversation?.latestOrder ?? null
  const customerLastReadAt = messagesQuery.data?.conversation.customerLastReadAt ?? null

  const messageGroups = useMemo(() => {
    const groups: { label: string; messages: ChatMessage[] }[] = []
    for (const message of messages) {
      const label = formatDateLabel(message.createdAt)
      const last = groups[groups.length - 1]
      if (last && last.label === label) last.messages.push(message)
      else groups.push({ label, messages: [message] })
    }
    return groups
  }, [messages])

  const unreadTotal = conversationList.reduce((total, conversation) => total + conversation.unreadCount, 0)

  const filteredConversations = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return conversationList.filter((conversation) => {
      if (filter === 'belum' && conversation.unreadCount === 0) return false
      if (filter === 'pesanan' && !conversation.latestOrder) return false
      if (!keyword) return true
      const haystack = [
        conversation.customer.name,
        conversation.latestOrder?.code ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(keyword)
    })
  }, [conversationList, filter, search])

  useEffect(() => {
    setDraft('')
    setSendError(null)
    setActionError(null)
  }, [activeId])

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages.length, activeId])

  useEffect(() => {
    if (!messagesQuery.data) return
    void queryClient.invalidateQueries({ queryKey: ['owner-chat-conversations'] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messagesQuery.data?.messages.length, activeId])

  function selectConversation(id: string) {
    setSearchParams({ percakapan: id })
  }

  function clearActiveConversation() {
    setSearchParams({})
  }

  async function handleSend(bodyOverride?: string) {
    const body = (bodyOverride ?? draft).trim()
    if (!body || !activeId || sending) return
    setSending(true)
    setSendError(null)
    try {
      await ownerApi.sendChatMessage(activeId, body)
      setDraft('')
      await queryClient.invalidateQueries({ queryKey: ['owner-chat-messages', activeId] })
      await queryClient.invalidateQueries({ queryKey: ['owner-chat-conversations'] })
    } catch (error) {
      const info = getChatErrorInfo(error)
      const code = info.code
      if (isChatBlockCode(code)) {
        // Pelanggaran sudah tersimpan di database; muat ulang riwayat agar bubble
        // gagal kirim bertanda pelanggaran tetap tampil setelah reload.
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['owner-chat-messages', activeId] }),
          queryClient.invalidateQueries({ queryKey: ['owner-chat-conversations'] }),
        ])
      } else if (info.status === 429) {
        setSendError('Terlalu banyak pesan, coba lagi sebentar.')
      } else {
        setSendError(info.message || 'Pesan gagal dikirim. Coba lagi.')
      }
    } finally {
      setSending(false)
    }
  }

  async function handleProcessOrder(order: ChatOrderRef) {
    if (processing) return
    setProcessing(true)
    setActionError(null)
    try {
      await ownerApi.updateOrderStatus(order.id, { status: 'diproses' })
      await queryClient.invalidateQueries({ queryKey: ['owner-chat-messages', activeId] })
      await queryClient.invalidateQueries({ queryKey: ['owner-chat-conversations'] })
    } catch {
      setActionError('Pesanan gagal diproses. Coba lagi.')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="flex h-[calc(100dvh-170px)] min-h-[560px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm lg:h-[calc(100dvh-150px)]">
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside
          aria-label="Daftar Percakapan"
          className={`${activeId ? 'hidden lg:flex' : 'flex'} min-h-0 flex-col border-r border-line`}
        >
          <div className="flex shrink-0 flex-col gap-3 border-b border-line px-4 py-4">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-bold text-ink">Daftar Percakapan</h1>
              {unreadTotal > 0 && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-primary">
                  {unreadTotal} Belum Dibaca
                </span>
              )}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama pelanggan atau kode pesanan..."
                aria-label="Cari percakapan"
                className="h-10 w-full rounded-lg border border-line bg-slate-50 pl-9 pr-3 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </div>

            <div
              role="group"
              aria-label="Filter percakapan"
              className="flex items-center gap-2 overflow-x-auto pb-0.5"
            >
              <FilterChip active={filter === 'semua'} onClick={() => setFilter('semua')}>
                Semua
              </FilterChip>
              <FilterChip active={filter === 'belum'} onClick={() => setFilter('belum')}>
                Belum Dibaca{unreadTotal > 0 ? ` (${unreadTotal})` : ''}
              </FilterChip>
              <FilterChip active={filter === 'pesanan'} onClick={() => setFilter('pesanan')}>
                Terkait Pesanan
              </FilterChip>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversationsQuery.isPending ? (
              <div className="flex flex-col gap-2 p-3" role="status" aria-live="polite">
                <span className="sr-only">Memuat percakapan</span>
                {[0, 1, 2].map((index) => (
                  <div key={index} className="flex items-start gap-3 p-4">
                    <div className="size-11 animate-pulse rounded-full bg-slate-200" />
                    <div className="flex flex-1 flex-col gap-2">
                      <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
                      <div className="h-2.5 w-full animate-pulse rounded bg-slate-100" />
                      <div className="h-4 w-1/3 animate-pulse rounded-full bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : conversationsQuery.isError ? (
              <div className="flex flex-col items-center gap-2 p-6 text-center">
                <AlertCircle className="size-6 text-muted" aria-hidden="true" />
                <p className="text-xs text-muted">Gagal memuat percakapan.</p>
                <button type="button" onClick={() => conversationsQuery.refetch()} className={secondaryBtn}>
                  <RotateCcw className="size-4" aria-hidden="true" /> Coba lagi
                </button>
              </div>
            ) : conversationList.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <span className="inline-flex size-12 items-center justify-center rounded-full bg-slate-100 text-muted">
                  <MessageCircle className="size-6" aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold text-ink">Belum ada pesan</p>
                <p className="text-xs text-muted">
                  Pesan dari pelanggan akan muncul di sini saat mereka memulai chat dari halaman produk toko Anda.
                </p>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-semibold text-ink">Tidak ada percakapan</p>
                <p className="mt-1 text-xs text-muted">Coba ubah kata kunci atau filter.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line/70">
                {filteredConversations.map((conversation) => {
                  const isActive = conversation.id === activeId
                  const order = conversation.latestOrder
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => selectConversation(conversation.id)}
                        aria-current={isActive ? 'true' : undefined}
                        className={`flex w-full items-start gap-3 border-l-4 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                          isActive
                            ? 'border-primary bg-primary-soft/35'
                            : 'border-transparent hover:bg-slate-50'
                        }`}
                      >
                        <span className="relative shrink-0">
                          <CustomerAvatar conversation={conversation} className="size-11" />
                          {conversation.unreadCount > 0 && (
                            <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-primary" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span
                              className={`truncate text-sm text-ink ${
                                conversation.unreadCount > 0 ? 'font-bold' : 'font-semibold'
                              }`}
                            >
                              {conversation.customer.name}
                            </span>
                            <span
                              className={`shrink-0 text-[11px] tabular-nums ${
                                conversation.unreadCount > 0 ? 'font-semibold text-primary' : 'text-muted'
                              }`}
                            >
                              {formatConversationTime(conversation.lastMessageAt)}
                            </span>
                          </span>
                          <span
                            className={`mt-0.5 block truncate text-xs ${
                              conversation.unreadCount > 0 ? 'font-semibold text-ink' : 'text-muted'
                            }`}
                          >
                            {conversation.lastMessage
                              ? `${conversation.lastMessage.senderId === conversation.customer.id ? '' : 'Anda: '}${
                                  conversation.lastMessage.body ||
                                  conversation.lastMessage.product?.name ||
                                  'Mengirim produk'
                                }`
                              : 'Belum ada pesan'}
                          </span>
                          <span className="mt-1.5 flex items-center justify-between gap-2">
                            {order ? (
                              <span className="inline-flex min-w-0 items-center truncate rounded-full border border-line bg-white px-2 py-0.5 text-[10px] font-semibold text-muted">
                                {order.code}
                              </span>
                            ) : (
                              <span />
                            )}
                            {conversation.unreadCount > 0 && (
                              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold tabular-nums text-white">
                                {conversation.unreadCount}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>

        <section
          aria-label="Ruang chat"
          className={`${activeId ? 'flex' : 'hidden lg:flex'} min-h-0 flex-col`}
        >
          {activeCustomer ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={clearActiveConversation}
                    aria-label="Kembali ke daftar chat"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                  >
                    <ArrowLeft className="size-5" aria-hidden="true" />
                  </button>
                  <span
                    className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTone(
                      activeCustomer.name,
                    )}`}
                    aria-hidden="true"
                  >
                    {getInitials(activeCustomer.name)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold text-ink">{activeCustomer.name}</h2>
                      <span className="inline-flex shrink-0 items-center rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
                        Pelanggan
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-muted">Percakapan toko</p>
                  </div>
                </div>

                {latestOrder && (
                  <Link
                    to={`/owner/pesanan/${latestOrder.id}`}
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <ReceiptText className="size-4 text-primary" aria-hidden="true" />
                    <span className="hidden sm:inline">Lihat Detail Pesanan</span>
                    <span className="sm:hidden">Pesanan</span>
                  </Link>
                )}
              </div>

              {latestOrder && (
                <div className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-xl border border-[#9cf2e8] bg-primary-soft/40 px-3 py-2.5 sm:mx-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <ShoppingBag className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink">
                        <span className="font-bold text-primary">{latestOrder.code}</span>
                        <span aria-hidden="true">•</span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            ORDER_STATUS_META[latestOrder.status].className
                          }`}
                        >
                          {ORDER_STATUS_META[latestOrder.status].label}
                        </span>
                        <span aria-hidden="true">•</span>
                        <span className="font-bold tabular-nums">{formatRupiah(latestOrder.total)}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-600">
                        ({orderItemsSummary(latestOrder)})
                      </p>
                    </div>
                  </div>

                  {latestOrder.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => void handleProcessOrder(latestOrder)}
                      disabled={processing}
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {processing && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                      Proses Pesanan
                    </button>
                  ) : (
                    <Link
                      to={`/owner/pesanan/${latestOrder.id}`}
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-lg border border-line bg-white px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      Kelola Pesanan
                    </Link>
                  )}
                </div>
              )}

              {actionError && (
                <p
                  className="mx-4 mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-red-600 sm:mx-5"
                  role="alert"
                >
                  <AlertCircle className="size-3.5" aria-hidden="true" />
                  {actionError}
                </p>
              )}

              <div
                ref={scrollRef}
                className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-5"
                style={{
                  backgroundColor: '#faf8ff',
                  backgroundImage: 'radial-gradient(rgba(15, 118, 110, 0.08) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              >
                {messagesQuery.isPending ? (
                  <div className="flex h-full items-center justify-center gap-2 text-xs text-muted" role="status">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Memuat pesan
                  </div>
                ) : messagesQuery.isError ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                    <AlertCircle className="size-6 text-muted" aria-hidden="true" />
                    <p className="text-xs text-muted">Gagal memuat pesan.</p>
                    <button type="button" onClick={() => messagesQuery.refetch()} className={secondaryBtn}>
                      <RotateCcw className="size-4" aria-hidden="true" /> Coba lagi
                    </button>
                  </div>
                ) : messageGroups.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                    <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                      <MessageCircle className="size-6" aria-hidden="true" />
                    </span>
                    <p className="text-sm font-semibold text-ink">Belum ada pesan</p>
                    <p className="max-w-xs text-xs text-muted">
                      Sapa {activeCustomer.name} dan bantu jawab pertanyaan mereka seputar produk toko.
                    </p>
                  </div>
                ) : (
                  messageGroups.map((group) => (
                    <div key={group.label} className="flex flex-col gap-3">
                      <div className="flex justify-center py-1">
                        <span className="rounded-full bg-[#f2f3ff] px-3 py-1 text-[11px] font-medium text-muted">
                          {group.label}
                        </span>
                      </div>
                      {group.messages.map((message) =>
                        message.kind === 'violation' ? (
                          <FailedMessageBubble key={message.id} message={message} />
                        ) : (
                          <MessageBubble
                            key={message.id}
                            message={message}
                            shopSlug={activeShopSlug}
                            mine={message.senderId !== activeCustomer.id}
                            read={
                              Boolean(customerLastReadAt) &&
                              new Date(message.createdAt) <= new Date(customerLastReadAt as string)
                            }
                          />
                        ),
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-white px-4 pb-3 pt-2.5 sm:px-5">
                <div className="flex items-center gap-2 rounded-lg border border-[#a2d0c6]/60 bg-primary-soft/30 px-3 py-1.5 text-[11px] font-medium text-[#224e47]">
                  <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    Dilarang membagikan kontak pribadi, mengirim gambar/video, atau berkata kasar. Pelanggaran dapat menyebabkan pembatasan akun.
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Balasan cepat"
                  className="flex items-center gap-2 overflow-x-auto pb-0.5"
                >
                  {QUICK_REPLIES.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      onClick={() => setDraft(reply)}
                      className="inline-flex min-h-[32px] shrink-0 items-center rounded-full border border-line bg-slate-50 px-3 text-[11px] font-semibold text-slate-600 transition-colors hover:border-primary hover:bg-primary-soft/30 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {reply}
                    </button>
                  ))}
                </div>

                {sendError && (
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600" role="alert">
                    <AlertCircle className="size-3.5" aria-hidden="true" />
                    {sendError}
                  </p>
                )}

                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    void handleSend()
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={draft}
                    maxLength={MAX_MESSAGE_LENGTH}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={`Tulis balasan untuk ${activeCustomer.name}...`}
                    aria-label="Tulis pesan"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-slate-50 px-3.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="size-4" aria-hidden="true" />
                    )}
                    Kirim
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary">
                <MessageCircle className="size-7" aria-hidden="true" />
              </span>
              <div className="flex max-w-sm flex-col gap-1">
                <p className="text-base font-semibold text-ink">Pilih percakapan</p>
                <p className="text-xs text-muted">
                  Pilih pelanggan di daftar chat untuk melihat dan membalas pesan mereka.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        active
          ? 'border-primary bg-primary-soft text-primary'
          : 'border-line bg-white text-slate-600 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  )
}

const secondaryBtn =
  'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60'
