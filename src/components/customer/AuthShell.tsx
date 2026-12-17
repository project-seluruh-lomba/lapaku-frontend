import { useEffect, useState, type ReactNode } from 'react';
import '../../customer-theme.css';
import { BrandIcon } from '../BrandLogo';
import { ProductImage } from './ui';
import { AuthTransitionCurtain } from './AuthTransition';
import type { AuthTransitionDirection } from './useAuthTransition';

/**
 * Layout auth pelanggan (unslop v2.3): chrome tenang di atas kertas hangat,
 * satu aksen hijau Lapaku, dan satu momen khas produk — pratinjau struk
 * pesanan yang dibangun dengan kode (bukan foto stock).
 * `side="right"`: form di kanan (Login). `side="left"`: form di kiri (Register).
 * Bila `previewImageSrc` diisi, panel pratinjau hanya berisi gambar penuh
 * tanpa teks/struk, dan kolom form diberi garis border pemisah.
 */
export default function AuthShell({
  side = 'right',
  previewTitle,
  previewText,
  previewImages,
  wideForm = false,
  leavingDirection = null,
  enteringDirection = null,
  curtainLeavingLabel,
  curtainEnteringLabel,
  children,
}: {
  side?: 'left' | 'right';
  previewTitle?: string;
  previewText?: string;
  previewImages?: { src: string; seed: string; alt: string }[];
  wideForm?: boolean;
  /** Arah animasi keluar (dari useAuthTransition) — tirai menyapu menutupi layar. */
  leavingDirection?: AuthTransitionDirection | null;
  /** Arah animasi masuk (dari useAuthTransition) — tirai tersibak membuka halaman. */
  enteringDirection?: AuthTransitionDirection | null;
  /** Override teks tirai keluar (mis. redirect ke beranda pasca-login/register). */
  curtainLeavingLabel?: string;
  curtainEnteringLabel?: string;
  children: ReactNode;
}) {
  const formRight = side === 'right';
  const imageMode = Boolean(previewImages?.length);
  const slides = previewImages ?? [];
  const loopSlides = slides.length > 1 ? [...slides, slides[0]] : slides;

  const [slideIndex, setSlideIndex] = useState(0);
  const [slideAnimate, setSlideAnimate] = useState(true);

  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setSlideAnimate(true);
      setSlideIndex((value) => value + 1);
    }, 4500);
    return () => window.clearInterval(id);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length > 1 && slideIndex === loopSlides.length - 1) {
      const timeout = window.setTimeout(() => {
        setSlideAnimate(false);
        setSlideIndex(0);
        requestAnimationFrame(() => requestAnimationFrame(() => setSlideAnimate(true)));
      }, 750);
      return () => window.clearTimeout(timeout);
    }
  }, [slideIndex, loopSlides.length, slides.length]);

  return (
    <div
      className={`ratis-customer min-h-screen bg-[#F7F4EE] text-[#1F1B16] ${
        leavingDirection === 'forward'
          ? 'ratis-auth-leaving-forward'
          : leavingDirection === 'backward'
            ? 'ratis-auth-leaving-backward'
            : ''
      } ${enteringDirection ? 'ratis-auth-entering' : ''}`}
    >
      <main className="grid min-h-screen lg:h-screen lg:grid-cols-2">
        {/* Panel pratinjau (desktop) */}
        {imageMode ? (
          <aside
            className={`ratis-auth-preview relative hidden overflow-hidden lg:block ${formRight ? 'order-1' : 'order-2'}`}
          >
            <div
              className={`absolute inset-0 flex h-full w-full ${slideAnimate ? 'transition-transform duration-700 ease-out' : 'transition-none'}`}
              style={{ transform: `translateX(-${slideIndex * 100}%)` }}
            >
              {loopSlides.map((slide, slideIdx) => (
                <div key={`${slide.seed}-${slideIdx}`} className="relative h-full w-full shrink-0">
                  <ProductImage
                    src={slide.src}
                    alt={slide.alt}
                    seed={slide.seed}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/30" aria-hidden="true" />
            <div
              className={`relative z-10 flex h-full flex-col justify-between p-10 xl:p-14 ${
                formRight ? 'items-start' : 'items-end'
              }`}
            >
              <p
                className={`flex items-center gap-2 text-lg font-semibold text-white drop-shadow ${
                  formRight ? '' : 'flex-row-reverse'
                }`}
              >
                <BrandIcon className="h-8 w-8" />
                Lapaku
              </p>
              <div className={formRight ? '' : 'ml-auto text-right'}>
                <p className="text-sm font-medium text-emerald-100/90">Pasar UMKM, dari tetangga untukmu</p>
                <h2 className="font-display mt-3 max-w-md text-4xl leading-[1.15] font-medium text-white xl:text-5xl">
                  Produk lokal,
                  <br />
                  harga jujur,
                  <br />
                  cerita di tiap pesanan
                </h2>
                <p
                  className={`mt-4 max-w-sm leading-relaxed text-emerald-50/90 ${
                    formRight ? '' : 'ml-auto'
                  }`}
                >
                  Dari biji kopi sangrai tetangga sampai anyaman buatan tangan — semua bisa kamu temukan,
                  bayar dengan nyaman, dan pantau sampai selesai.
                </p>
              </div>
            </div>
          </aside>
        ) : (
          <aside
            className={`ratis-auth-preview hidden flex-col justify-between gap-10 bg-[#0B3B34] p-10 text-white lg:flex xl:p-14 ${
              formRight ? 'order-1' : 'order-2'
            }`}
          >
            <p className="flex items-center gap-2 text-lg font-semibold">
              <BrandIcon className="h-8 w-8" />
              Lapaku
            </p>

            <div>
              <h2 className="font-display max-w-md text-4xl leading-[1.15] font-medium text-[#FDFBF7]">
                {previewTitle}
              </h2>
              <p className="mt-4 max-w-md leading-relaxed text-[#C9D6CC]">{previewText}</p>
            </div>

            {/* Momen khas: pratinjau struk pesanan (dibangun dengan kode) */}
            <div className="w-full max-w-md rounded-2xl bg-[#FDFBF7] p-5 text-[#1F1B16]">
              <div className="flex items-center justify-between gap-4">
                <p className="font-mono text-xs text-[#5E554A]">RTS-20261214-8F3K</p>
                <p className="text-xs font-medium text-[#5E554A]">Kopi Nusantara</p>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt>Kopi Susu Gula Aren <span className="text-[#7B7266]">×2</span></dt>
                  <dd className="font-mono text-[13px] tabular-nums">Rp44.000</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt>Biji Kopi Arabika <span className="text-[#7B7266]">×1</span></dt>
                  <dd className="font-mono text-[13px] tabular-nums">Rp85.000</dd>
                </div>
              </dl>
              <div className="my-4 border-t border-dashed border-[#D8CDB4]" aria-hidden="true" />
              <div className="flex items-baseline justify-between text-sm">
                <dt className="font-medium">Total</dt>
                <dd className="font-mono text-sm font-semibold tabular-nums">Rp129.000</dd>
              </div>
              <ol className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-medium text-[#5E554A]" aria-label="Contoh status pesanan">
                <li>
                  <span className="mx-auto block h-2 w-2 rounded-full bg-[#0F766E]" aria-hidden="true" />
                  <span className="mt-1.5 block">Dibuat</span>
                </li>
                <li>
                  <span className="mx-auto block h-2 w-2 rounded-full bg-[#0F766E]" aria-hidden="true" />
                  <span className="mt-1.5 block">Diproses</span>
                </li>
                <li>
                  <span className="mx-auto block h-2 w-2 rounded-full bg-[#D8CDB4] ring-2 ring-[#0F766E]/40" aria-hidden="true" />
                  <span className="mt-1.5 block">Sampai</span>
                </li>
              </ol>
            </div>

            <p className="font-mono text-xs text-emerald-100/60">Contoh tampilan pesananmu di Lapaku</p>
          </aside>
        )}

        {/* Kolom form */}
        <section
          className={`relative flex items-center justify-center px-4 py-6 sm:px-8 ${
            formRight ? 'order-2 lg:border-l lg:border-[#D8CDB4]' : 'order-1 lg:border-r lg:border-[#D8CDB4]'
          }`}
        >
          <div
            className={`ratis-auth-form-inner relative w-full ${wideForm ? 'max-w-[580px]' : 'max-w-[440px]'} ${
              imageMode ? 'rounded-2xl border border-[#E3DCCB] p-5 sm:p-6' : ''
            }`}
          >
            {imageMode ? (
              <>
                <span aria-hidden="true" className="absolute -top-2.5 -left-1.5 font-mono text-sm leading-none text-[#B8A888] select-none">+</span>
                <span aria-hidden="true" className="absolute -top-2.5 -right-1.5 font-mono text-sm leading-none text-[#B8A888] select-none">+</span>
                <span aria-hidden="true" className="absolute -bottom-2.5 -left-1.5 font-mono text-sm leading-none text-[#B8A888] select-none">+</span>
                <span aria-hidden="true" className="absolute -bottom-2.5 -right-1.5 font-mono text-sm leading-none text-[#B8A888] select-none">+</span>
              </>
            ) : null}
            <div className="ratis-auth-stagger">{children}</div>
          </div>
        </section>
      </main>
      <AuthTransitionCurtain
        leavingDirection={leavingDirection}
        enteringDirection={enteringDirection}
        leavingLabel={curtainLeavingLabel}
        enteringLabel={curtainEnteringLabel}
      />
    </div>
  );
}
