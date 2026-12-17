import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Boxes,
  CircleHelp,
  ClipboardList,
  Clock3,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { BrandIcon, BrandWordmark } from '../../components/BrandLogo'
import { AuthError } from '../../lib/auth'
import {
  getStaffSession,
  loginStaff,
  saveStaffSession,
} from '../../lib/staff-auth'

type FieldErrors = {
  email?: string
  password?: string
}

const EMAIL_FORMAT_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const features: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: ClipboardList,
    title: 'Proses Pesanan Cepat',
    description: 'Tangani pesanan masuk dalam 2 ketukan.',
  },
  {
    icon: Boxes,
    title: 'Kontrol Stok Real-time',
    description: 'Jaga akurasi fisik dengan riwayat tercatat.',
  },
]

function inputClass(hasError: boolean) {
  const base =
    'h-[52px] w-full rounded-xl border bg-white pl-11 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:ring-4'
  return hasError
    ? `${base} border-red-300 focus:border-red-400 focus:ring-red-100`
    : `${base} border-line focus:border-primary focus:ring-primary/10`
}

export default function StaffLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [helpOpen, setHelpOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(true)
  const [notice, setNotice] = useState<string | null>(() => {
    const state = location.state as { expired?: boolean } | null
    return state?.expired ? 'Sesi Anda berakhir. Silakan masuk kembali.' : null
  })

  useEffect(() => {
    if (getStaffSession()) {
      navigate('/staff/dashboard', { replace: true })
    }
  }, [navigate])

  function clearFeedback() {
    setFormError(null)
    setNotice(null)
  }

  function handleEmailChange(value: string) {
    setEmail(value)
    clearFeedback()
    setFieldErrors((current) => ({ ...current, email: undefined }))
  }

  function handlePasswordChange(value: string) {
    setPassword(value)
    clearFeedback()
    setFieldErrors((current) => ({ ...current, password: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return

    const nextErrors: FieldErrors = {}
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      nextErrors.email = 'Email staf wajib diisi.'
    } else if (!EMAIL_FORMAT_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Format email tidak valid.'
    }

    if (!password) {
      nextErrors.password = 'Kata sandi wajib diisi.'
    } else if (password.length < 8) {
      nextErrors.password = 'Kata sandi minimal 8 karakter.'
    }

    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    clearFeedback()
    setLoading(true)

    try {
      const session = await loginStaff({ email: trimmedEmail, password })
      saveStaffSession(session, remember)
      navigate('/staff/dashboard', { replace: true })
    } catch (error) {
      if (error instanceof AuthError) {
        setFormError(error.message)
      } else {
        setFormError('Gagal masuk. Periksa koneksi lalu coba lagi.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="staff-theme flex min-h-screen flex-col bg-[#FAF7F1] lg:flex-row">
      <aside className="relative hidden overflow-hidden px-12 py-10 text-white lg:flex lg:w-[45%] lg:flex-col lg:justify-between xl:px-14 xl:py-12">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-gradient-to-br from-[#115E59] via-[#0B3B34] to-[#082C27]" />
          <div
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)',
              backgroundSize: '64px 64px',
            }}
          />
          <div className="absolute -bottom-64 -right-56 size-[720px] rounded-full border border-white/15" />
          <div className="absolute -bottom-48 -right-40 size-[540px] rounded-full border border-white/15" />
          <div className="absolute -bottom-32 -right-24 size-[360px] rounded-full border border-white/15" />
          <div className="absolute -left-40 -top-40 size-[420px] rounded-full bg-white/5 blur-3xl" />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <BrandIcon className="h-10 w-10" />
          <span className="text-[26px] font-extrabold tracking-tight text-white">Lapaku</span>
          <span className="ml-1 rounded-full border border-white/30 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/85">
            Portal Staf
          </span>
        </div>

        <div className="relative z-10 max-w-[500px] py-12">
          <h1 className="text-[38px] font-extrabold leading-[1.12] tracking-[-0.02em] xl:text-[42px]">
            Bantu operasional toko tetap lancar &amp; teratur
          </h1>

          <p className="mt-5 max-w-[450px] text-[15px] leading-relaxed text-white/75">
            Masuk untuk memproses pesanan harian pelanggan secara cepat, pantau ketersediaan
            barang, dan catat penyesuaian stok langsung dari meja kasir.
          </p>

          <div className="mt-8 grid max-w-[470px] grid-cols-2 gap-3.5">
            {features.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-2xl border border-white/15 bg-white/[0.06] p-4"
              >
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 text-white">
                  <Icon className="size-[18px]" />
                </span>
                <p className="mt-3 text-[13px] font-bold leading-snug text-white">{title}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-white/65">{description}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-5">
          <p className="flex items-center gap-2.5 text-[11.5px] leading-relaxed text-white/70">
            <Info className="size-4 shrink-0" />
            Mode staf. Data finansial toko disembunyikan demi keamanan privasi v2.4
          </p>
        </div>
      </aside>

      <section className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-8 lg:justify-end lg:px-10 lg:py-7">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandWordmark className="h-7 w-auto" />
            <span className="rounded-full border border-primary/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-primary">
              Portal Staf
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => setHelpOpen((current) => !current)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-primary sm:text-sm"
            >
              <CircleHelp className="size-4" />
              Bantuan Kasir
            </button>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8 lg:px-12">
          <div className="w-full max-w-[520px]">
            {helpOpen && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm leading-relaxed text-sky-900"
              >
                <CircleHelp className="mt-0.5 size-4 shrink-0 text-sky-600" />
                <p>
                  Butuh bantuan? Hubungi pemilik toko untuk pembuatan akun, reset kata sandi,
                  atau kendala shift kasir.
                </p>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm leading-relaxed text-sky-900"
              >
                <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
                <p>{notice}</p>
              </div>
            )}

            <span className="inline-flex items-center gap-2 rounded-lg border border-primary/15 bg-primary-soft/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
              <UserRound className="size-3.5" />
              Portal Operasional Kasir
            </span>

            <h1 className="mt-4 text-[32px] font-extrabold leading-tight tracking-tight text-ink sm:text-[36px]">
              Masuk ke toko Anda
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              Proses pesanan dan jaga stok toko Anda dengan akun staf resmi.
            </p>

            {infoOpen && (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900">
                <Info className="mt-0.5 size-[18px] shrink-0 text-amber-600" />
                <div className="flex-1 text-[13px] leading-relaxed">
                  <p className="font-bold">Informasi Sesi Staf</p>
                  <p className="mt-1 text-amber-800">
                    Sesi login berlaku selama <span className="font-semibold">8 jam operasional</span>.
                    Pastikan logout setelah pergantian giliran kerja (shift).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoOpen(false)}
                  aria-label="Tutup informasi sesi staf"
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg text-amber-500 transition hover:bg-amber-100 hover:text-amber-700"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm leading-relaxed text-red-900"
              >
                <Info className="mt-0.5 size-4 shrink-0 text-red-600" />
                <p>{formError}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                >
                  Alamat Email Staf <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoFocus
                    placeholder="bagus.kasir@kopinusantara.id"
                    value={email}
                    onChange={(event) => handleEmailChange(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'email-error' : 'email-help'}
                    className={inputClass(Boolean(fieldErrors.email))}
                  />
                </div>
                {fieldErrors.email ? (
                  <p id="email-error" className="mt-1.5 text-xs font-medium text-red-600">
                    {fieldErrors.email}
                  </p>
                ) : (
                  <p id="email-help" className="mt-1.5 text-[11px] text-slate-400">
                    Gunakan email yang didaftarkan oleh pemilik UMKM.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <label
                    htmlFor="password"
                    className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                  >
                    Kata Sandi <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">Min. 8 karakter</span>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi staf"
                    value={password}
                    onChange={(event) => handlePasswordChange(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                    className={`${inputClass(Boolean(fieldErrors.password))} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="password-error" className="mt-1.5 text-xs font-medium text-red-600">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-slate-600">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="size-4 rounded border-line accent-primary"
                  />
                  Ingat perangkat ini di toko
                </label>
                <p className="text-[11px] uppercase tracking-[0.06em] text-slate-400">
                  Role: <span className="font-bold text-ink">Staf</span>
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  <>
                    Masuk ke Dashboard Staf
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <KeyRound className="size-[18px]" />
              </span>
              <div>
                <p className="text-[13px] font-bold text-ink">Akun staf dibuat oleh pemilik toko</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
                  Belum memiliki akses atau lupa sandi? Silakan hubungi{' '}
                  <span className="font-semibold text-slate-700">Pemilik Toko (Owner)</span> untuk
                  pembuatan akun atau reset kata sandi staf.
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-line pt-5 text-center text-xs text-slate-500">
              <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
                <span>Bukan staf kasir?</span>
                <button
                  type="button"
                  onClick={() => navigate('/pemilikUMKM-login')}
                  className="font-semibold text-primary transition hover:text-primary-hover hover:underline"
                >
                  Masuk sebagai Pemilik Toko
                </button>
                <span aria-hidden className="text-slate-300">•</span>
                <button
                  type="button"
                  onClick={() => navigate('/admin-login')}
                  className="font-medium text-slate-600 transition hover:text-primary hover:underline"
                >
                  Portal Admin
                </button>
              </p>
            </div>
          </div>
        </main>

        <footer className="flex flex-col gap-2 px-5 py-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <p>© 2026 Lapaku Platform UMKM Indonesia</p>
          <p className="flex items-center gap-1.5">
            <Clock3 className="size-3.5" />
            Zona Waktu: WIB
          </p>
        </footer>
      </section>
    </div>
  )
}
