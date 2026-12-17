import { api } from './api/client';

export type CustomerAuthProvider = 'email' | 'google';

export type CustomerSession = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  role: 'CUSTOMER';
  authProvider: CustomerAuthProvider;
  token: string;
  loginAt: string;
};

export class CustomerAuthError extends Error {
  statusCode?: number;
  /** Kode stabil dari backend (mis. GOOGLE_NOT_REGISTERED) bila ada. */
  code?: string;
  constructor(message: string, statusCode?: number, code?: string) {
    super(message);
    this.name = 'CustomerAuthError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const SESSION_KEY = 'ratis.customer.session';

/** Foto profil bawaan untuk akun manual (email/password). */
export const CUSTOMER_MANUAL_AVATAR_URL =
  'https://i.pinimg.com/736x/8a/e9/e9/8ae9e92fa4e69967aa61bf2bda967b7b.jpg';

/**
 * PP yang tampil: avatar tersimpan (Google/Cloudinary) bila ada,
 * selain itu gambar bawaan untuk akun manual.
 */
export function getCustomerAvatarUrl(session: CustomerSession | null): string {
  if (session?.avatarUrl) return session.avatarUrl;
  return CUSTOMER_MANUAL_AVATAR_URL;
}

type CustomerUserPayload = {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  authProvider?: CustomerAuthProvider;
};

function parseSession(raw: string | null): CustomerSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CustomerSession>;
    if (
      typeof parsed.email !== 'string' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.token !== 'string' ||
      parsed.role !== 'CUSTOMER'
    ) {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : '',
      email: parsed.email,
      name: parsed.name,
      phone: typeof parsed.phone === 'string' ? parsed.phone : null,
      avatarUrl: typeof parsed.avatarUrl === 'string' && parsed.avatarUrl ? parsed.avatarUrl : null,
      role: 'CUSTOMER',
      authProvider: parsed.authProvider === 'google' ? 'google' : 'email',
      token: parsed.token,
      loginAt:
        typeof parsed.loginAt === 'string'
          ? parsed.loginAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function getCustomerSession(): CustomerSession | null {
  return parseSession(localStorage.getItem(SESSION_KEY));
}

export function getCustomerToken(): string | null {
  return getCustomerSession()?.token ?? null;
}

export function saveCustomerSession(session: CustomerSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearCustomerSession(): void {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

function toSession(data: { accessToken: string; user: CustomerUserPayload }): CustomerSession {
  if (data.user?.role !== 'CUSTOMER') {
    throw new CustomerAuthError('Akun ini bukan akun pelanggan.', 403);
  }
  return {
    id: data.user.id,
    email: data.user.email,
    name: data.user.name,
    phone: data.user.phone ?? null,
    avatarUrl: data.user.avatarUrl ?? null,
    role: 'CUSTOMER',
    authProvider: data.user.authProvider === 'google' ? 'google' : 'email',
    token: data.accessToken,
    loginAt: new Date().toISOString(),
  };
}

function toCustomerError(error: unknown, fallback: string): CustomerAuthError {
  if (error instanceof CustomerAuthError) return error;
  const err = error as {
    userMessage?: string;
    statusCode?: number;
    response?: { status?: number; data?: { message?: unknown; code?: string } };
    message?: string;
  };
  const rawMessage = err.response?.data?.message;
  const message =
    err.userMessage ||
    (Array.isArray(rawMessage) ? String(rawMessage[0]) : undefined) ||
    (typeof rawMessage === 'string' ? rawMessage : undefined) ||
    err.message ||
    fallback;
  return new CustomerAuthError(
    message,
    err.statusCode ?? err.response?.status,
    err.response?.data?.code,
  );
}

export type OtpStartResult = {
  pendingId: string;
  method: CustomerAuthProvider;
  phoneMasked: string;
  expiresAt: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  /** Hanya pada mode demo backend (OTP_DEV_EXPOSE_CODE) — tidak ada di production/Fonnte. */
  devOtp?: string;
};

async function postOtpStart(
  url: string,
  body: Record<string, unknown>,
): Promise<OtpStartResult> {
  try {
    const { data } = await api.post<OtpStartResult>(url, body);
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal memulai pendaftaran. Coba lagi.');
  }
}

export async function startCustomerEmailRegistration(input: {
  name: string;
  email: string;
  phoneE164: string;
  password: string;
}): Promise<OtpStartResult> {
  return postOtpStart('/auth/customer/register/email/start', {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phoneE164,
    password: input.password,
    confirmPassword: input.password,
  });
}

export async function startCustomerGoogleRegistration(input: {
  /** Authorization code dari popup OAuth2 Google (jalur tombol custom Register). */
  code?: string;
  /** ID token GIS (cadangan) — salah satu wajib diisi. */
  idToken?: string;
  phoneE164: string;
}): Promise<OtpStartResult> {
  return postOtpStart('/auth/customer/register/google/start', {
    ...(input.code ? { code: input.code } : {}),
    ...(input.idToken ? { idToken: input.idToken } : {}),
    phone: input.phoneE164,
  });
}

export async function resendCustomerOtp(pendingId: string): Promise<OtpStartResult> {
  try {
    const { data } = await api.post<OtpStartResult>(
      '/auth/customer/register/resend-otp',
      { pendingId },
    );
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal mengirim ulang kode OTP.');
  }
}

/** Verifikasi OTP benar = akun CUSTOMER dibuat di server + sesi disimpan lokal. */
export async function verifyCustomerOtp(input: {
  pendingId: string;
  code: string;
}): Promise<CustomerSession> {
  try {
    const { data } = await api.post<{
      accessToken: string;
      user: CustomerUserPayload;
    }>('/auth/customer/register/verify-otp', input);
    const session = toSession(data);
    saveCustomerSession(session);
    return session;
  } catch (error) {
    throw toCustomerError(error, 'Verifikasi OTP gagal.');
  }
}

export async function loginCustomerEmail(input: {
  email: string;
  password: string;
}): Promise<CustomerSession> {
  try {
    const { data } = await api.post<{
      accessToken: string;
      user: CustomerUserPayload;
    }>('/auth/customer/login', {
      email: input.email.trim().toLowerCase(),
      password: input.password,
    });
    const session = toSession(data);
    saveCustomerSession(session);
    return session;
  } catch (error) {
    throw toCustomerError(error, 'Email atau password salah.');
  }
}

export type CustomerProfile = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  phoneVerifiedAt: string | null;
  avatarUrl: string | null;
  role: string;
  authProvider: CustomerAuthProvider;
  isActive: boolean;
  createdAt: string | null;
};

/** Ambil profil terkini dari server (GET /auth/me). */
export async function fetchCustomerProfile(): Promise<CustomerProfile> {
  try {
    const { data } = await api.get<CustomerProfile>('/auth/me');
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal memuat profil.');
  }
}

/**
 * Perbarui nama/nomor HP (PATCH /auth/me), lalu sinkronkan sesi lokal
 * supaya header & checkout langsung memakai data terbaru.
 * Akun Google: nomor HP tidak diubah di sini (wajib OTP) — backend menolak.
 */
export async function updateCustomerProfile(input: {
  name: string;
  phone?: string | null;
}): Promise<CustomerProfile> {
  try {
    const { data } = await api.patch<CustomerProfile>('/auth/me', {
      name: input.name.trim(),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() ?? '' } : {}),
    });
    const session = getCustomerSession();
    if (session) {
      saveCustomerSession({
        ...session,
        name: data.name,
        phone: data.phone ?? session.phone,
      });
    }
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal memperbarui profil.');
  }
}

export type CustomerAvatarSign = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
};

/** Minta parameter signed upload foto profil ke backend (secret hanya di backend). */
export async function signCustomerAvatarUpload(): Promise<CustomerAvatarSign> {
  try {
    const { data } = await api.post<CustomerAvatarSign>('/auth/me/avatar/sign');
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal menyiapkan upload foto profil.');
  }
}

/** Unggah berkas langsung ke Cloudinary dengan signature backend; mengembalikan secure_url. */
export async function uploadAvatarToCloudinary(
  file: File,
  sign: CustomerAvatarSign,
): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sign.apiKey);
  form.append('timestamp', String(sign.timestamp));
  form.append('signature', sign.signature);
  form.append('folder', sign.folder);

  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`,
      { method: 'POST', body: form },
    );
  } catch {
    throw new CustomerAuthError('Gagal mengunggah foto profil. Periksa koneksi lalu coba lagi.');
  }
  const payload = (await response.json().catch(() => null)) as {
    secure_url?: string;
    error?: { message?: string };
  } | null;
  if (!response.ok || !payload?.secure_url) {
    throw new CustomerAuthError(
      payload?.error?.message || 'Gagal mengunggah foto profil ke Cloudinary.',
      response.status,
    );
  }
  return payload.secure_url;
}

/** Simpan URL avatar Cloudinary ke profil (PATCH /auth/me/avatar) + sinkronkan sesi lokal. */
export async function updateCustomerAvatar(
  avatarUrl: string | null,
): Promise<CustomerProfile> {
  try {
    const { data } = await api.patch<CustomerProfile>('/auth/me/avatar', { avatarUrl });
    const session = getCustomerSession();
    if (session) saveCustomerSession({ ...session, avatarUrl: data.avatarUrl });
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal menyimpan foto profil.');
  }
}

export async function changeCustomerPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<string> {
  try {
    const { data } = await api.patch<{ message?: string }>('/auth/me/password', input);
    return data?.message ?? 'Kata sandi berhasil diubah.';
  } catch (error) {
    throw toCustomerError(error, 'Gagal mengganti kata sandi.');
  }
}

export type PhoneOtpRequestResult = {
  phone: string;
  phoneMasked: string;
  expiresAt: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  /** Hanya pada mode demo lokal (OTP_DEV_EXPOSE_CODE tanpa FONNTE_TOKEN). */
  devOtp?: string;
};

export type PhoneOtpVerifyResult = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  phoneVerifiedAt: string | null;
  authProvider: CustomerAuthProvider;
};

/** Minta OTP verifikasi nomor HP untuk akun yang sedang login (P19). */
export async function requestPhoneOtp(phone: string): Promise<PhoneOtpRequestResult> {
  try {
    const { data } = await api.post<PhoneOtpRequestResult>('/auth/me/phone/request-otp', { phone });
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal mengirim kode OTP.');
  }
}

/** Verifikasi OTP nomor HP (P19); sesi lokal diperbarui dengan nomor terverifikasi. */
export async function verifyPhoneOtp(phone: string, code: string): Promise<PhoneOtpVerifyResult> {
  try {
    const { data } = await api.post<PhoneOtpVerifyResult>('/auth/me/phone/verify-otp', { phone, code });
    const session = getCustomerSession();
    if (session && data.phone) saveCustomerSession({ ...session, phone: data.phone });
    return data;
  } catch (error) {
    throw toCustomerError(error, 'Gagal memverifikasi kode OTP.');
  }
}

/** Login Google: backend menolak akun Google yang belum pernah register. */
export async function loginCustomerGoogle(idToken: string): Promise<CustomerSession> {
  try {
    const { data } = await api.post<{
      accessToken: string;
      user: CustomerUserPayload;
    }>('/auth/customer/google/login', { idToken });
    const session = toSession(data);
    saveCustomerSession(session);
    return session;
  } catch (error) {
    throw toCustomerError(error, 'Login dengan Google gagal.');
  }
}
