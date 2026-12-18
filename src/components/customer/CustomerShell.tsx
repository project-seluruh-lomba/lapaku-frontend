import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import { BrandIcon, BrandWordmark } from '../BrandLogo';
import '../../customer-theme.css';
import {
  CUSTOMER_MANUAL_AVATAR_URL,
  clearCustomerSession,
  fetchCustomerProfile,
  getCustomerAvatarUrl,
  getCustomerSession,
} from '../../lib/customer-auth';
import {
  CUSTOMER_CART_UPDATED_EVENT,
  getCustomerCartCount,
  type CustomerCartAddedDetail,
} from '../../lib/customer/cart';
import { publicStorefrontApi } from '../../lib/api/services';
import { mapPublicCategories } from '../../lib/customer/public-catalog';
import { AuthTransitionCurtain } from './AuthTransition';
import CustomerNotificationBell from './CustomerNotificationBell';
import { ProductImage } from './ui';
import { useAuthTransition } from './useAuthTransition';

export default function CustomerShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  // Kata kunci pencarian header (desktop & ponsel berbagi satu state).
  const [keyword, setKeyword] = useState('');

  // Di halaman hasil pencarian, kolom header mengikuti parameter `q` di URL.
  useEffect(() => {
    if (location.pathname === '/pencarian') {
      setKeyword(new URLSearchParams(location.search).get('q') ?? '');
    }
  }, [location.pathname, location.search]);

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    const term = keyword.trim();
    if (!term) return;
    navigate(`/pencarian?q=${encodeURIComponent(term)}`);
  }
  // Navigasi kategori header dari API publik (kategori aktif global backend).
  const categoriesQuery = useQuery({
    queryKey: ['public-categories'],
    queryFn: async () => mapPublicCategories(await publicStorefrontApi.categories()),
  });
  const categories = categoriesQuery.data ?? [];
  const [customerSession, setCustomerSession] = useState(() => getCustomerSession());
  const [cartCount, setCartCount] = useState(() => getCustomerCartCount());
  const [cartToast, setCartToast] = useState<
    (CustomerCartAddedDetail & { key: number }) | null
  >(null);
  const [cartToastLeaving, setCartToastLeaving] = useState(false);

  // Validasi sesi tersimpan ke server: akun yang sudah dihapus/dinonaktifkan
  // dibersihkan agar header tidak menampilkan identitas basi.
  useEffect(() => {
    if (!customerSession) return;
    let cancelled = false;
    fetchCustomerProfile().catch((error: unknown) => {
      if (cancelled) return;
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 401 || status === 403) {
        clearCustomerSession();
        setCustomerSession(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customerSession]);

  // Badge keranjang + toast mengikuti cart store (event dari addCustomerToCart).
  useEffect(() => {
    const refreshCount = () => setCartCount(getCustomerCartCount());
    const onCartUpdated = (event: Event) => {
      refreshCount();
      const detail = (event as CustomEvent<Partial<CustomerCartAddedDetail>>).detail;
      if (detail?.productName && detail.quantity) {
        setCartToastLeaving(false);
        setCartToast({
          key: Date.now(),
          productId: detail.productId ?? '',
          productName: detail.productName,
          imageUrl: detail.imageUrl,
          quantity: detail.quantity,
        });
      }
    };
    window.addEventListener(CUSTOMER_CART_UPDATED_EVENT, onCartUpdated);
    window.addEventListener('storage', refreshCount);
    return () => {
      window.removeEventListener(CUSTOMER_CART_UPDATED_EVENT, onCartUpdated);
      window.removeEventListener('storage', refreshCount);
    };
  }, []);

  useEffect(() => {
    if (!cartToast || cartToastLeaving) return;
    const id = window.setTimeout(() => setCartToastLeaving(true), 5000);
    return () => window.clearTimeout(id);
  }, [cartToast, cartToastLeaving]);

  // Animasi keluar 300ms (kelas .ratis-cart-toast--leaving), baru toast dicabut dari layar.
  useEffect(() => {
    if (!cartToastLeaving) return;
    const id = window.setTimeout(() => {
      setCartToast(null);
      setCartToastLeaving(false);
    }, 300);
    return () => window.clearTimeout(id);
  }, [cartToastLeaving]);
  // Tirai masuk hanya terpicu saat tiba dari halaman auth (sekali pakai via
  // sessionStorage di useAuthTransition); kunjungan langsung tidak beranimasi.
  const { enteringDirection } = useAuthTransition();
  return (
    <div className="ratis-customer min-h-screen bg-[#FAF7F1] text-[#17231F]">
      {/* Announcement bar informatif (bukan janji promo/pengiriman) */}
      <div className="bg-[#0B3B34] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-[11px] font-semibold tracking-wide sm:text-xs">
          <ShieldCheck size={14} className="shrink-0 text-emerald-300" />
          <span>Produk UMKM lokal · Bayar langsung di toko atau online · Pantau pesanan dalam satu tempat</span>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#E6DCCB] bg-[#FFFDF8]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 md:gap-6 md:px-6">
          <Link to="/" className="flex shrink-0 items-center" aria-label="Lapaku — Beranda">
            <BrandWordmark className="h-10 w-auto sm:h-11" />
          </Link>

          <form
            className="hidden min-w-0 flex-1 items-center md:flex"
            onSubmit={handleSearchSubmit}
            role="search"
          >
            <label className="relative w-full">
              <span className="sr-only">Cari toko atau produk</span>
              <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#68766E]" />
              <input
                type="search"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Cari toko atau produk…"
                className="h-11 w-full rounded-full border border-[#E6DCCB] bg-white pr-4 pl-11 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1] focus:outline-none"
              />
            </label>
          </form>

          <nav className="ml-auto flex items-center gap-1.5 md:gap-2" aria-label="Aksi pelanggan">
            <Link
              to="/pelanggan/chat"
              aria-label="Chat dengan toko"
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-[#17231F] transition hover:bg-[#F1E8D8]"
            >
              <MessageCircle size={20} />
            </Link>
            <CustomerNotificationBell isLoggedIn={Boolean(customerSession)} />
            <Link
              to="/keranjang"
              aria-label={`Keranjang, ${cartCount} item`}
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-[#17231F] transition hover:bg-[#F1E8D8]"
            >
              <ShoppingBag size={20} />
              {cartCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C05621] px-1 text-[11px] font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </Link>
            {customerSession ? (
              <Link
                to="/profil"
                aria-label="Profil saya"
                className="ml-1 hidden items-center gap-2 transition hover:opacity-80 sm:inline-flex"
              >
                <img
                  src={getCustomerAvatarUrl(customerSession)}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (img.src !== CUSTOMER_MANUAL_AVATAR_URL) img.src = CUSTOMER_MANUAL_AVATAR_URL;
                  }}
                  className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#E6DCCB]"
                />
                <span className="max-w-[160px] truncate text-sm font-bold text-[#0B3B34]">
                  {customerSession.name.split(' ')[0]}
                </span>
              </Link>
            ) : (
              <Link
                to="/masuk"
                className="ml-1 hidden h-11 items-center rounded-full bg-[#0B3B34] px-5 text-sm font-bold text-white transition hover:bg-[#115E59] sm:inline-flex"
              >
                Masuk
              </Link>
            )}
          </nav>
        </div>

        <form
          className="px-4 pb-3 md:hidden"
          onSubmit={handleSearchSubmit}
          role="search"
        >
          <label className="relative block">
            <span className="sr-only">Cari toko atau produk</span>
            <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#68766E]" />
            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Cari toko atau produk…"
              className="h-11 w-full rounded-full border border-[#E6DCCB] bg-white pr-4 pl-11 text-base text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1] focus:outline-none"
            />
          </label>
        </form>

        <nav aria-label="Kategori" className="border-t border-[#EFE7D7]">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 md:px-6">
            {categories.map((category) => {
              const active = location.pathname === `/kategori/${category.id}`;
              return (
                <Link
                  key={category.id}
                  to={`/kategori/${category.id}`}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition ${
                    active
                      ? 'bg-[#0B3B34] text-white'
                      : 'text-[#44554D] hover:bg-[#F1E8D8] hover:text-[#0B3B34]'
                  }`}
                >
                  {category.name}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      <main>{children}</main>

      {/* Footer */}
      <footer className="mt-16 bg-[#0B3B34] text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 md:px-6 lg:grid-cols-4">
          <div>
            <p className="flex items-center gap-2 text-xl font-extrabold">
              <BrandIcon className="h-9 w-9" />
              Lapaku
            </p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-emerald-50/80">
              Satu etalase untuk UMKM Indonesia — temukan produk lokal, bayar dengan cara yang nyaman,
              lalu pantau pesananmu sampai selesai.
            </p>
          </div>
          <nav aria-label="Jelajahi">
            <h3 className="text-sm font-bold tracking-wider text-emerald-200 uppercase">Jelajahi</h3>
            <ul className="mt-3 space-y-2 text-sm text-emerald-50/85">
              <li><a className="hover:text-white" href="#toko">Toko Pilihan</a></li>
              <li><a className="hover:text-white" href="#produk">Produk Pilihan</a></li>
              <li><Link className="hover:text-white" to="/#kategori">Kategori</Link></li>
              <li><a className="hover:text-white" href="#cara-bayar">Cara Bayar</a></li>
            </ul>
          </nav>
          <nav aria-label="Akun">
            <h3 className="text-sm font-bold tracking-wider text-emerald-200 uppercase">Akun</h3>
            <ul className="mt-3 space-y-2 text-sm text-emerald-50/85">
              <li>Pesanan Saya</li>
              <li>Chat dengan Toko</li>
              <li>Notifikasi</li>
              <li>Profil &amp; Alamat</li>
            </ul>
          </nav>
          <div>
            <h3 className="text-sm font-bold tracking-wider text-emerald-200 uppercase">Belanja Aman</h3>
            <ul className="mt-3 space-y-2 text-sm text-emerald-50/85">
              <li className="flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-300" /> Pembayaran online via Midtrans (QRIS/VA)</li>
              <li>Bayar tunai langsung di toko untuk pengambilan</li>
              <li>Ulasan hanya dari pembeli yang pesanannya selesai</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-emerald-50/70 md:px-6">
            © 2026 Lapaku — Mendukung UMKM Indonesia.
          </p>
        </div>
      </footer>

      {cartToast ? (
        <div
          key={cartToast.key}
          role="status"
          className={`ratis-cart-toast fixed top-4 right-4 z-[90] flex w-[min(360px,calc(100vw-2rem))] items-start gap-3 overflow-hidden rounded-2xl bg-white p-4 pr-3 shadow-[0_16px_40px_rgba(23,35,31,0.18)] ring-1 ring-[#E6DCCB] ${
            cartToastLeaving ? 'ratis-cart-toast--leaving' : ''
          }`}
        >
          {cartToast.imageUrl ? (
            <span className="relative shrink-0">
              <ProductImage
                src={cartToast.imageUrl}
                alt=""
                seed={cartToast.productId}
                className="h-11 w-11 rounded-xl object-cover ring-1 ring-[#E6DCCB]"
              />
              <span className="absolute -right-1.5 -bottom-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-white">
                <Check size={11} strokeWidth={3} aria-hidden="true" />
              </span>
            </span>
          ) : (
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
              <Check size={18} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#17231F]">Ditambahkan ke keranjang</p>
            <p className="mt-0.5 truncate text-[13px] text-[#68766E]">
              {cartToast.quantity} × {cartToast.productName}
            </p>
            <Link
              to="/keranjang"
              onClick={() => setCartToastLeaving(true)}
              className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-bold text-[#0F766E] transition hover:text-[#115E59] hover:underline"
            >
              Lihat Keranjang <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setCartToastLeaving(true)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F1E8D8] hover:text-[#17231F]"
          >
            <X size={16} aria-hidden="true" />
          </button>
          <span aria-hidden="true" className="absolute right-0 bottom-0 left-0 h-[3px] bg-[#EFE9DF]">
            <span className="ratis-cart-toast-bar block h-full w-full bg-[#0F766E]" />
          </span>
        </div>
      ) : null}

      <AuthTransitionCurtain
        enteringDirection={enteringDirection}
        enteringLabel="Selamat datang di Lapaku"
      />
    </div>
  );
}
