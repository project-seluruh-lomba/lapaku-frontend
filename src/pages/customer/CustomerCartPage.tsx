import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Minus, Plus, ShoppingBag, TicketPercent, Trash2 } from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { ProductCard, ProductImage, formatRupiah, getFlashSale } from '../../components/customer/ui';
import {
  CUSTOMER_CART_UPDATED_EVENT,
  MAX_QUANTITY_PER_PRODUCT,
  getCustomerCart,
  removeCustomerCartItems,
  saveCheckoutSelection,
  removeCustomerFromCart,
  updateCustomerCartQuantity,
  type CustomerCartItem,
} from '../../lib/customer/cart';
import { fetchAllPublicProducts } from '../../lib/customer/public-catalog';
import { getCustomerSession } from '../../lib/customer-auth';
import type { DemoProduct } from '../../lib/customer/demo-data';

type CartLine = {
  product: DemoProduct;
  flashSale: ReturnType<typeof getFlashSale>;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  maxQty: number;
};

type CartGroup = {
  shopId: string;
  shopName: string;
  shopImage: string;
  lines: CartLine[];
};

export default function CustomerCartPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<CustomerCartItem[]>(() => getCustomerCart());
  const [unselectedIds, setUnselectedIds] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const refresh = () => setItems(getCustomerCart());
    window.addEventListener(CUSTOMER_CART_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(CUSTOMER_CART_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  // Harga/stok terbaru dari API publik — keranjang lokal hanya menyimpan id + jumlah.
  const productsQuery = useQuery({
    queryKey: ['public-products'],
    queryFn: () => fetchAllPublicProducts(),
  });
  const allProducts = productsQuery.data ?? [];

  const lines = useMemo<CartLine[]>(
    () =>
      items.flatMap((item) => {
        const product = allProducts.find((candidate) => candidate.id === item.productId);
        if (!product) return [];
        const flashSale = getFlashSale(product);
        const unitPrice = flashSale ? flashSale.salePrice : product.price;
        return [
          {
            product,
            flashSale,
            unitPrice,
            quantity: item.quantity,
            lineTotal: unitPrice * item.quantity,
            maxQty: Math.min(MAX_QUANTITY_PER_PRODUCT, product.stock),
          },
        ];
      }),
    [items, allProducts],
  );

  // Stok bisa turun sejak produk dimasukkan: clamp jumlah tersimpan ke batas terbaru
  // (1–99 & stok) supaya subtotal di sini sama dengan yang dikirim ke checkout/server.
  useEffect(() => {
    for (const line of lines) {
      if (line.maxQty > 0 && line.quantity > line.maxQty) {
        updateCustomerCartQuantity(line.product.id, line.maxQty, line.maxQty);
      }
    }
  }, [lines]);

  // Dikelompokkan per toko — tiap toko jadi kotak sendiri, bukan satu daftar.
  const groups = useMemo<CartGroup[]>(() => {
    const byShop = new Map<string, CartGroup>();
    for (const line of lines) {
      const shopId = line.product.shopId;
      const group =
        byShop.get(shopId) ??
        {
          shopId,
          shopName: line.product.shopName,
          shopImage: line.product.image,
          lines: [],
        };
      group.lines.push(line);
      byShop.set(shopId, group);
    }
    return [...byShop.values()];
  }, [lines]);

  const isSelected = (productId: string) => !unselectedIds.has(productId);
  const selectedLines = lines.filter((line) => isSelected(line.product.id));
  const selectedSubtotal = selectedLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const selectedQuantity = selectedLines.reduce((sum, line) => sum + line.quantity, 0);

  // Rekomendasi tetap ditampilkan walau produknya sudah masuk keranjang —
  // tombol "+ Keranjang" di kartunya bisa ditekan lagi untuk menambah jumlah.
  const recommendations = allProducts.slice(0, 8);
  const allSelected = lines.length > 0 && selectedLines.length === lines.length;

  function toggleItem(productId: string) {
    setUnselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function toggleAll() {
    setUnselectedIds(
      allSelected ? new Set(lines.map((line) => line.product.id)) : new Set<string>(),
    );
  }

  function toggleShop(group: CartGroup) {
    const groupAllSelected = group.lines.every((line) => isSelected(line.product.id));
    setUnselectedIds((prev) => {
      const next = new Set(prev);
      for (const line of group.lines) {
        if (groupAllSelected) next.add(line.product.id);
        else next.delete(line.product.id);
      }
      return next;
    });
  }

  function handleCheckout() {
    saveCheckoutSelection(selectedLines.map((line) => line.product.id));
    // Checkout wajib login (PRD): tamu diarahkan masuk dulu, keranjang lokal tetap tersimpan.
    if (!getCustomerSession()) {
      navigate(`/masuk?next=${encodeURIComponent('/checkout')}`);
      return;
    }
    navigate('/checkout');
  }

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10">
        <h1 className="font-display text-2xl font-semibold text-[#17231F] md:text-3xl">Keranjang</h1>

        {productsQuery.isLoading && items.length > 0 ? (
          <p className="mt-6 text-sm text-[#68766E]" role="status">
            Memuat isi keranjang…
          </p>
        ) : productsQuery.isError && items.length > 0 ? (
          <p className="mt-6 text-sm text-[#68766E]">
            Produk di keranjang gagal dimuat dari server.{' '}
            <button type="button" onClick={() => void productsQuery.refetch()} className="font-bold text-[#0F766E] hover:underline">
              Coba lagi
            </button>
          </p>
        ) : lines.length === 0 ? (
          <div className="mt-6 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
              <ShoppingBag size={28} aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-[#17231F]">Keranjangmu masih kosong</h2>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Produk yang kamu tambahkan dari halaman detail akan muncul di sini.
            </p>
            <Link
              to="/"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
            >
              Mulai Belanja <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
            <div className="min-w-0 space-y-4">
            {/* Bar pilih semua */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-[#E6DCCB] sm:px-5">
              <span className="flex items-center gap-3">
                <CartCheckbox
                  checked={allSelected}
                  onToggle={toggleAll}
                  label="Pilih semua produk"
                />
                <span className="text-sm font-bold text-[#17231F]">
                  Pilih Semua{' '}
                  <span className="font-semibold text-[#68766E]">({selectedLines.length})</span>
                </span>
              </span>
              <button
                type="button"
                disabled={selectedLines.length === 0}
                onClick={() =>
                  removeCustomerCartItems(selectedLines.map((line) => line.product.id))
                }
                className="text-sm font-bold text-[#0F766E] transition hover:text-[#115E59] disabled:cursor-not-allowed disabled:text-[#C9C2B2]"
              >
                Hapus
              </button>
            </div>

            {/* Satu kotak per toko */}
            {groups.map((group) => {
              const groupAllSelected = group.lines.every((line) => isSelected(line.product.id));
              return (
                <section
                  key={group.shopId}
                  aria-label={`Keranjang dari toko ${group.shopName}`}
                  className="rounded-2xl bg-white ring-1 ring-[#E6DCCB]"
                >
                  <div className="flex items-center gap-3 px-4 pt-4 sm:px-5">
                    <CartCheckbox
                      checked={groupAllSelected}
                      onToggle={() => toggleShop(group)}
                      label={`Pilih semua produk dari ${group.shopName}`}
                    />
                    <ProductImage
                      src={group.shopImage}
                      alt=""
                      seed={group.shopId}
                      className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-[#E6DCCB]"
                    />
                    <h2 className="truncate text-sm font-bold text-[#17231F] sm:text-base">
                      {group.shopName}
                    </h2>
                  </div>

                  <ul className="divide-y divide-[#F3EFE6]">
                    {group.lines.map(
                      ({ product, flashSale, unitPrice, quantity, lineTotal, maxQty }) => (
                        <li key={product.id} className="flex gap-3 px-4 py-4 sm:px-5">
                          <CartCheckbox
                            checked={isSelected(product.id)}
                            onToggle={() => toggleItem(product.id)}
                            label={`Pilih ${product.name}`}
                            className="mt-1"
                          />

                          <div className="relative shrink-0">
                            <Link
                              to={`/toko/${product.shopSlug}/produk/${product.id}`}
                              aria-label={`Lihat ${product.name}`}
                            >
                              <ProductImage
                                src={product.image}
                                alt={product.name}
                                seed={product.id}
                                className="h-20 w-20 rounded-xl bg-white object-cover ring-1 ring-[#E6DCCB] sm:h-24 sm:w-24"
                              />
                            </Link>
                            {flashSale ? (
                              <span className="absolute -top-1.5 -left-1.5 rounded-md bg-[#EE4D2D] px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                                -{flashSale.discountPercent}%
                              </span>
                            ) : null}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                {product.stock > 0 ? (
                                  <p className="text-[11px] font-bold text-[#E86A17]">
                                    Sisa {product.stock}
                                  </p>
                                ) : (
                                  <p className="text-[11px] font-bold text-red-600">Stok habis</p>
                                )}
                                <Link
                                  to={`/toko/${product.shopSlug}/produk/${product.id}`}
                                  className="text-[#17231F] transition-colors hover:text-[#0F766E]"
                                >
                                  <h3 className="mt-0.5 line-clamp-2 text-sm font-medium sm:text-[15px]">
                                    {product.name}
                                  </h3>
                                </Link>
                              </div>

                              <div className="shrink-0 text-right">
                                <p
                                  className={`flex items-center justify-end gap-1 text-sm font-extrabold whitespace-nowrap sm:text-base ${
                                    flashSale ? 'text-rose-600' : 'text-[#17231F]'
                                  }`}
                                >
                                  {flashSale ? (
                                    <TicketPercent
                                      size={15}
                                      className="shrink-0 text-rose-500"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  {formatRupiah(lineTotal)}
                                </p>
                                {flashSale ? (
                                  <p className="mt-0.5 text-xs font-semibold whitespace-nowrap text-[#9AA08F] line-through">
                                    {formatRupiah(flashSale.originalPrice * quantity)}
                                  </p>
                                ) : null}
                                {quantity > 1 ? (
                                  <p className="mt-0.5 text-[11px] whitespace-nowrap text-[#68766E]">
                                    {formatRupiah(unitPrice)} × {quantity}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            <div className="mt-3 flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                aria-label={`Hapus ${product.name} dari keranjang`}
                                onClick={() => removeCustomerFromCart(product.id)}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#68766E] transition hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 size={17} aria-hidden="true" />
                              </button>
                              <div className="inline-flex h-9 items-center rounded-full bg-white ring-1 ring-[#E6DCCB]">
                                <button
                                  type="button"
                                  aria-label={`Kurangi jumlah ${product.name}`}
                                  disabled={quantity <= 1}
                                  onClick={() => updateCustomerCartQuantity(product.id, quantity - 1, maxQty)}
                                  className="inline-flex h-full w-9 items-center justify-center rounded-l-full text-[#17231F] transition hover:bg-[#F1E8D8] disabled:text-[#C9C2B2] disabled:hover:bg-transparent"
                                >
                                  <Minus size={15} aria-hidden="true" />
                                </button>
                                <span className="w-8 text-center text-sm font-extrabold" aria-live="polite">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tambah jumlah ${product.name}`}
                                  disabled={quantity >= maxQty}
                                  onClick={() => updateCustomerCartQuantity(product.id, quantity + 1, maxQty)}
                                  className="inline-flex h-full w-9 items-center justify-center rounded-r-full text-[#17231F] transition hover:bg-[#F1E8D8] disabled:text-[#C9C2B2] disabled:hover:bg-transparent"
                                >
                                  <Plus size={15} aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      ),
                    )}
                  </ul>
                </section>
              );
            })}
            </div>

            <aside
              aria-label="Ringkasan keranjang"
              className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] lg:sticky lg:top-24"
            >
              <h2 className="text-base font-bold text-[#17231F]">Ringkasan Keranjang</h2>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#68766E]">Subtotal ({selectedQuantity} item dipilih)</dt>
                  <dd className="font-bold whitespace-nowrap text-[#17231F]">
                    {formatRupiah(selectedSubtotal)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-[#E6DCCB] pt-3">
                  <dt className="font-bold text-[#17231F]">Total</dt>
                  <dd className="text-lg font-extrabold whitespace-nowrap text-[#0B3B34]">
                    {formatRupiah(selectedSubtotal)}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                disabled={selectedLines.length === 0}
                onClick={handleCheckout}
                className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0B3B34] text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-[#C9C2B2]"
              >
                Lanjut ke Checkout
              </button>
            </aside>
          </div>
        )}

        {recommendations.length > 0 ? (
          <section
            aria-label="Rekomendasi untukmu"
            className="mt-12 lg:max-w-[calc(100%-384px)]"
          >
            <h2 className="font-display text-xl font-semibold text-[#17231F] md:text-2xl">
              Rekomendasi untukmu
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4">
              {recommendations.map((product) => (
                <ProductCard key={product.id} product={product} showCartButton />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </CustomerShell>
  );
}

function CartCheckbox({
  checked,
  onToggle,
  label,
  className = '',
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] ring-1 transition ${className} ${
        checked
          ? 'bg-[#00AA13] text-white ring-[#00AA13]'
          : 'bg-white text-transparent ring-[#C9C2B2] hover:ring-[#0F766E]'
      }`}
    >
      <Check size={13} strokeWidth={3} aria-hidden="true" />
    </button>
  );
}
