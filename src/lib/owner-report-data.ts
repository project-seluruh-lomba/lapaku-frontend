import { ownerApi } from './api/services'

export type OwnerReportPeriodKey = '7d' | '30d' | 'bulan' | 'kustom'
export type OwnerReportDay = { date: string; orders: number; completed: number; pending: number; processing: number; cancelled: number; omzet: number; onlineOrders: number; posOrders: number; onlineOmzet: number; posOmzet: number }
export type OwnerReportProductVisual = 'lapis' | 'pastel' | 'risol' | 'brownies' | 'bolu'
export type OwnerReportProduct = { id: string; name: string; category: string; unit: string; sold: number; revenue: number; visual: OwnerReportProductVisual; tag?: string }
export type OwnerReportSummary = { totalOrders: number; completedOrders: number; pendingOrders: number; processingOrders: number; cancelledOrders: number; omzet: number; averageOrderValue: number; successRate: number; onlineOrders: number; posOrders: number; onlineOmzet: number; posOmzet: number; peakDay: OwnerReportDay | null; averageDailyOmzet: number; products: OwnerReportProduct[] }

function toLocalIsoDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` }
export function parseReportDate(value: string) { const [y,m,d]=value.split('-').map(Number); return new Date(y,m-1,d) }
export function shiftIsoDate(value: string, days: number) { const d=parseReportDate(value); d.setDate(d.getDate()+days); return toLocalIsoDate(d) }
export const reportTodayIso = toLocalIsoDate(new Date())
export const reportMinIso = shiftIsoDate(reportTodayIso, -89)
const shortDateFormatter = new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'short',year:'numeric'})
const mediumDateFormatter = new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'short',year:'numeric'})
const dayMonthFormatter = new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'short'})
const monthYearFormatter = new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'})
export function formatReportDate(value: string) { return shortDateFormatter.format(parseReportDate(value)) }
export function formatReportDateMedium(value: string) { return mediumDateFormatter.format(parseReportDate(value)) }
export function formatReportDateShort(value: string) { return dayMonthFormatter.format(parseReportDate(value)) }
export function formatReportMonth(value: string) { return monthYearFormatter.format(parseReportDate(value)) }
export function formatReportRange(start: string, end: string) { return `${formatReportDateShort(start)} - ${formatReportDate(end)}` }

export let ownerReportDays: OwnerReportDay[] = []
export async function fetchOwnerReports(params?: any) {
  const res: any = await ownerApi.reports(params)
  const data = res?.data ?? res
  ownerReportDays = Array.isArray(data?.days) ? data.days : []
  return { days: ownerReportDays, summary: data?.summary }
}

export function getReportRange(period: OwnerReportPeriodKey, customStart: string, customEnd: string) {
  if (period === '7d') return { start: shiftIsoDate(reportTodayIso, -6), end: reportTodayIso }
  if (period === '30d') return { start: shiftIsoDate(reportTodayIso, -29), end: reportTodayIso }
  if (period === 'bulan') { const today=parseReportDate(reportTodayIso); return { start: toLocalIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), end: reportTodayIso } }
  const end = customEnd > reportTodayIso ? reportTodayIso : customEnd
  const earliestStart = shiftIsoDate(end, -89)
  let start = customStart
  if (start < reportMinIso) start = reportMinIso
  if (start < earliestStart) start = earliestStart
  if (start > end) start = end
  return { start, end }
}
export function filterReportDays(start: string, end: string) { return ownerReportDays.filter((d) => d.date >= start && d.date <= end) }
export function isReportRangeTooWide(start: string, end: string) { const diff = parseReportDate(end).getTime()-parseReportDate(start).getTime(); return Math.round(diff/86400000)+1 > 90 }
export function getPreviousReportDays(start: string, end: string) {
  const startIndex = ownerReportDays.findIndex((d)=>d.date>=start); const endIndex = ownerReportDays.findIndex((d)=>d.date===end)
  if (startIndex<0 || endIndex<0 || endIndex<startIndex) return []
  const len = endIndex-startIndex+1; return ownerReportDays.slice(Math.max(0,startIndex-len), startIndex)
}
export function summarizeOwnerReport(days: OwnerReportDay[]): OwnerReportSummary {
  const totals = days.reduce((a,d)=>({ totalOrders:a.totalOrders+d.orders, completedOrders:a.completedOrders+d.completed, pendingOrders:a.pendingOrders+d.pending, processingOrders:a.processingOrders+d.processing, cancelledOrders:a.cancelledOrders+d.cancelled, omzet:a.omzet+d.omzet, onlineOrders:a.onlineOrders+d.onlineOrders, posOrders:a.posOrders+d.posOrders, onlineOmzet:a.onlineOmzet+d.onlineOmzet, posOmzet:a.posOmzet+d.posOmzet }), { totalOrders:0,completedOrders:0,pendingOrders:0,processingOrders:0,cancelledOrders:0,omzet:0,onlineOrders:0,posOrders:0,onlineOmzet:0,posOmzet:0 })
  const peakDay = days.reduce<OwnerReportDay | null>((p,d)=>!p||d.omzet>p.omzet?d:p,null)
  return { ...totals, averageOrderValue: totals.completedOrders>0?Math.round(totals.omzet/totals.completedOrders):0, successRate: totals.totalOrders>0?(totals.completedOrders/totals.totalOrders)*100:0, peakDay: peakDay&&peakDay.omzet>0?peakDay:null, averageDailyOmzet: days.length>0?Math.round(totals.omzet/days.length):0, products: [] }
}
export function getReportDelta(current: number, previous: number) { if (previous<=0) return null; return ((current-previous)/previous)*100 }
export function escapeReportCsv(value: string | number) { const t=String(value); return t.includes(';')||t.includes('"')||t.includes('\n') ? `"${t.replaceAll('"','""')}"` : t }