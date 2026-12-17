import { ownerApi } from './api/services'

export type OwnerOrderStatus = 'pending' | 'diproses' | 'siap' | 'selesai' | 'dibatalkan'
export type OwnerOrderPaymentStatus =
  | 'belum'
  | 'menunggu'
  | 'dibayar'
  | 'gagal'
  | 'expired'
  | 'refund'
  | 'lunas'
  | 'batal'
export type OwnerOrderFulfillment = 'ambil' | 'kurir-instan' | 'kurir-toko' | 'dikirim'
export type OwnerOrderItem = { name: string; qty: number; unitPrice: number; note?: string; productId?: string; id?: string }
export type OwnerOrder = {
  id: string; code: string; createdAt: string; customerName: string; customerPhone: string;
  fulfillment: OwnerOrderFulfillment; address?: string; items: OwnerOrderItem[]; total: number;
  paymentMethod: string; paymentStatus: OwnerOrderPaymentStatus; status: OwnerOrderStatus;
  isNew?: boolean; note?: string; cancelReason?: string; statusHistory?: any[];
}

export const ownerOrderStatusMeta: Record<OwnerOrderStatus, { label: string; className: string; dotClassName: string }> = {
  pending: { label: 'Menunggu Konfirmasi', className: 'bg-[#fef3c7] text-[#b45309]', dotClassName: 'bg-[#f59e0b]' },
  diproses: { label: 'Sedang Diproses', className: 'bg-[#dbeafe] text-[#1d4ed8]', dotClassName: 'bg-[#2563eb]' },
  siap: { label: 'Siap Dikirim/Diambil', className: 'bg-[#ede9fe] text-[#6d28d9]', dotClassName: 'bg-[#7c3aed]' },
  selesai: { label: 'Selesai', className: 'bg-[#dcfce7] text-[#15803d]', dotClassName: 'bg-[#22c55e]' },
  dibatalkan: { label: 'Dibatalkan', className: 'bg-[#fee2e2] text-[#b91c1c]', dotClassName: 'bg-[#ef4444]' },
}

export let ownerStorePickupAddress = ''
export let ownerStoreBankAccount = { bank: 'BCA', accountNumber: '' }
export const ownerFulfillmentLabels: Record<OwnerOrderFulfillment, string> = {
  ambil: 'Ambil di Toko', 'kurir-instan': 'Kurir Instan (GoSend)', 'kurir-toko': 'Kurir Toko', dikirim: 'Dikirim',
}
export const ownerPaymentStatusMeta: Record<OwnerOrderPaymentStatus, { label: string; dotClassName: string; textClassName: string }> = {
  dibayar: { label: 'Lunas', dotClassName: 'bg-[#16a34a]', textClassName: 'text-[#15803d]' },
  lunas: { label: 'Lunas', dotClassName: 'bg-[#16a34a]', textClassName: 'text-[#15803d]' },
  belum: { label: 'Belum Dibayar', dotClassName: 'bg-[#f59e0b]', textClassName: 'text-[#b45309]' },
  menunggu: { label: 'Menunggu Pembayaran', dotClassName: 'bg-[#f59e0b]', textClassName: 'text-[#b45309]' },
  gagal: { label: 'Gagal Bayar', dotClassName: 'bg-[#ef4444]', textClassName: 'text-[#b91c1c]' },
  expired: { label: 'Kedaluwarsa', dotClassName: 'bg-[#ef4444]', textClassName: 'text-[#b91c1c]' },
  refund: { label: 'Refund', dotClassName: 'bg-[#7c3aed]', textClassName: 'text-[#6d28d9]' },
  batal: { label: 'Batal Bayar', dotClassName: 'bg-[#ef4444]', textClassName: 'text-[#b91c1c]' },
}

/** Nilai lama backend (`lunas`/`batal`) dinormalisasi ke kosakata PRD saat dibaca. */
function normalizePaymentStatus(raw: unknown): OwnerOrderPaymentStatus {
  switch (String(raw ?? 'belum')) {
    case 'lunas':
      return 'dibayar'
    case 'batal':
      return 'gagal'
    case 'menunggu':
    case 'dibayar':
    case 'gagal':
    case 'expired':
    case 'refund':
    case 'belum':
      return String(raw) as OwnerOrderPaymentStatus
    default:
      return 'belum'
  }
}

export const ownerOrders: OwnerOrder[] = []
let orderStore: OwnerOrder[] = []

function normalizeOrder(o: any): OwnerOrder {
  return {
    id: String(o.id), code: String(o.code ?? ''), createdAt: String(o.createdAt ?? new Date().toISOString()),
    customerName: String(o.customerName ?? '-'), customerPhone: String(o.customerPhone ?? '-'),
    fulfillment: (o.fulfillment ?? 'ambil') as OwnerOrderFulfillment, address: o.address ?? undefined,
    items: Array.isArray(o.items) ? o.items.map((i: any) => ({ id: i.id, productId: i.productId, name: String(i.name ?? i.productName ?? ''), qty: Number(i.qty ?? i.quantity ?? 0), unitPrice: Number(i.unitPrice ?? 0), note: i.note ?? undefined })) : [],
    total: Number(o.total ?? 0), paymentMethod: String(o.paymentMethod ?? '-'), paymentStatus: normalizePaymentStatus(o.paymentStatus),
    status: (o.status ?? 'pending') as OwnerOrderStatus, isNew: !!o.isNew, note: o.note ?? undefined, cancelReason: o.cancelReason ?? undefined, statusHistory: o.statusHistory,
  }
}

export async function fetchOwnerOrders(params?: any): Promise<OwnerOrder[]> {
  const res: any = await ownerApi.orders(params)
  const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  orderStore = list.map(normalizeOrder)
  ownerOrders.splice(0, ownerOrders.length, ...orderStore)
  return getOwnerOrders()
}

export function getOwnerOrders(): OwnerOrder[] { return [...orderStore] }
export function updateOwnerOrder(order: OwnerOrder) {
  const i = orderStore.findIndex((x) => x.id === order.id)
  if (i >= 0) orderStore[i] = { ...order }
  const j = ownerOrders.findIndex((x) => x.id === order.id)
  if (j >= 0) ownerOrders[j] = { ...order }
}
export function addOwnerOrder(order: OwnerOrder) { orderStore.unshift(order); ownerOrders.unshift(order) }
export function getNextOwnerOrderSequence(): number {
  return orderStore.reduce((h, o) => { const n = Number(o.code.split('-').at(-1)); return Number.isFinite(n) ? Math.max(h, n) : h }, 0) + 1
}
export function buildOwnerOrderCode(sequence: number): string {
  const now = new Date(); const stamp = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`
  return `RTS-${stamp}-${String(sequence).padStart(3,'0')}`
}

export function setOwnerOrderStoreContext(ctx: { pickupAddress?: string; bank?: { bank: string; accountNumber: string } }) {
  if (ctx.pickupAddress !== undefined) ownerStorePickupAddress = ctx.pickupAddress
  if (ctx.bank) ownerStoreBankAccount = ctx.bank
}