import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Store,
  UserRound,
  XCircle,
} from 'lucide-react'
import { staffApi } from '../../lib/api/services'
import type { StaffProfileResponse } from '../../lib/api/types'
import { clearStaffSession, getStaffSession } from '../../lib/staff-auth'

type ToastState = {
  message: string
  tone: 'success' | 'info' | 'danger'
}

const storeStatusLabel: Record<string, string> = {
  aktif: 'Toko Aktif',
  nonaktif: 'Toko Nonaktif',
  pending: 'Menunggu Verifikasi',
  ditolak: 'Toko Ditolak',
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

export default function StaffProfilePage() {
  const session = getStaffSession()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<StaffProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{
    current?: string
    next?: string
    confirm?: string
  }>({})

  const loadProfile = useCallback(async () => {
    try {
      const result = await staffApi.profile()
      setProfile(result)
      setError(null)
    } catch (err: any) {
      setError(err?.userMessage || 'Gagal memuat profil.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  if (!session) {
    return null
  }

  function showToast(message: string, tone: ToastState['tone'] = 'success') {
    setToast({ message, tone })
  }

  function handleLogout() {
    clearStaffSession()
    navigate('/staff/login', { replace: true })
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const errors: typeof fieldErrors = {}
    if (!currentPassword) errors.current = 'Kata sandi lama wajib diisi.'
    if (!newPassword) errors.next = 'Kata sandi baru wajib diisi.'
    else if (newPassword.length < 8) errors.next = 'Kata sandi baru minimal 8 karakter.'
    else if (newPassword.length > 72) errors.next = 'Kata sandi baru maksimal 72 karakter.'
    else if (newPassword === currentPassword) {
      errors.next = 'Kata sandi baru harus berbeda dari kata sandi lama.'
    }
    if (!confirmPassword) errors.confirm = 'Konfirmasi kata sandi wajib diisi.'
    else if (confirmPassword !== newPassword) {
      errors.confirm = 'Konfirmasi kata sandi tidak cocok.'
    }

    setFieldErrors(errors)
    setPasswordError(null)
    if (Object.keys(errors).length > 0) return

    setSaving(true)
    try {
      const result = await staffApi.changePassword({ currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      showToast(result.message || 'Kata sandi berhasil diubah.')
    } catch (err: any) {
      setPasswordError(err?.userMessage || 'Gagal mengubah kata sandi.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-5 py-8 sm:px-8">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="h-[360px] animate-pulse rounded-2xl border border-line bg-white" />
          <div className="h-[360px] animate-pulse rounded-2xl border border-line bg-white" />
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-[720px] px-5 py-10 sm:px-8">
        <div className="rounded-2xl border border-line bg-white p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <AlertTriangle className="mx-auto size-8 text-amber-500" />
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-ink">
            Profil gagal dimuat
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => void loadProfile()}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12.5px] font-semibold text-white transition hover:bg-[#115E59]"
          >
            <RefreshCw className="size-4" />
            Coba Lagi
          </button>
        </div>
      </div>
    )
  }

  const user = profile.user
  const shop = profile.shop

  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 pb-12 pt-6 sm:px-8 lg:pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink sm:text-[30px]">
            Profil Saya
          </h1>
          <p className="mt-1 text-[12.5px] text-slate-500">
            Kelola keamanan akun staf tanpa mengubah pengaturan toko.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 text-[12px] font-semibold text-red-600 transition hover:bg-red-50"
        >
          <LogOut className="size-4" />
          Logout
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-start gap-4">
              <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-primary text-[20px] font-extrabold text-white">
                {user.name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase())
                  .join('')}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[20px] font-extrabold leading-tight tracking-tight text-ink">
                    {user.name}
                  </h2>
                  <span className="rounded-full bg-[#e0e7ff] px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#4f46e5]">
                    Staf
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[9.5px] font-bold ${
                      user.isActive
                        ? 'bg-[#dcfce7] text-[#15803d]'
                        : 'bg-[#fee2e2] text-[#b91c1c]'
                    }`}
                  >
                    {user.isActive ? 'Akun aktif' : 'Akun nonaktif'}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-slate-500">{user.staffRole || 'Staf Toko'}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Email
                </p>
                <p className="mt-1 flex items-center gap-1.5 break-all text-[12px] font-semibold text-ink">
                  <Mail className="size-3.5 shrink-0 text-slate-400" />
                  {user.email}
                </p>
              </div>
              <div className="rounded-xl bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Telepon
                </p>
                <p className="mt-1 text-[12px] font-semibold text-ink">{user.phone || '-'}</p>
              </div>
              <div className="rounded-xl bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Toko
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <Store className="size-3.5 shrink-0 text-slate-400" />
                  {shop.name}
                </p>
              </div>
              <div className="rounded-xl bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Status Toko
                </p>
                <p className="mt-1 text-[12px] font-semibold text-ink">
                  {storeStatusLabel[shop.status] || shop.status}
                </p>
              </div>
              <div className="rounded-xl bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Akun dibuat
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <CalendarDays className="size-3.5 shrink-0 text-slate-400" />
                  {formatDate(user.createdAt)}
                </p>
              </div>
              <div className="rounded-xl bg-[#f8fafc] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Bergabung sejak
                </p>
                <p className="mt-1 text-[12px] font-semibold text-ink">{formatDate(shop.createdAt)}</p>
              </div>
            </div>

            {shop.statusReason && (
              <div className="mt-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[11px] leading-relaxed text-amber-900">
                <Info className="mt-0.5 size-4 shrink-0" />
                {shop.statusReason}
              </div>
            )}

            <div className="mt-4 flex gap-2.5 rounded-xl bg-[#F5F0E4] p-3.5 text-[10.5px] leading-relaxed text-slate-600">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#0B3B34]" />
              Perubahan nama, email, dan reset kata sandi dilakukan oleh pemilik toko. Hubungi
              pemilik jika data akun perlu diperbarui.
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#DCE8DC] text-primary">
                <KeyRound className="size-4" />
              </span>
              <div>
                <h2 className="text-[18px] font-extrabold leading-tight tracking-tight text-ink">
                  Ganti Kata Sandi
                </h2>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  Gunakan kombinasi kata sandi yang kuat dan tidak dipakai di layanan lain.
                </p>
              </div>
            </div>

            <form onSubmit={handlePasswordSubmit} noValidate className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="current-password"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                >
                  Kata sandi lama <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="current-password"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => {
                      setCurrentPassword(event.target.value)
                      setFieldErrors((current) => ({ ...current, current: undefined }))
                      setPasswordError(null)
                    }}
                    className={`h-11 w-full rounded-xl border bg-white px-3 pr-11 text-[13px] text-ink outline-none transition focus:ring-2 focus:ring-primary/15 ${
                      fieldErrors.current || passwordError
                        ? 'border-red-300'
                        : 'border-line focus:border-primary'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((current) => !current)}
                    aria-label={showCurrent ? 'Sembunyikan kata sandi lama' : 'Tampilkan kata sandi lama'}
                    className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showCurrent ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {(fieldErrors.current || passwordError) && (
                  <p className="mt-1 text-[10.5px] font-medium text-red-600">
                    {fieldErrors.current || passwordError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="new-password"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                  >
                    Kata sandi baru <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showNew ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => {
                        setNewPassword(event.target.value)
                        setFieldErrors((current) => ({ ...current, next: undefined }))
                      }}
                      className={`h-11 w-full rounded-xl border bg-white px-3 pr-11 text-[13px] text-ink outline-none transition focus:ring-2 focus:ring-primary/15 ${
                        fieldErrors.next ? 'border-red-300' : 'border-line focus:border-primary'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((current) => !current)}
                      aria-label={showNew ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                      className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      {showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  {fieldErrors.next && (
                    <p className="mt-1 text-[10.5px] font-medium text-red-600">
                      {fieldErrors.next}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                  >
                    Konfirmasi sandi baru <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value)
                        setFieldErrors((current) => ({ ...current, confirm: undefined }))
                      }}
                      className={`h-11 w-full rounded-xl border bg-white px-3 pr-11 text-[13px] text-ink outline-none transition focus:ring-2 focus:ring-primary/15 ${
                        fieldErrors.confirm
                          ? 'border-red-300'
                          : 'border-line focus:border-primary'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((current) => !current)}
                      aria-label={
                        showConfirm
                          ? 'Sembunyikan konfirmasi kata sandi'
                          : 'Tampilkan konfirmasi kata sandi'
                      }
                      className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  {fieldErrors.confirm && (
                    <p className="mt-1 text-[10.5px] font-medium text-red-600">
                      {fieldErrors.confirm}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end border-t border-line pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B3B34] px-5 text-[12px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
                  {saving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft/60 text-primary">
                <UserRound className="size-4" />
              </span>
              <div>
                <h2 className="text-[15px] font-extrabold text-ink">Informasi Akun</h2>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  Data akun dikelola oleh pemilik toko melalui panel pemilik.
                </p>
              </div>
            </div>
            <ul className="mt-4 space-y-3 text-[11px] leading-relaxed text-slate-600">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                Role akun: Staf/Kasir dengan akses operasional terbatas.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                Akses finansial, laporan, dan pengaturan toko dibatasi.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                Sesi berakhir otomatis saat token tidak lagi valid.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500">
                <LogOut className="size-4" />
              </span>
              <div>
                <h2 className="text-[15px] font-extrabold text-ink">Akhiri Sesi</h2>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  Logout setelah pergantian shift atau saat meninggalkan perangkat kasir.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white text-[11.5px] font-semibold text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="size-3.5" />
              Logout dari Panel Staf
            </button>
          </section>
        </aside>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border px-4 py-3 text-[12.5px] font-medium shadow-lg lg:bottom-6 lg:right-6 ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : toast.tone === 'danger'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-sky-200 bg-sky-50 text-sky-800'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          ) : toast.tone === 'danger' ? (
            <XCircle className="size-4 shrink-0 text-red-500" />
          ) : (
            <Info className="size-4 shrink-0 text-sky-600" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  )
}
