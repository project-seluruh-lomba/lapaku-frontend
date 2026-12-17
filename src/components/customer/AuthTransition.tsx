import { useEffect, useState, type AnimationEvent } from 'react';
import { BrandIcon } from '../BrandLogo';
import type { AuthTransitionDirection } from './useAuthTransition';

function handleEnterEnd(event: AnimationEvent<HTMLDivElement>, onDone: () => void) {
  // animationend ikut menggelembung dari animasi anak (logo, coretan).
  if (event.target === event.currentTarget) onDone();
}

/**
 * Tirai layar penuh hijau Lapaku dengan logo ikon + coretan khas.
 * Saat keluar: menyapu menutupi layar. Saat masuk: mulai dari tertutup
 * penuh lalu tersibak searah gerakannya, membuka halaman baru.
 * Arah & durasi animasinya ada di customer-theme.css.
 */
export function AuthTransitionCurtain({
  leavingDirection,
  enteringDirection,
  leavingLabel,
  enteringLabel,
}: {
  leavingDirection?: AuthTransitionDirection | null;
  enteringDirection?: AuthTransitionDirection | null;
  /** Override teks saat tirai keluar (mis. menuju beranda pasca-login). */
  leavingLabel?: string;
  /** Override teks saat tirai membuka halaman tujuan. */
  enteringLabel?: string;
}) {
  const [enterDone, setEnterDone] = useState(false);
  const isEntering = !leavingDirection && Boolean(enteringDirection);
  const direction = leavingDirection ?? enteringDirection;

  useEffect(() => {
    if (!isEntering) return;
    // Jaring pengaman bila animationend lolos (mis. tab tidak aktif).
    const id = window.setTimeout(() => setEnterDone(true), 1500);
    return () => window.clearTimeout(id);
  }, [isEntering]);

  if (!direction || (isEntering && enterDone)) return null;

  const phase = leavingDirection ? 'leaving' : 'entering';
  const defaultLabel = direction === 'forward' ? 'Membuat akun baru…' : 'Selamat datang kembali…';
  const label =
    phase === 'leaving' ? (leavingLabel ?? defaultLabel) : (enteringLabel ?? defaultLabel);

  return (
    <div
      aria-hidden="true"
      onAnimationEnd={isEntering ? (event) => handleEnterEnd(event, () => setEnterDone(true)) : undefined}
      className={`ratis-auth-curtain ratis-auth-curtain--${phase}-${direction} ratis-auth-curtain--${phase} ratis-auth-curtain--${direction} fixed inset-0 z-[80] overflow-hidden bg-[#0B3B34]`}
    >
      <span className="ratis-auth-curtain-accent absolute inset-y-0 w-2.5 bg-[#C05621] sm:w-3" />
      <span className="ratis-auth-curtain-accent-soft absolute inset-y-0 w-1.5 bg-[#F1E8D8]" />
      <div className="ratis-auth-curtain-content flex h-full flex-col items-center justify-center px-6 text-center">
        <BrandIcon className="h-14 w-14" />
        <p className="font-display mt-4 text-4xl text-white">Lapaku</p>
        <svg
          className="ratis-auth-curtain-squiggle mt-3 h-2.5 w-32 text-[#F0B46A]"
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
            pathLength={100}
          />
        </svg>
        <p className="mt-3 text-sm font-medium text-emerald-50/85">{label}</p>
      </div>
    </div>
  );
}
