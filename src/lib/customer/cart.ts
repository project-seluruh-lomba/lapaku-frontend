export const CUSTOMER_CART_UPDATED_EVENT = 'ratis:customer-cart-updated';

export type CustomerCartItem = {
  productId: string;
  quantity: number;
};

export type CustomerCartAddedDetail = {
  productId: string;
  productName?: string;
  imageUrl?: string;
  quantity: number;
};

const CART_STORAGE_KEY = 'ratis.customer.cart';
/** Batas jumlah per produk sesuai PRD/backend DTO (1–99 per pesanan). */
export const MAX_QUANTITY_PER_PRODUCT = 99;

/**
 * Batas efektif jumlah: 99, dibatasi juga oleh stok bila pemanggil mengetahuinya.
 * Tanpa info stok hanya batas 99 yang berlaku (stok diverifikasi server saat checkout).
 */
function quantityCap(maxQuantity?: number): number {
  if (maxQuantity === undefined || !Number.isFinite(maxQuantity)) {
    return MAX_QUANTITY_PER_PRODUCT;
  }
  return Math.min(MAX_QUANTITY_PER_PRODUCT, Math.max(0, Math.floor(maxQuantity)));
}

function parseCart(raw: string | null): CustomerCartItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (
        typeof item === 'object' &&
        item !== null &&
        typeof (item as CustomerCartItem).productId === 'string' &&
        typeof (item as CustomerCartItem).quantity === 'number'
      ) {
        const quantity = Math.min(
          MAX_QUANTITY_PER_PRODUCT,
          Math.max(0, Math.floor((item as CustomerCartItem).quantity)),
        );
        return quantity > 0 ? [{ productId: (item as CustomerCartItem).productId, quantity }] : [];
      }
      return [];
    });
  } catch {
    return [];
  }
}

export function getCustomerCart(): CustomerCartItem[] {
  return parseCart(localStorage.getItem(CART_STORAGE_KEY));
}

export function getCustomerCartCount(): number {
  return getCustomerCart().reduce((sum, item) => sum + item.quantity, 0);
}

/** Tambahkan produk ke keranjang lokal (digabung per produk) + beri tahu header/badge lewat event. */
export function addCustomerToCart(
  productId: string,
  quantity: number,
  productName?: string,
  imageUrl?: string,
  /** Stok tersedia bila diketahui pemanggil — jumlah kumulatif tidak melebihi stok ini. */
  maxQuantity?: number,
): CustomerCartItem[] {
  const cap = quantityCap(maxQuantity);
  if (cap === 0) return getCustomerCart();
  const qty = Math.max(1, Math.floor(quantity) || 1);
  const cappedQty = Math.min(cap, qty);
  const cart = getCustomerCart();
  const existing = cart.find((item) => item.productId === productId);
  const before = existing?.quantity ?? 0;
  if (existing) {
    existing.quantity = Math.min(cap, existing.quantity + cappedQty);
  } else {
    cart.push({ productId, quantity: cappedQty });
  }

  // Toast menampilkan jumlah yang benar-benar bertambah (0 bila sudah di batas).
  persistCustomerCart(cart, {
    productId,
    productName,
    imageUrl,
    quantity: (existing?.quantity ?? cappedQty) - before,
  });
  return cart;
}

/**
 * Ubah jumlah satu produk (<=0 menghapusnya). Tanpa nama produk: tidak memicu toast.
 * `maxQuantity` = stok tersedia bila diketahui — jumlah tidak melebihi stok itu (maks. 99).
 */
export function updateCustomerCartQuantity(
  productId: string,
  quantity: number,
  maxQuantity?: number,
): CustomerCartItem[] {
  const qty = Math.floor(quantity);
  const cap = quantityCap(maxQuantity);
  const appliedQty = Number.isFinite(qty) && qty > 0 ? Math.min(cap, qty) : 0;
  const cart = getCustomerCart();
  const next = appliedQty > 0
    ? cart.map((item) =>
        item.productId === productId
          ? { ...item, quantity: appliedQty }
          : item,
      )
    : cart.filter((item) => item.productId !== productId);
  persistCustomerCart(next, { productId, quantity: appliedQty });
  return next;
}

export function removeCustomerFromCart(productId: string): CustomerCartItem[] {
  const next = getCustomerCart().filter((item) => item.productId !== productId);
  persistCustomerCart(next, { productId, quantity: 0 });
  return next;
}

/** Hapus beberapa item sekaligus (mis. yang terpilih di halaman keranjang). */
export function removeCustomerCartItems(productIds: string[]): CustomerCartItem[] {
  const removed = new Set(productIds);
  const next = getCustomerCart().filter((item) => !removed.has(item.productId));
  persistCustomerCart(next, { productId: '', quantity: 0 });
  return next;
}

export const CUSTOMER_CHECKOUT_SELECTION_KEY = 'ratis.customer.checkout-selection';

/** Simpan pilihan item keranjang yang lanjut ke checkout (halaman keranjang → checkout). */
export function saveCheckoutSelection(productIds: string[]): void {
  try {
    sessionStorage.setItem(CUSTOMER_CHECKOUT_SELECTION_KEY, JSON.stringify(productIds));
  } catch {
    // Sesi tidak tersedia: checkout akan memakai seluruh isi keranjang.
  }
}

/** Pilihan item dari halaman keranjang; null bila tidak ada (kunjungan langsung). */
export function readCheckoutSelection(): string[] | null {
  try {
    const raw = sessionStorage.getItem(CUSTOMER_CHECKOUT_SELECTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearCheckoutSelection(): void {
  try {
    sessionStorage.removeItem(CUSTOMER_CHECKOUT_SELECTION_KEY);
  } catch {
    // Abaikan: pilihan basi hanya berdampak pada kunjungan checkout berikutnya.
  }
}

function persistCustomerCart(cart: CustomerCartItem[], detail: CustomerCartAddedDetail): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Penyimpanan penuh/tidak tersedia: keranjang sesi ini tetap berjalan lewat event.
  }

  window.dispatchEvent(
    new CustomEvent<CustomerCartAddedDetail>(CUSTOMER_CART_UPDATED_EVENT, { detail }),
  );
}
