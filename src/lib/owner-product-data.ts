import { ownerApi } from './api/services'

export type ProductStockStatus = 'aman' | 'menipis' | 'habis'
export type ProductEtalaseStatus = 'aktif' | 'nonaktif'
export type OwnerProduct = {
  id: string; name: string; sku: string; category: string; categoryId?: string; price: number; detail: string;
  stock: number; stockUnit: string; minStock: number; sold: number; soldUnit: string; soldPeriod: string;
  etalase: ProductEtalaseStatus; description?: string; favorite?: boolean; seasonal?: boolean; isActive?: boolean;
  /** Diskon Flash Sale persen (P20); `price` adalah harga normal, harga jual efektif dihitung server. */
  discountPercent?: number | null; flashSaleEndsAt?: string | null;
  /** Foto produk: gambar utama + galeri tambahan (URL Cloudinary). */
  imageUrl?: string | null; images?: string[];
}
export const productCategories = ['Makanan', 'Kerajinan'] as const
export const stockAdjustReasons = ['Restock produksi', 'Koreksi stok opname', 'Produk rusak / kedaluwarsa', 'Pesanan offline', 'Retur pelanggan'] as const
export const ownerProducts: OwnerProduct[] = []
let productStore: OwnerProduct[] = []

function normalizeProduct(p: any): OwnerProduct {
  return {
    id: String(p.id), name: String(p.name ?? ''), sku: String(p.sku ?? '-'), category: String(p.category?.name ?? p.category ?? '-'),
    categoryId: p.categoryId ?? p.category?.id, price: Number(p.price ?? 0), detail: String(p.detail ?? 'per pcs'),
    stock: Number(p.stock ?? 0), stockUnit: String(p.stockUnit ?? 'pcs'), minStock: Number(p.minStock ?? 0),
    sold: Number(p.sold ?? 0), soldUnit: String(p.soldUnit ?? p.stockUnit ?? 'pcs'), soldPeriod: String(p.soldPeriod ?? 'total'),
    etalase: (p.etalase ?? p.etalaseStatus ?? 'aktif') as ProductEtalaseStatus, description: p.description ?? undefined,
    favorite: !!p.favorite, seasonal: !!p.seasonal, isActive: p.isActive !== false,
    discountPercent: p.discountPercent ?? null, flashSaleEndsAt: p.flashSaleEndsAt ?? null,
    imageUrl: p.imageUrl ?? null, images: Array.isArray(p.images) ? p.images : [],
  }
}

export async function fetchOwnerProducts(params?: any): Promise<OwnerProduct[]> {
  const res: any = await ownerApi.products(params)
  const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  productStore = list.map(normalizeProduct)
  ownerProducts.splice(0, ownerProducts.length, ...productStore)
  return getOwnerProducts()
}

export function getOwnerProducts(): OwnerProduct[] { return [...productStore] }
export function addOwnerProduct(product: OwnerProduct) { productStore.unshift(product); ownerProducts.unshift(product) }
export function updateOwnerProduct(product: OwnerProduct) {
  const i = productStore.findIndex((p) => p.id === product.id)
  if (i >= 0) productStore[i] = { ...product }
  const j = ownerProducts.findIndex((p) => p.id === product.id)
  if (j >= 0) ownerProducts[j] = { ...product }
}
export function findOwnerProductByName(name: string) {
  const normalized = name.trim().toLowerCase()
  return productStore.find((p) => p.name.trim().toLowerCase() === normalized) ||
    productStore.find((p) => normalized.split(/\s+/).filter((t)=>t.length>3).every((t)=>p.name.toLowerCase().includes(t)))
}
export function restoreProductStock(items: { name: string; qty: number }[]) {
  for (const item of items) { const p = findOwnerProductByName(item.name); if (p) updateOwnerProduct({ ...p, stock: p.stock + item.qty }) }
}
export function getProductStockStatus(product: OwnerProduct): ProductStockStatus {
  if (product.stock <= 0) return 'habis'
  if (product.stock <= product.minStock) return 'menipis'
  return 'aman'
}
export const stockStatusMeta: Record<ProductStockStatus, { label: string; className: string; barClassName: string }> = {
  aman: { label: 'Stok Aman', className: 'bg-[#d9f7ea] text-primary', barClassName: 'bg-primary' },
  menipis: { label: 'Menipis', className: 'bg-[#fdf0d3] text-[#b45309]', barClassName: 'bg-[#f0a52b]' },
  habis: { label: 'Stok Habis', className: 'bg-[#fde7e7] text-[#dc2626]', barClassName: 'bg-[#ef4444]' },
}