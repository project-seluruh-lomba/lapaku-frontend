import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Plus, ShoppingBag } from 'lucide-react';
import type { ChatProduct } from '../../lib/api/types';
import { addCustomerToCart, saveCheckoutSelection } from '../../lib/customer/cart';
import { ProductImage, formatRupiah } from '../customer/ui';

/**
 * Kartu produk yang muncul di bubble chat setelah pelanggan mengirim pesan
 * dari halaman detail produk. Tombol Keranjang/Beli hanya untuk pembeli.
 */
export default function ChatProductCard({
  product,
  shopSlug,
  showActions = false,
  footer,
}: {
  product: ChatProduct;
  shopSlug?: string | null;
  showActions?: boolean;
  footer?: ReactNode;
}) {
  const navigate = useNavigate();
  const [added, setAdded] = useState(false);
  const detailPath =
    shopSlug && product.id
      ? `/toko/${encodeURIComponent(shopSlug)}/produk/${encodeURIComponent(product.id)}`
      : null;
  const outOfStock = product.stock === 0;
  const hasDiscount =
    Boolean(product.discountPercent) &&
    product.originalPrice !== null &&
    product.originalPrice > product.price;

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1800);
    return () => window.clearTimeout(timer);
  }, [added]);

  function addToCart() {
    if (outOfStock) return;
    addCustomerToCart(product.id, 1, product.name, product.image ?? undefined, product.stock ?? undefined);
    setAdded(true);
  }

  function buyNow() {
    if (outOfStock) return;
    addCustomerToCart(product.id, 1, product.name, product.image ?? undefined, product.stock ?? undefined);
    saveCheckoutSelection([product.id]);
    navigate('/keranjang');
  }

  const thumbnail = product.image ? (
    <ProductImage
      src={product.image}
      alt={product.name}
      seed={product.id}
      className="h-full w-full object-cover"
    />
  ) : (
    <span className="inline-flex h-full w-full items-center justify-center text-[#68766E]">
      <ShoppingBag size={22} aria-hidden="true" />
    </span>
  );

  return (
    <div className="w-[min(300px,100%)] rounded-2xl bg-white p-3 text-left text-[#17231F] shadow-[0_6px_18px_rgba(23,35,31,0.08)] ring-1 ring-[#EFE7D7]">
      <div className="flex gap-3">
        {detailPath ? (
          <Link
            to={detailPath}
            aria-label={`Lihat ${product.name}`}
            className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F5F0E4] ring-1 ring-[#EFE7D7]"
          >
            {thumbnail}
          </Link>
        ) : (
          <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F5F0E4] ring-1 ring-[#EFE7D7]">
            {thumbnail}
          </span>
        )}

        <div className="min-w-0 flex-1">
          {detailPath ? (
            <Link
              to={detailPath}
              className="line-clamp-2 text-sm leading-snug font-semibold transition-colors hover:text-[#0F766E]"
            >
              {product.name}
            </Link>
          ) : (
            <p className="line-clamp-2 text-sm leading-snug font-semibold">{product.name}</p>
          )}
          <p className="mt-1 text-base leading-tight font-extrabold">{formatRupiah(product.price)}</p>
          {hasDiscount ? (
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-md bg-rose-50 px-1.5 py-0.5 font-bold text-rose-600 ring-1 ring-rose-100">
                {product.discountPercent}%
              </span>
              <span className="font-semibold text-[#9AA08F] line-through">
                {formatRupiah(product.originalPrice as number)}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {showActions ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={addToCart}
            disabled={outOfStock}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#0F766E] bg-white px-2 text-xs font-bold text-[#0F766E] transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-[#E6DCCB] disabled:text-[#9AA79D]"
          >
            {added ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
            {outOfStock ? 'Stok Habis' : added ? 'Ditambahkan' : 'Keranjang'}
          </button>
          <button
            type="button"
            onClick={buyNow}
            disabled={outOfStock}
            className="inline-flex h-9 items-center justify-center rounded-xl bg-[#0F766E] px-2 text-xs font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-[#C9C2B2]"
          >
            Beli
          </button>
        </div>
      ) : null}

      {footer ? (
        <div className="mt-2 flex items-center justify-end gap-1 text-[11px] tabular-nums text-[#68766E]">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
