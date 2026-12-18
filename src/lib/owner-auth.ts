import { AuthError } from './auth'
import { authApi, ownerApi } from './api/services'

export type OwnerStoreStatus = 'pending' | 'ditolak' | 'aktif' | 'nonaktif'

export type OwnerSession = {
  email: string
  name: string
  storeName: string
  storeStatus: OwnerStoreStatus
  loginAt: string
  token?: string
  userId?: string
  shopId?: string
  role?: string
}

const SESSION_KEY = 'ratis.owner.session'

function isOwnerStoreStatus(value: unknown): value is OwnerStoreStatus {
  return value === 'pending' || value === 'ditolak' || value === 'aktif' || value === 'nonaktif'
}

function parseSession(raw: string | null): OwnerSession | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<OwnerSession>
    if (typeof parsed.email !== 'string' || typeof parsed.name !== 'string') return null
    return {
      email: parsed.email,
      name: parsed.name,
      storeName: typeof parsed.storeName === 'string' ? parsed.storeName : 'Toko Anda',
      storeStatus: isOwnerStoreStatus(parsed.storeStatus) ? parsed.storeStatus : 'aktif',
      loginAt: typeof parsed.loginAt === 'string' ? parsed.loginAt : new Date().toISOString(),
      token: typeof parsed.token === 'string' ? parsed.token : undefined,
      userId: typeof parsed.userId === 'string' ? parsed.userId : undefined,
      shopId: typeof parsed.shopId === 'string' ? parsed.shopId : undefined,
      role: typeof parsed.role === 'string' ? parsed.role : undefined,
    }
  } catch {
    return null
  }
}

export function getOwnerSession(): OwnerSession | null {
  const local = parseSession(localStorage.getItem(SESSION_KEY))
  if (local) return local
  return parseSession(sessionStorage.getItem(SESSION_KEY))
}

export function getOwnerToken(): string | null {
  return getOwnerSession()?.token ?? null
}

export function saveOwnerSession(session: OwnerSession, remember: boolean) {
  clearOwnerSession()
  const storage = remember ? localStorage : sessionStorage
  storage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function updateOwnerStoreName(storeName: string) {
  for (const storage of [localStorage, sessionStorage]) {
    const raw = storage.getItem(SESSION_KEY)
    if (!raw) continue
    const session = parseSession(raw)
    if (!session) continue
    storage.setItem(SESSION_KEY, JSON.stringify({ ...session, storeName }))
  }
}

export function clearOwnerSession() {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
}

type OwnerLoginInput = { email: string; password: string }

export async function loginOwner({ email, password }: OwnerLoginInput): Promise<OwnerSession> {
  try {
    const result: any = await authApi.ownerLogin({ email: email.trim().toLowerCase(), password })
    const user = result.user ?? result
    const shop = result.shop ?? user.shop
    if (user?.role && user.role !== 'OWNER') throw new AuthError('forbidden', 'Akun ini bukan pemilik UMKM.')
    return {
      email: user.email,
      name: user.name,
      storeName: shop?.name ?? 'Toko Anda',
      storeStatus: isOwnerStoreStatus(shop?.status) ? shop.status : 'pending',
      loginAt: new Date().toISOString(),
      token: result.accessToken,
      userId: user.id,
      shopId: shop?.id,
      role: user.role,
    }
  } catch (error: any) {
    if (error instanceof AuthError) throw error
    const status = error?.response?.status ?? error?.statusCode
    const message = error?.userMessage || error?.response?.data?.message || 'Email atau kata sandi tidak sesuai.'
    if (status === 401) throw new AuthError('invalid-credentials', message)
    if (status === 403) throw new AuthError('account-disabled', message)
    throw new AuthError('unknown', message)
  }
}

export type RegisterOwnerInput = {
  ownerName: string
  email: string
  phone: string
  password: string
  confirmPassword: string
  storeName: string
  storeDescription: string
  storeAddress: string
  nib: string
  tagline?: string
  photoUrl?: string
  otpCode: string
}

const MAX_OWNER_PHOTO_BYTES = 2 * 1024 * 1024

function ownerPhotoError(error: any, fallback: string): string {
  const message = error?.response?.data?.message || error?.userMessage || error?.message
  if (typeof message === 'string' && message.trim()) return message
  if (Array.isArray(message) && message.length) return message.join(' ')
  return fallback
}

async function uploadFileToCloudinary(
  file: File,
  sign: { cloudName: string; apiKey: string; timestamp: number; signature: string; folder: string },
  label: string,
): Promise<string> {
  if (file.size > MAX_OWNER_PHOTO_BYTES) {
    throw new Error(`Ukuran ${label} maksimal 2 MB. Pilih foto yang lebih kecil.`)
  }
  const form = new FormData()
  form.append('file', file)
  form.append('api_key', sign.apiKey)
  form.append('timestamp', String(sign.timestamp))
  form.append('signature', sign.signature)
  form.append('folder', sign.folder)

  let response: Response
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`,
      { method: 'POST', body: form },
    )
  } catch {
    throw new Error(`Gagal mengunggah ${label}. Periksa koneksi lalu coba lagi.`)
  }
  const payload = (await response.json().catch(() => null)) as {
    secure_url?: string
    error?: { message?: string }
  } | null
  if (!response.ok || !payload?.secure_url) {
    throw new Error(payload?.error?.message || `Gagal mengunggah ${label} ke Cloudinary.`)
  }
  return payload.secure_url
}

/** Unggah foto usaha langsung ke Cloudinary (signed upload); mengembalikan secure_url. */
export async function uploadOwnerShopPhoto(file: File): Promise<string> {
  let sign
  try {
    sign = await authApi.signOwnerShopPhoto()
  } catch (error: any) {
    throw new Error(ownerPhotoError(error, 'Gagal menyiapkan unggahan foto usaha. Coba lagi.'))
  }
  return uploadFileToCloudinary(file, sign, 'foto usaha')
}

/**
 * Unggah foto produk langsung ke Cloudinary (folder ratis/products lewat
 * endpoint owner). Bila backend lama belum punya endpoint itu (404),
 * mundur ke penanda foto toko lama agar form tetap bisa menyimpan foto.
 */
export async function uploadOwnerProductPhoto(file: File): Promise<string> {
  try {
    const sign = await ownerApi.signProductPhoto()
    return await uploadFileToCloudinary(file, sign, 'foto produk')
  } catch (productError: any) {
    const status = productError?.response?.status ?? productError?.statusCode
    if (status !== 404) {
      throw new Error(ownerPhotoError(productError, 'Gagal menyiapkan unggahan foto produk. Coba lagi.'))
    }
    try {
      const sign = await authApi.signOwnerShopPhoto()
      return await uploadFileToCloudinary(file, sign, 'foto produk')
    } catch (fallbackError: any) {
      throw new Error(
        ownerPhotoError(fallbackError, 'Gagal menyiapkan unggahan foto produk. Coba lagi.'),
      )
    }
  }
}

export type OwnerRegisterOtpResult = {
  phone: string
  phoneMasked: string
  expiresAt: string
  expiresInSeconds: number
  resendAfterSeconds: number
  devOtp?: string
}

function otpErrorMessage(error: any, fallback: string): string {
  const message = error?.userMessage || error?.response?.data?.message || fallback
  return Array.isArray(message) ? message.join(' ') : message
}

export async function requestOwnerRegisterOtp(
  phone: string,
): Promise<OwnerRegisterOtpResult> {
  try {
    return await authApi.requestOwnerRegisterOtp({ phone: phone.trim() })
  } catch (error: any) {
    const status = error?.response?.status ?? error?.statusCode
    const message = otpErrorMessage(error, 'Gagal mengirim kode OTP. Coba lagi.')
    if (status === 409) throw new AuthError('phone-taken', message)
    if (status === 429) throw new AuthError('otp-cooldown', message)
    throw new AuthError('unknown', message)
  }
}

export async function registerOwner(input: RegisterOwnerInput): Promise<OwnerSession> {
  try {
    const result: any = await authApi.register({
      name: input.ownerName.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      password: input.password,
      confirmPassword: input.confirmPassword,
      shopName: input.storeName.trim(),
      description: input.storeDescription.trim(),
      address: input.storeAddress.trim(),
      nib: input.nib?.trim() || undefined,
      tagline: input.tagline?.trim() || undefined,
      photoUrl: input.photoUrl || undefined,
      otpCode: input.otpCode.trim(),
    })
    const user = result.user ?? result
    const shop = result.shop
    return {
      email: user.email,
      name: user.name,
      storeName: shop?.name ?? input.storeName.trim(),
      storeStatus: isOwnerStoreStatus(shop?.status) ? shop.status : 'pending',
      loginAt: new Date().toISOString(),
      token: result.accessToken,
      userId: user.id,
      shopId: shop?.id,
      role: user.role,
    }
  } catch (error: any) {
    const status = error?.response?.status ?? error?.statusCode
    const message = error?.userMessage || error?.response?.data?.message || 'Pendaftaran gagal.'
    if (status === 409) throw new AuthError('email-taken', message)
    throw new AuthError('unknown', message)
  }
}

export async function refreshOwnerSession() {
  const current = getOwnerSession()
  if (!current?.token) return null
  try {
    const me: any = await ownerApi.me()
    const user = me.user ?? me
    const shop = me.shop ?? user.shop
    const next: OwnerSession = {
      ...current,
      email: user.email ?? current.email,
      name: user.name ?? current.name,
      storeName: shop?.name ?? current.storeName,
      storeStatus: isOwnerStoreStatus(shop?.status) ? shop.status : current.storeStatus,
      userId: user.id ?? current.userId,
      shopId: shop?.id ?? current.shopId,
      role: user.role ?? current.role,
    }
    const remember = !!localStorage.getItem(SESSION_KEY)
    saveOwnerSession(next, remember)
    return next
  } catch {
    return current
  }
}