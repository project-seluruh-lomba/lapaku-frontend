import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Banknote,
  Check,
  ChevronRight,
  Flag,
  Landmark,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Star,
  Store,
  TicketPercent,
  UserPlus,
  X,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import {
  ProductCard,
  ProductImage,
  RatingBadge,
  RatingStars,
  StockBadge,
  formatRupiah,
  getFlashSale,
} from '../../components/customer/ui';
import {
  MAX_QUANTITY_PER_PRODUCT,
  addCustomerToCart,
  saveCheckoutSelection,
} from '../../lib/customer/cart';
import { customerOrdersApi, publicStorefrontApi, reviewsApi } from '../../lib/api/services';
import type { CloudinarySign } from '../../lib/api/types';
import { apiErrorMessage, apiErrorStatus } from '../../lib/customer/api-error';
import { useShopFollowing } from '../../lib/customer/useShopFollowing';
import {
  fetchAllPublicProducts,
  mapPublicProduct,
} from '../../lib/customer/public-catalog';
import type { DemoReview, DemoShop } from '../../lib/customer/demo-data';

/** Ringkasan jumlah ala referensi toko: 950, 1,5 rb, 1,5 jt. */
function formatCompactCount(count: number) {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb`;
  }
  return count.toLocaleString('id-ID');
}

/** Waktu ulasan relatif ala Indonesia: "baru saja", "3 jam lalu", dst. */
function formatReviewTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'baru saja';
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso),
  );
}

/** Unggah foto ulasan langsung ke Cloudinary memakai sign dari backend (P18). */
async function uploadReviewPhoto(file: File, sign: CloudinarySign): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sign.apiKey);
  form.append('timestamp', String(sign.timestamp));
  form.append('signature', sign.signature);
  form.append('folder', sign.folder);
  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error('Gagal mengunggah foto ulasan. Periksa koneksi lalu coba lagi.');
  }
  const payload = (await response.json().catch(() => null)) as {
    secure_url?: string;
    error?: { message?: string };
  } | null;
  if (!response.ok || !payload?.secure_url) {
    throw new Error(payload?.error?.message || 'Gagal mengunggah foto ulasan ke Cloudinary.');
  }
  return payload.secure_url;
}

export default function CustomerProductDetailPage() {
  const { slug, id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  // Produk + toko dari API publik backend berdasarkan slug toko dan id produk.
  const productQuery = useQuery({
    queryKey: ['public-product', slug, id],
    queryFn: () => publicStorefrontApi.shopProduct(slug ?? '', id ?? ''),
    enabled: Boolean(slug && id),
  });
  const shopQuery = useQuery({
    queryKey: ['public-shop', slug],
    queryFn: () => publicStorefrontApi.shop(slug ?? ''),
    enabled: Boolean(slug),
  });
  const relatedQuery = useQuery({
    queryKey: ['public-products'],
    queryFn: () => fetchAllPublicProducts(),
  });
  const apiProduct = productQuery.data ?? null;
  // Slug toko dan id produk di URL wajib cocok dengan produk dari server.
  // Backend menolak slug yang tidak cocok (404 "Produk tidak ditemukan"); guard ini
  // mencegah produk toko lain tampil hanya karena id-nya cocok bila respons berubah.
  const productMatchesUrl = Boolean(
    apiProduct && apiProduct.id === id && apiProduct.shop.slug === slug,
  );
  const product = apiProduct && productMatchesUrl ? mapPublicProduct(apiProduct) : null;
  // Status error query produk: 404 = produk tidak ada; selain itu gangguan server/jaringan.
  const productErrorStatus = apiErrorStatus(productQuery.error);
  const categorySlug = apiProduct?.category?.slug;
  // Ulasan asli dari backend (P18/B11): daftar publik + ringkasan rating.
  const reviewsQuery = useQuery({
    queryKey: ['product-reviews', slug, id],
    queryFn: () => reviewsApi.listForProduct(slug ?? '', id ?? ''),
    enabled: Boolean(slug && id),
  });
  const productReviews: DemoReview[] = (reviewsQuery.data?.data ?? []).map((review) => ({
    id: review.id,
    productId: review.productId,
    maskedName: review.maskedName,
    stars: review.rating,
    text: review.comment ?? '',
    image: review.imageUrl ?? undefined,
    timeLabel: formatReviewTime(review.createdAt),
  }));
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [reported, setReported] = useState<string[]>([]);
  // Status mengikuti toko dari server per akun (hook bersama halaman toko).
  const {
    session,
    following,
    isLoading: followingLoading,
    isPending: followPending,
    error: followError,
    toggle: handleToggleFollow,
  } = useShopFollowing(slug, `/toko/${slug ?? ''}/produk/${id ?? ''}`);
  // Modal ajakan daftar/masuk saat tamu menekan "Pesan Sekarang".
  const [showGuestOrderModal, setShowGuestOrderModal] = useState(false);
  const registerLinkRef = useRef<HTMLAnchorElement | null>(null);

  // Form tulis ulasan (P18): hanya dari pesanan selesai milik sendiri.
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhoto, setReviewPhoto] = useState<File | null>(null);
  const [reviewPhotoPreview, setReviewPhotoPreview] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const completedOrdersQuery = useQuery({
    queryKey: ['customer-orders', 'selesai-untuk-ulasan'],
    queryFn: () => customerOrdersApi.listMine({ status: 'selesai', limit: 50 }),
    enabled: Boolean(session && showReviewForm),
  });
  const eligibleOrder =
    (completedOrdersQuery.data?.data ?? []).find((order) =>
      order.items.some((item) => item.productId === id),
    ) ?? null;

  const productPath = `/toko/${slug ?? ''}/produk/${id ?? ''}`;

  function clearReviewPhoto() {
    if (reviewPhotoPreview) URL.revokeObjectURL(reviewPhotoPreview);
    setReviewPhoto(null);
    setReviewPhotoPreview(null);
  }

  function handleWriteReviewClick() {
    if (!session) {
      navigate(`/masuk?next=${encodeURIComponent(productPath)}`);
      return;
    }
    setReviewError(null);
    setReviewSuccess(false);
    setShowReviewForm((current) => !current);
  }

  async function handleSubmitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || submittingReview) return;
    if (reviewRating < 1) {
      setReviewError('Pilih rating bintang dulu ya.');
      return;
    }
    if (!eligibleOrder) {
      setReviewError(
        'Kamu belum punya pesanan selesai untuk produk ini. Ulasan hanya dari pesanan yang sudah selesai.',
      );
      return;
    }
    setSubmittingReview(true);
    setReviewError(null);
    try {
      let imageUrl: string | undefined;
      if (reviewPhoto) {
        const sign = await reviewsApi.signUpload();
        imageUrl = await uploadReviewPhoto(reviewPhoto, sign);
      }
      await reviewsApi.create({
        orderId: eligibleOrder.id,
        productId: product.id,
        rating: reviewRating,
        ...(reviewComment.trim() ? { comment: reviewComment.trim() } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      });
      setReviewSuccess(true);
      setShowReviewForm(false);
      setReviewRating(0);
      setReviewComment('');
      clearReviewPhoto();
      void queryClient.invalidateQueries({ queryKey: ['product-reviews', slug, id] });
      void queryClient.invalidateQueries({ queryKey: ['public-product', slug, id] });
      void queryClient.invalidateQueries({ queryKey: ['public-products'] });
    } catch (error) {
      setReviewError(apiErrorMessage(error, 'Gagal mengirim ulasan. Coba lagi.'));
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleReportReview(reviewId: string) {
    if (reported.includes(reviewId)) return;
    if (!session) {
      navigate(`/masuk?next=${encodeURIComponent(productPath)}`);
      return;
    }
    setReportError(null);
    try {
      await reviewsApi.report(reviewId);
      setReported((prev) => (prev.includes(reviewId) ? prev : [...prev, reviewId]));
    } catch (error) {
      setReportError(apiErrorMessage(error, 'Gagal melaporkan ulasan. Coba lagi.'));
    }
  }

  // Pintu masuk dari detail pesanan selesai: /.../produk/:id#ulasan-produk membuka form.
  useEffect(() => {
    if (location.hash === '#ulasan-produk' && session) {
      setShowReviewForm(true);
    }
  }, [location.hash, session]);

  // Umpan balik tombol sesaat, lalu kembali ke keadaan biasa.
  useEffect(() => {
    if (!added) return;
    const id = window.setTimeout(() => setAdded(false), 2000);
    return () => window.clearTimeout(id);
  }, [added]);

  // Pindah produk (mis. dari rekomendasi) mulai lagi dari jumlah & foto pertama.
  useEffect(() => {
    setQuantity(1);
    setAdded(false);
    setGalleryIndex(0);
    setShowGuestOrderModal(false);
    setReported([]);
    setShowReviewForm(false);
    setReviewRating(0);
    setReviewComment('');
    clearReviewPhoto();
    setReviewError(null);
    setReviewSuccess(false);
    setReportError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, id]);

  // Modal ajakan daftar: kunci scroll body, tutup dengan Escape, fokus ke CTA utama.
  useEffect(() => {
    if (!showGuestOrderModal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => registerLinkRef.current?.focus(), 60);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowGuestOrderModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [showGuestOrderModal]);

  const maxQty = product ? Math.min(MAX_QUANTITY_PER_PRODUCT, product.stock) : 0;

  // Jumlah yang sudah dipilih tidak boleh melampaui batas terbaru (1–99 & stok).
  useEffect(() => {
    if (maxQty > 0 && quantity > maxQty) setQuantity(maxQty);
  }, [maxQty, quantity]);
  // Ringkasan rating: utamakan meta daftar ulasan, cadangan agregat produk.
  const reviewMeta = reviewsQuery.data?.meta;
  const displayRatingAvg = reviewMeta ? reviewMeta.average : (product?.ratingAvg ?? 0);
  const displayRatingCount = reviewMeta ? reviewMeta.total : (product?.ratingCount ?? 0);
  const displayDistribution =
    reviewMeta && reviewMeta.distribution.length === 5
      ? reviewMeta.distribution
      : (product?.ratingDistribution ?? [0, 0, 0, 0, 0]);
  const totalDistribution = displayDistribution.reduce((sum, value) => sum + value, 0);
  // Hanya foto asli unggahan pemilik (tanpa URL kosong/acak). Bila produk
  // belum punya foto, galeri kosong dan area utama menampilkan placeholder.
  const gallery = product
    ? [...new Set([product.image, ...product.gallery].filter((src) => Boolean(src)))]
    : [];
  const outOfStock = product ? product.stock === 0 : true;
  const flashSale = product ? getFlashSale(product) : undefined;
  const unitPrice = flashSale ? flashSale.salePrice : (product?.price ?? 0);
  const totalPrice = unitPrice * quantity;
  const allPublicProducts = relatedQuery.data ?? [];
  // Rekomendasi "Pilihan lainnya untukmu": produk satu tema (kategori sama)
  // didahulukan, lalu satu toko, lalu lainnya (terlaris sebagai pengisi grid).
  const relatedProducts = product
    ? allPublicProducts
        .filter((item) => item.id !== product.id)
        .sort((a, b) => {
          const tier = (item: (typeof allPublicProducts)[number]) =>
            item.category === product.category ? 0 : item.shopId === product.shopId ? 1 : 2;
          return tier(a) - tier(b) || b.soldCount - a.soldCount;
        })
        .slice(0, 4)
    : [];

  // Info toko: dari respons detail toko; cadangan dari toko pada respons produk.
  const shopProducts = product
    ? allPublicProducts.filter((item) => item.shopId === product.shopId)
    : [];
  const shop: DemoShop = shopQuery.data
    ? {
        id: shopQuery.data.id,
        name: shopQuery.data.name,
        slug: shopQuery.data.slug,
        description: shopQuery.data.description ?? '',
        productCount: shopQuery.data.products.length,
        image: shopQuery.data.photoUrl ?? product?.image ?? '',
      }
    : {
        id: apiProduct?.shop.id ?? '',
        name: apiProduct?.shop.name ?? product?.shopName ?? '',
        slug: apiProduct?.shop.slug ?? product?.shopSlug ?? '',
        description: apiProduct?.shop.address ?? '',
        productCount: shopProducts.length,
        image: product?.image ?? '',
      };
  const shopRatingCount = shopProducts.reduce((sum, item) => sum + item.ratingCount, 0);
  const shopRatingAvg = shopRatingCount
    ? shopProducts.reduce((sum, item) => sum + item.ratingAvg * item.ratingCount, 0) / shopRatingCount
    : 0;

  function handleAddToCart() {
    if (!product || outOfStock) return;
    const qty = Math.min(Math.max(1, quantity), Math.max(1, maxQty));
    addCustomerToCart(product.id, qty, product.name, product.image, product.stock);
    setAdded(true);
  }

  /**
   * Rute checkout dengan penanda asal dari detail produk.
   * Parameter ini yang membuat halaman checkout menampilkan
   * "Kembali ke Detail Produk" (bukan "Kembali ke keranjang").
   * Ikut terbawa sebagai `next` pada alur tamu (modal -> daftar/masuk -> checkout).
   */
  const checkoutPath = `/checkout?from=produk&productId=${encodeURIComponent(product?.id ?? id ?? '')}`;

  /**
   * Pesan Sekarang (PRD P5): produk masuk keranjang lokal lalu lanjut checkout.
   * Tamu tidak dibawa ke checkout — ia melihat modal ajakan daftar/masuk dulu;
   * setelah login/register, `next` membawanya kembali ke checkout
   * dengan produk ini tetap terpilih.
   */
  function handleOrderNow() {
    if (!product || outOfStock) return;
    const qty = Math.min(Math.max(1, quantity), Math.max(1, maxQty));
    addCustomerToCart(product.id, qty, product.name, product.image, product.stock);
    saveCheckoutSelection([product.id]);
    if (!session) {
      setShowGuestOrderModal(true);
      return;
    }
    navigate(checkoutPath);
  }

  if (productQuery.isLoading) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6" role="status">
          <p className="text-sm text-[#68766E]">Memuat produk…</p>
        </div>
      </CustomerShell>
    );
  }

  // Gagal jaringan/server bukan "tidak ditemukan" — tampilkan error + coba lagi.
  if (productQuery.isError && !product && productErrorStatus !== 404) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Gagal memuat produk</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              {apiErrorMessage(
                productQuery.error,
                'Pastikan koneksi dan server berjalan, lalu coba lagi.',
              )}
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => void productQuery.refetch()}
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

  if (!product) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Produk tidak ditemukan</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Produk ini mungkin sudah tidak dijual atau alamatnya tidak benar.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/kategori/semua"
                className="inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Lihat Semua Produk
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

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 pb-28 md:px-6 md:py-10 md:pb-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[13px] font-semibold text-[#68766E]">
          <Link to="/" className="hover:text-[#0F766E]">Beranda</Link>
          <ChevronRight size={14} />
          <Link
            to={categorySlug ? `/kategori/${categorySlug}` : '/'}
            className="hover:text-[#0F766E]"
          >
            {categorySlug ? product.category : 'Produk'}
          </Link>
          <ChevronRight size={14} />
          <span className="max-w-[45vw] truncate text-[#17231F]">{product.name}</span>
        </nav>

        <div className="mt-5 grid gap-8 lg:grid-cols-2 lg:gap-12">
          {/* Galeri */}
          <div>
            <div className="relative overflow-hidden rounded-[24px] bg-[#F6F1E7] ring-1 ring-[#E6DCCB]">
              <ProductImage
                src={gallery[Math.min(galleryIndex, gallery.length - 1)] ?? ''}
                alt={product.name}
                seed={`${product.id}-${galleryIndex}`}
                className="aspect-square w-full object-cover"
              />
              <span className="absolute top-4 left-4">
                {flashSale ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#EE4D2D] to-[#C2410C] px-3 py-1.5 text-xs font-extrabold text-white shadow-md">
                    <TicketPercent size={15} aria-hidden="true" />
                    Diskon {flashSale.discountPercent}%
                  </span>
                ) : (
                  <StockBadge stock={product.stock} minStock={product.minStock} />
                )}
              </span>
            </div>
            {gallery.length > 0 ? (
            <div className="mt-3 flex w-full gap-3">
              {gallery.map((src, index) => (
                <button
                  key={`${src}-${index}`}
                  type="button"
                  onClick={() => setGalleryIndex(index)}
                  aria-label={`Foto ${index + 1} ${product.name}`}
                  aria-pressed={galleryIndex === index}
                  className={`aspect-square min-w-0 flex-1 overflow-hidden rounded-2xl bg-[#F6F1E7] ring-2 transition ${
                    galleryIndex === index ? 'ring-[#0F766E]' : 'ring-[#E6DCCB] hover:ring-[#0F766E]/50'
                  }`}
                >
                  <ProductImage src={src} alt="" seed={`${product.id}-${index}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
            ) : null}
          </div>

          {/* Info produk */}
          <div>
            {categorySlug ? (
              <Link
                to={`/kategori/${categorySlug}`}
                className="text-[11px] font-bold tracking-[0.18em] text-[#C05621] uppercase transition hover:text-[#0F766E] hover:underline"
              >
                {product.category}
              </Link>
            ) : (
              <p className="text-[11px] font-bold tracking-[0.18em] text-[#C05621] uppercase">
                {product.category}
              </p>
            )}
            <h1 className="mt-2 text-3xl leading-tight font-extrabold text-[#17231F] md:text-4xl">
              {product.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <RatingBadge avg={product.ratingAvg} count={product.ratingCount} />
              <span className="text-[#E6DCCB]">|</span>
              <span className="text-sm text-[#68766E]">
                Stok {product.stock} {product.stockUnit}
                {product.minStock ? ` · min. tampil ${product.minStock}` : ''}
              </span>
            </div>

            {flashSale ? (
              <>
                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <p className="text-4xl font-extrabold text-[#C2410C] md:text-5xl">
                    {formatRupiah(totalPrice)}
                  </p>
                  <p className="text-lg font-semibold text-[#9AA08F] line-through md:text-xl">
                    {formatRupiah(flashSale.originalPrice * quantity)}
                  </p>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#EE4D2D] to-[#C2410C] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm">
                    <TicketPercent size={14} aria-hidden="true" />
                    Diskon {flashSale.discountPercent}%
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[#68766E]">
                  {quantity > 1
                    ? `${formatRupiah(unitPrice)} per ${product.stockUnit} × ${quantity}`
                    : `per ${product.stockUnit}`}{' '}
                  ·{' '}
                  <span className="font-bold text-[#C2410C]">
                    Hemat {formatRupiah(flashSale.savings * quantity)}
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="mt-5 text-3xl font-extrabold text-[#0B3B34] md:text-4xl">
                  {formatRupiah(totalPrice)}
                </p>
                <p className="mt-1 text-sm text-[#68766E]">
                  {quantity > 1
                    ? `${formatRupiah(unitPrice)} per ${product.stockUnit} × ${quantity}`
                    : `per ${product.stockUnit}`}
                </p>
              </>
            )}

            <p className="mt-5 leading-relaxed text-[#44554D]">{product.description}</p>

            {/* Info toko — diapit garis abu samar di atas dan bawahnya */}
            <div className="mt-6 border-t border-[#E6DCCB]" aria-hidden="true" />
            <section aria-label={`Informasi toko ${shop.name}`} className="py-5">
              <div className="flex items-start gap-3 sm:gap-4">
                <ProductImage
                  src={shop.image}
                  alt=""
                  seed={shop.slug}
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-1 ring-[#E6DCCB] sm:h-16 sm:w-16"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <BadgeCheck
                      size={18}
                      className="shrink-0 fill-[#7C3AED] text-white"
                      aria-label="Toko terverifikasi"
                    />
                    <Link
                      to={`/toko/${encodeURIComponent(shop.slug || slug || '')}`}
                      className="min-w-0 truncate text-base font-bold text-[#17231F] transition hover:text-[#0F766E] hover:underline sm:text-lg"
                    >
                      {shop.name}
                    </Link>
                  </div>
                  {shopRatingCount > 0 ? (
                    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#44554D]">
                      <Star size={16} className="fill-amber-500 text-amber-500" aria-hidden="true" />
                      <span className="font-bold text-[#17231F]">
                        {shopRatingAvg.toFixed(1).replace('.', ',')}
                      </span>
                      <span className="text-[#68766E]">({formatCompactCount(shopRatingCount)})</span>
                    </p>
                  ) : (
                    <p className="mt-1.5 text-sm text-[#68766E]">Belum ada penilaian toko</p>
                  )}
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-[#44554D]">
                    <Store size={16} className="shrink-0 text-[#68766E]" aria-hidden="true" />
                    {shop.productCount.toLocaleString('id-ID')} total barang
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  disabled={
                    Boolean(session) &&
                    (followingLoading || followPending)
                  }
                  aria-pressed={following}
                  aria-busy={Boolean(session) && (followingLoading || followPending)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center rounded-lg px-4 text-sm font-bold ring-1 transition disabled:cursor-wait disabled:opacity-70 sm:px-5 ${
                    following
                      ? 'bg-[#0B3B34] text-white ring-[#0B3B34] hover:bg-[#115E59]'
                      : 'bg-white text-[#0F766E] ring-[#0F766E] hover:bg-emerald-50'
                  }`}
                >
                  {followPending
                    ? 'Memproses…'
                    : session && followingLoading
                      ? 'Memuat…'
                      : following
                        ? 'Mengikuti'
                        : 'Ikuti'}
                </button>
              </div>
              {followError ? (
                <p role="alert" className="mt-2 text-[13px] font-semibold text-red-600">
                  {followError}
                </p>
              ) : null}
            </section>
            <div className="border-t border-[#E6DCCB]" aria-hidden="true" />

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <div className="inline-flex h-12 items-center rounded-full bg-white ring-1 ring-[#E6DCCB]">
                <button
                  type="button"
                  aria-label="Kurangi jumlah"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  className="inline-flex h-full w-12 items-center justify-center rounded-l-full text-[#17231F] disabled:text-[#C9C2B2]"
                >
                  <Minus size={18} />
                </button>
                <span className="w-10 text-center text-base font-extrabold" aria-live="polite">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Tambah jumlah"
                  disabled={quantity >= maxQty || outOfStock}
                  onClick={() => setQuantity((value) => Math.min(maxQty, value + 1))}
                  className="inline-flex h-full w-12 items-center justify-center rounded-r-full text-[#17231F] disabled:text-[#C9C2B2]"
                >
                  <Plus size={18} />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddToCart}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-[#C9C2B2] sm:flex-none sm:px-8"
              >
                {added ? <Check size={18} /> : <ShoppingBag size={18} />}
                {outOfStock ? 'Stok Habis' : added ? 'Ditambahkan ke Keranjang' : 'Tambah ke Keranjang'}
              </button>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleOrderNow}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#0F766E] px-6 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-[#C9C2B2]"
              >
                Pesan Sekarang
              </button>
            </div>
            <Link
              to={`/pelanggan/chat/${product.shopSlug}?produk=${encodeURIComponent(product.id)}`}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#0B3B34] ring-1 ring-[#E6DCCB] transition hover:bg-[#F1E8D8]"
            >
              <MessageCircle size={17} className="text-[#0F766E]" /> Chat dengan {product.shopName}
            </Link>

            <div className="mt-7 grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] sm:grid-cols-3">
              <div className="flex gap-3">
                <Banknote size={20} className="mt-0.5 shrink-0 text-[#0F766E]" />
                <p className="text-sm leading-snug">
                  <span className="block font-bold text-[#17231F]">Tunai</span>
                  <span className="text-[#68766E]">Di kasir, khusus ambil di toko</span>
                </p>
              </div>
              <div className="flex gap-3">
                <Landmark size={20} className="mt-0.5 shrink-0 text-[#0F766E]" />
                <p className="text-sm leading-snug">
                  <span className="block font-bold text-[#17231F]">Transfer Manual</span>
                  <span className="text-[#68766E]">Di muka ke rekening toko</span>
                </p>
              </div>
              <div className="flex gap-3">
                <QrCode size={20} className="mt-0.5 shrink-0 text-[#0F766E]" />
                <p className="text-sm leading-snug">
                  <span className="block font-bold text-[#17231F]">Online QRIS/VA</span>
                  <span className="text-[#68766E]">via Midtrans, batas 24 jam</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Rating & ulasan */}
        <section className="mt-12 md:mt-16" aria-labelledby="ulasan-produk">
          <h2 id="ulasan-produk" className="font-display text-2xl font-semibold text-[#17231F] md:text-3xl">
            Rating &amp; Ulasan
          </h2>

          <div className="mt-5 grid gap-6 lg:grid-cols-[320px_1fr]">
            <div className="h-fit rounded-2xl bg-white p-6 ring-1 ring-[#E6DCCB]">
              {displayRatingCount > 0 ? (
                <>
                  <p className="flex items-end gap-2">
                    <span className="text-5xl font-extrabold text-[#17231F]">
                      {displayRatingAvg.toFixed(1).replace('.', ',')}
                    </span>
                    <span className="pb-1.5 text-sm text-[#68766E]">/ 5,0</span>
                  </p>
                  <p className="mt-2">
                    <RatingStars value={displayRatingAvg} size={18} />
                  </p>
                  <p className="mt-1 text-sm text-[#68766E]">{displayRatingCount} ulasan pembeli</p>
                  <ul className="mt-5 space-y-2">
                    {displayDistribution.map((count, index) => {
                      const stars = 5 - index;
                      const pct = totalDistribution ? Math.round((count / totalDistribution) * 100) : 0;
                      return (
                        <li key={stars} className="flex items-center gap-2 text-xs font-semibold text-[#68766E]">
                          <span className="inline-flex w-8 items-center gap-0.5">
                            {stars} <Star size={11} className="fill-amber-500 text-amber-500" />
                          </span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#EDE6D6]">
                            <span className="block h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="w-10 text-right">{count}</span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="text-sm leading-relaxed text-[#68766E]">
                  Belum ada penilaian untuk produk ini. Jadilah pembeli pertama yang memberi ulasan
                  setelah pesananmu selesai.
                </p>
              )}
              <button
                type="button"
                onClick={handleWriteReviewClick}
                className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#0B3B34] px-5 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Tulis Ulasan
              </button>
              <p className="mt-2 text-center text-[11px] leading-relaxed text-[#9AA79D]">
                Hanya untuk pembeli dengan pesanan selesai (antar: sesudah konfirmasi diterima).
              </p>

              {reviewSuccess ? (
                <p
                  role="status"
                  className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-center text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200"
                >
                  Terima kasih! Ulasanmu sudah terkirim.
                </p>
              ) : null}

              {showReviewForm ? (
                <form
                  onSubmit={handleSubmitReview}
                  className="mt-4 space-y-3 border-t border-[#EFE7D7] pt-4"
                >
                  <div>
                    <p className="text-xs font-bold text-[#17231F]">Rating kamu</p>
                    <div className="mt-1.5 flex items-center gap-1" role="radiogroup" aria-label="Rating bintang">
                      {[1, 2, 3, 4, 5].map((stars) => (
                        <button
                          key={stars}
                          type="button"
                          role="radio"
                          aria-checked={reviewRating === stars}
                          aria-label={`${stars} bintang`}
                          onClick={() => setReviewRating(stars)}
                          className="rounded-full p-1 transition hover:bg-[#F1E8D8]"
                        >
                          <Star
                            size={26}
                            className={
                              stars <= reviewRating
                                ? 'fill-amber-500 text-amber-500'
                                : 'text-[#D8CDB4]'
                            }
                          />
                        </button>
                      ))}
                      {reviewRating > 0 ? (
                        <span className="ml-1 text-xs font-bold text-[#44554D]">{reviewRating}/5</span>
                      ) : null}
                    </div>
                  </div>

                  <label className="block">
                    <span className="text-xs font-bold text-[#17231F]">Cerita pengalamanmu (opsional)</span>
                    <textarea
                      value={reviewComment}
                      onChange={(event) => setReviewComment(event.target.value)}
                      maxLength={1000}
                      rows={4}
                      placeholder="Ceritakan rasa, kualitas, dan pengalaman berbelanjamu…"
                      className="mt-1.5 w-full resize-none rounded-xl border border-[#E3DCCB] bg-white px-3.5 py-2.5 text-sm text-[#17231F] outline-none placeholder:text-[#9AA79D] focus:border-[#C05621] focus:ring-2 focus:ring-[#C05621]/25"
                    />
                    <span className="mt-1 block text-right text-[11px] text-[#9AA79D]">
                      {reviewComment.length}/1000
                    </span>
                  </label>

                  <div>
                    <span className="text-xs font-bold text-[#17231F]">Foto ulasan (opsional)</span>
                    {reviewPhotoPreview ? (
                      <div className="mt-1.5 flex items-center gap-3">
                        <img
                          src={reviewPhotoPreview}
                          alt="Pratinjau foto ulasan"
                          className="h-20 w-20 rounded-xl object-cover ring-1 ring-[#E6DCCB]"
                        />
                        <button
                          type="button"
                          onClick={clearReviewPhoto}
                          className="text-xs font-bold text-red-600 hover:underline"
                        >
                          Hapus foto
                        </button>
                      </div>
                    ) : (
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="Unggah foto ulasan"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          if (!file) return;
                          if (!file.type.startsWith('image/')) {
                            setReviewError('Foto harus berupa gambar.');
                            return;
                          }
                          if (file.size > 5 * 1024 * 1024) {
                            setReviewError('Foto ulasan maksimal 5 MB.');
                            return;
                          }
                          setReviewError(null);
                          setReviewPhoto(file);
                          setReviewPhotoPreview(URL.createObjectURL(file));
                        }}
                        className="mt-1.5 block w-full text-xs text-[#44554D] file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-[#F1E8D8] file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-[#0B3B34] hover:file:bg-[#E9DFC9]"
                      />
                    )}
                  </div>

                  {completedOrdersQuery.isLoading ? (
                    <p className="text-xs text-[#68766E]" role="status">
                      Memeriksa pesanan selesaimu…
                    </p>
                  ) : !eligibleOrder ? (
                    <p className="rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-amber-900 ring-1 ring-amber-200">
                      Kamu belum punya pesanan selesai untuk produk ini, jadi belum bisa
                      menulis ulasan. Selesaikan pesanan dulu ya.
                    </p>
                  ) : null}

                  {reviewError ? (
                    <div role="alert" className="space-y-1.5">
                      <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                        {reviewError}
                      </p>
                      {/verifikasi nomor HP/i.test(reviewError) ? (
                        <Link
                          to={`/pelanggan/profil/no-hp?next=${encodeURIComponent(productPath)}`}
                          className="inline-block text-xs font-bold text-[#0F766E] hover:underline"
                        >
                          Lengkapi verifikasi nomor HP →
                        </Link>
                      ) : null}
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={
                      submittingReview || reviewRating < 1 || (!eligibleOrder && !completedOrdersQuery.isLoading)
                    }
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#C05621] px-5 text-sm font-bold text-white transition hover:bg-[#9C4218] disabled:cursor-not-allowed disabled:bg-[#E8E2D2] disabled:text-[#9AA79D]"
                  >
                    {submittingReview ? (
                      <>
                        <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Mengirim…
                      </>
                    ) : (
                      'Kirim Ulasan'
                    )}
                  </button>
                </form>
              ) : null}
            </div>

            <div className="space-y-4">
              {reportError ? (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 ring-1 ring-red-200"
                >
                  {reportError}
                </p>
              ) : null}
              {reviewsQuery.isLoading ? (
                <div className="rounded-2xl border border-dashed border-[#D8CDB4] bg-white/60 p-8 text-center">
                  <p className="text-sm text-[#68766E]" role="status">
                    Memuat ulasan…
                  </p>
                </div>
              ) : reviewsQuery.isError ? (
                <div className="rounded-2xl border border-dashed border-[#D8CDB4] bg-white/60 p-8 text-center">
                  <p className="text-sm font-bold text-[#17231F]">Gagal memuat ulasan.</p>
                  <button
                    type="button"
                    onClick={() => void reviewsQuery.refetch()}
                    className="mt-2 text-sm font-bold text-[#0F766E] hover:underline"
                  >
                    Coba lagi
                  </button>
                </div>
              ) : productReviews.length > 0 ? (
                productReviews.map((review) => (
                  <article key={review.id} className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB]">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F1E8D8] text-sm font-extrabold text-[#0B3B34]">
                        {review.maskedName.charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#17231F]">{review.maskedName}</p>
                        <p className="text-xs text-[#68766E]">{review.timeLabel} · Pembeli terverifikasi</p>
                      </div>
                      <span className="ml-auto">
                        <RatingStars value={review.stars} size={14} />
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-[#44554D]">{review.text}</p>
                    {review.image ? (
                      <img
                        src={review.image}
                        alt={`Foto ulasan ${review.maskedName}`}
                        loading="lazy"
                        className="mt-3 h-24 w-24 rounded-xl object-cover ring-1 ring-[#E6DCCB]"
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleReportReview(review.id)}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#68766E] transition hover:text-[#B91C1C]"
                    >
                      <Flag size={13} />
                      {reported.includes(review.id) ? 'Laporan tercatat' : 'Laporkan ulasan'}
                    </button>
                  </article>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-[#D8CDB4] bg-white/60 p-8 text-center">
                  <p className="font-bold text-[#17231F]">Belum ada ulasan untuk produk ini</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-[#68766E]">
                    Ulasan dari pembeli yang pesanannya selesai akan tampil di sini dengan nama tersamar.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Pilihan lainnya untukmu */}
        <section aria-label="Pilihan lainnya untukmu" className="mt-12 md:mt-16">
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-[#17231F] md:text-3xl">
              Pilihan lainnya untukmu
            </h2>
            <Link
              to="/#produk"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-[#0F766E] hover:text-[#115E59]"
            >
              Lihat Semua <span aria-hidden>→</span>
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      </div>

      {/* Sticky action bar ponsel */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E6DCCB] bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#68766E]">{product.name}</p>
            {flashSale ? (
              <p className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-base font-extrabold text-[#C2410C]">
                  {formatRupiah(totalPrice)}
                </span>
                <span className="text-[11px] font-semibold text-[#9AA08F] line-through">
                  {formatRupiah(flashSale.originalPrice * quantity)}
                </span>
                <span className="text-[11px] font-extrabold text-[#C2410C]">
                  −{flashSale.discountPercent}%
                </span>
              </p>
            ) : (
              <p className="text-base font-extrabold text-[#0B3B34]">{formatRupiah(totalPrice)}</p>
            )}
          </div>
          <button
            type="button"
            disabled={outOfStock}
            onClick={handleAddToCart}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#0B3B34] text-sm font-bold text-white disabled:bg-[#C9C2B2]"
          >
            {added ? <Check size={17} /> : <ShoppingBag size={17} />}
            {outOfStock ? 'Stok Habis' : 'Tambah ke Keranjang'}
          </button>
        </div>
      </div>

      {/* Modal ajakan daftar/masuk untuk tamu yang menekan "Pesan Sekarang" */}
      {showGuestOrderModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-order-modal-title"
          aria-describedby="guest-order-modal-desc"
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
        >
          <button
            type="button"
            aria-label="Tutup"
            onClick={() => setShowGuestOrderModal(false)}
            className="fixed inset-0 bg-black/50"
          />
          <div className="relative w-full max-w-[440px] rounded-t-3xl bg-white p-6 shadow-[0_24px_60px_rgba(23,35,31,0.3)] sm:rounded-3xl">
            <button
              type="button"
              onClick={() => setShowGuestOrderModal(false)}
              aria-label="Tutup"
              className="absolute top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F5F0E4] hover:text-[#17231F]"
            >
              <X size={20} aria-hidden="true" />
            </button>

            <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#CCFBF1] text-[#0F766E]">
              <UserPlus size={22} aria-hidden="true" />
            </div>
            <h2
              id="guest-order-modal-title"
              className="mt-4 pr-10 text-xl font-extrabold text-[#17231F]"
            >
              Masuk / daftar dulu, yuk!
            </h2>
            <p id="guest-order-modal-desc" className="mt-2 text-sm leading-relaxed text-[#68766E]">
              Checkout butuh akun supaya pesananmu bisa dilacak sampai selesai. Tenang — produk
              ini sudah kami simpan di keranjangmu, dan setelah masuk/daftar kamu langsung
              lanjut ke checkout.
            </p>

            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#F8FAFC] p-3 ring-1 ring-[#E6DCCB]">
              <ProductImage
                src={product.image}
                alt=""
                seed={product.id}
                className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-[#E6DCCB]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#17231F]">{product.name}</p>
                <p className="mt-0.5 text-[13px] text-[#68766E]">
                  {quantity} {product.stockUnit} × {formatRupiah(unitPrice)}
                </p>
              </div>
              <p className="shrink-0 text-sm font-extrabold text-[#0B3B34]">
                {formatRupiah(totalPrice)}
              </p>
            </div>

            <ul className="mt-4 space-y-1.5 text-[13px] text-[#44554D]">
              <li className="flex items-center gap-2">
                <Check size={15} className="shrink-0 text-[#0F766E]" aria-hidden="true" />
                Pantau status pesanan dari “pending” sampai selesai
              </li>
              <li className="flex items-center gap-2">
                <Check size={15} className="shrink-0 text-[#0F766E]" aria-hidden="true" />
                Keranjangmu tidak hilang walau baru pertama kali mendaftar
              </li>
            </ul>

            <Link
              ref={registerLinkRef}
              to={`/daftar?next=${encodeURIComponent(checkoutPath)}`}
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2"
            >
              <UserPlus size={17} aria-hidden="true" />
              Daftar Sekarang
            </Link>
            <Link
              to={`/masuk?next=${encodeURIComponent(checkoutPath)}`}
              className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#E6DCCB] transition hover:bg-[#F1E8D8]"
            >
              Sudah punya akun? Masuk
            </Link>
            <button
              type="button"
              onClick={() => setShowGuestOrderModal(false)}
              className="mt-2 h-11 w-full text-sm font-semibold text-[#68766E] transition hover:text-[#17231F]"
            >
              Nanti dulu
            </button>
            <p className="text-center text-[11px] text-[#9AA79D]">
              Produk tetap tersimpan di keranjang perangkat ini.
            </p>
          </div>
        </div>
      ) : null}
    </CustomerShell>
  );
}
