import { ownerApi } from './api/services'

export type FinanceAllocationGroupId = 'bahan-baku' | 'kemasan' | 'operasional' | 'lainnya'
export type FinanceCategoryId = 'bahan-baku' | 'kemasan' | 'operasional' | 'gaji' | 'sewa' | 'pemasaran' | 'lainnya'
export type FinancePaymentMethodId = 'kas' | 'transfer' | 'qris'
export type FinanceTransactionType = 'expense' | 'income'
export type FinanceTransactionSource = 'manual' | 'otomatis'
export type FinanceTransaction = {
  id: string; reference: string; type: FinanceTransactionType; title: string; detail?: string; vendor?: string; invoiceNumber?: string;
  amount: number; categoryId: FinanceCategoryId | null; source: FinanceTransactionSource; date: string; time: string;
  paymentMethodId: FinancePaymentMethodId | null; paymentMethod: string;
}

export const financeAllocationGroups = [
  { id: 'bahan-baku', label: 'Bahan Baku', barClassName: 'bg-[#0f766e]', dotClassName: 'bg-[#0f766e]' },
  { id: 'kemasan', label: 'Kemasan', barClassName: 'bg-[#5fbfae]', dotClassName: 'bg-[#5fbfae]' },
  { id: 'operasional', label: 'Operasional', barClassName: 'bg-[#99d8cb]', dotClassName: 'bg-[#99d8cb]' },
  { id: 'lainnya', label: 'Gaji & Lainnya', barClassName: 'bg-[#cbd5e1]', dotClassName: 'bg-[#cbd5e1]' },
] as const

export const financeCategoryMeta: Record<FinanceCategoryId, { label: string; group: FinanceAllocationGroupId }> = {
  'bahan-baku': { label: 'Bahan Baku', group: 'bahan-baku' }, kemasan: { label: 'Kemasan', group: 'kemasan' },
  operasional: { label: 'Operasional', group: 'operasional' }, gaji: { label: 'Gaji & Upah', group: 'lainnya' },
  sewa: { label: 'Sewa & Utilitas', group: 'lainnya' }, pemasaran: { label: 'Pemasaran', group: 'lainnya' }, lainnya: { label: 'Lainnya', group: 'lainnya' },
}
export const financeCategories = (Object.entries(financeCategoryMeta) as [FinanceCategoryId, { label: string; group: FinanceAllocationGroupId }][]).map(([id, meta]) => ({ id, ...meta }))
export const financePaymentMethods = [
  { id: 'kas', label: 'Kas Toko / Tunai', shortLabel: 'Kas Toko / Tunai' },
  { id: 'transfer', label: 'Transfer Bank', shortLabel: 'Transfer Bank' },
  { id: 'qris', label: 'QRIS / E-Wallet', shortLabel: 'QRIS / E-Wallet' },
] as const
export const financeQuickAmounts = [50000, 100000, 250000, 500000, 1_000_000]
export let financeInitialAllocation: Record<FinanceAllocationGroupId, number> = { 'bahan-baku': 0, kemasan: 0, operasional: 0, lainnya: 0 }
export let financeInitialManualCount = 0
export const financePeriodBase: Record<'hari'|'7d'|'bulan'|'tahun', { income: number; expense: number; orders: number }> = {
  hari: { income: 0, expense: 0, orders: 0 }, '7d': { income: 0, expense: 0, orders: 0 }, bulan: { income: 0, expense: 0, orders: 0 }, tahun: { income: 0, expense: 0, orders: 0 },
}
export const financeLiquidityAccounts = [{ id: 'bank', label: 'BCA Usaha', amount: 0 }, { id: 'kas', label: 'Kas Tunai Laci Toko', amount: 0 }]
export const financeCashflowTrend = { income: [] as number[], expense: [] as number[] }
export const financeInitialTransactions: FinanceTransaction[] = []
let financeStore: FinanceTransaction[] = []

function normalizeFinance(x: any): FinanceTransaction {
  return {
    id: String(x.id), reference: String(x.reference ?? ''), type: (x.type ?? 'expense') as FinanceTransactionType, title: String(x.title ?? ''),
    detail: x.detail ?? undefined, vendor: x.vendor ?? undefined, invoiceNumber: x.invoiceNumber ?? undefined, amount: Number(x.amount ?? 0),
    categoryId: (x.categoryId ?? null) as FinanceCategoryId | null, source: (x.source ?? 'manual') as FinanceTransactionSource,
    date: String(x.date ?? '').slice(0,10), time: String(x.time ?? ''), paymentMethodId: (x.paymentMethodId ?? null) as FinancePaymentMethodId | null,
    paymentMethod: String(x.paymentMethod ?? '-'),
  }
}

export async function fetchOwnerFinance(params?: any) {
  const res: any = await ownerApi.finance(params)
  const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  financeStore = list.map(normalizeFinance)
  financeInitialTransactions.splice(0, financeInitialTransactions.length, ...financeStore)
  const s = res?.summary ?? {}
  financeInitialManualCount = Number(s.manualCount ?? financeStore.filter((x)=>x.source==='manual').length)
  financeInitialAllocation = { 'bahan-baku': Number(s.allocation?.['bahan-baku'] ?? 0), kemasan: Number(s.allocation?.kemasan ?? 0), operasional: Number(s.allocation?.operasional ?? 0), lainnya: Number(s.allocation?.lainnya ?? 0) }
  financePeriodBase.bulan = { income: Number(s.income ?? 0), expense: Number(s.expense ?? 0), orders: 0 }
  return { transactions: getOwnerFinance(), summary: s }
}
export function getOwnerFinance() { return [...financeStore] }