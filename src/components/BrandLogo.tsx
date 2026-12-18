/**
 * Logo resmi Lapaku dari `frontend/public/brand/`:
 * - `BrandIcon` — hanya ikon kotak (logo-icon.png), untuk ruang sempit
 *   atau background gelap (footer, tirai auth).
 * - `BrandWordmark` — ikon + tulisan "Lapaku" (logo-lapaku.png).
 *   Teksnya navy, jadi hanya dipakai di background terang.
 */
export function BrandIcon({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <img
      src="/brand/logo-icon.png?v=2"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
    />
  );
}

export function BrandWordmark({ className = 'h-10 w-auto' }: { className?: string }) {
  return (
    <img
      src="/brand/logo-lapaku.png?v=2"
      alt="Lapaku"
      draggable={false}
      className={className}
    />
  );
}
