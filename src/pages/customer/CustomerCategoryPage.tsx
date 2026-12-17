import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ChevronRight,
  LayoutGrid,
  Search,
  SearchX,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { CategoryIcon3D, ProductCard, getFlashSale } from '../../components/customer/ui';
import { publicStorefrontApi } from '../../lib/api/services';
import { fetchAllPublicProducts, mapPublicCategories } from '../../lib/customer/public-catalog';
import type { DemoProduct } from '../../lib/customer/demo-data';

type SortKey = 'terlaris' | 'termurah' | 'termahal' | 'rating' | 'nama';

/** Harga tampil produk (harga Flash Sale bila ada) — sama dengan yang dipakai kartu produk. */
function displayPrice(product: DemoProduct) {
  return getFlashSale(product)?.salePrice ?? product.price;
}

/**
 * Halaman Kategori Produk (`/kategori/:slug`).
 * Klik kategori di beranda/header (mis. "Minuman") membuka halaman ini,
 * berisi semua produk pada kategori tersebut dari seluruh toko aktif.
 */
export default function CustomerCategoryPage() {
  const { slug } = useParams();
  // Kategori + produk dari API publik backend (bukan data demo).
  const categoriesQuery = useQuery({
    queryKey: ['public-categories'],
    queryFn: async () => mapPublicCategories(await publicStorefrontApi.categories()),
  });
  const productsQuery = useQuery({
    queryKey: ['public-products', slug === 'semua' ? 'semua' : slug],
    queryFn: () => fetchAllPublicProducts(slug === 'semua' ? undefined : { category: slug }),
  });
  const categories = categoriesQuery.data ?? [];
  const category = categories.find((item) => item.id === slug) ?? null;
  const isAll = category?.id === 'semua';
  const displayName = isAll ? 'Semua Produk' : category?.name;

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('terlaris');

  // Pindah kategori: mulai lagi dari atas dengan pencarian/urutan bersih.
  useEffect(() => {
    setQuery('');
    setSort('terlaris');
    window.scrollTo({ top: 0 });
  }, [slug]);

  const baseProducts = productsQuery.data ?? [];

  const shopCount = useMemo(
    () => new Set(baseProducts.map((product) => product.shopName)).size,
    [baseProducts],
  );

  const visibleProducts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = keyword
      ? baseProducts.filter(
          (product) =>
            product.name.toLowerCase().includes(keyword) ||
            product.shopName.toLowerCase().includes(keyword),
        )
      : [...baseProducts];

    switch (sort) {
      case 'termurah':
        return filtered.sort((a, b) => displayPrice(a) - displayPrice(b));
      case 'termahal':
        return filtered.sort((a, b) => displayPrice(b) - displayPrice(a));
      case 'rating':
        return filtered.sort(
          (a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount,
        );
      case 'nama':
        return filtered.sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
      default:
        return filtered.sort((a, b) => b.soldCount - a.soldCount);
    }
  }, [baseProducts, query, sort]);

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
          <ChevronRight size={14} aria-hidden="true" />
          <span>Kategori</span>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page" className="max-w-[45vw] truncate text-[#17231F]">
            {displayName ?? 'Tidak ditemukan'}
          </span>
        </nav>

        {categoriesQuery.isLoading || productsQuery.isLoading ? (
          <p className="mt-8 text-sm text-[#68766E]" role="status">
            Memuat produk…
          </p>
        ) : categoriesQuery.isError || productsQuery.isError ? (
          <div className="mt-8 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <h1 className="text-xl font-extrabold text-[#17231F]">Gagal memuat kategori</h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Pastikan backend berjalan, lalu coba lagi.
            </p>
            <button
              type="button"
              onClick={() => {
                void categoriesQuery.refetch();
                void productsQuery.refetch();
              }}
              className="mt-6 inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
            >
              Coba Lagi
            </button>
          </div>
        ) : !category ? (
          <div className="mt-8 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
              <SearchX size={28} aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-[#17231F]">
              Kategori tidak ditemukan
            </h1>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Kategori yang kamu cari tidak tersedia. Jelajahi semua produk kami saja, yuk.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/kategori/semua"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
              >
                Lihat Semua Produk <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                to="/"
                className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/25 transition hover:bg-[#F1E8D8]"
              >
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="mt-6 flex items-start gap-4">
              <span
                className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-1 ring-[#E6DCCB] md:h-16 md:w-16"
                style={{ backgroundColor: category.tint }}
              >
                <CategoryIcon3D icon={category.icon} className="text-3xl" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-[0.18em] text-[#C05621] uppercase">
                  Kategori Produk
                </p>
                <h1 className="font-display mt-1 text-3xl font-semibold text-[#17231F] md:text-4xl">
                  {displayName}
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#68766E] md:text-base">
                  {isAll
                    ? 'Semua produk dari toko-toko UMKM aktif, dalam satu halaman.'
                    : `Semua produk ${category.name.toLowerCase()} dari berbagai toko aktif di Lapaku.`}
                </p>
                <p className="mt-2 text-sm font-semibold text-[#44554D]">
                  {visibleProducts.length} produk
                  {shopCount > 0 ? ` · dari ${shopCount} toko` : ''}
                </p>
              </div>
            </header>

            {/* Pindah kategori tanpa kembali ke beranda */}
            <nav
              aria-label="Pilih kategori lain"
              className="mt-7 flex gap-2 overflow-x-auto pb-1"
            >
              {categories.map((item) => {
                const active = item.id === category.id;
                return (
                  <Link
                    key={item.id}
                    to={`/kategori/${item.id}`}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold whitespace-nowrap transition ${
                      active
                        ? 'bg-[#0B3B34] text-white shadow-sm'
                        : 'bg-white text-[#44554D] ring-1 ring-[#E6DCCB] hover:bg-[#F1E8D8] hover:text-[#0B3B34]'
                    }`}
                  >
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                      style={{ backgroundColor: active ? 'rgba(255,255,255,0.15)' : item.tint }}
                    >
                      <CategoryIcon3D icon={item.icon} className="text-sm" />
                    </span>
                    {item.id === 'semua' ? 'Semua Produk' : item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Cari dalam kategori + urutkan */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <label className="relative min-w-0 flex-1 sm:max-w-sm">
                <span className="sr-only">Cari produk dalam kategori ini</span>
                <Search
                  size={18}
                  className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#68766E]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={`Cari di ${displayName}…`}
                  className="h-11 w-full rounded-full border border-[#E6DCCB] bg-white pr-4 pl-11 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1] focus:outline-none"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#44554D]">
                Urutkan
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortKey)}
                  className="h-11 rounded-full border border-[#E6DCCB] bg-white px-4 text-sm font-semibold text-[#17231F] focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1] focus:outline-none"
                >
                  <option value="terlaris">Terlaris</option>
                  <option value="termurah">Harga: Termurah</option>
                  <option value="termahal">Harga: Termahal</option>
                  <option value="rating">Rating Tertinggi</option>
                  <option value="nama">Nama A–Z</option>
                </select>
              </label>
            </div>

            {query.trim() ? (
              <p className="mt-3 text-sm text-[#68766E]" role="status">
                {visibleProducts.length} hasil untuk “{query.trim()}” di {displayName}
              </p>
            ) : null}

            {baseProducts.length === 0 ? (
              <div className="mt-8 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
                <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                  <LayoutGrid size={28} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-extrabold text-[#17231F]">
                  Belum ada produk di kategori {displayName}
                </h2>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
                  Produk untuk kategori ini belum tersedia saat ini. Coba lihat kategori
                  lainnya, siapa tahu ada yang cocok.
                </p>
                {!isAll ? (
                  <Link
                    to="/kategori/semua"
                    className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
                  >
                    Lihat Semua Produk <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="mt-8 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
                <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                  <SearchX size={28} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-extrabold text-[#17231F]">
                  Produk tidak ditemukan
                </h2>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
                  Tidak ada hasil untuk “{query.trim()}” di {displayName}. Coba kata kunci
                  lain atau kosongkan pencarianmu.
                </p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="mt-6 inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
                >
                  Reset Pencarian
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
                {visibleProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </CustomerShell>
  );
}
