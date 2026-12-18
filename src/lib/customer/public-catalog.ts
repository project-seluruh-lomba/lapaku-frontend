import { publicStorefrontApi } from '../api/services';
import type {
  PublicCategory,
  PublicProduct,
  PublicShop,
  PublicShopProduct,
} from '../api/types';
import type { DemoCategory, DemoProduct, DemoShop } from './demo-data';

/**
 * Adapter respons storefront publik backend (`/public/*`) ke bentuk
 * `DemoProduct`/`DemoShop`/`DemoCategory` yang sudah dipakai komponen
 * customer (`ProductCard`, halaman detail, keranjang, checkout).
 *
 * Backend tidak menyimpan foto produk — foto diisi placeholder
 * deterministik supaya komponen lama tetap aman. Harga (termasuk diskon
 * Flash Sale P20), rating/ulasan agregat (P18), stok, dan satuan selalu
 * berasal dari backend.
 */

const placeholderImage = (seed: string) => `https://picsum.photos/seed/${seed}/700/700`;

type PublicProductLike = {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  stock: number;
  sold?: number;
  stockUnit?: string | null;
  minStock?: number | null;
  discountPercent?: number | null;
  flashSaleEndsAt?: string | null;
  effectivePrice?: number | null;
  ratingAvg?: number | null;
  ratingCount?: number | null;
  imageUrl?: string | null;
  images?: string[] | null;
  category?: { id: string; name: string; slug: string } | null;
};

function toDemoProduct(
  product: PublicProductLike,
  shop: { id: string; name: string; slug: string },
): DemoProduct {
  const uploaded = [
    ...(product.imageUrl ? [product.imageUrl] : []),
    ...(Array.isArray(product.images) ? product.images : []),
  ].filter((url): url is string => typeof url === 'string' && url.length > 0);
  const image = uploaded[0] ?? placeholderImage(product.id);
  return {
    id: product.id,
    shopId: shop.id,
    shopSlug: shop.slug,
    shopName: shop.name,
    name: product.name,
    category: product.category?.name ?? 'Umum',
    price: product.price,
    discountPercent: product.discountPercent ?? undefined,
    flashSaleEndsAt: product.flashSaleEndsAt ?? undefined,
    effectivePrice: product.effectivePrice ?? undefined,
    stock: product.stock,
    stockUnit: product.stockUnit ?? 'pcs',
    minStock: product.minStock ?? 5,
    ratingAvg: product.ratingAvg ?? 0,
    ratingCount: product.ratingCount ?? 0,
    soldCount: product.sold ?? 0,
    ratingDistribution: [0, 0, 0, 0, 0],
    image,
    gallery:
      uploaded.length > 0
        ? uploaded
        : [
            image,
            placeholderImage(`${product.id}-b`),
            placeholderImage(`${product.id}-c`),
          ],
    description: product.description ?? '',
  };
}

export function mapPublicProduct(product: PublicProduct): DemoProduct {
  return toDemoProduct(product, product.shop);
}

export function mapShopProduct(
  product: PublicShopProduct,
  shop: { id: string; name: string; slug: string },
): DemoProduct {
  return toDemoProduct(product, shop);
}

export function mapPublicShop(shop: PublicShop): DemoShop {
  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    description: shop.description ?? '',
    productCount: shop.productCount,
    image: shop.photoUrl ?? placeholderImage(shop.slug),
  };
}

const CATEGORY_TINTS = [
  '#DCE8DC',
  '#F6E3CE',
  '#DCE9F2',
  '#F7ECD2',
  '#FBE3E8',
  '#E6E1F2',
  '#EDEAE2',
];

function categoryIcon(slug: string): DemoCategory['icon'] {
  const key = slug.toLowerCase();
  if (key.includes('minum') || key.includes('kopi')) return 'coffee';
  if (key.includes('makanan') || key.includes('kue') || key.includes('pastry') || key.includes('roti'))
    return 'food';
  if (key.includes('fashion') || key.includes('pakaian')) return 'shirt';
  if (key.includes('rumah')) return 'home';
  if (key.includes('kecantikan') || key.includes('beauty')) return 'sparkles';
  if (key.includes('kerajinan')) return 'flower';
  if (key.includes('pertanian') || key.includes('tani')) return 'plant';
  if (key.includes('jasa') || key.includes('layanan')) return 'tools';
  return 'grid';
}

/** Kategori lama yang sudah digabung ke Makanan/Kerajinan — tidak ditampilkan lagi. */
const LEGACY_CATEGORY_SLUGS = new Set(['kue-basah-tradisional', 'pastry-roti', 'hampers-paket']);

/** Kategori backend (id = slug) + entri khusus "Semua" di posisi terakhir, seperti sebelumnya. */
export function mapPublicCategories(categories: PublicCategory[]): DemoCategory[] {
  const mapped = categories
    .filter((category) => !LEGACY_CATEGORY_SLUGS.has(category.slug))
    .map((category, index) => ({
      id: category.slug,
      name: category.name,
      icon: categoryIcon(category.slug),
      tint: CATEGORY_TINTS[index % CATEGORY_TINTS.length],
    }));
  return [...mapped, { id: 'semua', name: 'Semua', icon: 'all', tint: '#EDEAE2' }];
}

/** Ambil semua halaman produk publik (endpoint membatasi limit maksimum 50 per halaman). */
export async function fetchAllPublicProducts(params?: {
  q?: string;
  category?: string;
}): Promise<DemoProduct[]> {
  const pageSize = 50;
  const firstPage = await publicStorefrontApi.products({ ...params, page: 1, limit: pageSize });
  const all = [...firstPage.data];
  const totalPages = Math.max(1, Math.ceil(firstPage.meta.total / pageSize));
  for (let page = 2; page <= totalPages; page += 1) {
    const nextPage = await publicStorefrontApi.products({ ...params, page, limit: pageSize });
    all.push(...nextPage.data);
  }
  return all.map(mapPublicProduct);
}
