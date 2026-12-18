import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Landmark,
  Loader2,
  MapPin,
  NotebookPen,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { ProductImage, formatRupiah, getFlashSale } from '../../components/customer/ui';
import {
  clearCheckoutSelection,
  getCustomerCart,
  readCheckoutSelection,
  removeCustomerCartItems,
  type CustomerCartItem,
} from '../../lib/customer/cart';
import { getCustomerSession } from '../../lib/customer-auth';
import { formatSavedAddress, readAddresses, syncAddressesFromServer, type SavedAddress } from '../../lib/addresses';
import { createSnapTransaction, loadSnapScript, payWithSnap } from '../../lib/midtrans';
import { customerOrdersApi } from '../../lib/api/services';
import type { CreatedCustomerOrder } from '../../lib/api/types';
import { fetchAllPublicProducts } from '../../lib/customer/public-catalog';
import type { DemoProduct } from '../../lib/customer/demo-data';
import {
  saveLocalCustomerOrder,
  type LocalOrderFulfillment,
  type LocalOrderPayment,
} from '../../lib/customer/orders';

type CheckoutLine = {
  product: DemoProduct;
  flashSale: ReturnType<typeof getFlashSale>;
  unitPrice: number;
  originalUnitPrice: number;
  quantity: number;
  lineTotal: number;
};

/** Pilihan metode di panel pembayaran: tunai/transfer manual, channel e-wallet, atau VA bank. */
type PaymentSelection =
  | 'tunai'
  | 'transfer'
  | 'gopay'
  | 'ovo'
  | 'dana'
  | 'shopeepay'
  | 'qris'
  | 'va-bca'
  | 'va-bri'
  | 'va-mandiri'
  | 'va-bni';

const PAYMENT_CHANNEL_LABELS: Record<PaymentSelection, string> = {
  tunai: 'Tunai di Toko',
  transfer: 'Transfer Manual',
  gopay: 'GoPay',
  ovo: 'OVO',
  dana: 'DANA',
  shopeepay: 'ShopeePay',
  qris: 'QRIS',
  'va-bca': 'BCA Virtual Account',
  'va-bri': 'BRI Virtual Account',
  'va-mandiri': 'Mandiri Virtual Account',
  'va-bni': 'BNI Virtual Account',
};

/** Kanal Snap per pilihan di UI (hanya kategori online). */
const SNAP_ENABLED_PAYMENTS: Partial<Record<PaymentSelection, string[]>> = {
  gopay: ['gopay'],
  ovo: ['ovo'],
  dana: ['dana'],
  shopeepay: ['shopeepay'],
  qris: ['qris'],
  'va-bca': ['bca_va'],
  'va-bri': ['bri_va'],
  'va-mandiri': ['mandiri_va'],
  'va-bni': ['bni_va'],
};

const PAYMENT_LABELS: Record<LocalOrderPayment, string> = {
  tunai: 'Tunai di Toko',
  transfer: 'Transfer Manual',
  online: 'Online QRIS/VA',
};

const FULFILLMENT_LABELS: Record<LocalOrderFulfillment, string> = {
  ambil: 'Ambil di Toko',
  antar: 'Diantar ke Alamat',
};

function paymentCategoryFor(selection: PaymentSelection): LocalOrderPayment {
  if (selection === 'tunai') return 'tunai';
  if (selection === 'transfer') return 'transfer';
  return 'online';
}

export default function CustomerCheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  // Harga/stok terbaru dari API publik — keranjang lokal hanya menyimpan id + jumlah.
  const productsQuery = useQuery({
    queryKey: ['public-products'],
    queryFn: () => fetchAllPublicProducts(),
  });
  const allProducts = productsQuery.data ?? [];
  // Asal kedatangan: dari detail produk ("Pesan Sekarang") tombol kembali
  // menuju detail produk tersebut; selain itu (mis. dari keranjang) ke keranjang.
  const sourceProduct =
    searchParams.get('from') === 'produk'
      ? (allProducts.find((item) => item.id === searchParams.get('productId')) ?? null)
      : null;
  const backPath = sourceProduct
    ? `/toko/${sourceProduct.shopSlug}/produk/${sourceProduct.id}`
    : '/keranjang';
  const [session] = useState(() => getCustomerSession());
  const [cartItems] = useState<CustomerCartItem[]>(() => getCustomerCart());
  const [selectedIds] = useState<string[] | null>(() => readCheckoutSelection());
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(() => readAddresses());
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(() => {
    const list = readAddresses();
    return (list.find((address) => address.isDefault) ?? list[0])?.id ?? null;
  });
  // Segarkan alamat tersimpan dari server (P13) — cache lokal langsung
  // tampil, lalu diganti daftar akun begitu sinkronisasi selesai.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    syncAddressesFromServer()
      .then((synced) => {
        if (cancelled) return;
        setSavedAddresses(synced);
        setSelectedAddressId((current) =>
          synced.some((address) => address.id === current)
            ? current
            : ((synced.find((address) => address.isDefault) ?? synced[0])?.id ?? null),
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const selectedAddress =
    savedAddresses.find((address) => address.id === selectedAddressId) ?? savedAddresses[0] ?? null;
  const [fulfillment, setFulfillment] = useState<LocalOrderFulfillment>('ambil');
  const [showFulfillmentPicker, setShowFulfillmentPicker] = useState(false);
  const [paymentSelection, setPaymentSelection] = useState<PaymentSelection>('tunai');
  const [paymentExpanded, setPaymentExpanded] = useState(false);
  const [notesByShop, setNotesByShop] = useState<Record<string, string>>({});
  const [focusedNoteShopId, setFocusedNoteShopId] = useState<string | null>(null);

  // "Kasih Catatan" adalah nama kolom; setelah diklik kolomnya berubah jadi
  // isian dengan placeholder aturan catatan (lihat baris catatan per toko).
  function focusShopNote(shopId: string) {
    setFocusedNoteShopId(shopId);
    window.setTimeout(
      () => document.getElementById(`checkout-note-${shopId}`)?.focus(),
      30,
    );
  }
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [payingOnline, setPayingOnline] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [onlinePaymentNotice, setOnlinePaymentNotice] = useState<{
    tone: 'success' | 'warning';
    text: string;
  } | null>(null);
  const [orderCodeCopied, setOrderCodeCopied] = useState<string | null>(null);
  const [createdOrders, setCreatedOrders] = useState<CreatedCustomerOrder[]>([]);
  // Toko yang pesanannya sudah berhasil dibuat pada percobaan submit ini —
  // dicegah terduplikasi bila user mencoba lagi setelah error pada toko lain.
  const [submittedShopIds, setSubmittedShopIds] = useState<string[]>([]);

  // Checkout adalah area CUSTOMER (PRD): tamu diarahkan ke login dengan `next` kembali ke sini.
  useEffect(() => {
    if (session) return;
    navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`, {
      replace: true,
    });
  }, [location.pathname, location.search, navigate, session]);

  const lines = useMemo<CheckoutLine[]>(() => {
    const source = selectedIds
      ? cartItems.filter((item) => selectedIds.includes(item.productId))
      : cartItems;
    return source.flatMap((item) => {
      const product = allProducts.find((candidate) => candidate.id === item.productId);
      if (!product || submittedShopIds.includes(product.shopId)) return [];
      const flashSale = getFlashSale(product);
      const unitPrice = flashSale ? flashSale.salePrice : product.price;
      return [
        {
          product,
          flashSale,
          unitPrice,
          originalUnitPrice: flashSale ? flashSale.originalPrice : product.price,
          quantity: item.quantity,
          lineTotal: unitPrice * item.quantity,
        },
      ];
    });
  }, [cartItems, selectedIds, allProducts, submittedShopIds]);

  const groups = useMemo(() => {
    const byShop = new Map<
      string,
      {
        shopId: string;
        shopSlug: string;
        shopName: string;
        shopImage: string;
        lines: CheckoutLine[];
      }
    >();
    for (const line of lines) {
      const shopId = line.product.shopId;
      const group =
        byShop.get(shopId) ??
        {
          shopId,
          shopSlug: line.product.shopSlug,
          shopName: line.product.shopName,
          shopImage: line.product.image,
          lines: [],
        };
      group.lines.push(line);
      byShop.set(shopId, group);
    }
    return [...byShop.values()];
  }, [lines]);

  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discountTotal = lines.reduce(
    (sum, line) => sum + (line.originalUnitPrice - line.unitPrice) * line.quantity,
    0,
  );
  const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const paymentCategory = paymentCategoryFor(paymentSelection);

  const recipientDisplayName =
    selectedAddress?.recipientName?.trim() || session?.name?.trim() || 'Penerima';
  const deliveryCardLine = 'Ambil langsung di toko tempat produk ini — tanpa ongkir.';

  function handleFulfillmentChange(value: LocalOrderFulfillment) {
    setFulfillment(value);
    // PRD: tunai hanya untuk ambil; antar wajib bayar di muka (transfer/online).
    if (value === 'antar' && paymentSelection === 'tunai') setPaymentSelection('va-bca');
  }

  function chooseFulfillment(value: LocalOrderFulfillment) {
    handleFulfillmentChange(value);
    setCheckoutError(null);
    setShowFulfillmentPicker(false);
  }

  async function handleCreateOrder() {
    if (lines.length === 0 || submitting) return;
    if (!session) {
      navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }

    const recipientName = recipientDisplayName;
    const phone = selectedAddress?.phone?.trim() || session.phone?.trim() || '';
    const phoneDigits = phone.replace(/\D/g, '');
    const addressText =
      fulfillment === 'antar' && selectedAddress ? formatSavedAddress(selectedAddress) : undefined;

    if (fulfillment === 'antar') {
      if (!selectedAddress) {
        setCheckoutError('Pilih alamat pengiriman dulu — atur di halaman profil.');
        document.getElementById('checkout-delivery-card')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (phoneDigits.length < 9 || phoneDigits.length > 15) {
        setCheckoutError('Nomor HP penerima belum benar — lengkapi di halaman profil.');
        document.getElementById('checkout-delivery-card')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (addressText && addressText.length > 300) {
        setCheckoutError('Alamat terlalu panjang (maksimal 300 karakter). Persingkat di halaman profil.');
        document.getElementById('checkout-delivery-card')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    setCheckoutError(null);
    setOnlinePaymentNotice(null);
    setSubmitting(true);

    const serverPaymentMethod =
      paymentCategory === 'tunai'
        ? 'Tunai'
        : paymentCategory === 'transfer'
          ? 'Transfer Bank'
          : 'Online';

    // Satu pesanan server per toko (PRD): keranjang multi-toko menjadi beberapa pesanan `pending`.
    const created: CreatedCustomerOrder[] = [];
    try {
      for (const group of groups) {
        if (submittedShopIds.includes(group.shopId)) continue;
        const groupNote = (notesByShop[group.shopId] ?? '').trim();
        let createdOrder: CreatedCustomerOrder;
        try {
          createdOrder = await customerOrdersApi.create({
            shopSlug: group.shopSlug,
            items: group.lines.map((line) => ({
              productId: line.product.id,
              quantity: line.quantity,
            })),
            fulfillment,
            ...(addressText ? { address: addressText } : {}),
            ...(groupNote ? { note: groupNote } : {}),
            paymentMethod: serverPaymentMethod,
          });
        } catch (error) {
          // Pakai pesan ramah dari interceptor API (userMessage) — message
          // bawaan axios hanya "Request failed with status code 500".
          const serverMessage = (error as { userMessage?: string })?.userMessage;
          const message =
            serverMessage ||
            (error instanceof Error ? error.message : 'Gagal membuat pesanan. Coba lagi.');
          setCheckoutError(
            created.length > 0
              ? `Pesanan ${created.map((order) => order.code).join(', ')} berhasil dibuat, tetapi pesanan ${group.shopName} gagal: ${message} Muat ulang halaman sebelum mencoba lagi agar tidak terjadi pesanan ganda.`
              : message,
          );
          return;
        }
        created.push(createdOrder);
        setSubmittedShopIds((prev) => [...prev, group.shopId]);
        // Jembatan sementara ke tab "Pesanan Saya" profil (masih lokal) sampai
        // halaman pesanan server dibuat pada pekerjaan berikutnya.
        saveLocalCustomerOrder({
          code: createdOrder.code,
          createdAt: createdOrder.createdAt,
          items: createdOrder.items.map((item) => ({
            productId: item.productId ?? '',
            productName: item.name,
            shopName: createdOrder.shop.name,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            lineTotal: item.subtotal,
          })),
          subtotal: createdOrder.total,
          fulfillment,
          payment: paymentCategory,
          paymentChannel: PAYMENT_CHANNEL_LABELS[paymentSelection],
          recipientName,
          phone,
          address: addressText ?? '',
          note: groupNote,
        });
        removeCustomerCartItems(group.lines.map((line) => line.product.id));
      }
    } finally {
      setSubmitting(false);
    }

    clearCheckoutSelection();

    if (paymentCategory === 'online') {
      setPayingOnline(true);
      const outcomes: Array<'success' | 'pending' | 'error' | 'close'> = [];
      try {
        const [firstNameRaw, ...restName] = recipientName.trim().split(/\s+/);
        for (const createdOrder of created) {
          const snap = await createSnapTransaction({
            orderId: createdOrder.code,
            items: createdOrder.items.map((item) => ({
              id: item.productId ?? '',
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
            enabledPayments: SNAP_ENABLED_PAYMENTS[paymentSelection],
          });
          await loadSnapScript(snap.snapScriptUrl, snap.clientKey);
          const outcome = await new Promise<'success' | 'pending' | 'error' | 'close'>(
            (resolve) => {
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
            },
          );
          outcomes.push(outcome);
        }
      } catch (error) {
        setCreatedOrders(created);
        window.scrollTo({ top: 0 });
        setOnlinePaymentNotice({
          tone: 'warning',
          text: `Pesanan ${created.map((order) => order.code).join(', ')} sudah dibuat, tetapi pembayaran online gagal dibuka: ${error instanceof Error ? error.message : 'coba lagi nanti.'}`,
        });
        setPayingOnline(false);
        return;
      }
      setPayingOnline(false);
      if (outcomes.every((outcome) => outcome === 'success')) {
        setOnlinePaymentNotice({
          tone: 'success',
          text: 'Pembayaran berhasil. Pesananmu akan diproses toko.',
        });
      } else if (outcomes.some((outcome) => outcome === 'pending')) {
        setOnlinePaymentNotice({
          tone: 'warning',
          text: 'Pembayaranmu sedang diproses. Selesaikan dalam 24 jam agar pesanan tidak dibatalkan.',
        });
      } else {
        setOnlinePaymentNotice({
          tone: 'warning',
          text: 'Pembayaran online belum selesai. Pesananmu sudah dibuat — selesaikan pembayaran dalam 24 jam.',
        });
      }
    }

    setCreatedOrders(created);
    window.scrollTo({ top: 0 });
  }

  if (createdOrders.length > 0) {
    const guidance =
      paymentCategory === 'tunai'
        ? 'Silakan bayar tunai di kasir toko saat mengambil pesanan. Tunjukkan kode pesanan ini kepada penjual.'
        : paymentCategory === 'online'
          ? 'Selesaikan pembayaran QRIS/VA dalam 24 jam agar pesananmu segera diproses toko.'
          : 'Transfer ke rekening toko, lalu pesananmu akan diproses setelah pembayaran terkonfirmasi toko.';
    const GuidanceIcon =
      paymentCategory === 'tunai'
        ? Banknote
        : paymentCategory === 'online'
          ? ShieldCheck
          : Landmark;
    const copyOrderCode = async (code: string) => {
      try {
        await navigator.clipboard.writeText(code);
        setOrderCodeCopied(code);
        window.setTimeout(() => setOrderCodeCopied(null), 2000);
      } catch {
        // Clipboard tidak tersedia (mis. browser lama) — kode tetap tampil untuk disalin manual.
      }
    };
    return (
      <CustomerShell>
        <div className="mx-auto max-w-3xl px-4 py-10 md:px-6 md:py-16">
          <div className="ratis-success-enter rounded-[24px] bg-white px-5 py-10 text-center shadow-[0_16px_40px_rgba(23,35,31,0.08)] ring-1 ring-[#E6DCCB] sm:px-10 sm:py-12">
            <span className="ratis-success-icon relative mx-auto inline-flex h-[72px] w-[72px] items-center justify-center rounded-full bg-emerald-500/10 ring-1 ring-emerald-200">
              <span className="ratis-success-heartbeat inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                <Check size={26} strokeWidth={3} aria-hidden="true" />
              </span>
            </span>
            <h1 className="ratis-success-enter font-display mt-5 text-2xl font-semibold text-[#17231F] [animation-delay:90ms] sm:text-3xl">
              Pesanan berhasil dibuat!
            </h1>
            <p className="ratis-success-enter mt-3 text-sm text-[#68766E] [animation-delay:150ms]">
              {createdOrders.length > 1 ? 'Kode pesanan per toko' : 'Kode pesanan'}
            </p>
            <div className="ratis-success-enter mt-1.5 flex flex-wrap items-center justify-center gap-2 [animation-delay:190ms]">
              {createdOrders.map((order) => (
                <span key={order.id} className="inline-flex items-center gap-2">
                  <span className="rounded-lg bg-[#F1E8D8] px-3 py-1.5 font-mono text-sm font-bold tracking-wide text-[#0B3B34]">
                    {order.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyOrderCode(order.code)}
                    aria-label={`Salin kode pesanan ${order.code}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#68766E] ring-1 ring-[#E6DCCB] transition hover:bg-[#F5F0E4] hover:text-[#0B3B34]"
                  >
                    {orderCodeCopied === order.code ? (
                      <Check size={15} className="text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy size={15} aria-hidden="true" />
                    )}
                  </button>
                  {orderCodeCopied === order.code ? (
                    <span className="text-xs font-bold text-emerald-700">Tersalin</span>
                  ) : null}
                </span>
              ))}
            </div>

            <div className="ratis-success-enter mx-auto mt-6 flex max-w-md items-start gap-3 rounded-2xl bg-[#FAF7F1] p-4 text-left ring-1 ring-[#EFE7D7] [animation-delay:240ms]">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#0F766E] ring-1 ring-[#E6DCCB]">
                <GuidanceIcon size={17} aria-hidden="true" />
              </span>
              <p className="text-sm leading-relaxed text-[#44554D]">{guidance}</p>
            </div>

            {paymentCategory === 'online' && onlinePaymentNotice ? (
              <p
                role="status"
                className={`ratis-success-enter mx-auto mt-4 flex max-w-md items-start gap-2.5 rounded-2xl px-4 py-3 text-left text-sm font-semibold ring-1 [animation-delay:300ms] ${
                  onlinePaymentNotice.tone === 'success'
                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                    : 'bg-[#FFFBEB] text-amber-900 ring-amber-200'
                }`}
              >
                {onlinePaymentNotice.tone === 'success' ? (
                  <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <span>{onlinePaymentNotice.text}</span>
              </p>
            ) : null}

            <div className="ratis-success-enter mx-auto mt-6 max-w-md rounded-2xl bg-[#FAF7F1] p-4 text-left ring-1 ring-[#EFE7D7] [animation-delay:320ms] sm:p-5">
              <ul className="divide-y divide-[#EFE7D7]">
                {createdOrders.flatMap((order) =>
                  order.items.map((item, index) => (
                    <li
                      key={`${order.id}-${item.id}-${index}`}
                      className="flex items-baseline justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-[#17231F]">
                          {item.name}
                        </span>
                        <span className="block text-xs text-[#68766E]">
                          {order.shop.name} • {item.quantity} × {formatRupiah(item.unitPrice)}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-[#17231F]">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </li>
                  )),
                )}
              </ul>
              <dl className="mt-3 space-y-2 border-t border-dashed border-[#E3DCCB] pt-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-[#68766E]">Pengiriman</dt>
                  <dd className="font-bold text-[#17231F]">
                    {FULFILLMENT_LABELS[fulfillment]}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[#68766E]">Pembayaran</dt>
                  <dd className="font-bold text-[#17231F]">
                    {PAYMENT_CHANNEL_LABELS[paymentSelection] ?? PAYMENT_LABELS[paymentCategory]}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-[#E3DCCB] pt-3">
                  <dt className="font-bold text-[#17231F]">Total</dt>
                  <dd className="text-lg font-extrabold text-[#0B3B34]">
                    {formatRupiah(createdOrders.reduce((sum, order) => sum + order.total, 0))}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="ratis-success-enter mt-8 flex flex-wrap justify-center gap-3 [animation-delay:420ms]">
              <Link
                to="/"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Kembali ke Beranda <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                to={backPath}
                className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/25 transition hover:bg-[#F1E8D8]"
              >
                {sourceProduct ? 'Kembali ke Detail Produk' : 'Kembali ke Keranjang'}
              </Link>
            </div>
          </div>
        </div>
      </CustomerShell>
    );
  }

  if (productsQuery.isLoading) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10" aria-busy="true">
          <span className="sr-only">Memuat produk checkout…</span>
          <div aria-hidden="true" className="animate-pulse">
            <div className="h-6 w-24 rounded-full bg-[#E3DCCB]" />
            <div className="mt-3 h-9 w-52 rounded-xl bg-[#E3DCCB]" />
            <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-4">
                <div className="h-44 rounded-2xl bg-[#EAE3D3]" />
                <div className="h-64 rounded-2xl bg-[#EAE3D3]" />
                <div className="h-40 rounded-2xl bg-[#EAE3D3]" />
              </div>
              <div className="h-96 rounded-2xl bg-[#EAE3D3]" />
            </div>
          </div>
        </div>
      </CustomerShell>
    );
  }

  if (productsQuery.isError) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-lg font-extrabold text-[#17231F]">Gagal memuat produk checkout</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Pastikan backend berjalan, lalu coba lagi. Isi keranjangmu tetap tersimpan di
              perangkat ini.
            </p>
            <button
              type="button"
              onClick={() => void productsQuery.refetch()}
              className="mt-6 inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1 text-sm font-bold text-[#0F766E] transition hover:underline"
        >
          <ChevronLeft size={16} aria-hidden="true" />{' '}
          {sourceProduct ? 'Kembali ke Detail Produk' : 'Kembali ke keranjang'}
        </Link>
        <h1 className="font-display mt-2 text-2xl font-semibold text-[#17231F] md:text-3xl">Checkout</h1>

        {lines.length === 0 ? (
          <div className="mt-6 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
              <ShoppingBag size={28} aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-[#17231F]">Tidak ada produk untuk checkout</h2>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Tambahkan produk ke keranjang dulu, lalu centang produknya dan lanjut ke checkout.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/keranjang"
                className="inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Ke Keranjang
              </Link>
              <Link
                to="/"
                className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/25 transition hover:bg-[#F1E8D8]"
              >
                Mulai Belanja
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
            <div className="min-w-0 space-y-4">
              {/* Metode pengiriman: pilih Ambil di Toko atau Diantar ke Alamat lewat tombol Ganti */}
              <section
                id="checkout-delivery-card"
                aria-label="Metode pengiriman"
                className="scroll-mt-24 rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB]"
              >
                <h2 className="text-[11px] font-bold tracking-[0.14em] text-[#68766E] uppercase">
                  Metode Pengiriman
                </h2>
                <div className="mt-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-bold text-[#17231F]">
                      {fulfillment === 'ambil' ? (
                        <>
                          <Store size={15} className="shrink-0 text-[#00AA13]" aria-hidden="true" />
                          Ambil di Toko
                        </>
                      ) : (
                        <>
                          <MapPin size={15} className="shrink-0 text-[#00AA13]" aria-hidden="true" />
                          <span className="truncate">
                            {selectedAddress?.label?.trim() || 'Rumah'} • {recipientDisplayName}
                          </span>
                        </>
                      )}
                    </p>
                    {fulfillment === 'ambil' ? (
                      <p className="mt-1 text-sm leading-relaxed text-[#44554D]">{deliveryCardLine}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFulfillmentPicker((value) => !value)}
                    aria-expanded={showFulfillmentPicker}
                    className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold text-[#0F766E] ring-1 ring-[#E6DCCB] transition hover:bg-[#F1E8D8]"
                  >
                    Ganti
                  </button>
                </div>

                {showFulfillmentPicker ? (
                  <div
                    className="mt-4 grid gap-2 sm:grid-cols-2"
                    role="radiogroup"
                    aria-label="Pilih cara mendapatkan pesanan"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={fulfillment === 'ambil'}
                      onClick={() => chooseFulfillment('ambil')}
                      className={`flex items-start gap-3 rounded-xl p-4 text-left ring-1 transition ${
                        fulfillment === 'ambil'
                          ? 'bg-emerald-50 ring-[#0F766E]'
                          : 'bg-white ring-[#E6DCCB] hover:ring-[#0F766E]/60'
                      }`}
                    >
                      <Store size={20} className="mt-0.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                      <span>
                        <span className="block text-sm font-bold text-[#17231F]">Ambil di Toko</span>
                        <span className="mt-0.5 block text-[13px] leading-relaxed text-[#68766E]">
                          Gratis — ambil langsung di toko, tanpa alamat pengiriman.
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={fulfillment === 'antar'}
                      onClick={() => chooseFulfillment('antar')}
                      className={`flex items-start gap-3 rounded-xl p-4 text-left ring-1 transition ${
                        fulfillment === 'antar'
                          ? 'bg-emerald-50 ring-[#0F766E]'
                          : 'bg-white ring-[#E6DCCB] hover:ring-[#0F766E]/60'
                      }`}
                    >
                      <Truck size={20} className="mt-0.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                      <span>
                        <span className="block text-sm font-bold text-[#17231F]">Diantar ke Alamat</span>
                        <span className="mt-0.5 block text-[13px] leading-relaxed text-[#68766E]">
                          Bayar di muka dulu, pesanan diantar ke alamat dari profilmu.
                        </span>
                      </span>
                    </button>
                  </div>
                ) : null}

                {fulfillment === 'antar' && savedAddresses.length > 0 ? (
                  <div
                    className="mt-4 space-y-2"
                    role="radiogroup"
                    aria-label="Pilih alamat pengiriman"
                  >
                    {savedAddresses.map((addr) => {
                      const selected = addr.id === selectedAddress?.id;
                      const line = [
                        addr.recipientName?.trim(),
                        formatSavedAddress(addr),
                        addr.phone?.trim(),
                      ]
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setSelectedAddressId(addr.id);
                            setCheckoutError(null);
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl p-4 text-left ring-1 transition ${
                            selected
                              ? 'bg-emerald-50 ring-[#00AA13]'
                              : 'bg-white ring-[#E6DCCB] hover:ring-[#9AA79D]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-1 ${
                              selected ? 'ring-[#00AA13]' : 'ring-[#C9C2B2]'
                            }`}
                          >
                            {selected ? (
                              <span className="h-2.5 w-2.5 rounded-full bg-[#00AA13]" />
                            ) : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-sm font-bold text-[#17231F]">
                              <MapPin
                                size={14}
                                className={`shrink-0 ${selected ? 'text-[#00AA13]' : 'text-[#9AA79D]'}`}
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {addr.label?.trim() || 'Rumah'} •{' '}
                                {addr.recipientName?.trim() || session?.name?.trim() || 'Penerima'}
                              </span>
                            </span>
                            <span className="mt-0.5 block text-[13px] leading-relaxed text-[#44554D]">
                              {line}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {fulfillment === 'antar' && savedAddresses.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
                    Kamu belum punya alamat tersimpan.{' '}
                    <Link to="/profil?tab=alamat" className="font-bold hover:underline">
                      Tambah alamat dulu di profil
                    </Link>{' '}
                    untuk pengantaran — atau pilih “Ambil di Toko” agar tidak perlu alamat.
                  </p>
                ) : null}

                {checkoutError ? (
                  <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">
                    {checkoutError}
                  </p>
                ) : null}
              </section>

              {/* Produk per toko */}
              {groups.map((group) => {
                const shopNote = notesByShop[group.shopId] ?? '';
                return (
                  <section
                    key={group.shopId}
                    aria-label={`Produk dari toko ${group.shopName}`}
                    className="rounded-2xl bg-white ring-1 ring-[#E6DCCB]"
                  >
                    <div className="flex items-center gap-2 px-4 pt-4 sm:px-5">
                      <BadgeCheck
                        size={18}
                        className="shrink-0 fill-[#7C3AED] text-white"
                        aria-label="Toko terverifikasi"
                      />
                      <h2 className="truncate text-sm font-bold text-[#17231F] sm:text-base">
                        {group.shopName}
                      </h2>
                    </div>

                    <div className="px-4 pt-3 pb-4 sm:px-5">
                      {group.lines.map(({ product, flashSale, unitPrice, quantity, lineTotal }, lineIndex) => (
                        <div
                          key={product.id}
                          className={lineIndex > 0 ? 'mt-4 border-t border-[#F3EFE6] pt-4' : ''}
                        >
                          <div className="flex gap-3">
                            <ProductImage
                              src={product.image}
                              alt={product.name}
                              seed={product.id}
                              className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-[#E6DCCB] sm:h-20 sm:w-20"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start gap-3">
                                <h3 className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-medium text-[#17231F]">
                                  {product.name}
                                </h3>
                                <p className="shrink-0 text-right text-sm font-bold whitespace-nowrap text-[#17231F]">
                                  {quantity} × {formatRupiah(unitPrice)}
                                  {flashSale ? (
                                    <span className="block text-xs font-semibold text-[#9AA08F] line-through">
                                      {formatRupiah(flashSale.originalPrice)}
                                    </span>
                                  ) : null}
                                </p>
                              </div>
                              <p className="mt-0.5 truncate text-[13px] text-[#68766E]">
                                {product.category}
                              </p>
                              {quantity > 1 ? (
                                <p className="mt-0.5 text-[13px] font-semibold text-[#17231F]">
                                  Subtotal {formatRupiah(lineTotal)}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ))}

                      <div className="mt-4 ml-[76px] sm:ml-[92px]">
                        <div className="rounded-lg border border-[#E6DCCB] px-4 py-3">
                          <p className="text-sm font-bold text-[#17231F]">
                            {fulfillment === 'ambil' ? 'Ambil di Toko (Gratis)' : 'Diantar ke Alamat'}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-[#68766E]">
                            {fulfillment === 'ambil'
                              ? 'Ambil langsung di toko tempat produk ini.'
                              : 'Diantar ke alamat pengirimanmu dari profil.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-3 sm:px-5">
                      <div className="ml-[76px] border-t border-[#F3EFE6] pt-3 sm:ml-[92px]">
                        <div className="flex items-center gap-2">
                          <NotebookPen size={16} className="shrink-0 text-[#68766E]" aria-hidden="true" />
                          {focusedNoteShopId === group.shopId || shopNote.trim().length > 0 ? (
                            <>
                              <label className="sr-only" htmlFor={`checkout-note-${group.shopId}`}>
                                Catatan untuk {group.shopName}
                              </label>
                              <input
                                id={`checkout-note-${group.shopId}`}
                                type="text"
                                maxLength={300}
                                value={shopNote}
                                onFocus={() => setFocusedNoteShopId(group.shopId)}
                                onBlur={() => setFocusedNoteShopId(null)}
                                onChange={(event) =>
                                  setNotesByShop((prev) => ({
                                    ...prev,
                                    [group.shopId]: event.target.value,
                                  }))
                                }
                                placeholder="1 catatan berlaku buat 1 pesanan. Jangan masukin data pribadi, ya."
                                className="min-w-0 flex-1 bg-transparent text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:outline-none"
                              />
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => focusShopNote(group.shopId)}
                              className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-[#17231F]"
                            >
                              Kasih Catatan
                            </button>
                          )}
                          <span className="shrink-0 text-xs text-[#9AA79D]">{shopNote.length}/300</span>
                          <ChevronRight size={15} className="shrink-0 text-[#9AA79D]" aria-hidden="true" />
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Metode pembayaran + ringkasan (kolom kanan) */}
            <aside
              aria-label="Metode pembayaran dan ringkasan"
              className="overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6DCCB] lg:sticky lg:top-24"
            >
              <div className="flex items-center justify-between gap-3 px-5 pt-5">
                <h2 className="text-base font-bold text-[#17231F]">Metode Pembayaran</h2>
                <button
                  type="button"
                  onClick={() => setPaymentExpanded((value) => !value)}
                  className="shrink-0 text-sm font-bold text-[#00AA13] transition hover:underline"
                >
                  {paymentExpanded ? 'Tampilkan Lebih Sedikit' : 'Lihat Semua'}
                </button>
              </div>

              <div className={paymentExpanded ? '' : 'max-h-[340px] overflow-y-auto'}>
                <p className="px-5 pt-3 pb-1 text-[11px] font-bold tracking-[0.14em] text-[#9AA79D] uppercase">
                  E-Wallet
                </p>
                <PaymentOptionRow
                  selected={paymentSelection === 'gopay'}
                  onSelect={() => setPaymentSelection('gopay')}
                  leading={
                    <img src="/payment-logos/gopay.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="GoPay"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'ovo'}
                  onSelect={() => setPaymentSelection('ovo')}
                  leading={
                    <img src="/payment-logos/ovo.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="OVO"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'dana'}
                  onSelect={() => setPaymentSelection('dana')}
                  leading={
                    <img src="/payment-logos/dana.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="DANA"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'shopeepay'}
                  onSelect={() => setPaymentSelection('shopeepay')}
                  leading={
                    <img src="/payment-logos/shopeepay.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="ShopeePay"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'qris'}
                  onSelect={() => setPaymentSelection('qris')}
                  leading={
                    <img src="/payment-logos/qris.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="QRIS"
                  desc="Semua e-wallet & mobile banking"
                />

                <p className="px-5 pt-4 pb-1 text-[11px] font-bold tracking-[0.14em] text-[#9AA79D] uppercase">
                  Bank Transfer
                </p>
                <PaymentOptionRow
                  selected={paymentSelection === 'va-bca'}
                  onSelect={() => setPaymentSelection('va-bca')}
                  leading={
                    <img src="/payment-logos/bca.png" alt="" draggable={false} className="max-h-5 w-auto max-w-10 object-contain" />
                  }
                  title="BCA Virtual Account"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'va-bri'}
                  onSelect={() => setPaymentSelection('va-bri')}
                  leading={
                    <img src="/payment-logos/bri.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="BRI Virtual Account"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'va-mandiri'}
                  onSelect={() => setPaymentSelection('va-mandiri')}
                  leading={
                    <img src="/payment-logos/mandiri.png" alt="" draggable={false} className="max-h-6 w-auto max-w-10 object-contain" />
                  }
                  title="Mandiri Virtual Account"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'va-bni'}
                  onSelect={() => setPaymentSelection('va-bni')}
                  leading={
                    <img src="/payment-logos/bni.png" alt="" draggable={false} className="max-h-5 w-auto max-w-10 object-contain" />
                  }
                  title="BNI Virtual Account"
                />
                <PaymentOptionRow
                  selected={paymentSelection === 'transfer'}
                  onSelect={() => setPaymentSelection('transfer')}
                  leading={<Landmark size={22} className="text-[#0F766E]" aria-hidden="true" />}
                  title="Transfer Manual"
                  desc="Transfer manual ke rekening toko"
                />

                <p className="px-5 pt-4 pb-1 text-[11px] font-bold tracking-[0.14em] text-[#9AA79D] uppercase">
                  Pembayaran di Toko
                </p>
                <PaymentOptionRow
                  selected={paymentSelection === 'tunai'}
                  disabled={fulfillment === 'antar'}
                  onSelect={() => setPaymentSelection('tunai')}
                  leading={<Banknote size={22} className="text-[#0F766E]" aria-hidden="true" />}
                  title="Tunai di Toko"
                  desc={
                    fulfillment === 'antar'
                      ? 'Hanya untuk ambil di toko'
                      : 'Bayar tunai di kasir saat pengambilan'
                  }
                />
                <div className="pb-2" />
              </div>

              <div className="border-t border-[#F3EFE6] px-5 py-4">
                <dl className="space-y-2 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[#68766E]">Subtotal ({totalQuantity} item)</dt>
                    <dd className="font-bold whitespace-nowrap text-[#17231F]">
                      {formatRupiah(subtotal + discountTotal)}
                    </dd>
                  </div>
                  {discountTotal > 0 ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#68766E]">Diskon Barang</dt>
                      <dd className="font-bold whitespace-nowrap text-[#00AA13]">
                        −{formatRupiah(discountTotal)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[#68766E]">Pengiriman</dt>
                    <dd
                      className={`font-bold whitespace-nowrap ${
                        fulfillment === 'ambil' ? 'text-[#00AA13]' : 'text-[#17231F]'
                      }`}
                    >
                      {fulfillment === 'ambil' ? 'Gratis' : '—'}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-dashed border-[#E6DCCB] pt-3">
                  <span className="text-sm font-bold text-[#17231F]">Total Tagihan</span>
                  <span className="text-lg font-extrabold whitespace-nowrap text-[#17231F]">
                    {formatRupiah(subtotal)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCreateOrder()}
                  disabled={payingOnline || submitting}
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#00AA13] text-sm font-bold text-white transition hover:bg-[#00930f] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting || payingOnline ? (
                    <>
                      <Loader2 size={17} className="animate-spin" aria-hidden="true" />{' '}
                      {paymentCategory === 'online' ? 'Membuka pembayaran…' : 'Membuat pesanan…'}
                    </>
                  ) : paymentCategory === 'online' ? (
                    <>
                      <ShieldCheck size={17} aria-hidden="true" /> Bayar Sekarang
                    </>
                  ) : (
                    'Buat Pesanan'
                  )}
                </button>
                <p className="mt-2 text-center text-xs leading-relaxed text-[#68766E]">
                  {paymentCategory === 'tunai'
                    ? 'Bayar tunai di kasir saat mengambil pesanan.'
                    : paymentCategory === 'online'
                      ? 'Selesaikan pembayaran online dalam 24 jam setelah pesanan dibuat.'
                      : 'Pesanan diproses setelah pembayaran transfer terkonfirmasi toko.'}
                </p>
                <p className="mt-1 text-center text-[11px] leading-relaxed text-[#9AA79D]">
                  Dengan melanjutkan, kamu menyetujui syarat &amp; ketentuan Lapaku.
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}

function PaymentOptionRow({
  selected,
  disabled = false,
  onSelect,
  leading,
  title,
  desc,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  leading: ReactNode;
  title: string;
  desc?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={`flex w-full items-center gap-3 px-5 py-3 text-left transition ${
        disabled ? 'cursor-not-allowed opacity-45' : 'hover:bg-[#FAF7F1]'
      }`}
    >
      <span className="flex w-10 shrink-0 items-center justify-center">{leading}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-[#17231F]">{title}</span>
        {desc ? <span className="block truncate text-xs text-[#68766E]">{desc}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-1 ${
          selected ? 'ring-[#00AA13]' : 'ring-[#C9C2B2]'
        }`}
      >
        {selected ? <span className="h-2.5 w-2.5 rounded-full bg-[#00AA13]" /> : null}
      </span>
    </button>
  );
}
