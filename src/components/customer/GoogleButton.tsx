import { useEffect, useRef, useState } from 'react';

type GoogleCredentialResponse = { credential: string };
type GoogleCodeResponse = { code: string };

type GoogleAccountsId = {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup';
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: Record<string, unknown>,
  ) => void;
};

type GoogleOAuth2 = {
  initCodeClient: (config: {
    client_id: string;
    scope: string;
    ux_mode?: 'popup';
    callback: (response: GoogleCodeResponse) => void;
    error_callback?: (error: unknown) => void;
  }) => { requestCode: () => void };
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId; oauth2: GoogleOAuth2 } };
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityServices(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Gagal memuat layanan Google Sign-In.'));
      document.head.appendChild(script);
    });
  }
  return gisScriptPromise;
}

/**
 * Tombol Google Sign-In.
 * - variant 'official' (Login): tombol resmi GIS, hasilnya ID token.
 * - variant 'custom' (Register): tombol gaya aplikasi full-width; kliknya
 *   langsung membuka popup pemilihan akun Google (OAuth2 code client),
 *   hasilnya authorization code yang ditukar backend memakai client secret.
 * Keduanya berakhir sebagai kredensial yang WAJIB diverifikasi backend.
 * Bila Client ID kosong, tampil tombol gaya aplikasi yang memanggil
 * onUnavailable (bukan pura-pura berhasil).
 */
export default function GoogleButton({
  label = 'Masuk dengan Google',
  mode = 'login',
  variant = 'official',
  onCredential,
  onUnavailable,
  loading = false,
}: {
  label?: string;
  mode?: 'login' | 'register';
  variant?: 'official' | 'custom';
  onCredential?: (
    credential: string,
    kind: 'id_token' | 'code',
  ) => void | Promise<void>;
  onUnavailable?: () => void;
  loading?: boolean;
}) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const codeClientRef = useRef<{ requestCode: () => void } | null>(null);
  const callbackRef = useRef(onCredential);
  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);
  const [busy, setBusy] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const [gisFailed, setGisFailed] = useState(false);
  const [popupError, setPopupError] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;

    loadGoogleIdentityServices()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id) return;

        if (variant === 'custom') {
          codeClientRef.current = window.google.accounts.oauth2.initCodeClient({
            client_id: GOOGLE_CLIENT_ID,
            scope: 'openid email profile',
            ux_mode: 'popup',
            callback: async (response) => {
              setBusy(true);
              try {
                await callbackRef.current?.(response.code, 'code');
              } finally {
                if (!cancelled) setBusy(false);
              }
            },
            error_callback: () => {
              if (!cancelled) setPopupError(true);
            },
          });
          if (!cancelled) setGisReady(true);
          return;
        }

        if (!buttonRef.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: 'popup',
          cancel_on_tap_outside: true,
          callback: async (response) => {
            setBusy(true);
            try {
              await callbackRef.current?.(response.credential, 'id_token');
            } finally {
              if (!cancelled) setBusy(false);
            }
          },
        });
        if (!cancelled) setGisReady(true);
        buttonRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: mode === 'register' ? 'signup_with' : 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: Math.min(buttonRef.current.clientWidth || 320, 400),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setGisReady(false);
          setGisFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, variant]);

  function handleCustomClick() {
    if (busy || loading) return;
    if (gisFailed || !codeClientRef.current) {
      onUnavailable?.();
      return;
    }
    setPopupError(false);
    try {
      codeClientRef.current.requestCode();
    } catch {
      setPopupError(true);
    }
  }

  if (!GOOGLE_CLIENT_ID) {
    return (
      <button
        type="button"
        onClick={onUnavailable}
        disabled={loading}
        className={`inline-flex w-full items-center justify-center gap-3 rounded-[10px] bg-white font-medium text-[#1F1B16] ring-1 ring-[#E3DCCB] transition-colors hover:bg-[#EFE9DF] disabled:cursor-not-allowed disabled:opacity-60 ${
          variant === 'custom' ? 'h-[52px] text-[15px]' : 'h-12 text-sm'
        }`}
      >
        <GoogleLogo />
        {loading ? 'Memproses…' : label}
      </button>
    );
  }

  if (variant === 'custom') {
    return (
      <div className="w-full">
        <button
          type="button"
          onClick={handleCustomClick}
          disabled={busy || loading || (!gisReady && !gisFailed)}
          className="inline-flex h-[52px] w-full items-center justify-center gap-3 rounded-[10px] bg-white text-[15px] font-medium text-[#1F1B16] ring-1 ring-[#E3DCCB] transition-colors hover:bg-[#EFE9DF] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <GoogleLogo />
          {busy || loading ? 'Memproses…' : label}
        </button>
        {popupError ? (
          <p role="alert" className="mt-2 text-center text-[13px] leading-relaxed text-red-600">
            Popup pemilihan akun Google ditutup atau diblokir browser. Klik tombol di atas untuk mencoba lagi.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative w-full">
      {/* Placeholder sampai GIS siap render; diganti tombol resmi oleh renderButton. */}
      <div ref={buttonRef} className="flex min-h-12 w-full justify-center [&>div]:w-full" aria-label={label} />
      {!gisReady ? (
        <div className="pointer-events-none absolute inset-0 inline-flex h-12 items-center justify-center gap-3 rounded-[10px] bg-white text-sm font-medium text-[#1F1B16] ring-1 ring-[#E3DCCB]">
          <GoogleLogo />
          {label}
        </div>
      ) : null}
      {busy || loading ? (
        <div className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-white/70 text-sm font-medium text-[#5E554A]">
          Memproses…
        </div>
      ) : null}
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.86-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.07.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.49.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}
