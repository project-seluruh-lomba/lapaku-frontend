import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import AuthProcessingOverlay from '../../components/customer/AuthProcessingOverlay';
import AuthShell from '../../components/customer/AuthShell';
import GoogleButton from '../../components/customer/GoogleButton';
import { BrandWordmark } from '../../components/BrandLogo';
import { useAuthTransition } from '../../components/customer/useAuthTransition';
import {
  getCustomerSession,
  loginCustomerEmail,
  loginCustomerGoogle,
  type CustomerAuthError,
} from '../../lib/customer-auth';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Halaman Login pelanggan — fondasi UI v2.3 (arah unslop).
 * Form di kanan di atas kertas hangat; panel kiri berisi pratinjau struk.
 * Tanpa header/footer, tanpa foto stock, tanpa shadow kartu generik.
 */
export default function CustomerLoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const nextPath = searchParams.get('next') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [googleNotRegistered, setGoogleNotRegistered] = useState(false);
  const [loading, setLoading] = useState(false);
  const { leavingDirection, enteringDirection, startTransition, processing, redirectAfterProcessing } =
    useAuthTransition();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = 'Email wajib diisi.';
    else if (!emailPattern.test(email.trim())) errors.email = 'Format email belum benar.';
    if (!password) errors.password = 'Password wajib diisi.';
    setFieldErrors(errors);
    setFormError(null);
    setGoogleNotRegistered(false);
    if (Object.keys(errors).length > 0) return;

    setLoading(true);
    try {
      await loginCustomerEmail({ email, password });
      redirectAfterProcessing(nextPath, 'forward');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Email atau password salah.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleCredential(idToken: string) {
    setFormError(null);
    setGoogleNotRegistered(false);
    setLoading(true);
    try {
      await loginCustomerGoogle(idToken);
      redirectAfterProcessing(nextPath, 'forward');
    } catch (error) {
      const authError = error as CustomerAuthError;
      setFormError(authError.message || 'Login dengan Google gagal.');
      if (authError.code === 'GOOGLE_NOT_REGISTERED') setGoogleNotRegistered(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (getCustomerSession()) navigate(nextPath, { replace: true });
    // Hanya sekali saat halaman dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inputClass =
    'h-12 w-full rounded-[10px] border border-[#E3DCCB] bg-white px-4 text-base text-[#1F1B16] placeholder:text-[#7B7266] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/25 focus:outline-none';
  const labelClass = 'mb-2 block text-[13px] font-medium text-[#5E554A]';

  return (
    <>
    <AuthShell
      side="right"
      leavingDirection={leavingDirection}
      enteringDirection={enteringDirection}
      curtainLeavingLabel="Selamat datang di Lapaku"
      previewImages={[
        {
          src: 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1400&q=80',
          seed: 'login-slide-kopi',
          alt: 'Barista menyeduh kopi UMKM',
        },
        {
          src: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=80',
          seed: 'login-slide-rak',
          alt: 'Rak pakaian toko UMKM',
        },
        {
          src: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1400&q=80',
          seed: 'login-slide-roti',
          alt: 'Roti segar buatan UMKM',
        },
        {
          src: 'https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1400&q=80',
          seed: 'login-slide-pasar',
          alt: 'Lapak sayur dan buah UMKM',
        },
      ]}
    >
      <div className="flex items-center justify-between gap-4">
        <BrandWordmark className="h-11 w-auto shrink-0 sm:h-12" />
        <p className="text-sm text-[#5E554A]">
          Belum punya akun?{' '}
          <Link
            to={`/daftar?next=${encodeURIComponent(nextPath)}`}
            onClick={(event) =>
              startTransition(event, `/daftar?next=${encodeURIComponent(nextPath)}`, 'forward')
            }
            className="font-semibold text-[#0F766E] hover:underline"
          >
            Daftar
          </Link>
        </p>
      </div>

      <h1 className="mt-10 text-[32px] leading-tight font-semibold text-[#1F1B16]">
        <span className="relative inline-block">
          Masuk
          <svg
            className="absolute -bottom-2 left-0 h-2.5 w-24 text-[#C05621]"
            viewBox="0 0 96 10"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M2 6 Q 14 1 26 6 T 50 6 T 74 6 T 94 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </h1>
      <p className="mt-6 text-sm leading-relaxed text-[#5E554A]">Gunakan email atau akun Google kamu</p>

      <>
          {formError ? (
            <div
              role="alert"
              className="mt-8 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-200"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>
                {formError}
                {googleNotRegistered ? (
                  <>
                    {' '}
                    <Link
                      to="/daftar"
                      onClick={(event) => startTransition(event, '/daftar', 'forward')}
                      className="font-semibold underline"
                    >
                      Daftar dengan Google di sini
                    </Link>
                  </>
                ) : null}
              </span>
            </div>
          ) : null}

          <div className="mt-8">
            <GoogleButton
              mode="login"
              loading={loading}
              onCredential={handleGoogleCredential}
              onUnavailable={() =>
                setFormError(
                  'Login Google belum dikonfigurasi (VITE_GOOGLE_CLIENT_ID kosong). Silakan login dengan email.',
                )
              }
            />
          </div>

          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-[#E3DCCB]" />
            <span className="text-[13px] text-[#7B7266]">atau dengan email</span>
            <span className="h-px flex-1 bg-[#E3DCCB]" />
          </div>

          <form className="space-y-5" onSubmit={handleSubmit} noValidate>
            <div>
              <label htmlFor="login-email" className={labelClass}>
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="nama@email.com"
                aria-invalid={Boolean(fieldErrors.email)}
                className={inputClass}
              />
              {fieldErrors.email ? (
                <p className="mt-2 text-[13px] font-medium text-red-600">{fieldErrors.email}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="login-password" className={labelClass}>
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="Password kamu"
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={`${inputClass} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute top-1/2 right-2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#7B7266] transition-colors hover:bg-[#EFE9DF] hover:text-[#1F1B16]"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="mt-2 text-[13px] font-medium text-red-600">{fieldErrors.password}</p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B3B34] text-base font-medium text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Memproses…
                </>
              ) : (
                'Masuk'
              )}
            </button>
          </form>
        </>
    </AuthShell>
    <AuthProcessingOverlay
      open={processing}
      fading={Boolean(leavingDirection)}
      label="Memastikan akunmu…"
    />
    </>
  );
}
