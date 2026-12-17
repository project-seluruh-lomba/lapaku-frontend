import { BrandIcon } from '../BrandLogo';

/**
 * Animasi pemrosesan singkat ala Shopee/Tokopedia setelah login/register
 * berhasil: logo Lapaku berdenyut + progress bar indeterminate, lalu memudar
 * saat tirai transisi mulai menyapu (prop `fading`).
 * Keyframe-nya ada di customer-theme.css (kelas ratis-auth-processing-*).
 */
export default function AuthProcessingOverlay({
  open,
  fading = false,
  label = 'Memproses…',
}: {
  open: boolean;
  fading?: boolean;
  label?: string;
}) {
  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`ratis-auth-processing fixed inset-0 z-[90] flex items-center justify-center bg-[#FAF7F1] transition-opacity duration-300 [font-family:'Plus_Jakarta_Sans',ui-sans-serif,system-ui,sans-serif] ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center px-6 text-center">
        <span className="ratis-auth-processing-logo inline-flex">
          <BrandIcon className="h-16 w-16" />
        </span>
        <p className="mt-4 text-3xl font-semibold text-[#1F1B16] [font-family:Fraunces,Georgia,serif]">Lapaku</p>
        <div
          aria-hidden="true"
          className="mt-6 h-1.5 w-52 overflow-hidden rounded-full bg-[#E6DCCB]"
        >
          <div className="ratis-auth-processing-bar h-full w-1/3 rounded-full bg-[#0F766E]" />
        </div>
        <p className="mt-4 text-sm font-medium text-[#5E554A]">{label}</p>
        <p className="mt-1 text-[13px] text-[#7B7266]">Sebentar ya, menyiapkan berandamu…</p>
      </div>
    </div>
  );
}
