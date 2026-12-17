import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import {
  fetchCustomerProfile,
  getCustomerSession,
  requestPhoneOtp,
  verifyPhoneOtp,
} from '../../lib/customer-auth';

/**
 * Verifikasi nomor HP OTP pasca-login (`/pelanggan/profil/no-hp`, P19):
 * akun Google yang nomornya belum terverifikasi melengkapi nomor HP di sini
 * sebelum checkout/chat/ulasan. Kode dikirim via WhatsApp (Fonnte) dan
 * berlaku 5 menit; setelah sukses diarahkan kembali ke `next`.
 */
export default function CustomerPhoneVerifyPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [session] = useState(() => getCustomerSession());
  const nextRaw = searchParams.get('next') ?? '';
  const nextPath = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/profil';

  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [changingNumber, setChangingNumber] = useState(false);
  const [phoneInput, setPhoneInput] = useState(session?.phone ?? '');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'request' | 'verify' | 'done'>('request');
  const [sentPhone, setSentPhone] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) return;
    const self = `/pelanggan/profil/no-hp${nextRaw ? `?next=${encodeURIComponent(nextRaw)}` : ''}`;
    navigate(`/masuk?next=${encodeURIComponent(self)}`, { replace: true });
  }, [navigate, nextRaw, session]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    fetchCustomerProfile()
      .then((profile) => {
        if (cancelled) return;
        if (profile.phoneVerifiedAt) {
          setVerifiedPhone(profile.phone ?? session.phone ?? null);
        }
        if (profile.phone) setPhoneInput((current) => current || profile.phone || '');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((current) => Math.max(0, current - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const alreadyVerified = Boolean(verifiedPhone) && !changingNumber && step !== 'done';

  function maskPhoneDisplay(phone: string | null): string {
    if (!phone) return '-';
    const digits = phone.replace(/\D/g, '');
    if (digits.length <= 4) return phone;
    return `••••••${digits.slice(-4)}`;
  }

  function phoneDigitsValid(value: string): boolean {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 9 && digits.length <= 15;
  }

  async function handleRequestOtp() {
    if (!phoneDigitsValid(phoneInput)) {
      setError('Nomor HP belum benar. Masukkan 9–15 digit nomor WhatsApp aktif.');
      return;
    }
    setRequesting(true);
    setError(null);
    setDevOtpHint(null);
    try {
      const result = await requestPhoneOtp(phoneInput.trim());
      setSentPhone(result.phone);
      setMaskedPhone(result.phoneMasked);
      setResendCooldown(result.resendAfterSeconds ?? 30);
      setCode('');
      setStep('verify');
      if (result.devOtp) {
        setDevOtpHint(
          `Mode demo lokal: kode OTP-mu adalah ${result.devOtp}. Di produksi kode dikirim via WhatsApp.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim kode OTP. Coba lagi.');
    } finally {
      setRequesting(false);
    }
  }

  async function handleVerifyOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Kode OTP harus 6 digit angka.');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const verified = await verifyPhoneOtp(sentPhone, code.trim());
      setVerifiedPhone(verified.phone ?? sentPhone);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi kode OTP. Coba lagi.');
    } finally {
      setVerifying(false);
    }
  }

  if (!session) {
    return (
      <CustomerShell>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6" role="status">
          <p className="text-sm text-[#68766E]">Mengalihkan ke halaman masuk…</p>
        </div>
      </CustomerShell>
    );
  }

  const inputClass =
    'h-12 w-full rounded-[10px] border border-[#E3DCCB] bg-white px-3.5 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#C05621] focus:outline-none focus:ring-2 focus:ring-[#C05621]/25';

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-12">
        <div className="mx-auto max-w-md rounded-2xl bg-white p-6 ring-1 ring-[#E6DCCB] sm:p-8">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F1E8D8] text-[#C05621]">
            {step === 'done' || alreadyVerified ? (
              <CheckCircle2 size={28} aria-hidden="true" />
            ) : (
              <ShieldCheck size={28} aria-hidden="true" />
            )}
          </span>
          <h1 className="font-display mt-4 text-2xl font-semibold text-[#17231F]">
            Verifikasi nomor HP
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#68766E]">
            Nomor HP terverifikasi wajib dilengkapi sebelum checkout, chat, dan menulis
            ulasan. Kode OTP dikirim via WhatsApp dan berlaku 5 menit.
          </p>

          {alreadyVerified ? (
            <div className="mt-5 space-y-4">
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
                <CheckCircle2 size={18} aria-hidden="true" />
                Nomor HP terverifikasi: {maskPhoneDisplay(verifiedPhone)}
              </p>
              <button
                type="button"
                onClick={() => navigate(nextPath)}
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-[#C05621] text-sm font-bold text-white transition hover:bg-[#9C4218]"
              >
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => {
                  setChangingNumber(true);
                  setStep('request');
                  setError(null);
                }}
                className="w-full text-center text-sm font-bold text-[#0F766E] hover:underline"
              >
                Ganti nomor HP
              </button>
            </div>
          ) : step === 'done' ? (
            <div className="mt-5 space-y-4">
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
                <CheckCircle2 size={18} aria-hidden="true" />
                Nomor HP terverifikasi: {maskPhoneDisplay(verifiedPhone)}
              </p>
              <button
                type="button"
                onClick={() => navigate(nextPath)}
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-[#C05621] text-sm font-bold text-white transition hover:bg-[#9C4218]"
              >
                Lanjutkan
              </button>
            </div>
          ) : step === 'request' ? (
            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="text-sm font-bold text-[#17231F]">Nomor HP WhatsApp</span>
                <span className="relative mt-1.5 block">
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(event) => {
                      setPhoneInput(event.target.value);
                      setError(null);
                    }}
                    placeholder="08xxxxxxxxxx"
                    aria-invalid={Boolean(error)}
                    className={`${inputClass} pr-11`}
                  />
                  <Smartphone
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#9AA79D]"
                  />
                </span>
              </label>

              {error ? (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200">
                  {error}
                </p>
              ) : null}

              <button
                type="button"
                disabled={requesting}
                onClick={() => void handleRequestOtp()}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#C05621] text-sm font-bold text-white transition hover:bg-[#9C4218] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {requesting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Mengirim kode…
                  </>
                ) : (
                  'Kirim kode OTP'
                )}
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4" noValidate>
              <p className="text-sm leading-relaxed text-[#44554D]">
                Masukkan 6 digit kode yang dikirim ke WhatsApp{' '}
                <span className="font-bold text-[#17231F]">{maskedPhone}</span>.
              </p>

              {devOtpHint ? (
                <p className="rounded-xl bg-[#FFFBEB] px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
                  {devOtpHint}
                </p>
              ) : null}

              <label className="block">
                <span className="text-sm font-bold text-[#17231F]">Kode OTP</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                    setError(null);
                  }}
                  placeholder="123456"
                  maxLength={6}
                  aria-invalid={Boolean(error)}
                  className={`${inputClass} mt-1.5 text-center text-lg font-bold tracking-[0.3em]`}
                />
              </label>

              {error ? (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={verifying}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#C05621] text-sm font-bold text-white transition hover:bg-[#9C4218] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {verifying ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Memverifikasi…
                  </>
                ) : (
                  'Verifikasi'
                )}
              </button>

              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setError(null);
                    setDevOtpHint(null);
                  }}
                  className="font-bold text-[#68766E] hover:underline"
                >
                  Ganti nomor
                </button>
                <button
                  type="button"
                  disabled={requesting || resendCooldown > 0}
                  onClick={() => void handleRequestOtp()}
                  className="font-bold text-[#0F766E] hover:underline disabled:cursor-not-allowed disabled:text-[#9AA79D] disabled:no-underline"
                >
                  {resendCooldown > 0 ? `Kirim ulang (${resendCooldown}s)` : 'Kirim ulang kode'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}
