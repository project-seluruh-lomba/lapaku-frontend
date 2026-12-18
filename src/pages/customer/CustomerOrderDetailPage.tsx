import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  MessageCircle,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import {
  PaymentStatusBadge,
  ProductImage,
  formatRupiah,
  type PaymentStatusValue,
} from '../../components/customer/ui';
import { customerOrdersApi } from '../../lib/api/services';
import type {
  CustomerOrderDetail as CustomerOrderDetailData,
  CustomerOrderStatus,
} from '../../lib/api/types';
import { getCustomerSession } from '../../lib/customer-auth';
import { addCustomerToCart, saveCheckoutSelection } from '../../lib/customer/cart';
import { createSnapTransaction, loadSnapScript, payWithSnap } from '../../lib/midtrans';
import { apiErrorMessage, apiErrorStatus } from '../../lib/customer/api-error';

const ORDER_STATUS_LABELS: Record<CustomerOrderStatus, string> = {
  pending: 'Menunggu Diproses',
  diproses: 'Sedang Diproses',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

const ORDER_STATUS_BADGES: Record<CustomerOrderStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  diproses: 'bg-blue-50 text-blue-700 ring-blue-200',
  selesai: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  dibatalkan: 'bg-red-50 text-red-700 ring-red-200',
};

/** Kosakata paymentStatus backend (`lunas`/`batal`) ke label badge bersama. */
function paymentStatusValue(raw: string): PaymentStatusValue {
  switch (raw) {
    case 'lunas':
    case 'dibayar':
      return 'dibayar';
    case 'menunggu':
      return 'menunggu';
    case 'batal':
    case 'gagal':
    case 'expired':
      return 'gagal';
    case 'refund':
      return 'refund';
    default:
      return 'belum';
  }
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(iso));
}

/**
 * Detail pesanan pelanggan (`/pelanggan/pesanan/:id`, P8):
 * status & pembayaran, riwayat, batalkan (P9), pesan ulang (P14),
 * bayar sekarang untuk online (P16), dan pintu ulasan dari pesanan selesai.
 */
export default function CustomerOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [session] = useState(() => getCustomerSession());

  const orderQuery = useQuery({
    queryKey: ['customer-order-detail', id],
    queryFn: () => customerOrdersApi.getMine(id ?? ''),
    enabled: Boolean(id && session),
  });
  const order: CustomerOrderDetailData | null = orderQuery.data ?? null;

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);
  const [payingOnline, setPayingOnline] = useState(false);
  const [reorderBusy, setReorderBusy] = useState(false);
  const [reorderResult, setReorderResult] = useState<string[] | null>(null);

  // Detail pesanan adalah area CUSTOMER: tamu diarahkan ke login dengan `next` kembali ke sini.
  useEffect(() => {
    if (session) return;
    navigate(`/masuk?next=${encodeURIComponent(`/pelanggan/pesanan/${id ?? ''}`)}`, {
      replace: true,
    });
  }, [id, navigate, session]);

  const cancelMutation = useMutation({
    mutationFn: (reason?: string) => customerOrdersApi.cancelMine(id ?? '', reason),
    onSuccess: () => {
      setShowCancelModal(false);
      setCancelReason('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['customer-order-detail', id] });
      void queryClient.invalidateQueries({ queryKey: ['customer-orders'] });
    },
    onError: (error) => {
      setActionError(apiErrorMessage(error, 'Gagal membatalkan pesanan. Coba lagi.'));
    },
  });

  const receivedMutation = useMutation({
    mutationFn: () => customerOrdersApi.confirmReceivedMine(id ?? ''),
    onSuccess: () => {
      setNotice({
        tone: 'success',
        text: 'Terima kasih — pesananmu sudah dikonfirmasi diterima.',
      });
      void queryClient.invalidateQueries({ queryKey: ['customer-order-detail', id] });
    },
    onError: (error) => {
      setNotice({
        tone: 'warning',
        text: apiErrorMessage(error, 'Gagal mengonfirmasi penerimaan pesanan. Coba lagi.'),
      });
    },
  });

  /** Pesan Lagi (P14): server menyusun item yang masih tersedia (dibatasi stok & 99); yang tidak tersedia dilewati beserta alasannya. */
  async function handleReorder() {
    if (!order || reorderBusy) return;
    setReorderBusy(true);
    setNotice(null);
    setReorderResult(null);
    try {
      const result = await customerOrdersApi.reorderMine(order.id);
      const addedIds: string[] = [];
      for (const item of result.items) {
        addCustomerToCart(
          item.productId,
          item.quantity,
          item.name,
          // Respons pesan ulang tidak membawa URL foto — toast keranjang
          // menampilkan placeholder netral, bukan foto acak.
          '',
          item.stock,
        );
        addedIds.push(item.productId);
      }
      const skippedNames = result.skipped.map((entry) => entry.name);
      if (addedIds.length === 0) {
        setNotice({
          tone: 'warning',
          text:
            skippedNames.length > 0
              ? `Tidak ada produk yang bisa dipesan ulang: ${result.skipped
                  .map((entry) => `${entry.name} (${entry.reason.toLowerCase()})`)
                  .join(', ')}.`
              : 'Pesanan ini tidak memiliki produk yang bisa dipesan ulang.',
        });
      } else {
        saveCheckoutSelection(addedIds);
        setReorderResult(skippedNames);
      }
    } catch (error) {
      setNotice({
        tone: 'warning',
        text: apiErrorMessage(error, 'Gagal memuat pesan ulang. Periksa koneksi lalu coba lagi.'),
      });
    } finally {
      setReorderBusy(false);
    }
  }

  /** Bayar Sekarang (P16): popup Snap untuk pesanan online yang belum lunas, nominal dari data pesanan server. */
  async function handlePayNow() {
    if (!order || payingOnline || !session) return;
    setPayingOnline(true);
    setNotice(null);
    try {
      const [firstNameRaw, ...restName] = (order.customerName || session.name).trim().split(/\s+/);
      const phone = order.customerPhone?.trim() || session.phone?.trim() || '';
      const snap = await createSnapTransaction({
        orderId: order.code,
        items: order.items.map((item) => ({
          id: item.productId ?? order.code,
          name: item.name,
          price: item.unitPrice,
          quantity: item.quantity,
        })),
        customer: {
          firstName: (firstNameRaw || 'Pelanggan').slice(0, 50),
          ...(restName.length > 0 ? { lastName: restName.join(' ').slice(0, 50) } : {}),
          email: session.email,
          ...(phone ? { phone: phone.slice(0, 20) } : {}),
        },
      });
      await loadSnapScript(snap.snapScriptUrl, snap.clientKey);
      const outcome = await new Promise<'success' | 'pending' | 'error' | 'close'>((resolve) => {
        try {
          payWithSnap(snap.token, {
            onSuccess: () => resolve('success'),
            onPending: () => resolve('pending'),
            onError: () => resolve('error'),
            onClose: () => resolve('close'),
          });
        } catch {
          resolve('error');
        }
      });
      // Segarkan status pembayaran dari server agar badge tidak basi.
      void queryClient.invalidateQueries({ queryKey: ['customer-order-detail', id] });
      if (outcome === 'success') {
        setNotice({ tone: 'success', text: 'Pembayaran berhasil. Pesananmu akan diproses toko.' });
      } else if (outcome === 'pending') {
        setNotice({
          tone: 'warning',
          text: 'Pembayaranmu sedang diproses. Selesaikan dalam 24 jam agar pesanan tidak dibatalkan.',
        });
      } else {
        setNotice({
          tone: 'warning',
          text: 'Pembayaran online belum selesai. Kamu bisa menekan Bayar Sekarang lagi untuk melanjutkan.',
        });
      }
    } catch (error) {
      setNotice({
        tone: 'warning',
        text: `Gagal membuka pembayaran online: ${apiErrorMessage(error, 'coba lagi nanti.')}`,
      });
    } finally {
      setPayingOnline(false);
    }
  }

  if (!session || orderQuery.isLoading) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6" role="status">
          <p className="text-sm text-[#68766E]">Memuat pesanan…</p>
        </div>
      </CustomerShell>
    );
  }

  const orderErrorStatus = apiErrorStatus(orderQuery.error);

  if (orderQuery.isError && !order && orderErrorStatus !== 404) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Gagal memuat pesanan</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              {apiErrorMessage(orderQuery.error, 'Pastikan koneksi dan server berjalan, lalu coba lagi.')}
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => void orderQuery.refetch()}
                className="inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        </div>
      </CustomerShell>
    );
  }

  if (!order) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Pesanan tidak ditemukan</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Pesanan ini mungkin bukan milikmu atau alamatnya tidak benar.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/profil?tab=pesanan"
                className="inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Pesanan Saya
              </Link>
              <Link
                to="/"
                className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/25 transition hover:bg-[#F1E8D8]"
              >
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        </div>
      </CustomerShell>
    );
  }

  const canCancel = order.status === 'pending';
  const canConfirmReceived =
    order.fulfillment === 'antar' && order.status === 'selesai' && !order.receivedConfirmedAt;
  const canReorder = order.status === 'selesai' || order.status === 'dibatalkan';
  const canPayNow =
    order.paymentMethod === 'Online' &&
    order.status !== 'dibatalkan' &&
    order.status !== 'selesai' &&
    !['lunas', 'dibayar', 'batal'].includes(order.paymentStatus);
  const shopSlug = order.shop?.slug ?? '';
  const paymentBadge = paymentStatusValue(order.paymentStatus);

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 pb-16 md:px-6 md:py-10">
        <Link
          to="/profil?tab=pesanan"
          className="inline-flex items-center gap-1 text-sm font-bold text-[#0F766E] transition hover:underline"
        >
          <ChevronLeft size={16} aria-hidden="true" /> Kembali ke Pesanan Saya
        </Link>

        {/* Kepala pesanan */}
        <section
          aria-label={`Pesanan ${order.code}`}
          className="mt-4 rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] sm:p-6"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-lg font-extrabold text-[#17231F] sm:text-xl">
              {order.code}
            </h1>
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${ORDER_STATUS_BADGES[order.status]}`}
            >
              {ORDER_STATUS_LABELS[order.status]}
            </span>
            <PaymentStatusBadge status={paymentBadge} />
            <span className="ml-auto text-xs text-[#68766E]">{formatDateTime(order.createdAt)}</span>
          </div>

          {notice ? (
            <p
              role="status"
              className={`mt-4 flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ring-1 ${
                notice.tone === 'success'
                  ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                  : 'bg-[#FFFBEB] text-amber-900 ring-amber-200'
              }`}
            >
              {notice.tone === 'success' ? (
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              )}
              <span>{notice.text}</span>
            </p>
          ) : null}

          {reorderResult ? (
            <div className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <p className="flex items-start gap-2">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  Produk pesanan ini sudah masuk keranjang.
                  {reorderResult.length > 0
                    ? ` Produk yang dilewati (tidak dijual/stok habis): ${reorderResult.join(', ')}.`
                    : ''}
                </span>
              </p>
              <Link
                to="/keranjang"
                className="mt-2 inline-flex h-10 items-center gap-2 rounded-full bg-[#0B3B34] px-5 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                <ShoppingBag size={16} aria-hidden="true" /> Lihat Keranjang
              </Link>
            </div>
          ) : null}

          {/* Aksi pesanan */}
          <div className="mt-5 flex flex-wrap gap-2">
            {canPayNow ? (
              <button
                type="button"
                onClick={() => void handlePayNow()}
                disabled={payingOnline}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#00AA13] px-6 text-sm font-bold text-white transition hover:bg-[#00930f] disabled:cursor-wait disabled:opacity-70"
              >
                {payingOnline ? (
                  <>
                    <Loader2 size={17} className="animate-spin" aria-hidden="true" /> Membuka
                    pembayaran…
                  </>
                ) : (
                  <>
                    <ShieldCheck size={17} aria-hidden="true" /> Bayar Sekarang
                  </>
                )}
              </button>
            ) : null}
            {canConfirmReceived ? (
              <button
                type="button"
                onClick={() => receivedMutation.mutate()}
                disabled={receivedMutation.isPending}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-wait disabled:opacity-70"
              >
                {receivedMutation.isPending ? (
                  <>
                    <Loader2 size={17} className="animate-spin" aria-hidden="true" /> Memproses…
                  </>
                ) : (
                  <>
                    <PackageCheck size={17} aria-hidden="true" /> Pesanan Diterima
                  </>
                )}
              </button>
            ) : null}
            {canReorder ? (
              <button
                type="button"
                onClick={() => void handleReorder()}
                disabled={reorderBusy}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/30 transition hover:bg-[#F1E8D8] disabled:cursor-wait disabled:opacity-70"
              >
                {reorderBusy ? (
                  <>
                    <Loader2 size={17} className="animate-spin" aria-hidden="true" /> Memuat
                    produk…
                  </>
                ) : (
                  <>
                    <RotateCcw size={17} aria-hidden="true" /> Pesan Lagi
                  </>
                )}
              </button>
            ) : null}
            {canCancel ? (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setShowCancelModal(true);
                }}
                className="inline-flex h-11 items-center justify-center rounded-full bg-white px-6 text-sm font-bold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
              >
                Batalkan Pesanan
              </button>
            ) : null}
          </div>
          {canPayNow ? (
            <p className="mt-2 text-xs leading-relaxed text-[#68766E]">
              Selesaikan pembayaran online dalam 24 jam agar pesananmu tidak dibatalkan.
            </p>
          ) : null}
          {order.receivedConfirmedAt ? (
            <p className="mt-2 text-xs leading-relaxed text-[#68766E]">
              Pesanan diterima pada {formatDateTime(order.receivedConfirmedAt)}.
            </p>
          ) : null}
        </section>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
          {/* Barang + toko */}
          <section aria-label="Barang pesanan" className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] sm:p-6">
            {order.shop ? (
              <div className="flex flex-wrap items-center gap-2 border-b border-[#F3EFE6] pb-4">
                <BadgeCheck
                  size={18}
                  className="shrink-0 fill-[#7C3AED] text-white"
                  aria-label="Toko terverifikasi"
                />
                <Link
                  to={`/toko/${encodeURIComponent(shopSlug)}`}
                  className="text-sm font-bold text-[#17231F] transition hover:text-[#0F766E] hover:underline sm:text-base"
                >
                  {order.shop.name}
                </Link>
                <Link
                  to={`/pelanggan/chat/${encodeURIComponent(shopSlug)}`}
                  className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-[#0B3B34] ring-1 ring-[#E6DCCB] transition hover:bg-[#F1E8D8]"
                >
                  <MessageCircle size={15} className="text-[#0F766E]" aria-hidden="true" /> Chat
                  Toko
                </Link>
              </div>
            ) : null}

            <ul className="divide-y divide-[#F3EFE6]">
              {order.items.map((item, index) => {
                const productPath =
                  shopSlug && item.productId
                    ? `/toko/${encodeURIComponent(shopSlug)}/produk/${encodeURIComponent(item.productId)}`
                    : null;
                return (
                  <li key={`${item.id}-${index}`} className="flex gap-3 py-4">
                    <ProductImage
                      src=""
                      alt={item.name}
                      seed={item.productId ?? item.id}
                      className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-[#E6DCCB] sm:h-20 sm:w-20"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        {productPath ? (
                          <Link
                            to={productPath}
                            className="min-w-0 text-sm font-medium leading-snug text-[#17231F] transition hover:text-[#0F766E]"
                          >
                            <span className="line-clamp-2">{item.name}</span>
                          </Link>
                        ) : (
                          <p className="min-w-0 text-sm font-medium leading-snug text-[#17231F]">
                            <span className="line-clamp-2">{item.name}</span>
                          </p>
                        )}
                        <p className="shrink-0 text-right text-sm font-bold whitespace-nowrap text-[#17231F]">
                          {formatRupiah(item.subtotal)}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[13px] text-[#68766E]">
                        {item.quantity} × {formatRupiah(item.unitPrice)}
                      </p>
                      {order.status === 'selesai' && productPath ? (
                        <Link
                          to={`${productPath}#ulasan-produk`}
                          className="mt-1.5 inline-flex text-[13px] font-bold text-[#0F766E] transition hover:text-[#115E59] hover:underline"
                        >
                          Beri Ulasan
                        </Link>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>

            <dl className="space-y-2 border-t border-dashed border-[#E6DCCB] pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[#68766E]">Pengiriman</dt>
                <dd className="font-bold text-[#17231F]">
                  {order.fulfillment === 'antar' ? 'Diantar ke Alamat' : 'Ambil di Toko'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-[#E3DCCB] pt-3">
                <dt className="font-bold text-[#17231F]">Total</dt>
                <dd className="text-lg font-extrabold text-[#0B3B34]">{formatRupiah(order.total)}</dd>
              </div>
            </dl>
          </section>

          {/* Rincian + riwayat */}
          <div className="space-y-6">
            <section aria-label="Rincian pesanan" className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB]">
              <h2 className="text-[11px] font-bold tracking-[0.14em] text-[#68766E] uppercase">
                Rincian Pesanan
              </h2>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 text-[#68766E]">Pembayaran</dt>
                  <dd className="text-right font-bold text-[#17231F]">{order.paymentMethod}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="shrink-0 text-[#68766E]">Status bayar</dt>
                  <dd>
                    <PaymentStatusBadge status={paymentBadge} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 text-[#68766E]">Penerima</dt>
                  <dd className="text-right font-bold text-[#17231F]">
                    {order.customerName}
                    {order.customerPhone ? (
                      <span className="block text-xs font-semibold text-[#68766E]">
                        {order.customerPhone}
                      </span>
                    ) : null}
                  </dd>
                </div>
                {order.fulfillment === 'antar' && order.address ? (
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[#68766E]">Alamat</dt>
                    <dd className="text-right text-[#44554D]">{order.address}</dd>
                  </div>
                ) : null}
                {order.note ? (
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[#68766E]">Catatan</dt>
                    <dd className="text-right text-[#44554D]">{order.note}</dd>
                  </div>
                ) : null}
                {order.status === 'dibatalkan' && order.cancelReason ? (
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[#68766E]">Alasan batal</dt>
                    <dd className="text-right text-[#44554D]">{order.cancelReason}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            {order.statusHistory && order.statusHistory.length > 0 ? (
              <section aria-label="Riwayat status" className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB]">
                <h2 className="text-[11px] font-bold tracking-[0.14em] text-[#68766E] uppercase">
                  Riwayat Status
                </h2>
                <ol className="mt-4 space-y-4">
                  {order.statusHistory.map((history) => (
                    <li key={history.id} className="relative pl-5">
                      <span className="absolute top-1.5 left-0 h-2 w-2 rounded-full bg-[#0F766E]" aria-hidden="true" />
                      <p className="text-sm font-bold text-[#17231F]">
                        {ORDER_STATUS_LABELS[history.toStatus]}
                        {history.fromStatus ? (
                          <span className="font-semibold text-[#68766E]">
                            {' '}
                            (dari {ORDER_STATUS_LABELS[history.fromStatus]})
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[#68766E]">{formatDateTime(history.createdAt)}</p>
                      {history.note ? (
                        <p className="mt-0.5 text-[13px] text-[#44554D]">{history.note}</p>
                      ) : null}
                      {history.changedBy ? (
                        <p className="text-xs text-[#9AA79D]">oleh {history.changedBy.name}</p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </div>
        </div>
      </div>

      {/* Dialog konfirmasi batalkan pesanan */}
      {showCancelModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-order-title"
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
        >
          <button
            type="button"
            aria-label="Tutup"
            onClick={() => setShowCancelModal(false)}
            className="fixed inset-0 bg-black/50"
          />
          <div className="relative w-full max-w-[440px] rounded-t-3xl bg-white p-6 shadow-[0_24px_60px_rgba(23,35,31,0.3)] sm:rounded-3xl">
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => setShowCancelModal(false)}
              className="absolute top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F5F0E4] hover:text-[#17231F]"
            >
              <X size={20} aria-hidden="true" />
            </button>
            <h2 id="cancel-order-title" className="pr-10 text-xl font-extrabold text-[#17231F]">
              Batalkan pesanan {order.code}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#68766E]">
              Pesanan akan dibatalkan dan stok produknya kembali ke toko. Tindakan ini tidak bisa
              dibatalkan lagi.
            </p>
            <label className="mt-4 block">
              <span className="text-[13px] font-bold text-[#17231F]">
                Alasan pembatalan <span className="font-semibold text-[#68766E]">(opsional)</span>
              </span>
              <textarea
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Contoh: salah pesan produk"
                className="mt-1.5 w-full resize-none rounded-xl border border-[#E6DCCB] bg-white px-3.5 py-2.5 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1] focus:outline-none"
              />
              <span className="mt-1 block text-right text-xs text-[#9AA79D]">
                {cancelReason.length}/300
              </span>
            </label>
            {actionError ? (
              <p role="alert" className="mt-2 text-[13px] font-semibold text-red-600">
                {actionError}
              </p>
            ) : null}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-white text-sm font-bold text-[#0B3B34] ring-1 ring-[#E6DCCB] transition hover:bg-[#F1E8D8]"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(cancelReason.trim() || undefined)}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-red-600 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-70"
              >
                {cancelMutation.isPending ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Membatalkan…
                  </>
                ) : (
                  'Ya, Batalkan'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </CustomerShell>
  );
}
