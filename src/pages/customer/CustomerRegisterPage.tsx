import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, MessageCircle, X } from 'lucide-react';
import AuthProcessingOverlay from '../../components/customer/AuthProcessingOverlay';
import AuthShell from '../../components/customer/AuthShell';
import GoogleButton from '../../components/customer/GoogleButton';
import { BrandWordmark } from '../../components/BrandLogo';
import PhoneInput from '../../components/customer/PhoneInput';
import { useAuthTransition } from '../../components/customer/useAuthTransition';
import {
  getCustomerSession,
  resendCustomerOtp,
  startCustomerEmailRegistration,
  startCustomerGoogleRegistration,
  verifyCustomerOtp,
} from '../../lib/customer-auth';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldKey = 'name' | 'email' | 'phone' | 'password' | 'confirmPassword';

/**
 * Halaman Register pelanggan — fondasi UI v2.3 (arah unslop).
 * Kebalikan dari Login: form di kiri, panel pratinjau struk di kanan.
 * Data pribadi yang diminta hanya 5 kolom sesuai PRD P1.
 */
export default function CustomerRegisterPage() {
  const [values, setValues] = useState<Record<FieldKey, string>>({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/';
  const [googleStage, setGoogleStage] = useState<'none' | 'phone' | 'otp'>('none');
  const [otpSource, setOtpSource] = useState<'google' | 'manual'>('google');
  const [googleDial, setGoogleDial] = useState('+62');
  const [googlePhoneDigits, setGooglePhoneDigits] = useState('');
  const [googlePhoneError, setGooglePhoneError] = useState<string | null>(null);
  const [manualDial, setManualDial] = useState('+62');
  const [manualPhoneDigits, setManualPhoneDigits] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [googleCode, setGoogleCode] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(300);
  const [resendSeconds, setResendSeconds] = useState(0);
  const { leavingDirection, enteringDirection, startTransition, processing, redirectAfterProcessing } =
    useAuthTransition();

  const passwordOk = values.password.length >= 8;

  function updateField(key: FieldKey, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function validate() {
    const nextErrors: Partial<Record<FieldKey, string>> = {};
    if (!values.name.trim()) nextErrors.name = 'Nama wajib diisi.';
    else if (values.name.trim().length < 2) nextErrors.name = 'Nama minimal 2 karakter.';
    if (!values.email.trim()) nextErrors.email = 'Email wajib diisi.';
    else if (!emailPattern.test(values.email.trim())) nextErrors.email = 'Format email belum benar.';
    if (!manualPhoneDigits) nextErrors.phone = 'Nomor HP wajib diisi.';
    else if (
      manualDial === '+62'
        ? !/^8\d{8,11}$/.test(manualPhoneDigits)
        : !/^\d{6,14}$/.test(manualPhoneDigits)
    ) {
      nextErrors.phone = 'Format nomor HP belum benar untuk kode negara ini.';
    }
    if (!values.password) nextErrors.password = 'Password wajib diisi.';
    else if (values.password.length < 8) nextErrors.password = 'Password minimal 8 karakter.';
    else if (values.password.length > 72) nextErrors.password = 'Password maksimal 72 karakter.';
    if (!values.confirmPassword) nextErrors.confirmPassword = 'Konfirmasi password wajib diisi.';
    else if (values.confirmPassword !== values.password) {
      nextErrors.confirmPassword = 'Konfirmasi password tidak sama.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!validate()) return;
    setFormError(null);
    setLoading(true);
    try {
      const result = await startCustomerEmailRegistration({
        name: values.name,
        email: values.email,
        phoneE164: `${manualDial}${manualPhoneDigits}`,
        password: values.password,
      });
      setPendingId(result.pendingId);
      setDevOtp(result.devOtp ?? null);
      setGoogleDial(manualDial);
      setGooglePhoneDigits(manualPhoneDigits);
      setOtpSource('manual');
      beginOtpStage(result.expiresInSeconds, result.resendAfterSeconds);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Gagal memulai pendaftaran.');
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleCredential(code: string) {
    setFormError(null);
    setGooglePhoneError(null);
    setGoogleCode(code);
    setGoogleStage('phone');
  }

  async function handleGooglePhoneSubmit(event: FormEvent) {
    event.preventDefault();
    if (!googlePhoneDigits) {
      setGooglePhoneError('Nomor HP wajib diisi.');
      return;
    }
    const validPhone =
      googleDial === '+62'
        ? /^8\d{8,11}$/.test(googlePhoneDigits)
        : /^\d{6,14}$/.test(googlePhoneDigits);
    if (!validPhone) {
      setGooglePhoneError('Format nomor HP belum benar untuk kode negara ini.');
      return;
    }
    if (!googleCode) {
      setGooglePhoneError('Sesi Google sudah berakhir. Kembali lalu pilih akun Google lagi.');
      return;
    }
    setGooglePhoneError(null);
    setLoading(true);
    try {
      const result = await startCustomerGoogleRegistration({
        code: googleCode,
        phoneE164: `${googleDial}${googlePhoneDigits}`,
      });
      setPendingId(result.pendingId);
      setDevOtp(result.devOtp ?? null);
      setOtpSource('google');
      beginOtpStage(result.expiresInSeconds, result.resendAfterSeconds);
    } catch (error) {
      setGooglePhoneError(
        error instanceof Error ? error.message : 'Gagal memulai pendaftaran dengan Google.',
      );
    } finally {
      setLoading(false);
    }
  }

  function beginOtpStage(expiresInSeconds = 300, resendAfterSeconds = 30) {
    setOtpInput('');
    setOtpError(null);
    setOtpSecondsLeft(expiresInSeconds);
    setResendSeconds(resendAfterSeconds);
    setGoogleStage('otp');
  }

  async function verifyOtp(code = otpInput) {
    if (!pendingId || otpVerifying || code.length < 6) return;
    if (otpSecondsLeft <= 0) {
      setOtpError('Kode kedaluwarsa. Kirim ulang kode baru.');
      return;
    }
    setOtpError(null);
    setOtpVerifying(true);
    try {
      await verifyCustomerOtp({ pendingId, code });
      // OTP benar = akun dibuat + sesi tersimpan (di lib). Tampilkan animasi
      // pemrosesan singkat, lalu tirai menyapu ke beranda (atau tujuan `next`).
      redirectAfterProcessing(nextPath, 'forward');
    } catch (error) {
      setOtpError(error instanceof Error ? error.message : 'Kode yang kamu masukkan salah.');
    } finally {
      setOtpVerifying(false);
    }
  }

  async function resendOtp() {
    if (resendSeconds > 0 || !pendingId || otpVerifying) return;
    try {
      const result = await resendCustomerOtp(pendingId);
      setDevOtp(result.devOtp ?? null);
      setOtpInput('');
      setOtpError(null);
      setOtpSecondsLeft(result.expiresInSeconds);
      setResendSeconds(result.resendAfterSeconds);
    } catch (error) {
      setOtpError(error instanceof Error ? error.message : 'Gagal mengirim ulang kode.');
    }
  }

  function handleOtpBoxChange(index: number, raw: string) {
    const digit = raw.replace(/\D/g, '').slice(-1);
    const chars = Array.from({ length: 6 }, (_, i) => otpInput[i] ?? '');
    chars[index] = digit;
    setOtpInput(chars.join(''));
    setOtpError(null);
    if (digit && index < 5) {
      document.getElementById(`otp-box-${index + 1}`)?.focus();
    }
  }

  useEffect(() => {
    if (googleStage !== 'otp') return;
    const id = window.setInterval(() => {
      setOtpSecondsLeft((value) => Math.max(0, value - 1));
      setResendSeconds((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [googleStage]);

  useEffect(() => {
    if (googleStage === 'otp' && otpInput.length === 6) verifyOtp();
  }, [otpInput, googleStage, otpSecondsLeft, otpVerifying]);

  useEffect(() => {
    if (getCustomerSession()) navigate(nextPath, { replace: true });
    // Hanya sekali saat halaman dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inputClass =
    'h-11 w-full rounded-[10px] border border-[#E3DCCB] bg-white px-4 text-base text-[#1F1B16] placeholder:text-[#7B7266] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/25 focus:outline-none';
  const labelClass = 'mb-1.5 block text-[13px] font-medium text-[#5E554A]';
  const errorText = (key: FieldKey) =>
    errors[key] ? <p className="mt-2 text-[13px] font-medium text-red-600">{errors[key]}</p> : null;

  const passwordField = (
    <>
      <div className="relative">
        <input
          id="register-password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          value={values.password}
          onChange={(event) => updateField('password', event.target.value)}
          placeholder="Minimal 8 karakter"
          aria-invalid={Boolean(errors.password)}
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
      {errorText('password')}
      <p
        className={`mt-1.5 flex items-center gap-1.5 text-[13px] font-medium ${
          passwordOk ? 'text-emerald-700' : 'text-[#7B7266]'
        }`}
      >
        {passwordOk ? <CheckCircle2 size={14} /> : <X size={14} />}
        Password minimal 8 karakter
      </p>
    </>
  );

  return (
    <>
    <AuthShell
      side="right"
      wideForm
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
          Sudah punya akun?{' '}
          <Link
            to={`/masuk?next=${encodeURIComponent(nextPath)}`}
            onClick={(event) =>
              startTransition(event, `/masuk?next=${encodeURIComponent(nextPath)}`, 'backward')
            }
            className="font-semibold text-[#0F766E] hover:underline"
          >
            Masuk
          </Link>
        </p>
      </div>

      <h1 className="mt-6 text-[28px] leading-tight font-semibold text-[#1F1B16]">
        Buat{' '}
        <span className="relative inline-block">
          akun pelanggan
          <svg
            className="absolute -bottom-2 left-0 h-2.5 w-full text-[#C05621]"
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
      <p className="mt-6 text-sm leading-relaxed text-[#5E554A]">
        Gratis untuk pembeli, tanpa perlu membuat toko
      </p>

      {googleStage === 'phone' ? (
        <div className="mt-8">
          <h2 className="text-xl font-semibold text-[#1F1B16]">Tambahkan nomor HP</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5E554A]">
            Akun Google kamu sudah dipilih. Tambahkan nomor HP untuk menyelesaikan pendaftaran —
            kode OTP akan dikirim via WhatsApp ke nomor ini.
          </p>
          <form className="mt-6" onSubmit={handleGooglePhoneSubmit} noValidate>
            <div>
              <label htmlFor="google-phone" className={labelClass}>
                Nomor HP
              </label>
              <PhoneInput
                id="google-phone"
                dial={googleDial}
                onDialChange={setGoogleDial}
                digits={googlePhoneDigits}
                onDigitsChange={(value) => {
                  setGooglePhoneDigits(value);
                  setGooglePhoneError(null);
                }}
                invalid={Boolean(googlePhoneError)}
              />
              {googlePhoneError ? (
                <p className="mt-2 text-[13px] font-medium text-red-600">{googlePhoneError}</p>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={loading}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B3B34] text-base font-medium text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Memproses…
                </>
              ) : (
                'Kirim Kode OTP'
              )}
            </button>
          </form>
          <button
            type="button"
            onClick={() => {
              setGoogleStage('none');
              setGoogleCode(null);
              setGooglePhoneError(null);
            }}
            className="mt-4 text-sm font-semibold text-[#5E554A] transition-colors hover:text-[#1F1B16]"
          >
            Kembali ke form pendaftaran
          </button>
        </div>
      ) : googleStage === 'otp' ? (
        <div className="mt-8">
          <h2 className="text-xl font-semibold text-[#1F1B16]">Verifikasi nomor HP</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5E554A]">
            Masukkan kode 6 digit yang kami kirim via WhatsApp ke{' '}
            <span className="font-semibold text-[#1F1B16]">
              {googleDial} {googlePhoneDigits.slice(0, 3)}••••{googlePhoneDigits.slice(-4)}
            </span>
          </p>

          {devOtp ? (
            <div className="mt-5">
              <p className="text-xs text-[#7B7266]">Contoh pesan WhatsApp (mode demo — Fonnte belum terhubung)</p>
              <div className="mt-2 flex gap-3 rounded-2xl bg-[#E7F6EC] p-4 ring-1 ring-emerald-900/10">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700 ring-1 ring-emerald-900/10">
                  <MessageCircle size={18} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-emerald-950">Lapaku · WhatsApp</p>
                  <p className="mt-1 text-sm text-emerald-950/80">
                    Kode verifikasi kamu <span className="font-mono font-bold">{devOtp}</span>. Jangan bagikan
                    kode ini ke siapa pun.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              verifyOtp();
            }}
            noValidate
          >
            <div
              className="flex gap-2"
              onPaste={(event) => {
                const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                if (pasted) {
                  event.preventDefault();
                  setOtpInput(pasted);
                  setOtpError(null);
                }
              }}
            >
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <input
                  key={index}
                  id={`otp-box-${index}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  aria-label={`Digit OTP ke-${index + 1}`}
                  value={otpInput[index] ?? ''}
                  onChange={(event) => handleOtpBoxChange(index, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Backspace' && !otpInput[index] && index > 0) {
                      document.getElementById(`otp-box-${index - 1}`)?.focus();
                    }
                  }}
                  className={`h-14 min-w-0 flex-1 rounded-[10px] border bg-white text-center font-mono text-xl font-semibold text-[#1F1B16] outline-none focus:ring-2 ${
                    otpError
                      ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                      : 'border-[#E3DCCB] focus:border-[#0F766E] focus:ring-[#0F766E]/25'
                  }`}
                />
              ))}
            </div>

            {otpError ? (
              <p role="alert" className="mt-3 text-[13px] font-medium text-red-600">
                {otpError}
              </p>
            ) : null}

            <div className="mt-4 flex items-center justify-between gap-4 text-[13px]">
              <span className={`font-mono tabular-nums ${otpSecondsLeft === 0 ? 'text-red-600' : 'text-[#7B7266]'}`}>
                Berlaku {Math.floor(otpSecondsLeft / 60)}:{String(otpSecondsLeft % 60).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={resendOtp}
                disabled={resendSeconds > 0}
                className="font-semibold text-[#0F766E] transition-colors hover:text-[#115E59] disabled:cursor-not-allowed disabled:text-[#9AA79D]"
              >
                {resendSeconds > 0 ? `Kirim ulang (${resendSeconds}d)` : 'Kirim ulang kode'}
              </button>
            </div>

            <button
              type="submit"
              disabled={otpVerifying || otpInput.length < 6 || otpSecondsLeft <= 0}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B3B34] text-base font-medium text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {otpVerifying ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Memverifikasi…
                </>
              ) : (
                'Verifikasi'
              )}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setGoogleStage(otpSource === 'manual' ? 'none' : 'phone');
              setOtpError(null);
            }}
            className="mt-4 text-sm font-semibold text-[#5E554A] transition-colors hover:text-[#1F1B16]"
          >
            {otpSource === 'manual' ? 'Kembali ke form pendaftaran' : 'Kembali ke nomor HP'}
          </button>
        </div>
      ) : (
        <>
          {formError ? (
            <p
              role="alert"
              className="mt-6 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-200"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" /> {formError}
            </p>
          ) : null}

          <div className="mt-6">
            <GoogleButton
              label="Daftar dengan Google"
              mode="register"
              variant="custom"
              loading={loading}
              onCredential={handleGoogleCredential}
              onUnavailable={() =>
                setFormError(
                  'Layanan Google tidak dapat dimuat saat ini. Periksa koneksi internet lalu coba lagi, atau daftar dengan email.',
                )
              }
            />
          </div>

          <div className="my-5 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-[#E3DCCB]" />
            <span className="text-[13px] text-[#7B7266]">atau dengan email</span>
            <span className="h-px flex-1 bg-[#E3DCCB]" />
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-4">
            <div>
              <label htmlFor="register-name" className={labelClass}>
                Nama lengkap
              </label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                value={values.name}
                onChange={(event) => updateField('name', event.target.value)}
                placeholder="Nama kamu"
                aria-invalid={Boolean(errors.name)}
                className={inputClass}
              />
              {errorText('name')}
            </div>

            <div>
              <label htmlFor="register-email" className={labelClass}>
                Email
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                value={values.email}
                onChange={(event) => updateField('email', event.target.value)}
                placeholder="nama@email.com"
                aria-invalid={Boolean(errors.email)}
                className={inputClass}
              />
              {errorText('email')}
            </div>
              </div>
              <div className="space-y-4">
            <div>
              <label htmlFor="register-phone" className={labelClass}>
                Nomor HP
              </label>
              <PhoneInput
                id="register-phone"
                dial={manualDial}
                onDialChange={setManualDial}
                digits={manualPhoneDigits}
                onDigitsChange={(value) => {
                  setManualPhoneDigits(value);
                  setErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                invalid={Boolean(errors.phone)}
              />
              {errorText('phone')}
            </div>

            <div>
              <label htmlFor="register-password" className={labelClass}>
                Password
              </label>
              {passwordField}
            </div>

            <div>
              <label htmlFor="register-confirm" className={labelClass}>
                Konfirmasi password
              </label>
              <div className="relative">
                <input
                  id="register-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={values.confirmPassword}
                  onChange={(event) => updateField('confirmPassword', event.target.value)}
                  placeholder="Ulangi password"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  className={`${inputClass} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((value) => !value)}
                  aria-label={showConfirm ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                  className="absolute top-1/2 right-2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#7B7266] transition-colors hover:bg-[#EFE9DF] hover:text-[#1F1B16]"
                >
                  {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errorText('confirmPassword')}
            </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B3B34] text-base font-medium text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Memproses…
                </>
              ) : (
                'Daftar'
              )}
            </button>
          </form>
        </>
      )}
    </AuthShell>
    <AuthProcessingOverlay
      open={processing}
      fading={Boolean(leavingDirection)}
      label="Menyelesaikan pendaftaranmu…"
    />
    </>
  );
}
