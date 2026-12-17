import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Banknote,
  Clock3,
  Landmark,
  MessageCircle,
  PackageCheck,
  QrCode,
  ShieldCheck,
  Star,
  Zap,
} from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { CategoryIcon3D, ImageSlideshow, ProductCard, SectionHeader, ShopCard, getFlashSale } from '../../components/customer/ui';
import { publicStorefrontApi } from '../../lib/api/services';
import {
  fetchAllPublicProducts,
  mapPublicCategories,
  mapPublicShop,
} from '../../lib/customer/public-catalog';

/**
 * Countdown Flash Sale: menuju batas akhir produk Flash Sale yang paling
 * cepat berakhir (`flashSaleEndsAt` dari server) bila ada; bila semua
 * produk tanpa batas waktu, menuju akhir hari (23:59:59 waktu perangkat).
 */
function FlashSaleCountdown({ endsAt }: { endsAt?: string }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parsedEndsAt = endsAt ? new Date(endsAt) : null;
  const end =
    parsedEndsAt && !Number.isNaN(parsedEndsAt.getTime()) && parsedEndsAt.getTime() > now.getTime()
      ? parsedEndsAt
      : (() => {
          const endOfDay = new Date(now);
          endOfDay.setHours(23, 59, 59, 999);
          return endOfDay;
        })();
  const remaining = Math.max(0, end.getTime() - now.getTime());
  const pad = (value: number) => String(value).padStart(2, '0');
  const label = `${pad(Math.floor(remaining / 3600000))}:${pad(Math.floor((remaining % 3600000) / 60000))}:${pad(Math.floor((remaining % 60000) / 1000))}`;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#17231F] px-3 py-1.5 text-xs font-bold text-white">
      <Zap size={13} className="fill-amber-300 text-amber-300" aria-hidden="true" />
      Berakhir dalam
      <span className="font-mono tabular-nums" aria-label={`Sisa waktu ${label}`}>
        {label}
      </span>
    </span>
  );
}

const trustItems = [
  { icon: ShieldCheck, title: 'Bayar Fleksibel', text: 'Tunai di toko, transfer, atau online QRIS/VA' },
  { icon: PackageCheck, title: 'Pantau Pesanan', text: 'Status jelas dari pending sampai selesai' },
  { icon: Star, title: 'Ulasan Pembeli', text: 'Hanya dari pesanan yang benar-benar selesai' },
  { icon: MessageCircle, title: 'Chat Langsung', text: 'Tanya produk ke pemilik toko, aman tanpa kontak pribadi' },
];

/** Gambar hero bergantian (animasi geser mulus, sama dengan halaman masuk/daftar). */
const heroSlides = [
  {
    src: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1000&q=80',
    seed: 'hero-utama',
    alt: 'Produk UMKM pilihan',
  },
  {
    src: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1000&q=80',
    seed: 'hero-kedua',
    alt: 'Rak display produk toko UMKM',
  },
  {
    src: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1000&q=80',
    seed: 'hero-ketiga',
    alt: 'Roti dan pastry buatan UMKM',
  },
  {
    src: 'https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1000&q=80',
    seed: 'hero-keempat',
    alt: 'Pasar produk lokal',
  },
];

export default function CustomerHomePage() {
  // Data etalase dari API publik backend (toko aktif + produk aktif + kategori global).
  const categoriesQuery = useQuery({
    queryKey: ['public-categories'],
    queryFn: async () => mapPublicCategories(await publicStorefrontApi.categories()),
  });
  const productsQuery = useQuery({
    queryKey: ['public-products'],
    queryFn: () => fetchAllPublicProducts(),
  });
  const shopsQuery = useQuery({
    queryKey: ['public-shops'],
    queryFn: async () => (await publicStorefrontApi.shops({ limit: 50 })).data.map(mapPublicShop),
  });

  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const shops = shopsQuery.data ?? [];
  const flashSaleProducts = products.filter(
    (product) => getFlashSale(product) && product.stock > 0,
  );
  const flashSaleEndsAt = flashSaleProducts
    .map((product) => product.flashSaleEndsAt)
    .filter((value): value is string => Boolean(value))
    .sort()[0];

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 md:px-6">
        {/* Hero */}
        <section className="mt-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#F5EDDC] via-[#F1E8D8] to-[#E7DCC6] ring-1 ring-[#E6DCCB] md:mt-6">
          <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-2 lg:p-14">
            <div>
              <p className="text-[11px] font-bold tracking-[0.22em] text-[#C05621] uppercase">
                Belanja dari UMKM di sekitarmu
              </p>
              <h1 className="font-display mt-3 text-4xl leading-[1.05] font-semibold text-[#0B3B34] sm:text-5xl lg:text-6xl">
                Semua Kebutuhanmu,
                <br />
                <span className="text-[#C05621]">Satu Tempat.</span>
              </h1>
              <p className="mt-4 max-w-md text-base leading-relaxed text-[#5C6B62] md:text-lg">
                Temukan produk lokal berkualitas, bayar dengan cara yang nyaman, lalu pantau
                pesananmu sampai selesai — semua dalam satu tempat.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="#produk"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
                >
                  Lihat Produk <ArrowRight size={16} />
                </a>
                <a
                  href="#cara-bayar"
                  className="inline-flex h-12 items-center rounded-full bg-white/70 px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/20 transition hover:bg-white"
                >
                  Cara Bayar
                </a>
              </div>
              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[13px] font-semibold text-[#44554D]">
                <li className="inline-flex items-center gap-1.5">
                  <QrCode size={15} className="text-[#0F766E]" /> QRIS &amp; VA via Midtrans
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <Star size={15} className="fill-amber-500 text-amber-500" /> Ulasan pembeli asli
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <MessageCircle size={15} className="text-[#0F766E]" /> Chat aman dengan pemilik
                </li>
              </ul>
            </div>

            <div className="relative">
              <ImageSlideshow
                slides={heroSlides}
                className="aspect-[4/3] rounded-[24px] shadow-[0_24px_48px_rgba(60,45,20,0.18)] lg:aspect-[5/4]"
              />
              <div className="ratis-hero-float-slow absolute -bottom-4 left-4 flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-[0_12px_28px_rgba(60,45,20,0.16)] ring-1 ring-[#E6DCCB] backdrop-blur">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                  <Star size={18} className="fill-amber-500 text-amber-500" />
                </span>
                <span>
                  <span className="block text-sm font-extrabold text-[#17231F]">4,8/5 rata-rata ulasan</span>
                  <span className="block text-xs text-[#68766E]">dari pembeli terverifikasi</span>
                </span>
              </div>
              <div className="ratis-hero-float absolute -top-3 right-4 hidden items-center gap-2 rounded-full bg-[#0B3B34] px-4 py-2 text-xs font-bold text-white shadow-lg sm:inline-flex">
                <QrCode size={14} className="text-emerald-300" /> QRIS · VA Bank
              </div>
            </div>
          </div>
        </section>

        {/* Kategori */}
        <section id="kategori" className="mt-12 scroll-mt-32 md:mt-16">
          <SectionHeader eyebrow="Jelajahi" title="Belanja per Kategori" actionLabel="Lihat semua" href="/kategori/semua" />
          {categoriesQuery.isLoading ? (
            <p className="text-sm text-[#68766E]">Memuat kategori…</p>
          ) : categoriesQuery.isError ? (
            <p className="text-sm text-[#68766E]">
              Kategori gagal dimuat.{' '}
              <button type="button" onClick={() => void categoriesQuery.refetch()} className="font-bold text-[#0F766E] hover:underline">
                Coba lagi
              </button>
            </p>
          ) : (
          <ul className="grid grid-cols-4 gap-3 sm:grid-cols-7 md:gap-4">
            {categories.map((category) => {
              return (
                <li key={category.id}>
                  <Link
                    to={`/kategori/${category.id}`}
                    className="group flex flex-col items-center gap-2 text-center"
                  >
                    <span
                      className="inline-flex h-14 w-14 items-center justify-center rounded-full ring-1 ring-[#E6DCCB] transition group-hover:scale-105 md:h-16 md:w-16"
                      style={{ backgroundColor: category.tint }}
                    >
                      <CategoryIcon3D icon={category.icon} className="text-2xl md:text-3xl" />
                    </span>
                    <span className="text-xs font-semibold text-[#44554D] md:text-sm">
                      {category.id === 'semua' ? 'Semua' : category.name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          )}
        </section>

        {/* Flash Sale (P20) — hanya tampil bila ada produk diskon dari API */}
        {flashSaleProducts.length > 0 ? (
        <section id="flash-sale" className="mt-12 scroll-mt-32 md:mt-16">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-[0.18em] text-[#C05621] uppercase">
                Spesial Hari Ini
              </p>
              <h2 className="font-display mt-1 flex items-center gap-2 text-2xl font-semibold text-[#17231F] md:text-3xl">
                <Zap size={26} className="fill-[#EE4D2D] text-[#EE4D2D]" aria-hidden="true" />
                Flash Sale
              </h2>
            </div>
            <FlashSaleCountdown endsAt={flashSaleEndsAt} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {flashSaleProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
        ) : null}

        {/* Tile informatif (adaptasi baris tile referensi, tanpa promo/diskon) */}
        <section aria-label="Informasi belanja" className="mt-8 grid gap-4 md:mt-10 md:grid-cols-3">
          <a href="#cara-bayar" className="group rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] transition hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(60,45,20,0.12)] md:p-6">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
              <Banknote size={20} />
            </span>
            <h3 className="font-display mt-3 text-xl font-semibold text-[#17231F]">Ambil di Toko</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#68766E]">
              Bayar tunai langsung di kasir saat mengambil pesanan.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#0F766E]">
              Cara bayar <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
            </span>
          </a>
          <a href="#cara-bayar" className="group rounded-2xl bg-[#F7EFE0] p-5 ring-1 ring-[#E6DCCB] transition hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(60,45,20,0.12)] md:p-6">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B3B34] ring-1 ring-[#E6DCCB]">
              <Landmark size={20} />
            </span>
            <h3 className="font-display mt-3 text-xl font-semibold text-[#17231F]">Diantar ke Alamat</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#68766E]">
              Bayar di muka dulu — transfer manual atau online QRIS/VA.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#0F766E]">
              Cara bayar <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
            </span>
          </a>
          <Link to="/pelanggan/chat" className="group rounded-2xl bg-[#0B3B34] p-5 text-white ring-1 ring-[#0B3B34] transition hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(11,59,52,0.35)] md:p-6">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-emerald-200">
              <MessageCircle size={20} />
            </span>
            <h3 className="font-display mt-3 text-xl font-semibold">Chat dengan Pemilik</h3>
            <p className="mt-1 text-sm leading-relaxed text-emerald-50/85">
              Tanya produk lebih dulu — aman, tanpa bertukar kontak pribadi.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-emerald-200">
              Mulai chat <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        </section>

        {/* Produk pilihan */}
        <section id="produk" className="mt-12 scroll-mt-32 md:mt-16">
          <SectionHeader eyebrow="Untuk Kamu" title="Produk Pilihan" actionLabel="Lihat semua" href="/kategori/semua" />
          {productsQuery.isLoading ? (
            <p className="text-sm text-[#68766E]">Memuat produk…</p>
          ) : productsQuery.isError ? (
            <p className="text-sm text-[#68766E]">
              Produk gagal dimuat. Pastikan backend berjalan, lalu{' '}
              <button type="button" onClick={() => void productsQuery.refetch()} className="font-bold text-[#0F766E] hover:underline">
                coba lagi
              </button>
            </p>
          ) : products.length === 0 ? (
            <p className="text-sm text-[#68766E]">Belum ada produk dari toko aktif saat ini.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>

        {/* Trust strip */}
        <section aria-label="Keunggulan Lapaku" className="mt-12 rounded-[24px] bg-[#F1E8D8] px-6 py-8 ring-1 ring-[#E6DCCB] md:mt-16">
          <ul className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            {trustItems.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#0F766E] ring-1 ring-[#E6DCCB]">
                  <item.icon size={20} />
                </span>
                <span>
                  <span className="block text-sm font-bold text-[#17231F]">{item.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[#68766E]">{item.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Toko pilihan */}
        <section id="toko" className="mt-12 scroll-mt-32 md:mt-16">
          <SectionHeader eyebrow="UMKM Lokal" title="Toko Pilihan" actionLabel="Lihat toko" href="#toko" />
          {shopsQuery.isLoading ? (
            <p className="text-sm text-[#68766E]">Memuat toko…</p>
          ) : shopsQuery.isError ? (
            <p className="text-sm text-[#68766E]">
              Toko gagal dimuat.{' '}
              <button type="button" onClick={() => void shopsQuery.refetch()} className="font-bold text-[#0F766E] hover:underline">
                Coba lagi
              </button>
            </p>
          ) : shops.length === 0 ? (
            <p className="text-sm text-[#68766E]">Belum ada toko aktif saat ini.</p>
          ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {shops.map((shop) => (
              <ShopCard key={shop.id} shop={shop} />
            ))}
          </div>
          )}
        </section>

        {/* Cara bayar */}
        <section id="cara-bayar" className="mt-12 scroll-mt-32 md:mt-16">
          <SectionHeader eyebrow="Fleksibel & Jelas" title="Cara Bayar di Lapaku" />
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] md:p-6">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                <Banknote size={22} />
              </span>
              <h3 className="mt-3 font-bold text-[#17231F]">Tunai di Toko</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#68766E]">
                Khusus pengambilan di toko. Bayar langsung di kasir saat mengambil pesanan —
                tanpa unggah bukti apa pun.
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] md:p-6">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
                <Landmark size={22} />
              </span>
              <h3 className="mt-3 font-bold text-[#17231F]">Transfer Manual di Muka</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#68766E]">
                Untuk pengambilan maupun pengantaran. Transfer ke rekening toko,
                pembayaran ditandai lunas oleh toko.
              </p>
            </div>
            <div className="rounded-2xl bg-[#0B3B34] p-5 text-white ring-1 ring-[#0B3B34] md:p-6">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-emerald-200">
                <QrCode size={22} />
              </span>
              <h3 className="mt-3 font-bold">Online via Midtrans</h3>
              <p className="mt-1 text-sm leading-relaxed text-emerald-50/85">
                QRIS atau Virtual Account bank. Selesaikan dalam 24 jam, pesananmu langsung diproses toko.
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-emerald-100">
                <Clock3 size={13} /> Batas bayar 24 jam
              </p>
            </div>
          </div>
        </section>

      </div>
    </CustomerShell>
  );
}
