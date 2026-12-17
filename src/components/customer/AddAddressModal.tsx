import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronRight, Crosshair, Loader2, MapPin, Phone, Search, X } from 'lucide-react';
import {
  formatSavedAddress,
  makeId,
  readAddresses,
  saveAddressToServer,
  saveAddresses,
  type SavedAddress,
} from '../../lib/addresses';
import { getCustomerSession } from '../../lib/customer-auth';

/**
 * Modal Tambah Alamat — 3 langkah: (1) Cari lokasi, (2) Pinpoint, (3) Detail.
 * Saat ini baru langkah 1 yang diimplementasikan: cari alamat (saran otomatis
 * ala Google Maps via Nominatim), "Gunakan Lokasi Saat Ini" (GPS + reverse
 * geocode), lalu preview Google Maps embed di bawah kolom pencarian.
 * Langkah 2-3 menyusul sesuai arahan berikutnya.
 */

type PlaceSuggestion = {
  id: string;
  label: string;
  detail: string;
  region: string;
  kelurahan: string;
  kecamatan: string;
  city: string;
  postalCode: string;
  lat: string;
  lon: string;
};

type NominatimResult = {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    road?: string;
    house_number?: string;
    suburb?: string;
    neighbourhood?: string;
    village?: string;
    city_district?: string;
    city?: string;
    town?: string;
    county?: string;
    state?: string;
    postcode?: string;
  };
};

function componentsOf(item: NominatimResult) {
  const a = item.address;
  return {
    kelurahan: a?.village || a?.suburb || a?.neighbourhood || '',
    kecamatan: a?.city_district || '',
    city: a?.city || a?.town || a?.county || '',
    postalCode: a?.postcode || '',
  };
}

function regionOf(item: NominatimResult): string {
  const a = item.address;
  if (!a) return '';
  const parts = [a.suburb, a.neighbourhood, a.village, a.city, a.town, a.county, a.state]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(', ');
}

const STEPS = ['Cari lokasi pengirimanmu', 'Tentukan pinpoint lokasi', 'Lengkapi detail alamat'];

function shortLabel(item: NominatimResult): string {
  const road = [item.address?.road, item.address?.house_number].filter(Boolean).join(' ');
  if (road) return road;
  return (item.display_name ?? '').split(',')[0]?.trim() ?? '';
}

async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceSuggestion[]> {
  const url =
    'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=id&accept-language=id&q=' +
    encodeURIComponent(query);
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('search failed');
  const items = (await response.json()) as NominatimResult[];
  return items
    .filter((item) => item.lat && item.lon && item.display_name)
    .map((item, index) => ({
      id: String(item.place_id ?? `${item.lat}-${item.lon}-${index}`),
      label: shortLabel(item) || (item.display_name as string),
      detail: item.display_name as string,
      region: regionOf(item),
      ...componentsOf(item),
      lat: item.lat as string,
      lon: item.lon as string,
    }));
}

async function reversePlace(lat: string, lon: string): Promise<PlaceSuggestion> {
  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=id&lat=${lat}&lon=${lon}`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('reverse failed');
  const item = (await response.json()) as NominatimResult;
  const detail = item.display_name ?? `${lat}, ${lon}`;
  return {
    id: `current-${lat}-${lon}`,
    label: shortLabel(item) || detail.split(',')[0]?.trim() || detail,
    detail,
    region: regionOf(item),
    ...componentsOf(item),
    lat,
    lon,
  };
}

function FloatingFieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="absolute -top-2 left-3 z-10 bg-white px-1 text-[11px] font-semibold text-[#44554D]"
    >
      {children}
    </label>
  );
}

export default function AddAddressModal({
  onClose,
  onSaved,
  editingAddress,
}: {
  onClose: () => void;
  onSaved?: () => void;
  editingAddress?: SavedAddress | null;
}) {
  const isEditing = Boolean(editingAddress);
  const [step, setStep] = useState(() => (editingAddress ? 3 : 1));
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion | null>(() =>
    editingAddress
      ? {
          id: editingAddress.id,
          label: editingAddress.detail,
          detail: formatSavedAddress(editingAddress),
          region: [editingAddress.kelurahan, editingAddress.kecamatan, editingAddress.city]
            .map((part) => (part ?? '').trim())
            .filter(Boolean)
            .join(', '),
          kelurahan: editingAddress.kelurahan ?? '',
          kecamatan: editingAddress.kecamatan ?? '',
          city: editingAddress.city ?? '',
          postalCode: editingAddress.postalCode ?? '',
          lat: editingAddress.lat ?? '',
          lon: editingAddress.lon ?? '',
        }
      : null,
  );
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [manualHint, setManualHint] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Langkah 3: detail alamat. Nama & Nomor HP dari akun (Nomor HP hasil registrasi, terkunci).
  const account = getCustomerSession();
  const accountPhone = account?.phone ?? '';
  const [labelAlamat, setLabelAlamat] = useState(editingAddress?.label ?? 'Rumah');
  const [alamatLengkap, setAlamatLengkap] = useState(editingAddress?.detail ?? '');
  const [catatanKurir, setCatatanKurir] = useState(editingAddress?.note ?? '');
  const [namaPenerima, setNamaPenerima] = useState(
    editingAddress?.recipientName ?? account?.name ?? '',
  );
  const [jadikanUtama, setJadikanUtama] = useState(Boolean(editingAddress?.isDefault));
  const [menyutujuiSyarat, setMenyutujuiSyarat] = useState(Boolean(editingAddress));

  const phoneDigits = accountPhone.replace(/\D/g, '');
  const phoneValid = phoneDigits.length >= 9 && phoneDigits.length <= 15;
  const formValid =
    selectedPlace !== null &&
    labelAlamat.trim().length >= 1 &&
    alamatLengkap.trim().length >= 10 &&
    namaPenerima.trim().length >= 2 &&
    phoneValid &&
    menyutujuiSyarat;

  async function handleSaveAddress() {
    if (!formValid || !selectedPlace || saving) return;
    const existing = readAddresses();
    const fields: Omit<SavedAddress, 'id' | 'isDefault'> = {
      label: labelAlamat.trim() || 'Rumah',
      recipientName: namaPenerima.trim(),
      phone: accountPhone.trim(),
      detail: alamatLengkap.trim(),
      kelurahan: selectedPlace.kelurahan || undefined,
      kecamatan: selectedPlace.kecamatan || undefined,
      city: selectedPlace.city || undefined,
      postalCode: selectedPlace.postalCode || undefined,
      note: catatanKurir.trim() || undefined,
      lat: selectedPlace.lat || undefined,
      lon: selectedPlace.lon || undefined,
    };

    const candidate: SavedAddress = editingAddress
      ? {
          ...fields,
          id: editingAddress.id,
          isDefault:
            jadikanUtama ||
            Boolean(editingAddress.isDefault) ||
            !existing.some((saved) => saved.isDefault),
        }
      : {
          ...fields,
          id: makeId(),
          isDefault: existing.length === 0 || jadikanUtama,
        };
    const localNext = editingAddress
      ? existing.map((saved) =>
          saved.id === candidate.id
            ? candidate
            : { ...saved, isDefault: candidate.isDefault ? false : saved.isDefault },
        )
      : [
          candidate,
          ...existing.map((saved) => ({
            ...saved,
            isDefault: candidate.isDefault ? false : saved.isDefault,
          })),
        ];

    setSaving(true);
    try {
      const saved = await saveAddressToServer(candidate, editingAddress ? 'update' : 'create');
      saveAddresses(
        editingAddress
          ? localNext.map((savedAddress) =>
              savedAddress.id === candidate.id
                ? saved
                : {
                    ...savedAddress,
                    isDefault: saved.isDefault ? false : savedAddress.isDefault,
                  },
            )
          : [
              saved,
              ...existing.map((savedAddress) => ({
                ...savedAddress,
                isDefault: saved.isDefault ? false : savedAddress.isDefault,
              })),
            ],
      );
    } catch {
      // Server tidak terjangkau / menolak: tetap simpan lokal seperti sebelumnya
      // supaya alur demo/checkout tidak macet; alamat akan tersinkron ulang
      // dari server pada pemuatan profil berikutnya bila server sudah berisi.
      saveAddresses(localNext);
    } finally {
      setSaving(false);
    }
    onSaved?.();
    onClose();
  }

  // Komponen hanya di-mount saat terbuka, jadi state selalu segar tiap dibuka.
  // Effect ini hanya untuk efek samping DOM: kunci scroll body + Escape.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // Saran alamat otomatis (debounce) selagi user mengetik.
  useEffect(() => {
    if (selectedPlace) return;
    const trimmed = query.trim();
    if (trimmed.length < 6) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchPlaces(trimmed, controller.signal)
        .then((results) => {
          setSuggestions(results);
          setSearching(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedPlace]);

  function selectPlace(place: PlaceSuggestion) {
    setSelectedPlace(place);
    setQuery(place.label);
    setSuggestions([]);
    setLocationError(null);
    setManualHint(false);
    // Lokasi terisi di langkah 1 -> otomatis lanjut ke pinpoint.
    setStep(2);
  }

  function handleUseCurrentLocation() {
    if (locating) return;
    setLocationError(null);
    if (!('geolocation' in navigator)) {
      setLocationError(
        'Browser ini tidak mendukung deteksi lokasi. Isi alamatnya secara manual ya.',
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = String(position.coords.latitude);
        const lon = String(position.coords.longitude);
        try {
          const place = await reversePlace(lat, lon);
          selectPlace(place);
        } catch {
          selectPlace({
            id: `current-${lat}-${lon}`,
            label: `${lat}, ${lon}`,
            detail: `${lat}, ${lon}`,
            region: '',
            kelurahan: '',
            kecamatan: '',
            city: '',
            postalCode: '',
            lat,
            lon,
          });
        } finally {
          setLocating(false);
        }
      },
      (error) => {
        setLocating(false);
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? 'Akses lokasi ditolak. Izinkan akses lokasi di browser, atau isi alamatnya secara manual.'
            : 'Lokasi tidak bisa dibaca saat ini. Coba lagi, atau isi alamatnya secara manual.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  function handleManualChoice() {
    setManualHint(true);
    setSuggestions([]);
    inputRef.current?.focus();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-address-title"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Tutup tambah alamat"
        onClick={onClose}
        className="fixed inset-0 bg-black/50"
      />
      <div className="relative flex max-h-full w-full max-w-[680px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(23,35,31,0.3)]">
        {!isEditing && step > 1 ? (
          <button
            type="button"
            onClick={() => setStep(step - 1)}
            aria-label="Kembali ke langkah sebelumnya"
            className="absolute top-4 left-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F5F0E4] hover:text-[#17231F]"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F5F0E4] hover:text-[#17231F]"
        >
          <X size={20} aria-hidden="true" />
        </button>

        <div className="shrink-0 px-6 pt-6 sm:px-8">
          <h2 id="add-address-title" className="text-center text-xl font-extrabold text-[#17231F]">
            {isEditing ? 'Ubah Alamat' : 'Tambah Alamat'}
          </h2>

          {!isEditing ? (
          <ol className="mx-auto mt-6 flex max-w-[520px] items-start" aria-label="Langkah tambah alamat">
            {STEPS.map((stepLabel, index) => {
              const stepNumber = index + 1;
              const isDone = stepNumber < step;
              const isActive = stepNumber === step;
              return (
                <Fragment key={stepLabel}>
                  <li className="flex shrink-0 flex-col items-center">
                    <span
                      aria-current={isActive ? 'step' : undefined}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold ${
                        isActive || isDone
                          ? 'bg-[#C05621] text-white'
                          : 'bg-white text-[#9AA79D] ring-1 ring-[#D8D2C2]'
                      }`}
                    >
                      {isDone ? (
                        <Check size={15} strokeWidth={3} aria-hidden="true" />
                      ) : (
                        stepNumber
                      )}
                    </span>
                    <span
                      className={`mt-2 w-[118px] text-center text-[12.5px] leading-snug sm:w-[150px] ${
                        isActive || isDone ? 'font-bold text-[#17231F]' : 'text-[#9AA79D]'
                      }`}
                    >
                      {stepLabel}
                    </span>
                  </li>
                  {index < STEPS.length - 1 ? (
                    <li
                      aria-hidden="true"
                      className={`mt-3.5 h-px min-w-4 flex-1 ${stepNumber < step ? 'bg-[#C05621]' : 'bg-[#E3DCCB]'}`}
                    />
                  ) : null}
                </Fragment>
              );
            })}
          </ol>
          ) : null}
        </div>

        <div className="mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-[#F1E8D8] px-6 pt-5 pb-6 sm:px-8">
          {step === 1 ? (
            <>
          <h3 className="text-lg font-bold text-[#17231F]">Di mana lokasi tujuan pengirimanmu?</h3>

          <div className="relative mt-4">
            <div className="relative">
              <Search
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#68766E]"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuery(value);
                  setManualHint(false);
                  if (value.trim().length < 6) {
                    setSuggestions([]);
                    setSearching(false);
                  } else {
                    setSearching(true);
                  }
                  if (selectedPlace && value !== selectedPlace.label) setSelectedPlace(null);
                }}
                placeholder="Tulis nama jalan / gedung / perumahan"
                aria-label="Tulis nama jalan / gedung / perumahan"
                className="h-12 w-full rounded-t-[10px] rounded-b-none border border-[#C05621] bg-white pr-4 pl-11 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:ring-2 focus:ring-[#C05621]/25 focus:outline-none"
              />
            </div>

            <div className="divide-y divide-[#F3EFE6] overflow-hidden rounded-b-[10px] border border-t-0 border-[#E3DCCB] bg-white shadow-[0_1px_2px_rgba(23,35,31,0.05)]">
              {searching ? (
                <p className="flex items-center gap-2 px-4 py-3.5 text-sm text-[#68766E]">
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                  Mencari lokasi…
                </p>
              ) : suggestions.length > 0 ? (
                suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      selectPlace(suggestion);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#FFF4E8]"
                  >
                    <MapPin size={17} className="mt-0.5 shrink-0 text-[#C05621]" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-[#17231F]">
                        {suggestion.label}
                      </span>
                      <span className="block truncate text-[13px] text-[#68766E]">
                        {suggestion.detail}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={locating}
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[#44554D] transition hover:bg-[#FFF4E8] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {locating ? (
                      <Loader2 size={17} className="shrink-0 animate-spin text-[#C05621]" aria-hidden="true" />
                    ) : (
                      <Crosshair size={17} className="shrink-0 text-[#44554D]" aria-hidden="true" />
                    )}
                    {locating ? 'Mendeteksi lokasimu…' : 'Gunakan Lokasi Saat Ini'}
                  </button>
                  <button
                    type="button"
                    onClick={handleManualChoice}
                    className="flex w-full items-center px-4 py-3.5 text-left text-sm text-[#44554D] transition hover:bg-[#FFF4E8]"
                  >
                    Tidak ketemu? Isi alamat secara manual
                  </button>
                </>
              )}
            </div>
          </div>

          {locationError ? (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200"
            >
              {locationError}
            </p>
          ) : null}

          {manualHint ? (
            <p className="mt-3 text-[13px] leading-relaxed text-[#68766E]">
              Ketik alamat selengkap-lengkapnya (nama jalan, nomor, kelurahan/kecamatan, kota) —
              saran lokasi dari peta akan muncul di daftar atas untuk dipilih.
            </p>
          ) : null}

          <button
            type="button"
            onClick={handleManualChoice}
            className="mt-4 text-sm text-[#68766E] transition hover:text-[#0B3B34] hover:underline"
          >
            Mau cara lain? Isi alamat secara manual
          </button>
            </>
          ) : step === 2 ? (
            <>
              <h3 className="text-lg font-bold text-[#17231F]">Tentukan titik pinpoint lokasi kamu</h3>

              {selectedPlace ? (
                <>
                  <div className="mt-4 overflow-hidden rounded-xl bg-white ring-1 ring-[#E6DCCB]">
                    <div className="relative">
                      <iframe
                        title="Peta pinpoint lokasi tujuan pengiriman"
                        src={`https://www.google.com/maps?q=${encodeURIComponent(selectedPlace.lat && selectedPlace.lon ? `${selectedPlace.lat},${selectedPlace.lon}` : selectedPlace.region || selectedPlace.detail)}&z=17&output=embed`}
                        className="h-[320px] w-full"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        allowFullScreen
                      />
                      <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleUseCurrentLocation}
                          disabled={locating}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-bold text-[#44554D] shadow-sm ring-1 ring-[#E6DCCB] transition hover:bg-[#FFF4E8] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {locating ? (
                            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                          ) : (
                            <Crosshair size={15} aria-hidden="true" />
                          )}
                          Gunakan Lokasi Saat Ini
                        </button>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-bold text-[#44554D] shadow-sm ring-1 ring-[#E6DCCB] transition hover:bg-[#FFF4E8]"
                        >
                          <Search size={15} aria-hidden="true" />
                          Cari Ulang Alamat
                        </button>
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <p className="font-bold text-[#17231F]">{selectedPlace.label}</p>
                      <p className="mt-0.5 text-sm text-[#68766E]">
                        {selectedPlace.region || selectedPlace.detail}
                      </p>
                    </div>
                  </div>

                  {locationError ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200"
                    >
                      {locationError}
                    </p>
                  ) : null}

                  <div className="mt-4 rounded-xl bg-[#F8FAFC] p-4 ring-1 ring-[#E6DCCB]">
                    <p className="text-sm font-bold text-[#17231F]">
                      Nama lokasi tidak sesuai alamatmu?
                    </p>
                    <p className="mt-0.5 text-sm text-[#68766E]">
                      Tenang, kamu akan isi alamat nanti. Pastikan pinpoint sudah sesuai dulu.
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E8D8] pt-4">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="inline-flex items-center gap-0.5 text-sm text-[#68766E] transition hover:text-[#0B3B34] hover:underline"
                    >
                      Mau cara lain? Isi alamat secara manual
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[#C05621] px-5 text-sm font-bold text-white transition hover:bg-[#9C4218]"
                    >
                      Pilih Lokasi &amp; Lanjut Isi Alamat
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <>
              {!isEditing ? (
                <h3 className="text-lg font-bold text-[#17231F]">Lengkapi detail alamat</h3>
              ) : null}

              {selectedPlace ? (
                <form
                  className="mt-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    handleSaveAddress();
                  }}
                >
                  <p className="text-[11px] font-semibold text-[#44554D]">Pinpoint</p>
                  <div className="relative mt-1 flex items-center gap-2 rounded-lg bg-white px-3.5 py-3 text-sm ring-1 ring-[#E6DCCB]">
                    <MapPin size={16} className="shrink-0 text-[#C05621]" aria-hidden="true" />
                    <span
                      className={`min-w-0 truncate font-medium text-[#17231F] ${isEditing ? 'pr-12' : ''}`}
                    >
                      {selectedPlace.region || selectedPlace.detail}
                    </span>
                    {isEditing ? (
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-bold text-[#C05621] transition hover:underline"
                      >
                        Ubah
                      </button>
                    ) : null}
                  </div>

                  <div className="relative mt-5">
                    <FloatingFieldLabel htmlFor="addr-label">Label Alamat</FloatingFieldLabel>
                    <input
                      id="addr-label"
                      type="text"
                      value={labelAlamat}
                      maxLength={30}
                      onChange={(event) => setLabelAlamat(event.target.value)}
                      className="h-12 w-full rounded-lg border border-[#E3DCCB] bg-white px-3.5 text-sm text-[#17231F] focus:border-[#C05621] focus:ring-2 focus:ring-[#C05621]/25 focus:outline-none"
                    />
                    <p className="mt-1 text-right text-[11px] text-[#9AA79D]">
                      {labelAlamat.length}/30
                    </p>
                  </div>

                  <div className="relative mt-4">
                    <FloatingFieldLabel htmlFor="addr-detail">Alamat Lengkap</FloatingFieldLabel>
                    <textarea
                      id="addr-detail"
                      rows={3}
                      value={alamatLengkap}
                      maxLength={200}
                      onChange={(event) => setAlamatLengkap(event.target.value)}
                      placeholder="Nama jalan, nomor rumah/gedung, RT/RW, kelurahan, kecamatan, kota"
                      aria-invalid={alamatLengkap.trim().length > 0 && alamatLengkap.trim().length < 10}
                      className="w-full rounded-lg border border-[#E3DCCB] bg-white px-3.5 pt-3 pb-7 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#C05621] focus:ring-2 focus:ring-[#C05621]/25 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] text-[#9AA79D]">
                      {alamatLengkap.length}/200
                    </span>
                  </div>
                  {alamatLengkap.trim().length > 0 && alamatLengkap.trim().length < 10 ? (
                    <p className="mt-1 text-[12px] font-medium text-red-600">
                      Alamat lengkap minimal 10 karakter.
                    </p>
                  ) : null}

                  <div className="relative mt-4">
                    <FloatingFieldLabel htmlFor="addr-note">
                      Catatan Untuk Kurir (Opsional)
                    </FloatingFieldLabel>
                    <textarea
                      id="addr-note"
                      rows={2}
                      value={catatanKurir}
                      maxLength={45}
                      onChange={(event) => setCatatanKurir(event.target.value)}
                      placeholder="Warna rumah, patokan, pesan khusus, dll."
                      className="w-full rounded-lg border border-[#E3DCCB] bg-white px-3.5 pt-3 pb-7 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#C05621] focus:ring-2 focus:ring-[#C05621]/25 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] text-[#9AA79D]">
                      {catatanKurir.length}/45
                    </span>
                  </div>

                  <div className="-mx-6 mt-6 h-2 bg-[#F5F0E4] sm:-mx-8" aria-hidden="true" />

                  <div className="relative mt-6">
                    <FloatingFieldLabel htmlFor="addr-recipient">Nama Penerima</FloatingFieldLabel>
                    <input
                      id="addr-recipient"
                      type="text"
                      autoComplete="name"
                      value={namaPenerima}
                      maxLength={50}
                      onChange={(event) => setNamaPenerima(event.target.value)}
                      className="h-12 w-full rounded-lg border border-[#E3DCCB] bg-white px-3.5 text-sm text-[#17231F] focus:border-[#C05621] focus:ring-2 focus:ring-[#C05621]/25 focus:outline-none"
                    />
                    <p className="mt-1 text-right text-[11px] text-[#9AA79D]">
                      {namaPenerima.length}/50
                    </p>
                  </div>

                  <div className="relative mt-4">
                    <FloatingFieldLabel htmlFor="addr-phone">Nomor HP</FloatingFieldLabel>
                    <input
                      id="addr-phone"
                      type="tel"
                      value={accountPhone}
                      disabled
                      readOnly
                      aria-describedby="addr-phone-note"
                      placeholder="Belum ada nomor HP di akunmu"
                      className="h-12 w-full cursor-not-allowed rounded-lg border border-[#E3DCCB] bg-[#F5F0E4] px-3.5 pr-11 text-sm text-[#68766E]"
                    />
                    <Phone
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#9AA79D]"
                    />
                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <p id="addr-phone-note" className="text-[12px] text-[#68766E]">
                        {accountPhone
                          ? 'Diisi otomatis dari akunmu dan tidak bisa diubah.'
                          : 'Nomor HP diambil otomatis dari akunmu — belum ada nomor HP di akun ini.'}
                      </p>
                      <p className="shrink-0 text-[11px] text-[#9AA79D]">
                        {accountPhone.length}/15
                      </p>
                    </div>
                  </div>

                  <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-sm text-[#17231F]">
                    <input
                      type="checkbox"
                      checked={jadikanUtama}
                      onChange={(event) => setJadikanUtama(event.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#C05621]"
                    />
                    Jadikan alamat utama
                  </label>

                  <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-[#17231F]">
                    <input
                      type="checkbox"
                      checked={menyutujuiSyarat}
                      onChange={(event) => setMenyutujuiSyarat(event.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#C05621]"
                    />
                    <span>
                      Saya menyetujui{' '}
                      <span className="font-bold text-[#C05621]">Syarat &amp; Ketentuan</span>{' '}
                      serta <span className="font-bold text-[#C05621]">Kebijakan Privasi</span>{' '}
                      pengaturan alamat di Lapaku.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={!formValid || saving}
                    className={`mt-6 inline-flex h-11 w-full items-center justify-center rounded-[10px] text-sm font-bold transition ${
                      formValid && !saving
                        ? 'bg-[#C05621] text-white hover:bg-[#9C4218]'
                        : 'cursor-not-allowed bg-[#E8E2D2] text-[#9AA79D]'
                    }`}
                  >
                    {saving ? 'Menyimpan…' : 'Simpan'}
                  </button>
                </form>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
