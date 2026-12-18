import { ownerApi } from './api/services'
import { getOwnerSession } from './owner-auth'

export type StoreVerificationEntry = { id: string; title: string; date: string; description: string; actor: string; tone: 'success' | 'danger' | 'neutral'; current?: boolean; isReason?: boolean }
export type StoreProfilePhoto = { id: string; label: string; caption: string; visual: 'kitchen' | 'front' | 'pickup' }
export type StoreProfileData = {
  name: string; slug: string; category: string; tagline: string; description: string; logoUrl: string; registeredAt: string; updatedAt: string; photoUrl: string | null;
  whatsapp: string; email: string; address: string; addressNote: string; coordinates: string; mapUrl: string; mapEmbedUrl: string;
  operationalHours: { label: string; value: string }[]; deliveryServices: { label: string; description: string }[];
  nib: string; nibRegistration: string; pirt: { value: string; issuer: string; validity: string; status: string };
  halal: { value: string; issuer: string; validity: string; status: string }; bank: { shortName: string; name: string; accountNumber: string; accountHolder: string };
  photos: StoreProfilePhoto[]; verificationHistory: StoreVerificationEntry[];
}

const base: StoreProfileData = {
  name: 'Toko', slug: 'toko', category: 'UMKM', tagline: '', description: '', logoUrl: '', registeredAt: '-', updatedAt: '-', photoUrl: null,
  whatsapp: '-', email: '-', address: '-', addressNote: '', coordinates: '-6.2,106.8', mapUrl: 'https://www.google.com/maps',
  mapEmbedUrl: 'https://maps.google.com/maps?q=-6.2,106.8&z=16&hl=id&output=embed',
  operationalHours: [{ label: 'Senin - Sabtu', value: '08.00 - 17.00 WIB' }], deliveryServices: [],
  nib: '-', nibRegistration: '-', pirt: { value: '-', issuer: '-', validity: '-', status: '-' }, halal: { value: '-', issuer: '-', validity: '-', status: '-' },
  bank: { shortName: 'BCA', name: 'Bank Central Asia (BCA)', accountNumber: '-', accountHolder: '-' }, photos: [], verificationHistory: [],
}
export const ownerStoreProfile: StoreProfileData = { ...base }
let cached: StoreProfileData | null = null

function toSlug(name: string) { return name.toLowerCase().trim().replace(/[^a-z0-9\s-]/g,'').replace(/\s+/g,'-').replace(/-+/g,'-') }
export function getStoreSlug(name: string) { return toSlug(name) }

export function mapShopToStoreProfile(shop: any, fallbackName?: string): StoreProfileData {
  const pd = shop?.profileData ?? {}
  const name = shop?.name ?? fallbackName ?? base.name
  const address = typeof shop?.address === 'string' && shop.address !== '-' ? shop.address : ''
  const coords = pd.coordinates ?? ''
  const mapQuery = address || coords || 'Indonesia'
  return {
    ...base,
    name, slug: shop?.slug ?? toSlug(name), category: pd.category ?? base.category, tagline: pd.tagline || '-', description: shop?.description ?? '', logoUrl: pd.logoUrl ?? '', photoUrl: typeof shop?.photoUrl === 'string' && shop.photoUrl.startsWith('http') ? shop.photoUrl : null,
    registeredAt: shop?.createdAt ? new Date(shop.createdAt).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}) : '-',
    updatedAt: shop?.updatedAt ? new Date(shop.updatedAt).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}) : '-',
    whatsapp: pd.whatsapp ?? shop?.phone ?? '-', email: shop?.email ?? '-', address: shop?.address ?? '-', addressNote: shop?.addressNote ?? pd.addressNote ?? '',
    coordinates: coords, mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`,
    mapEmbedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=16&hl=id&output=embed`,
    operationalHours: Array.isArray(shop?.operationalHours) ? shop.operationalHours : Array.isArray(pd.schedule) ? pd.schedule.map((s:any)=>({ label: s.label, value: s.open ? `${s.openTime}-${s.closeTime} WIB` : 'Tutup' })) : base.operationalHours,
    deliveryServices: Array.isArray(pd.deliveryServices) ? pd.deliveryServices : base.deliveryServices,
    nib: shop?.nib ?? '-', nibRegistration: pd.nibRegistration ?? '-', pirt: { ...base.pirt, ...(pd.pirt ?? {}), value: pd.pirtValue ?? pd.pirt?.value ?? '-' },
    halal: { ...base.halal, ...(pd.halal ?? {}), value: pd.halalValue ?? pd.halal?.value ?? '-' }, bank: { ...base.bank, ...(pd.bank ?? {}) },
    photos: Array.isArray(pd.photos) ? pd.photos : [], verificationHistory: Array.isArray(shop?.statusHistory) ? shop.statusHistory.map((h:any)=>({ id:h.id, title:h.toStatus, date:new Date(h.createdAt).toLocaleString('id-ID'), description:h.reason ?? '', actor:h.changedBy?.name ?? 'Sistem', tone: h.toStatus==='aktif'?'success':h.toStatus==='ditolak'?'danger':'neutral' })) : [],
  }
}

export async function fetchOwnerStoreProfile() {
  const res: any = await ownerApi.shop()
  const shop = res?.data ?? res
  cached = mapShopToStoreProfile(shop, getOwnerSession()?.storeName)
  Object.assign(ownerStoreProfile, cached)
  return getOwnerStoreProfile()
}

export function getOwnerStoreProfile(fallbackName?: string): StoreProfileData { return { ...(cached ?? { ...base, name: fallbackName ?? base.name, slug: toSlug(fallbackName ?? base.name) }) } }
export type StoreScheduleEntry = { id: 'weekday'|'sunday'; label: string; note: string; open: boolean; openTime: string; closeTime: string }
export const defaultStoreSchedule: StoreScheduleEntry[] = [
  { id:'weekday', label:'Senin - Sabtu', note:'Operasional reguler', open:true, openTime:'07:30', closeTime:'18:00' },
  { id:'sunday', label:'Minggu', note:'Pre-order', open:true, openTime:'08:00', closeTime:'14:00' },
]
export function getOwnerStoreSchedule(): StoreScheduleEntry[] { return defaultStoreSchedule.map((s)=>({...s})) }
export type OwnerStoreProfileOverride = any
export function saveOwnerStoreProfile(_override: OwnerStoreProfileOverride) { /* legacy no-op; use ownerApi.updateShop */ }