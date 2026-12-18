import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BadgeCheck,
  ChevronRight,
  MapPin,
  MessageCircle,
  Store,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { ProductCard, ProductImage } from '../../components/customer/ui';
import { publicStorefrontApi } from '../../lib/api/services';
import { mapShopProduct } from '../../lib/customer/public-catalog';
import { useShopFollowing } from '../../lib/customer/useShopFollowing';
import { apiErrorMessage, apiErrorStatus } from '../../lib/customer/api-error';

const VISITOR_KEY = 'ratis.visitor.id';

/** UUID browser untuk deduplikasi kunjungan di server (bukan identitas pribadi). */
function getVisitorId() {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return `v-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * Halaman Toko (`/toko/:slug`, P4): profil satu toko aktif dan semua produk
 * aktifnya dari API publik backend.
 */
export default function CustomerShopPage() {
  const { slug } = useParams();
  const shopQuery = useQuery({
    queryKey: ['public-shop', slug],
    queryFn: () => publicStorefrontApi.shop(slug ?? ''),
    enabled: Boolean(slug),
  });
  const {
    session,
    following,
    isLoading: followingLoading,
    isPending: followPending,
    error: followError,
    toggle: handleToggleFollow,
  } = useShopFollowing(slug, `/toko/${slug ?? ''}`);

  const shop = shopQuery.data ?? null;
  const products = shop
    ? shop.products.map((product) =>
        mapShopProduct(product, { id: shop.id, name: shop.name, slug: shop.slug }),
      )
    : [];
  const shopErrorStatus = apiErrorStatus(shopQuery.error);

  // Catat kunjungan storefront sekali per sesi tab; server juga melakukan
  // deduplikasi 30 menit per browser sehingga angka statistik pemilik akurat.
  useEffect(() => {
    if (!slug || !shop) return;
    const sessionKey = `ratis.visit.${slug}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // sessionStorage diblokir: tetap kirim, deduplikasi dilakukan server.
    }
    publicStorefrontApi.recordVisit(slug, getVisitorId()).catch(() => undefined);
  }, [slug, shop]);

  if (shopQuery.isLoading) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6" role="status">
          <p className="text-sm text-[#68766E]">Memuat toko…</p>
        </div>
      </CustomerShell>
    );
  }

  // Gagal jaringan/server bukan "tidak ditemukan" — tampilkan error + coba lagi.
  if (shopQuery.isError && !shop && shopErrorStatus !== 404) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Gagal memuat toko</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              {apiErrorMessage(
                shopQuery.error,
                'Pastikan koneksi dan server berjalan, lalu coba lagi.',
              )}
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => void shopQuery.refetch()}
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

  if (!shop) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Toko tidak ditemukan</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Toko ini mungkin sedang tidak aktif atau alamatnya tidak benar.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/"
                className="inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Kembali ke Beranda
              </Link>
              <Link
                to="/kategori/semua"
                className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/25 transition hover:bg-[#F1E8D8]"
              >
                Lihat Semua Produk
              </Link>
            </div>
          </div>
        </div>
      </CustomerShell>
    );
  }

  const shopImage = shop.logoUrl ?? shop.photoUrl ?? `https://picsum.photos/seed/${shop.slug}/700/700`;

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 pb-16 md:px-6 md:py-10">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 text-[13px] font-semibold text-[#68766E]"
        >
          <Link to="/" className="hover:text-[#0F766E]">
            Beranda
          </Link>
          <ChevronRight size={14} />
          <span className="max-w-[45vw] truncate text-[#17231F]">{shop.name}</span>
        </nav>

        {/* Profil toko */}
        <section
          aria-label={`Profil toko ${shop.name}`}
          className="mt-5 rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <ProductImage
              src={shopImage}
              alt=""
              seed={shop.slug}
              className="h-20 w-20 shrink-0 rounded-full object-cover ring-1 ring-[#E6DCCB]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <BadgeCheck
                  size={20}
                  className="shrink-0 fill-[#7C3AED] text-white"
                  aria-label="Toko terverifikasi"
                />
                <h1 className="truncate text-xl font-extrabold text-[#17231F] sm:text-2xl">
                  {shop.name}
                </h1>
              </div>
              {shop.description ? (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#44554D]">
                  {shop.description}
                </p>
              ) : null}
              <ul className="mt-3 space-y-1.5 text-sm text-[#44554D]">
                <li className="flex items-center gap-1.5">
                  <Store size={16} className="shrink-0 text-[#68766E]" aria-hidden="true" />
                  {products.length.toLocaleString('id-ID')} produk aktif
                </li>
                {shop.address ? (
                  <li className="flex items-start gap-1.5">
                    <MapPin size={16} className="mt-0.5 shrink-0 text-[#68766E]" aria-hidden="true" />
                    <span>{shop.address}</span>
                  </li>
                ) : null}
              </ul>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
              <button
                type="button"
                onClick={handleToggleFollow}
                disabled={Boolean(session) && (followingLoading || followPending)}
                aria-pressed={following}
                aria-busy={Boolean(session) && (followingLoading || followPending)}
                className={`inline-flex h-10 items-center justify-center rounded-lg px-5 text-sm font-bold ring-1 transition disabled:cursor-wait disabled:opacity-70 ${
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
              <Link
                to={`/pelanggan/chat/${encodeURIComponent(shop.slug)}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-bold text-[#0B3B34] ring-1 ring-[#E6DCCB] transition hover:bg-[#F1E8D8]"
              >
                <MessageCircle size={16} className="text-[#0F766E]" aria-hidden="true" />
                Chat Toko
              </Link>
            </div>
          </div>
          {followError ? (
            <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">
              {followError}
            </p>
          ) : null}
        </section>

        {/* Produk toko */}
        <section aria-label={`Produk dari toko ${shop.name}`} className="mt-8">
          <h2 className="font-display text-2xl font-semibold text-[#17231F] md:text-3xl">
            Produk dari Toko Ini
          </h2>
          {products.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#D8CDB4] bg-white/60 p-10 text-center">
              <p className="font-bold text-[#17231F]">Belum ada produk aktif</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-[#68766E]">
                Toko ini belum menampilkan produk. Kembali lagi nanti untuk melihat katalognya.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </div>
    </CustomerShell>
  );
}
