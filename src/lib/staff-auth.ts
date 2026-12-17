import { AuthError } from './auth'
import { authApi } from './api/services'

export type StaffStoreStatus = 'pending' | 'ditolak' | 'aktif' | 'nonaktif'

export type StaffSession = {
  email: string
  name: string
  role: 'STAFF'
  staffRole: string
  storeName: string
  storeStatus: StaffStoreStatus
  loginAt: string
  token: string
  userId: string
  shopId: string
}

const SESSION_KEY = 'ratis.staff.session'

function isStaffStoreStatus(value: unknown): value is StaffStoreStatus {
  return (
    value === 'pending' ||
    value === 'ditolak' ||
    value === 'aktif' ||
    value === 'nonaktif'
  )
}

function parseSession(raw: string | null): StaffSession | null {
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as Partial<StaffSession>
    if (typeof parsed.email !== 'string' || typeof parsed.name !== 'string') return null
    if (parsed.role !== 'STAFF') return null
    if (typeof parsed.token !== 'string' || typeof parsed.userId !== 'string') return null
    if (typeof parsed.shopId !== 'string') return null

    return {
      email: parsed.email,
      name: parsed.name,
      role: 'STAFF',
      staffRole: typeof parsed.staffRole === 'string' ? parsed.staffRole : 'Staf Toko',
      storeName: typeof parsed.storeName === 'string' ? parsed.storeName : 'Toko Anda',
      storeStatus: isStaffStoreStatus(parsed.storeStatus) ? parsed.storeStatus : 'aktif',
      loginAt: typeof parsed.loginAt === 'string' ? parsed.loginAt : new Date().toISOString(),
      token: parsed.token,
      userId: parsed.userId,
      shopId: parsed.shopId,
    }
  } catch {
    return null
  }
}

export function getStaffSession(): StaffSession | null {
  return (
    parseSession(localStorage.getItem(SESSION_KEY)) ||
    parseSession(sessionStorage.getItem(SESSION_KEY))
  )
}

export function getStaffToken(): string | null {
  return getStaffSession()?.token ?? null
}

export function getStaffCode(session: StaffSession): string {
  return `STF-${session.userId.slice(-4).toUpperCase()}`
}

export function saveStaffSession(session: StaffSession, remember: boolean) {
  clearStaffSession()
  const storage = remember ? localStorage : sessionStorage
  storage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearStaffSession() {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
}

type StaffLoginInput = {
  email: string
  password: string
}

export async function loginStaff({ email, password }: StaffLoginInput): Promise<StaffSession> {
  try {
    const result = await authApi.login({ email: email.trim().toLowerCase(), password })
    const user = result.user
    if (user.role !== 'STAFF') {
      throw new AuthError('forbidden', 'Akun ini bukan akun staf. Silakan masuk melalui portal yang sesuai.')
    }

    const shop = (result as { shop?: { id: string; name: string; status: string } }).shop
    if (!shop) {
      throw new AuthError('forbidden', 'Akun staf belum terhubung ke toko. Hubungi pemilik toko.')
    }

    return {
      email: user.email,
      name: user.name,
      role: 'STAFF',
      staffRole: typeof user.staffRole === 'string' && user.staffRole ? user.staffRole : 'Staf Toko',
      storeName: shop.name,
      storeStatus: isStaffStoreStatus(shop.status) ? shop.status : 'pending',
      loginAt: new Date().toISOString(),
      token: result.accessToken,
      userId: user.id,
      shopId: shop.id,
    }
  } catch (error: any) {
    if (error instanceof AuthError) throw error
    const status = error?.response?.status ?? error?.statusCode
    const message =
      error?.userMessage ||
      error?.response?.data?.message ||
      'Email atau kata sandi staf tidak sesuai.'
    if (status === 401) throw new AuthError('invalid-credentials', message)
    if (status === 403) {
      const disabled = String(message).toLowerCase().includes('dinonaktifkan')
      throw new AuthError(disabled ? 'account-disabled' : 'forbidden', message)
    }
    if (status === 429) throw new AuthError('rate-limited', message)
    throw new AuthError('unknown', message)
  }
}

export async function refreshStaffSession(): Promise<StaffSession | null> {
  const current = getStaffSession()
  if (!current?.token) return null

  try {
    const me: any = await authApi.me()
    const shop = me.shop
    if (me.role !== 'STAFF') return current

    const next: StaffSession = {
      ...current,
      email: typeof me.email === 'string' ? me.email : current.email,
      name: typeof me.name === 'string' ? me.name : current.name,
      staffRole:
        typeof me.staffRole === 'string' && me.staffRole ? me.staffRole : current.staffRole,
      storeName: shop?.name ?? current.storeName,
      storeStatus: isStaffStoreStatus(shop?.status) ? shop.status : current.storeStatus,
      userId: typeof me.id === 'string' ? me.id : current.userId,
      shopId: typeof shop?.id === 'string' ? shop.id : current.shopId,
    }
    const remember = !!localStorage.getItem(SESSION_KEY)
    saveStaffSession(next, remember)
    return next
  } catch {
    return current
  }
}
