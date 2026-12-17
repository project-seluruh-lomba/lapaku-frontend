import { ChevronDown } from 'lucide-react';

export type CountryOption = {
  code: string;
  name: string;
  dial: string;
};

export const COUNTRIES: CountryOption[] = [
  { code: 'ID', name: 'Indonesia', dial: '+62' },
  { code: 'MY', name: 'Malaysia', dial: '+60' },
  { code: 'SG', name: 'Singapura', dial: '+65' },
  { code: 'BN', name: 'Brunei', dial: '+673' },
  { code: 'TH', name: 'Thailand', dial: '+66' },
  { code: 'VN', name: 'Vietnam', dial: '+84' },
  { code: 'PH', name: 'Filipina', dial: '+63' },
  { code: 'KH', name: 'Kamboja', dial: '+855' },
  { code: 'MM', name: 'Myanmar', dial: '+95' },
  { code: 'LA', name: 'Laos', dial: '+856' },
  { code: 'IN', name: 'India', dial: '+91' },
  { code: 'PK', name: 'Pakistan', dial: '+92' },
  { code: 'BD', name: 'Bangladesh', dial: '+880' },
  { code: 'CN', name: 'Tiongkok', dial: '+86' },
  { code: 'JP', name: 'Jepang', dial: '+81' },
  { code: 'KR', name: 'Korea Selatan', dial: '+82' },
  { code: 'TW', name: 'Taiwan', dial: '+886' },
  { code: 'HK', name: 'Hong Kong', dial: '+852' },
  { code: 'AU', name: 'Australia', dial: '+61' },
  { code: 'NZ', name: 'Selandia Baru', dial: '+64' },
  { code: 'US', name: 'Amerika Serikat', dial: '+1' },
  { code: 'CA', name: 'Kanada', dial: '+1' },
  { code: 'GB', name: 'Inggris', dial: '+44' },
  { code: 'DE', name: 'Jerman', dial: '+49' },
  { code: 'FR', name: 'Prancis', dial: '+33' },
  { code: 'NL', name: 'Belanda', dial: '+31' },
  { code: 'ES', name: 'Spanyol', dial: '+34' },
  { code: 'IT', name: 'Italia', dial: '+39' },
  { code: 'AE', name: 'Uni Emirat Arab', dial: '+971' },
  { code: 'SA', name: 'Arab Saudi', dial: '+966' },
  { code: 'QA', name: 'Qatar', dial: '+974' },
  { code: 'KW', name: 'Kuwait', dial: '+965' },
  { code: 'TR', name: 'Turki', dial: '+90' },
  { code: 'BR', name: 'Brasil', dial: '+55' },
  { code: 'MX', name: 'Meksiko', dial: '+52' },
  { code: 'ZA', name: 'Afrika Selatan', dial: '+27' },
  { code: 'EG', name: 'Mesir', dial: '+20' },
  { code: 'NG', name: 'Nigeria', dial: '+234' },
  { code: 'KE', name: 'Kenya', dial: '+254' },
];

/** Format ala WhatsApp: kelompok 3-4-4... (mis. 85880220071 -> 858-8022-0071). */
export function formatSubscriberNumber(digits: string) {
  if (!digits) return '';
  const groups = [digits.slice(0, 3)];
  let rest = digits.slice(3);
  while (rest.length > 0) {
    groups.push(rest.slice(0, 4));
    rest = rest.slice(4);
  }
  return groups.filter(Boolean).join('-');
}

/**
 * Input nomor HP internasional: pemilih kode negara di kiri + nomor
 * pelanggan yang terformat strip otomatis saat mengetik.
 * Nilai yang disimpan pemanggil adalah digit mentah (tanpa kode/0 depan);
 * nomor E.164 dapat dibentuk sebagai `${dial}${digits}`.
 */
export default function PhoneInput({
  id,
  dial,
  onDialChange,
  digits,
  onDigitsChange,
  placeholder = 'Nomor HP kamu',
  invalid = false,
}: {
  id: string;
  dial: string;
  onDialChange: (dial: string) => void;
  digits: string;
  onDigitsChange: (digits: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  function handleChange(rawValue: string) {
    let raw = rawValue.replace(/\D/g, '');
    const dialDigits = dial.replace('+', '');
    if (raw.startsWith(dialDigits) && raw.length > dialDigits.length + 5) {
      raw = raw.slice(dialDigits.length);
    }
    raw = raw.replace(/^0+/, '');
    onDigitsChange(raw.slice(0, 14));
  }

  return (
    <div
      className={`flex h-12 items-stretch overflow-hidden rounded-[10px] border bg-white transition-colors focus-within:ring-2 ${
        invalid
          ? 'border-red-300 focus-within:border-red-400 focus-within:ring-red-100'
          : 'border-[#E3DCCB] focus-within:border-[#0F766E] focus-within:ring-[#0F766E]/25'
      }`}
    >
      <div className="relative shrink-0">
        <select
          aria-label="Kode negara"
          value={dial}
          onChange={(event) => onDialChange(event.target.value)}
          className="h-full w-[92px] appearance-none border-r border-[#E3DCCB] bg-[#EFE9DF] pr-7 pl-3 text-sm font-bold text-[#1F1B16] outline-none"
        >
          {COUNTRIES.map((country) => (
            <option key={`${country.code}-${country.dial}`} value={country.dial}>
              {country.dial} {country.name}
            </option>
          ))}
        </select>
        <ChevronDown
          size={15}
          className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[#7B7266]"
          aria-hidden="true"
        />
      </div>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={formatSubscriberNumber(digits)}
        onChange={(event) => handleChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={invalid}
        className="min-w-0 flex-1 px-3 text-base text-[#1F1B16] outline-none placeholder:text-[#7B7266]"
      />
    </div>
  );
}
