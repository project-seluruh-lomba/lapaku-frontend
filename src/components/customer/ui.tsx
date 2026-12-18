import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ImageOff, Loader2, Star, Store, Tag, TicketPercent } from 'lucide-react';
import type { DemoCategory, DemoProduct, DemoShop } from '../../lib/customer/demo-data';
import { addCustomerToCart } from '../../lib/customer/cart';

export function formatRupiah(value: number) {
  return `Rp${value.toLocaleString('id-ID')}`;
}

const categoryEmoji: Record<DemoCategory['icon'], string> = {
  coffee: '☕',
  shirt: '👕',
  home: '🏠',
  sparkles: '💄',
  food: '🍜',
  flower: '🧶',
  plant: '🌾',
  tools: '🛠️',
  all: '🛒',
  grid: '🛍️',
};

/** Ikon kategori berwarna (3D-style) yang cocok dengan tiap kategori. */
export function CategoryIcon3D({
  icon,
  className = 'text-2xl',
}: {
  icon: DemoCategory['icon'];
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`leading-none drop-shadow-[0_2px_2px_rgba(23,35,31,0.28)] ${className}`}
    >
      {categoryEmoji[icon]}
    </span>
  );
}

/**
 * Slideshow gambar bergeser mulus dengan loop tanpa jeda — mekanisme yang
 * sama dengan panel pratinjau di halaman masuk/daftar (AuthShell): strip
 * digeser `translateX`, lalu di-reset tanpa animasi saat mencapai slide
 * kloning pertama.
 */
export function ImageSlideshow({
  slides,
  intervalMs = 4500,
  className = '',
}: {
  slides: { src: string; seed: string; alt: string }[];
  intervalMs?: number;
  className?: string;
}) {
  const loopSlides = slides.length > 1 ? [...slides, slides[0]] : slides;
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideAnimate, setSlideAnimate] = useState(true);

  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setSlideAnimate(true);
      setSlideIndex((value) => value + 1);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [slides.length, intervalMs]);

  useEffect(() => {
    if (slides.length > 1 && slideIndex === loopSlides.length - 1) {
      const timeout = window.setTimeout(() => {
        setSlideAnimate(false);
        setSlideIndex(0);
        requestAnimationFrame(() => requestAnimationFrame(() => setSlideAnimate(true)));
      }, 750);
      return () => window.clearTimeout(timeout);
    }
  }, [slideIndex, loopSlides.length, slides.length]);

  if (!slides.length) return null;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div
        className={`absolute inset-0 flex h-full w-full ${
          slideAnimate ? 'transition-transform duration-700 ease-out' : 'transition-none'
        }`}
        style={{ transform: `translateX(-${slideIndex * 100}%)` }}
      >
        {loopSlides.map((slide, slideIdx) => (
          <div key={`${slide.seed}-${slideIdx}`} className="relative h-full w-full shrink-0">
            <ProductImage
              src={slide.src}
              alt={slide.alt}
              seed={slide.seed}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Info Flash Sale sebuah produk (P20), atau undefined bila produk tidak
 * sedang Flash Sale. Satu-satunya tempat rumus harga diskon dihitung —
 * dipakai kartu produk maupun halaman detail agar angkanya selalu sama.
 */
export function getFlashSale(product: DemoProduct) {
  const discountPercent = product.discountPercent;
  if (!discountPercent || discountPercent <= 0 || discountPercent >= 100) return undefined;
  if (
    product.flashSaleEndsAt &&
    new Date(product.flashSaleEndsAt).getTime() <= Date.now()
  ) {
    return undefined;
  }
  const computedSalePrice =
    Math.round(((product.price * (100 - discountPercent)) / 100 / 100)) * 100;
  const salePrice =
    typeof product.effectivePrice === 'number' && product.effectivePrice > 0
      ? product.effectivePrice
      : computedSalePrice;
  if (salePrice >= product.price) return undefined;
  return {
    discountPercent,
    originalPrice: product.price,
    salePrice,
    savings: product.price - salePrice,
    endsAt: product.flashSaleEndsAt,
  };
}

/** Jumlah terjual ringkas ala kartu produk referensi: 980, 5,3rb+, 1,5jt+. */
function formatSoldCount(count: number) {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt+`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}rb+`;
  }
  return count.toLocaleString('id-ID');
}

/**
 * Foto produk/toko. Tanpa URL (atau URL gagal dimuat) tampilkan placeholder
 * netral "Foto belum tersedia" — TIDAK PERNAH foto acak dari layanan luar,
 * agar foto jalanan/orang lain tidak muncul menggantikan foto produk asli.
 * Prop `seed` dipertahankan untuk kompatibilitas pemanggil lama, tidak dipakai.
 */
export function ProductImage({
  src,
  alt,
  seed: _seed,
  className,
}: {
  src?: string | null;
  alt: string;
  seed?: string;
  className?: string;
}) {
  // Ingat URL yang gagal dimuat; URL lain (mis. thumbnail galeri diklik)
  // tidak ikut dianggap gagal tanpa perlu sinkronisasi effect.
  const [failedUrl, setFailedUrl] = useState('');
  const failed = Boolean(src) && failedUrl === src;

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={alt ? `Foto belum tersedia: ${alt}` : 'Foto belum tersedia'}
        className={`flex items-center justify-center bg-[#F6F1E7] text-[#9AA79D] ${className ?? ''}`}
      >
        <span className="flex flex-col items-center gap-1 px-2 text-center">
          <ImageOff className="size-6 shrink-0" aria-hidden="true" />
          <span className="text-[10px] leading-tight font-semibold">Foto belum tersedia</span>
        </span>
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => setFailedUrl(src)}
    />
  );
}

export function RatingStars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Rating ${value.toFixed(1)} dari 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          className={
            star <= Math.round(value)
              ? 'fill-amber-500 text-amber-500'
              : 'fill-[#EDE6D6] text-[#EDE6D6]'
          }
        />
      ))}
    </span>
  );
}

export function RatingBadge({
  avg,
  count,
  compact = false,
}: {
  avg: number;
  count: number;
  compact?: boolean;
}) {
  if (count === 0 || avg === 0) {
    return <span className="text-xs text-[#68766E]">Belum ada penilaian</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <RatingStars value={avg} size={compact ? 12 : 14} />
      <span className="text-xs font-bold text-[#17231F]">{avg.toFixed(1).replace('.', ',')}</span>
      <span className="text-xs text-[#68766E]">({count})</span>
    </span>
  );
}

export function StockBadge({ stock, minStock }: { stock: number; minStock: number }) {
  if (stock === 0) {
    return (
      <span className="inline-flex rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200">
        Stok habis
      </span>
    );
  }
  if (stock <= minStock) {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
        Stok menipis · {stock}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
      Stok {stock}
    </span>
  );
}

export type PaymentStatusValue =
  | 'belum'
  | 'menunggu'
  | 'dibayar'
  | 'gagal'
  | 'expired'
  | 'refund';

const paymentStatusStyles: Record<PaymentStatusValue, { label: string; className: string }> = {
  belum: { label: 'Belum dibayar', className: 'bg-amber-50 text-amber-800 ring-amber-200' },
  menunggu: { label: 'Menunggu pembayaran', className: 'bg-blue-50 text-blue-700 ring-blue-200' },
  dibayar: { label: 'Dibayar', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  gagal: { label: 'Gagal', className: 'bg-red-50 text-red-700 ring-red-200' },
  expired: { label: 'Kedaluwarsa', className: 'bg-red-50 text-red-700 ring-red-200' },
  refund: { label: 'Refund', className: 'bg-violet-50 text-violet-700 ring-violet-200' },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatusValue }) {
  const style = paymentStatusStyles[status];
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${style.className}`}
    >
      {style.label}
    </span>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  actionLabel,
  href = '#',
}: {
  eyebrow?: string;
  title: string;
  actionLabel?: string;
  href?: string;
}) {
  const actionClassName =
    'hidden shrink-0 items-center gap-1 text-sm font-bold text-[#0F766E] hover:text-[#115E59] sm:inline-flex';

  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="text-[11px] font-bold tracking-[0.18em] text-[#C05621] uppercase">{eyebrow}</p>
        ) : null}
        <h2 className="font-display mt-1 text-2xl font-semibold text-[#17231F] md:text-3xl">{title}</h2>
      </div>
      {actionLabel ? (
        href.startsWith('/') ? (
          <Link to={href} className={actionClassName}>
            {actionLabel} <span aria-hidden>→</span>
          </Link>
        ) : (
          <a href={href} className={actionClassName}>
            {actionLabel} <span aria-hidden>→</span>
          </a>
        )
      ) : null}
    </div>
  );
}

export function ProductCard({
  product,
  showCartButton = false,
}: {
  product: DemoProduct;
  /** Hanya di halaman keranjang: tombol "+ Keranjang" berborder oranye di dasar kartu. */
  showCartButton?: boolean;
}) {
  const detailPath = `/toko/${product.shopSlug}/produk/${product.id}`;
  const outOfStock = product.stock === 0;
  // Diskon berlaku di semua kartu produk (konsisten dengan halaman detail),
  // bukan hanya di bagian Flash Sale.
  const flashSale = getFlashSale(product);
  const displayPrice = flashSale ? flashSale.salePrice : product.price;
  const [addingToCart, setAddingToCart] = useState(false);

  // Animasi loading sesaat di tombol "+ Keranjang", baru produk masuk keranjang.
  useEffect(() => {
    if (!addingToCart) return;
    const id = window.setTimeout(() => {
      addCustomerToCart(product.id, 1, product.name, product.image, product.stock);
      setAddingToCart(false);
    }, 700);
    return () => window.clearTimeout(id);
  }, [addingToCart, product.id, product.name, product.image, product.stock]);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6DCCB] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(60,45,20,0.12)]">
      <Link to={detailPath} className="relative block aspect-[16/9] overflow-hidden bg-[#F6F1E7]">
        <ProductImage
          src={product.image}
          alt={product.name}
          seed={product.id}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        {flashSale ? (
          <span className="absolute top-0 left-0 rounded-br-xl bg-gradient-to-br from-[#EE4D2D] to-[#C2410C] px-2 py-1 text-[11px] font-extrabold text-white shadow-sm">
            -{flashSale.discountPercent}%
          </span>
        ) : null}
        {outOfStock ? (
          <span className="absolute top-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-red-600 shadow-sm ring-1 ring-red-100">
            Stok Habis
          </span>
        ) : null}
        <span className="absolute bottom-2 left-2 rounded-sm bg-[#00A651] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-white uppercase shadow-sm">
          UMKM Lokal
        </span>
      </Link>

      <div className="flex flex-col gap-2 p-2 md:p-2.5">
        <Link to={detailPath} className="text-[#17231F] transition-colors hover:text-[#0F766E]">
          <h3 className="line-clamp-1 text-sm leading-tight font-semibold">{product.name}</h3>
        </Link>

        <p
          className={`inline-flex w-fit max-w-full items-center gap-1 rounded-md px-1.5 py-px ring-1 ${
            flashSale ? 'bg-rose-50 ring-rose-200' : 'bg-[#F1E8D8] ring-[#E6DCCB]'
          }`}
        >
          {flashSale ? (
            <TicketPercent size={14} className="shrink-0 text-rose-600" aria-hidden="true" />
          ) : (
            <Tag size={14} className="shrink-0 text-[#0F766E]" aria-hidden="true" />
          )}
          <span
            className={`truncate text-sm leading-tight font-extrabold ${
              flashSale ? 'text-rose-600' : 'text-[#0B3B34]'
            }`}
          >
            {formatRupiah(displayPrice)}
          </span>
        </p>

        <p
          className={`h-[13px] truncate text-[10px] leading-[13px] font-semibold text-[#E86A17] ${
            flashSale ? '' : 'invisible'
          }`}
          aria-hidden={!flashSale}
        >
          {flashSale ? `Hemat ${formatRupiah(flashSale.savings)}` : 'Hemat Rp0'}
        </p>

        <p className="flex h-4 items-center gap-1 text-xs">
          {product.ratingCount > 0 ? (
            <>
              <Star size={13} className="shrink-0 fill-amber-500 text-amber-500" aria-hidden="true" />
              <span className="font-bold text-[#17231F]">
                {product.ratingAvg.toFixed(1).replace('.', ',')}
              </span>
              <span className="truncate text-[#68766E]">· {formatSoldCount(product.soldCount)} terjual</span>
            </>
          ) : (
            <>
              <Star size={13} className="shrink-0 text-[#C9C2B2]" aria-hidden="true" />
              <span className="truncate text-[#68766E]">Belum ada rating</span>
            </>
          )}
        </p>
        <div className="flex h-5 items-center gap-1.5">
          <BadgeCheck
            size={13}
            className="shrink-0 fill-[#7C3AED] text-white"
            aria-label="Toko terverifikasi"
          />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#44554D]">
            {product.shopName}
          </span>
        </div>
        {showCartButton ? (
          <button
            type="button"
            disabled={outOfStock || addingToCart}
            onClick={() => setAddingToCart(true)}
            aria-busy={addingToCart}
            aria-label={`Tambah ${product.name} ke keranjang`}
            className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border bg-transparent text-[13px] font-bold transition ${
              outOfStock
                ? 'cursor-not-allowed border-[#E6DCCB] text-[#9AA79D]'
                : 'border-[#E86A17] text-[#E86A17] hover:bg-orange-50 disabled:cursor-wait disabled:hover:bg-transparent'
            }`}
          >
            {addingToCart ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                Memproses...
              </>
            ) : outOfStock ? (
              'Stok Habis'
            ) : (
              '+ Keranjang'
            )}
          </button>
        ) : null}
      </div>
    </article>
  );
}

/** Kartu toko (beranda & halaman pencarian) — seluruh kartu tertaut ke halaman toko. */
export function ShopCard({ shop }: { shop: DemoShop }) {
  return (
    <Link
      to={`/toko/${encodeURIComponent(shop.slug)}`}
      aria-label={`Lihat toko ${shop.name}`}
      className="group block overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6DCCB] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(60,45,20,0.12)]"
    >
      <div className="aspect-[16/8] overflow-hidden bg-[#F6F1E7]">
        <ProductImage
          src={shop.image}
          alt={shop.name}
          seed={shop.slug}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
      </div>
      <div className="p-4">
        <h3 className="flex items-center gap-1.5 font-bold text-[#17231F]">
          <Store size={16} className="text-[#0F766E]" /> {shop.name}
        </h3>
        <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-[#68766E]">
          {shop.description}
        </p>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#68766E]">{shop.productCount} produk</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
            Aktif
          </span>
        </div>
      </div>
    </Link>
  );
}
