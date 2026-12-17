import type { OwnerStoreStatus } from './owner-auth'
import { ownerApi } from './api/services'

export type OwnerTrendPoint = { label: string; omzet: number }
export const ownerStatusMeta: Record<OwnerStoreStatus, { label: string; badgeClassName: string; dotClassName: string }> = {
  pending: { label: 'Menunggu Verifikasi', badgeClassName: 'bg-[#fef3c7] text-[#b45309]', dotClassName: 'bg-[#f59e0b]' },
  ditolak: { label: 'Ditolak', badgeClassName: 'bg-[#fee2e2] text-[#b91c1c]', dotClassName: 'bg-[#ef4444]' },
  aktif: { label: 'Aktif', badgeClassName: 'bg-[#dcfce7] text-[#15803d]', dotClassName: 'bg-[#22c55e]' },
  nonaktif: { label: 'Nonaktif', badgeClassName: 'bg-[#e2e8f0] text-[#475569]', dotClassName: 'bg-slate-400' },
}
export type OwnerProductVisual = 'lapis' | 'pastel' | 'risol' | 'brownies'
export type OwnerTopProduct = { id: string; name: string; sold: number; remaining: number; unit: string; revenue: string; rank: number; visual: OwnerProductVisual }
export type OwnerOrderStatus = 'pending' | 'diproses' | 'selesai' | 'dibatalkan'
export type OwnerOrder = { id: string; code: string; time: string; customer: string; items: string[]; fulfillment: string; total: number; status: OwnerOrderStatus }
export type OwnerLowStockItem = { id: string; name: string; category: string; remaining: number; minimum: number; unit: string; level: 'kritis' | 'hampir' }
export type OwnerNotification = { id: string; title: string; message: string; time: string; to: string }

export const ownerSalesTrend7: OwnerTrendPoint[] = []
export const ownerSalesTrend30: OwnerTrendPoint[] = []
export const ownerTopProducts: OwnerTopProduct[] = []
export const ownerOrdersNeedingAction: OwnerOrder[] = []
export const ownerLowStockItems: OwnerLowStockItem[] = []
export const ownerNotifications: OwnerNotification[] = []

export async function fetchOwnerDashboard(range: '7d' | '30d') {
  const res: any = await ownerApi.dashboard(range)
  return res?.data?.data ?? res?.data ?? res
}