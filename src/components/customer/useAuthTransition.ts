import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Transisi halaman auth pelanggan (Login <-> Register).
 *
 * "forward"  = Login -> Register: tirai hijau menyapu dari kanan, lalu
 *              tersibak ke kiri saat halaman Register terbuka.
 * "backward" = Register -> Login: arah sebaliknya.
 *
 * Arah disimpan sesaat di sessionStorage agar halaman tujuan tahu harus
 * membuka tirai dari sisi mana. Kunci dibuka & dibersihkan sekali pakai,
 * jadi me-refresh halaman tujuan tidak memutar ulang animasi.
 */
export type AuthTransitionDirection = 'forward' | 'backward';

/** Harus sama dengan durasi keyframe curtain-in di customer-theme.css. */
export const AUTH_CURTAIN_EXIT_MS = 620;

/** Durasi animasi pemrosesan (ala Shopee/Tokopedia) sebelum tirai bergerak. */
export const AUTH_PROCESSING_MS = 1100;

const STORAGE_KEY = 'ratis:auth-transition-direction';
const MAX_AGE_MS = 3000;

function readEnteringDirection(): AuthTransitionDirection | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { direction?: unknown; at?: unknown };
    if (parsed.direction !== 'forward' && parsed.direction !== 'backward') return null;
    if (typeof parsed.at !== 'number' || Date.now() - parsed.at > MAX_AGE_MS) return null;
    return parsed.direction;
  } catch {
    return null;
  }
}

export function useAuthTransition() {
  const navigate = useNavigate();
  const timeoutRef = useRef<number | null>(null);
  const processingTimeoutRef = useRef<number | null>(null);
  const [leavingDirection, setLeavingDirection] = useState<AuthTransitionDirection | null>(null);
  const [processing, setProcessing] = useState(false);
  // Baca tanpa menghapus di initializer: StrictMode (dev) menjalankan
  // initializer dua kali, jadi penghapusan dilakukan di effect di bawah.
  const [enteringDirection] = useState<AuthTransitionDirection | null>(readEnteringDirection);

  useEffect(() => {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // sessionStorage tidak tersedia — transisi masuk cukup dilewati.
    }
  }, []);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      if (processingTimeoutRef.current !== null) window.clearTimeout(processingTimeoutRef.current);
    },
    [],
  );

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Inti transisi keluar: simpan arah, nyalakan tirai, navigasi saat tertutup penuh. */
  function beginTransition(to: string, direction: AuthTransitionDirection) {
    if (timeoutRef.current !== null) return;
    if (prefersReducedMotion()) {
      navigate(to);
      return;
    }
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ direction, at: Date.now() }));
    } catch {
      // Tanpa sessionStorage tirai keluar tetap jalan; halaman tujuan
      // hanya tidak memutar animasi tirai terbuka.
    }
    setLeavingDirection(direction);
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      navigate(to);
    }, AUTH_CURTAIN_EXIT_MS);
  }

  /**
   * Versi programatis setelah login/register berhasil:
   * tampilkan animasi pemrosesan dulu (processing=true), lalu tirai menyapu
   * dan navigasi ke tujuan. Halaman tujuan memakai useAuthTransition yang
   * sama untuk membaca enteringDirection dari sessionStorage.
   */
  function redirectAfterProcessing(
    to: string,
    direction: AuthTransitionDirection = 'forward',
  ) {
    if (timeoutRef.current !== null || processingTimeoutRef.current !== null) return;
    if (prefersReducedMotion()) {
      navigate(to);
      return;
    }
    setProcessing(true);
    processingTimeoutRef.current = window.setTimeout(() => {
      processingTimeoutRef.current = null;
      beginTransition(to, direction);
    }, AUTH_PROCESSING_MS);
  }

  /**
   * Versi klik untuk <Link>: cegah navigasi sesaat, putar animasi keluar
   * (tirai menyapu menutupi layar), lalu navigasi tepat saat layar tertutup.
   * Klik modifier (Ctrl/Cmd/shift) dan pengguna prefers-reduced-motion
   * dibiarkan memakai navigasi bawaan secepatnya.
   */
  function startTransition(
    event: MouseEvent<HTMLAnchorElement>,
    to: string,
    direction: AuthTransitionDirection,
  ) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (prefersReducedMotion()) return;

    event.preventDefault();
    beginTransition(to, direction);
  }

  return {
    leavingDirection,
    enteringDirection,
    startTransition,
    processing,
    redirectAfterProcessing,
  };
}
