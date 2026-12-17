import { customerAddressesApi } from './api/services';
import type { CustomerAddressPayload, SavedAddressApi } from './api/types';
import { getCustomerToken } from './customer-auth';

export type SavedAddress = {
  id: string
  label: string
  recipientName?: string
  phone?: string
  detail: string
  kelurahan?: string
  kecamatan?: string
  city?: string
  postalCode?: string
  note?: string
  lat?: string
  lon?: string
  isDefault?: boolean
}

export const ADDRESS_STORAGE_KEY = 'ratis_customer_addresses'

function toText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export function readAddresses(): SavedAddress[] {
  try {
    const raw = localStorage.getItem(ADDRESS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((a: any) => a && typeof a.label === 'string' && typeof a.detail === 'string')
      .map((a: any) => ({
        id: typeof a.id === 'string' ? a.id : crypto.randomUUID(),
        label: a.label,
        recipientName: toText(a.recipientName),
        phone: toText(a.phone),
        detail: a.detail,
        kelurahan: toText(a.kelurahan),
        kecamatan: toText(a.kecamatan),
        city: toText(a.city),
        postalCode: toText(a.postalCode),
        note: toText(a.note) || undefined,
        lat: toText(a.lat) || undefined,
        lon: toText(a.lon) || undefined,
        isDefault: Boolean(a.isDefault),
      }))
  } catch {
    return []
  }
}

export function saveAddresses(list: SavedAddress[]): void {
  try {
    localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* noop */
  }
}

export function makeId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `addr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  }
}

/** Baris alamat server (`/auth/me/addresses`) -> bentuk `SavedAddress` frontend. */
export function mapApiAddress(row: SavedAddressApi): SavedAddress {
  const emptyToUndefined = (value: string | null | undefined) =>
    value?.trim() ? value : undefined;
  return {
    id: row.id,
    label: row.label?.trim() || 'Rumah',
    recipientName: row.recipientName ?? '',
    phone: row.phone ?? '',
    detail: row.detail || row.address || '',
    kelurahan: emptyToUndefined(row.kelurahan),
    kecamatan: emptyToUndefined(row.kecamatan),
    city: emptyToUndefined(row.city),
    postalCode: emptyToUndefined(row.postalCode),
    note: emptyToUndefined(row.note),
    lat: emptyToUndefined(row.lat),
    lon: emptyToUndefined(row.lon),
    isDefault: Boolean(row.isDefault),
  };
}

/** Bentuk frontend -> payload `POST|PATCH /auth/me/addresses` (validasi backend: nama penerima, HP, detail). */
export function toApiAddressPayload(address: SavedAddress): CustomerAddressPayload {
  return {
    label: address.label?.trim() || 'Rumah',
    recipientName: address.recipientName?.trim() ?? '',
    phone: address.phone?.trim() ?? '',
    detail: address.detail.trim(),
    kelurahan: address.kelurahan?.trim() || undefined,
    kecamatan: address.kecamatan?.trim() || undefined,
    city: address.city?.trim() || undefined,
    postalCode: address.postalCode?.trim() || undefined,
    note: address.note?.trim() || undefined,
    lat: address.lat?.trim() || undefined,
    lon: address.lon?.trim() || undefined,
    isDefault: Boolean(address.isDefault),
  };
}

function hasCustomerToken(): boolean {
  try {
    return Boolean(getCustomerToken());
  } catch {
    return false;
  }
}

/**
 * Tarik alamat dari server (P13) dan perbarui cache localStorage.
 * - Belum login / server gagal: kembalikan salinan lokal apa adanya.
 * - Server kosong tetapi lokal punya alamat lama: coba unggah sekali ke
 *   akun (migrasi alamat era-localStorage), lalu pakai hasil server.
 * - Server berisi: server menang (sinkron antar perangkat).
 */
export async function syncAddressesFromServer(): Promise<SavedAddress[]> {
  if (!hasCustomerToken()) return readAddresses();
  try {
    const serverRows = await customerAddressesApi.list();
    const serverAddresses = (Array.isArray(serverRows) ? serverRows : []).map(mapApiAddress);
    if (serverAddresses.length > 0) {
      saveAddresses(serverAddresses);
      return serverAddresses;
    }
    const localAddresses = readAddresses();
    if (localAddresses.length === 0) return serverAddresses;
    for (const address of localAddresses) {
      try {
        await customerAddressesApi.create(toApiAddressPayload(address));
      } catch {
        /* abaikan per alamat; yang lain tetap dicoba */
      }
    }
    const refreshed = (await customerAddressesApi.list()).map(mapApiAddress);
    if (refreshed.length > 0) {
      saveAddresses(refreshed);
      return refreshed;
    }
    return localAddresses;
  } catch {
    return readAddresses();
  }
}

/**
 * Simpan satu alamat ke server lalu kembalikan bentuk dari server.
 * Alamat editan lama (id lokal) yang ditolak server dicoba dibuat baru.
 * Melempar error bila server gagal sama sekali — pemanggil boleh fallback lokal.
 */
export async function saveAddressToServer(
  address: SavedAddress,
  mode: 'create' | 'update',
): Promise<SavedAddress> {
  const payload = toApiAddressPayload(address);
  if (mode === 'create') {
    return mapApiAddress(await customerAddressesApi.create(payload));
  }
  try {
    return mapApiAddress(await customerAddressesApi.update(address.id, payload));
  } catch {
    return mapApiAddress(await customerAddressesApi.create(payload));
  }
}

/** Jadikan alamat utama di server (`PATCH isDefault`). */
export async function setDefaultAddressOnServer(id: string): Promise<SavedAddress> {
  return mapApiAddress(await customerAddressesApi.update(id, { isDefault: true }));
}

/** Hapus alamat di server. */
export async function deleteAddressOnServer(id: string): Promise<void> {
  await customerAddressesApi.remove(id);
}

export function formatSavedAddress(address: SavedAddress): string {
  return [address.detail, address.kelurahan, address.kecamatan, address.city, address.postalCode]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(', ')
}

export function googleMapsEmbedUrl(address: string): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`
}

export function googleMapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}
