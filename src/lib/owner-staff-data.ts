import { ownerApi } from './api/services'

export type StaffRole = 'Kasir & Layanan Pesanan' | 'Koordinator Dapur & Stok' | 'Packing & Kurir Hand-off' | 'Packing & Ekspedisi Kurir' | 'Staf Magang Dapur (Eks)'
export type AccessModule = 'Pesanan' | 'POS Kasir' | 'Chat Pelanggan' | 'Penyesuaian Stok' | 'Opname Bahan' | 'Cetak Resi' | 'Status Kirim'
export type StaffStatus = 'Aktif' | 'Nonaktif'
export type StaffAvatarColor = 'green' | 'blue' | 'gray'
export type StaffShiftId = 'pagi' | 'sore' | 'fleksibel'
export type StaffMember = {
  id: string; name: string; email: string; phone: string; avatarColor: StaffAvatarColor; avatarInitials: string;
  role: StaffRole; access: AccessModule[]; lastActive: string; lastActiveDevice: string; status: StaffStatus;
  shiftId?: StaffShiftId; workDays?: string[]; branch?: string; internalNote?: string;
}
export type StaffRoleOption = { role: StaffRole; badge: string; description: string; access: AccessModule[] }
export const staffQuota = 5
export const staffShiftOptions = [
  { id: 'pagi', name: 'Shift Pagi', range: '07.30 - 15.30', description: 'Fokus buka warung, prep sarapan, & peak makan siang.' },
  { id: 'sore', name: 'Shift Sore', range: '13.00 - 21.00', description: 'Layanan makan malam, rekap closing kasir, & tutup toko.' },
  { id: 'fleksibel', name: 'Shift Penuh / Fleksibel', range: '08.00 - 18.00', description: 'Khusus hari perayaan katering atau pengganti rotasi.' },
] as const
export const staffWorkDayOptions = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu']
export function formatStaffWorkDays(days?: string[]) {
  const selected = days && days.length > 0 ? days : staffWorkDayOptions.slice(0, 6)
  if (selected.length === 7) return 'Setiap hari'
  if (selected.length === 6 && selected[0] === 'Senin' && selected[5] === 'Sabtu') return 'Senin - Sabtu'
  if (selected.length === 5 && selected[0] === 'Senin' && selected[4] === 'Jumat') return 'Senin - Jumat'
  return selected.join(', ')
}
export const staffRoleOptions: StaffRoleOption[] = [
  { role: 'Kasir & Layanan Pesanan', badge: 'Rekomendasi Shift Depan', description: 'Menerima pesanan baru, cetak struk POS bluetooth, melayani QRIS statis di meja kasir, dan menyelesaikan transaksi pembeli.', access: ['Pesanan','POS Kasir','Chat Pelanggan'] },
  { role: 'Koordinator Dapur & Stok', badge: 'Produksi & Bahan', description: 'Opname sisa bahan harian, update porsi siap jual, dan menandai menu habis saat jam sibuk.', access: ['Penyesuaian Stok','Opname Bahan','Pesanan'] },
  { role: 'Packing & Ekspedisi Kurir', badge: 'Handover Pengiriman', description: 'Cetak label alamat, validasi resi kurir instan, dan dokumentasi serah-terima.', access: ['Pesanan','Cetak Resi','Status Kirim'] },
]
export const initialStaffData: StaffMember[] = []
let staffStore: StaffMember[] = []

function normalizeStaff(s: any): StaffMember {
  return {
    id: String(s.id), name: String(s.name ?? ''), email: String(s.email ?? ''), phone: String(s.phone ?? '-'),
    avatarColor: (s.avatarColor ?? 'green') as StaffAvatarColor, avatarInitials: String(s.avatarInitials ?? 'ST'),
    role: (s.role ?? 'Kasir & Layanan Pesanan') as StaffRole, access: Array.isArray(s.access) ? s.access : ['Pesanan'],
    lastActive: String(s.lastActive ?? '-'), lastActiveDevice: String(s.lastActiveDevice ?? ''), status: (s.status ?? 'Aktif') as StaffStatus,
    shiftId: s.shiftId, workDays: Array.isArray(s.workDays) ? s.workDays : [], branch: s.branch ?? '', internalNote: s.internalNote ?? '',
  }
}

export async function fetchOwnerStaff() {
  const res: any = await ownerApi.staff()
  const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  staffStore = list.map(normalizeStaff)
  initialStaffData.splice(0, initialStaffData.length, ...staffStore)
  return getOwnerStaff()
}
export const staffStatusMeta: Record<StaffStatus, { badge: string; dot: string }> = {
  Aktif: { badge: 'bg-[#dcfce7] text-[#15803d]', dot: 'bg-[#22c55e]' },
  Nonaktif: { badge: 'bg-[#e2e8f0] text-[#475569]', dot: 'bg-slate-400' },
}
export const staffAvatarMeta: Record<StaffAvatarColor, string> = { green: 'bg-[#d7f5e9] text-primary', blue: 'bg-[#e2ecff] text-[#3b5bdb]', gray: 'bg-[#e2e8f0] text-slate-500' }
export function getOwnerStaff(): StaffMember[] { return [...staffStore] }
export function addOwnerStaff(staff: StaffMember) { staffStore.unshift(staff); initialStaffData.unshift(staff) }
export function updateOwnerStaff(id: string, updates: Partial<Pick<StaffMember, 'name'|'phone'|'avatarInitials'|'role'|'shiftId'|'workDays'|'branch'|'internalNote'>>) {
  const i = staffStore.findIndex((s) => s.id === id); if (i >= 0) staffStore[i] = { ...staffStore[i], ...updates }
  const j = initialStaffData.findIndex((s) => s.id === id); if (j >= 0) initialStaffData[j] = { ...initialStaffData[j], ...updates }
}
export function updateOwnerStaffStatus(id: string, status: StaffStatus) {
  const i = staffStore.findIndex((s) => s.id === id); if (i >= 0) staffStore[i] = { ...staffStore[i], status }
  const j = initialStaffData.findIndex((s) => s.id === id); if (j >= 0) initialStaffData[j] = { ...initialStaffData[j], status }
}
export function isStaffEmailTaken(email: string) { const n=email.trim().toLowerCase(); return staffStore.some((s)=>s.email.trim().toLowerCase()===n) }
export function getActiveStaffCount() { return staffStore.filter((s) => s.status === 'Aktif').length }
export function getAvailableStaffSlots() { return Math.max(0, staffQuota - getActiveStaffCount()) }
export function getRoleAccess(role: StaffRole): AccessModule[] { return staffRoleOptions.find((i)=>i.role===role)?.access ? [...staffRoleOptions.find((i)=>i.role===role)!.access] : ['Pesanan'] }