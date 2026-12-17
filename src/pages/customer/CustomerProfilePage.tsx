import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
  UserRound,
} from 'lucide-react';
import AddAddressModal from '../../components/customer/AddAddressModal';
import CustomerShell from '../../components/customer/CustomerShell';
import { formatRupiah } from '../../components/customer/ui';
import {
  CUSTOMER_MANUAL_AVATAR_URL,
  changeCustomerPassword,
  clearCustomerSession,
  fetchCustomerProfile,
  getCustomerAvatarUrl,
  getCustomerSession,
  saveCustomerSession,
  signCustomerAvatarUpload,
  updateCustomerAvatar,
  updateCustomerProfile,
  uploadAvatarToCloudinary,
  type CustomerProfile,
} from '../../lib/customer-auth';
import { getCustomerCartCount } from '../../lib/customer/cart';
import { customerOrdersApi } from '../../lib/api/services';
import {
  deleteAddressOnServer,
  formatSavedAddress,
  readAddresses,
  saveAddresses,
  setDefaultAddressOnServer,
  syncAddressesFromServer,
  type SavedAddress,
} from '../../lib/addresses';

type ProfileTab = 'pengaturan' | 'pesanan' | 'alamat';

const TAB_LABELS: Record<ProfileTab, string> = {
  pengaturan: 'Pengaturan',
  pesanan: 'Pesanan Saya',
  alamat: 'Alamat Pengiriman',
};

const ORDER_FULFILLMENT_LABELS: Record<string, string> = {
  ambil: 'Ambil di Toko',
  antar: 'Diantar ke Alamat',
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Menunggu Diproses',
  diproses: 'Sedang Diproses',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

function formatMemberDate(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatOrderDate(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(iso));
}

export default function CustomerProfilePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [session] = useState(() => getCustomerSession());
  const [profileData, setProfileData] = useState<CustomerProfile | null>(null);
  // Pesanan saya dari server (bukan lagi simpanan lokal perangkat) — tiap kartu
  // tertaut ke halaman detail pesanan `/pelanggan/pesanan/:id`.
  const ordersQuery = useQuery({
    queryKey: ['customer-orders', session?.id ?? session?.email ?? 'anon'],
    queryFn: () => customerOrdersApi.listMine({ limit: 50, page: 1 }),
    enabled: Boolean(session),
  });
  const orders = ordersQuery.data?.data ?? [];
  const [cartCount] = useState(() => getCustomerCartCount());

  const nextPath = searchParams.get('next');
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => {
    if (tabParam === 'pesanan' || tabParam === 'alamat' || tabParam === 'pengaturan') {
      return tabParam;
    }
    // Dari checkout (belum ada alamat): langsung ke tab alamat.
    return nextPath === '/checkout' ? 'alamat' : 'pengaturan';
  });

  const displayName = profileData?.name ?? session?.name ?? 'Tamu';
  const displayEmail = profileData?.email ?? session?.email ?? '';
  const authProvider = profileData?.authProvider ?? session?.authProvider ?? 'email';
  const isGoogle = authProvider === 'google';
  const avatarSrc = getCustomerAvatarUrl(
    profileData
      ? {
          ...(session ?? {
            id: '',
            email: displayEmail,
            name: displayName,
            phone: null,
            avatarUrl: null,
            role: 'CUSTOMER' as const,
            token: '',
            loginAt: '',
          }),
          avatarUrl: profileData.avatarUrl ?? session?.avatarUrl ?? null,
          authProvider: profileData.authProvider,
        }
      : session,
  );

  // Segarkan data profil dari server bila backend tersedia; bila gagal
  // (mis. backend mati), data sesi lokal tetap dipakai.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    fetchCustomerProfile()
      .then((profile) => {
        if (cancelled) return;
        setProfileData(profile);
        setFullName(profile.name);
        setPhoneNumber(profile.phone ?? '');
        // Sinkronkan avatar sesi lokal dengan server (mis. foto Google hasil login).
        if (session && profile.avatarUrl && profile.avatarUrl !== session.avatarUrl) {
          saveCustomerSession({ ...session, avatarUrl: profile.avatarUrl });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    clearCustomerSession();
    navigate('/masuk', { replace: true });
  }

  // Ganti foto profil: signed upload langsung ke Cloudinary, URL disimpan ke profil.
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSuccess, setAvatarSuccess] = useState(false);

  async function handleAvatarFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploadingAvatar) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarError('Foto harus gambar JPG, PNG, atau WebP.');
      setAvatarSuccess(false);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Ukuran foto maksimal 5 MB.');
      setAvatarSuccess(false);
      return;
    }

    setAvatarError(null);
    setAvatarSuccess(false);
    setUploadingAvatar(true);
    try {
      const sign = await signCustomerAvatarUpload();
      const secureUrl = await uploadAvatarToCloudinary(file, sign);
      const updated = await updateCustomerAvatar(secureUrl);
      setProfileData(updated);
      setAvatarSuccess(true);
    } catch (error) {
      setAvatarError(
        error instanceof Error ? error.message : 'Gagal mengunggah foto profil. Coba lagi.',
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  // ------------------------------------------------------------------
  // Tab Pengaturan: informasi pribadi (PRD P11)
  // ------------------------------------------------------------------
  const [fullName, setFullName] = useState(session?.name ?? '');
  const [phoneNumber, setPhoneNumber] = useState(session?.phone ?? '');
  const [profileErrors, setProfileErrors] = useState<{ name?: string; phone?: string }>({});
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  async function handleUpdateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;

    const nextErrors: { name?: string; phone?: string } = {};
    if (fullName.trim().length < 2) nextErrors.name = 'Nama lengkap minimal 2 karakter.';
    else if (fullName.trim().length > 100) nextErrors.name = 'Nama maksimal 100 karakter.';
    if (!isGoogle) {
      const digits = phoneNumber.replace(/\D/g, '');
      if (!phoneNumber.trim()) nextErrors.phone = 'Nomor HP wajib diisi.';
      else if (digits.length < 9 || digits.length > 15)
        nextErrors.phone = 'Nomor HP belum benar.';
    }
    setProfileErrors(nextErrors);
    setProfileError(null);
    setProfileSuccess(false);
    if (Object.keys(nextErrors).length > 0) return;

    setSavingProfile(true);
    try {
      const updated = await updateCustomerProfile({
        name: fullName,
        phone: isGoogle ? undefined : phoneNumber,
      });
      setProfileData(updated);
      setFullName(updated.name);
      setProfileSuccess(true);
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'Gagal memperbarui profil. Coba lagi.',
      );
    } finally {
      setSavingProfile(false);
    }
  }

  // ------------------------------------------------------------------
  // Tab Pengaturan: ganti kata sandi (PRD P12)
  // ------------------------------------------------------------------
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const passwordRequirements = [
    { label: 'Minimal 8 karakter', met: newPassword.length >= 8 },
    { label: 'Huruf kecil', met: /[a-z]/.test(newPassword) },
    { label: 'Huruf besar', met: /[A-Z]/.test(newPassword) },
    { label: 'Angka', met: /\d/.test(newPassword) },
  ];

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword) return;

    const nextErrors: { current?: string; next?: string; confirm?: string } = {};
    if (!currentPassword) nextErrors.current = 'Kata sandi saat ini wajib diisi.';
    if (!newPassword) nextErrors.next = 'Kata sandi baru wajib diisi.';
    else if (newPassword.length < 8) nextErrors.next = 'Kata sandi baru minimal 8 karakter.';
    else if (newPassword.length > 72) nextErrors.next = 'Kata sandi baru maksimal 72 karakter.';
    else if (!passwordRequirements.every((requirement) => requirement.met))
      nextErrors.next = 'Kata sandi belum memenuhi syarat di bawah.';
    else if (newPassword === currentPassword)
      nextErrors.next = 'Kata sandi baru harus berbeda dari kata sandi saat ini.';
    if (!confirmPassword) nextErrors.confirm = 'Konfirmasi kata sandi wajib diisi.';
    else if (confirmPassword !== newPassword)
      nextErrors.confirm = 'Konfirmasi kata sandi tidak cocok.';
    setPasswordErrors(nextErrors);
    setPasswordError(null);
    setPasswordSuccess(false);
    if (Object.keys(nextErrors).length > 0) return;

    setSavingPassword(true);
    try {
      await changeCustomerPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(true);
    } catch (error) {
      setPasswordError(
        error instanceof Error ? error.message : 'Gagal mengganti kata sandi. Coba lagi.',
      );
    } finally {
      setSavingPassword(false);
    }
  }

  // ------------------------------------------------------------------
  // Tab Alamat Pengiriman (PRD P13) — dipindah dari tampilan utama profil
  // ------------------------------------------------------------------
  const [addresses, setAddresses] = useState<SavedAddress[]>(() => readAddresses());
  const [addressQuery, setAddressQuery] = useState('');
  const [addAddressOpen, setAddAddressOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);

  function persistAddresses(next: SavedAddress[]) {
    saveAddresses(next);
    setAddresses(next);
  }

  // Alamat tersimpan dimuat dari server (P13) supaya menempel ke akun dan
  // sinkron antar perangkat; cache localStorage diperbarui oleh sinkronisasi.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    syncAddressesFromServer()
      .then((synced) => {
        if (!cancelled) setAddresses(synced);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSetDefaultAddress(id: string) {
    try {
      await setDefaultAddressOnServer(id);
    } catch {
      /* fallback lokal di bawah tetap jalan bila server menolak/gagal */
    }
    persistAddresses(addresses.map((address) => ({ ...address, isDefault: address.id === id })));
  }

  async function handleDeleteAddress(id: string) {
    try {
      await deleteAddressOnServer(id);
    } catch {
      /* alamat lokal lama mungkin belum ada di server; hapus lokal tetap jalan */
    }
    const remaining = addresses.filter((address) => address.id !== id);
    const next = remaining.map((address, index) => ({
      ...address,
      isDefault: remaining.some((candidate) => candidate.isDefault)
        ? address.isDefault
        : index === 0,
    }));
    persistAddresses(next);
  }


  const filteredAddresses = addresses.filter((address) => {
    const query = addressQuery.trim().toLowerCase();
    if (!query) return true;
    return [
      address.label,
      address.recipientName,
      address.phone,
      address.detail,
      address.kelurahan,
      address.kecamatan,
      address.city,
      address.postalCode,
    ].some((value) => value?.toLowerCase().includes(query));
  });

  // ------------------------------------------------------------------
  // Gaya bersama
  // ------------------------------------------------------------------
  const pillInputClass = (invalid?: string) =>
    `h-12 w-full rounded-full border bg-white pr-12 pl-5 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:outline-none focus:ring-2 ${
      invalid
        ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
        : 'border-[#E3DCCB] focus:border-[#0F766E] focus:ring-[#0F766E]/25'
    }`;
  const pillLabelClass = 'mb-1.5 block text-[13px] font-bold text-[#17231F]';
  const fieldErrorClass = 'mt-1.5 text-[13px] font-medium text-red-600';


  const tabs: { id: ProfileTab; icon: typeof Settings; badge?: number }[] = [
    { id: 'pengaturan', icon: Settings },
    { id: 'pesanan', icon: Package, badge: orders.length || undefined },
    { id: 'alamat', icon: MapPin, badge: addresses.length || undefined },
  ];

  const sidebarItems: {
    tab?: ProfileTab;
    label: string;
    icon: typeof UserRound;
    href?: string;
  }[] = [
    { tab: 'pengaturan', label: 'Profil Saya', icon: UserRound },
    { tab: 'pesanan', label: 'Pesanan Saya', icon: Package },
    { tab: 'alamat', label: 'Alamat Pengiriman', icon: MapPin },
    { href: '/keranjang', label: 'Keranjang', icon: ShoppingBag },
    { href: '/', label: 'Beranda', icon: Home },
  ];

  const passwordField = (
    id: string,
    labelText: string,
    value: string,
    onChange: (value: string) => void,
    show: boolean,
    onToggleShow: () => void,
    error?: string,
    autoComplete?: string,
  ) => (
    <div>
      <label htmlFor={id} className={pillLabelClass}>
        {labelText}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          className={pillInputClass(error ? 'invalid' : undefined)}
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? `Sembunyikan ${labelText.toLowerCase()}` : `Tampilkan ${labelText.toLowerCase()}`}
          className="absolute top-1/2 right-3 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#68766E] transition hover:bg-[#F1E8D8] hover:text-[#17231F]"
        >
          {show ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      {error ? <p className={fieldErrorClass}>{error}</p> : null}
    </div>
  );

  return (
    <CustomerShell>
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-10">
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Sidebar profil (mengikuti referensi, isi disesuaikan Lapaku) */}
          <aside
            aria-label="Ringkasan akun"
            className="rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] lg:sticky lg:top-28"
          >
            <div className="flex items-center gap-3">
              {session ? (
                <img
                  src={avatarSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (img.src !== CUSTOMER_MANUAL_AVATAR_URL) img.src = CUSTOMER_MANUAL_AVATAR_URL;
                  }}
                  className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-[#E6DCCB]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F1E8D8] text-[#68766E]"
                >
                  <UserRound size={22} />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#17231F]">{displayName}</p>
                <p className="truncate text-[13px] text-[#68766E]">
                  {displayEmail || 'Belum masuk'}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 divide-x divide-[#E6DCCB] rounded-xl bg-[#F5F0E4] py-3 text-center">
              <button
                type="button"
                onClick={() => setActiveTab('pesanan')}
                aria-label={`Lihat ${orders.length} pesanan saya`}
                className="transition hover:opacity-70"
              >
                <span className="block text-base leading-tight font-extrabold text-[#17231F]">
                  {orders.length}
                </span>
                <span className="block text-xs text-[#68766E]">Pesanan</span>
              </button>
              <Link
                to="/keranjang"
                aria-label={`Lihat keranjang, ${cartCount} item`}
                className="transition hover:opacity-70"
              >
                <span className="block text-base leading-tight font-extrabold text-[#17231F]">
                  {cartCount}
                </span>
                <span className="block text-xs text-[#68766E]">Keranjang</span>
              </Link>
            </div>

            <nav aria-label="Menu profil" className="mt-4 border-t border-[#F3EFE6] pt-3">
              <ul className="space-y-1">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  const isActiveTab = item.tab !== undefined && item.tab === activeTab;
                  const className = `flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition ${
                    isActiveTab
                      ? 'bg-emerald-50 font-bold text-[#0F766E]'
                      : 'font-semibold text-[#44554D] hover:bg-[#F5F0E4] hover:text-[#0B3B34]'
                  }`;
                  const content = (
                    <>
                      <Icon size={17} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                      {item.tab === 'pesanan' && orders.length > 0 ? (
                        <span className="ml-auto rounded-full bg-[#0F766E] px-2 py-0.5 text-[11px] font-bold text-white">
                          {orders.length}
                        </span>
                      ) : null}
                      {item.tab === 'alamat' && addresses.length > 0 ? (
                        <span className="ml-auto rounded-full bg-[#F1E8D8] px-2 py-0.5 text-[11px] font-bold text-[#0B3B34]">
                          {addresses.length}
                        </span>
                      ) : null}
                    </>
                  );
                  return (
                    <li key={item.label}>
                      {item.href ? (
                        <Link to={item.href} className={className}>
                          {content}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => item.tab && setActiveTab(item.tab)}
                          aria-current={isActiveTab ? 'page' : undefined}
                          className={className}
                        >
                          {content}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>

            {session ? (
              <div className="mt-3 border-t border-[#F3EFE6] pt-3">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#44554D] transition hover:bg-red-50 hover:text-red-600"
                >
                  <LogOut size={17} className="shrink-0" aria-hidden="true" />
                  Keluar
                </button>
              </div>
            ) : null}
          </aside>

          {/* Konten utama */}
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-semibold text-[#17231F] md:text-4xl">
              Profil Saya
            </h1>
            <p className="mt-1 text-sm text-[#68766E]">
              Kelola data akun, pesanan, dan alamat pengirimanmu di satu tempat.
            </p>

            <div
              role="tablist"
              aria-label="Bagian profil"
              className="mt-5 flex gap-6 overflow-x-auto border-b border-[#E6DCCB]"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 text-sm whitespace-nowrap transition ${
                      selected
                        ? 'border-[#0F766E] font-bold text-[#17231F]'
                        : 'border-transparent font-semibold text-[#68766E] hover:text-[#17231F]'
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {TAB_LABELS[tab.id]}
                    {tab.badge !== undefined ? (
                      <span className="rounded-full bg-[#F1E8D8] px-1.5 py-0.5 text-[11px] font-bold text-[#0B3B34]">
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Panel: Pengaturan */}
            {activeTab === 'pengaturan' ? (
              <section
                role="tabpanel"
                id="panel-pengaturan"
                aria-labelledby="tab-pengaturan"
                className="pt-6"
              >
                {!session ? (
                  <div className="rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-[#E6DCCB]">
                    <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F1E8D8] text-[#68766E]">
                      <UserRound size={26} aria-hidden="true" />
                    </span>
                    <h2 className="mt-4 text-lg font-bold text-[#17231F]">
                      Masuk untuk mengelola profilmu
                    </h2>
                    <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
                      Ubah nama, nomor HP, dan kata sandi akunmu setelah masuk. Alamat pengiriman
                      tetap bisa diatur dari tab Alamat Pengiriman.
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                      <Link
                        to="/masuk?next=%2Fprofil"
                        className="inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
                      >
                        Masuk
                      </Link>
                      <Link
                        to="/daftar"
                        className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-[#0B3B34] ring-1 ring-[#0B3B34]/25 transition hover:bg-[#F1E8D8]"
                      >
                        Daftar Akun Pelanggan
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="text-lg font-bold text-[#17231F]">Ubah Informasi Pribadi</h2>

                    <div className="mt-5 flex items-center gap-4">
                      <div className="relative shrink-0">
                        <img
                          src={avatarSrc}
                          alt={`Foto profil ${displayName}`}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          onError={(event) => {
                            const img = event.currentTarget;
                            if (img.src !== CUSTOMER_MANUAL_AVATAR_URL)
                              img.src = CUSTOMER_MANUAL_AVATAR_URL;
                          }}
                          className="h-20 w-20 rounded-full object-cover ring-1 ring-[#E6DCCB]"
                        />
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          disabled={uploadingAvatar}
                          aria-label="Ganti foto profil"
                          title="Ganti foto profil"
                          className="absolute right-0 bottom-0 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#C05621] text-white shadow-sm ring-[2.5px] ring-white transition hover:bg-[#9C4218] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {uploadingAvatar ? (
                            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                          ) : (
                            <Plus size={15} strokeWidth={3} aria-hidden="true" />
                          )}
                        </button>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          aria-label="Pilih foto profil baru (JPG, PNG, atau WebP, maksimal 5 MB)"
                          className="hidden"
                          onChange={handleAvatarFileSelected}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#17231F]">{displayName}</p>
                        <p className="truncate text-sm text-[#68766E]">{displayEmail}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {profileData?.createdAt ? (
                            <span className="inline-flex items-center gap-1 text-xs text-[#68766E]">
                              <CalendarDays size={13} aria-hidden="true" /> Bergabung sejak{' '}
                              {formatMemberDate(profileData.createdAt)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {avatarError ? (
                      <p role="alert" className="mt-3 max-w-xl text-[13px] font-semibold text-red-600">
                        {avatarError}
                      </p>
                    ) : null}
                    {avatarSuccess ? (
                      <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                        <CheckCircle2 size={16} aria-hidden="true" /> Foto profil berhasil
                        diperbarui.
                      </p>
                    ) : null}

                    <form onSubmit={handleUpdateProfile} noValidate className="mt-6 max-w-xl">
                      <div>
                        <label htmlFor="profile-fullname" className={pillLabelClass}>
                          Nama Lengkap
                        </label>
                        <div className="relative">
                          <input
                            id="profile-fullname"
                            type="text"
                            autoComplete="name"
                            value={fullName}
                            onChange={(event) => {
                              setFullName(event.target.value);
                              setProfileErrors((prev) => ({ ...prev, name: undefined }));
                              setProfileSuccess(false);
                            }}
                            placeholder="Nama lengkapmu"
                            aria-invalid={Boolean(profileErrors.name)}
                            className={pillInputClass(profileErrors.name ? 'invalid' : undefined)}
                          />
                          <Pencil
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[#9AA79D]"
                          />
                        </div>
                        {profileErrors.name ? (
                          <p className={fieldErrorClass}>{profileErrors.name}</p>
                        ) : null}
                      </div>

                      <div className="mt-4">
                        <label htmlFor="profile-account-phone" className={pillLabelClass}>
                          Nomor HP
                        </label>
                        <div className="relative">
                          <input
                            id="profile-account-phone"
                            type="tel"
                            autoComplete="tel"
                            value={phoneNumber}
                            disabled={isGoogle}
                            onChange={(event) => {
                              setPhoneNumber(event.target.value);
                              setProfileErrors((prev) => ({ ...prev, phone: undefined }));
                              setProfileSuccess(false);
                            }}
                            placeholder="08xxxxxxxxxx"
                            aria-invalid={Boolean(profileErrors.phone)}
                            className={`${pillInputClass(profileErrors.phone ? 'invalid' : undefined)} disabled:bg-[#F5F0E4] disabled:text-[#68766E]`}
                          />
                          <Phone
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[#9AA79D]"
                          />
                        </div>
                        {profileErrors.phone ? (
                          <p className={fieldErrorClass}>{profileErrors.phone}</p>
                        ) : isGoogle ? (
                          profileData?.phoneVerifiedAt ? (
                            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700">
                              <CheckCircle2 size={15} aria-hidden="true" />
                              Nomor HP terverifikasi. Ganti nomor lewat verifikasi OTP.
                            </p>
                          ) : (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 ring-1 ring-amber-200">
                              <p className="text-[13px] leading-relaxed text-amber-900">
                                Akun Google: lengkapi verifikasi nomor HP (OTP) sebelum
                                checkout, chat, dan menulis ulasan.
                              </p>
                              <Link
                                to={`/pelanggan/profil/no-hp?next=${encodeURIComponent('/profil')}`}
                                className="text-[13px] font-bold whitespace-nowrap text-[#0F766E] hover:underline"
                              >
                                Lengkapi nomor HP →
                              </Link>
                            </div>
                          )
                        ) : null}
                      </div>

                      <div className="mt-4">
                        <label htmlFor="profile-email" className={pillLabelClass}>
                          Email
                        </label>
                        <div className="relative">
                          <input
                            id="profile-email"
                            type="email"
                            value={displayEmail}
                            disabled
                            readOnly
                            aria-describedby="profile-email-note"
                            className="h-12 w-full cursor-not-allowed rounded-full border border-[#E3DCCB] bg-[#F5F0E4] pr-12 pl-5 text-sm text-[#68766E]"
                          />
                          <Lock
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[#9AA79D]"
                          />
                        </div>
                        <p id="profile-email-note" className="mt-1.5 text-[13px] text-[#68766E]">
                          Email tidak dapat diubah.
                        </p>
                      </div>

                      {profileError ? (
                        <p
                          role="alert"
                          className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200"
                        >
                          {profileError}
                        </p>
                      ) : null}

                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
                        >
                          {savingProfile ? (
                            <>
                              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                              Menyimpan...
                            </>
                          ) : (
                            'Perbarui Profil'
                          )}
                        </button>
                        {profileSuccess ? (
                          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                            <CheckCircle2 size={16} aria-hidden="true" /> Profil berhasil
                            diperbarui.
                          </p>
                        ) : null}
                      </div>
                    </form>

                    <h2 className="mt-12 text-lg font-bold text-[#17231F]">Ganti Kata Sandi</h2>

                    {isGoogle ? (
                      <p className="mt-4 flex max-w-xl items-start gap-2.5 rounded-xl bg-[#FFFBEB] px-4 py-3.5 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
                        <KeyRound size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                        Akun ini masuk via Google dan tidak memiliki password lokal, jadi kata
                        sandi tidak perlu diganti.
                      </p>
                    ) : (
                      <form
                        onSubmit={handleChangePassword}
                        noValidate
                        className="mt-5 max-w-xl space-y-4"
                      >
                        {passwordField(
                          'profile-current-password',
                          'Kata Sandi Saat Ini',
                          currentPassword,
                          (value) => {
                            setCurrentPassword(value);
                            setPasswordErrors((prev) => ({ ...prev, current: undefined }));
                            setPasswordError(null);
                            setPasswordSuccess(false);
                          },
                          showCurrentPassword,
                          () => setShowCurrentPassword((current) => !current),
                          passwordErrors.current ?? passwordError ?? undefined,
                          'current-password',
                        )}

                        {passwordField(
                          'profile-new-password',
                          'Kata Sandi Baru',
                          newPassword,
                          (value) => {
                            setNewPassword(value);
                            setPasswordErrors((prev) => ({ ...prev, next: undefined }));
                            setPasswordSuccess(false);
                          },
                          showNewPassword,
                          () => setShowNewPassword((current) => !current),
                          passwordErrors.next,
                          'new-password',
                        )}

                        <div className="-mt-2">
                          <p className="text-xs font-semibold text-[#68766E]">
                            * Syarat kata sandi:
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {passwordRequirements.map((requirement) => (
                              <li
                                key={requirement.label}
                                className={`flex items-center gap-1.5 text-[13px] ${
                                  requirement.met
                                    ? 'font-semibold text-emerald-700'
                                    : 'text-[#68766E]'
                                }`}
                              >
                                {requirement.met ? (
                                  <Check size={14} aria-hidden="true" />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="inline-block h-1.5 w-1.5 rounded-full bg-current"
                                  />
                                )}
                                {requirement.label}
                              </li>
                            ))}
                          </ul>
                        </div>

                        {passwordField(
                          'profile-confirm-password',
                          'Konfirmasi Kata Sandi Baru',
                          confirmPassword,
                          (value) => {
                            setConfirmPassword(value);
                            setPasswordErrors((prev) => ({ ...prev, confirm: undefined }));
                            setPasswordSuccess(false);
                          },
                          showConfirmPassword,
                          () => setShowConfirmPassword((current) => !current),
                          passwordErrors.confirm,
                          'new-password',
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="submit"
                            disabled={savingPassword}
                            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {savingPassword ? (
                              <>
                                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                                Menyimpan...
                              </>
                            ) : (
                              'Ganti Kata Sandi'
                            )}
                          </button>
                          {passwordSuccess ? (
                            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                              <CheckCircle2 size={16} aria-hidden="true" /> Kata sandi berhasil
                              diubah.
                            </p>
                          ) : null}
                        </div>
                      </form>
                    )}
                  </>
                )}
              </section>
            ) : null}

            {/* Panel: Pesanan Saya */}
            {activeTab === 'pesanan' ? (
              <section
                role="tabpanel"
                id="panel-pesanan"
                aria-labelledby="tab-pesanan"
                className="pt-6"
              >
                <h2 className="text-lg font-bold text-[#17231F]">Pesanan Saya</h2>
                <p className="mt-1 text-sm text-[#68766E]">
                  Pesanan yang dibuat dari akunmu, termasuk status terbarunya dari toko. Klik
                  kartu pesanan untuk melihat detailnya.
                </p>

                {ordersQuery.isLoading ? (
                  <p className="mt-6 text-sm text-[#68766E]" role="status">
                    Memuat pesanan…
                  </p>
                ) : ordersQuery.isError ? (
                  <p className="mt-6 text-sm text-[#68766E]">
                    Pesanan gagal dimuat. Pastikan backend berjalan, lalu{' '}
                    <button
                      type="button"
                      onClick={() => void ordersQuery.refetch()}
                      className="font-bold text-[#0F766E] hover:underline"
                    >
                      coba lagi
                    </button>
                  </p>
                ) : orders.length === 0 ? (
                  <div className="mt-5 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
                    <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F1E8D8] text-[#68766E]">
                      <Package size={26} aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-lg font-bold text-[#17231F]">Belum ada pesanan</h3>
                    <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
                      Jelajahi toko UMKM dan pesan produk favoritmu — pesananmu akan muncul di
                      sini.
                    </p>
                    <Link
                      to="/"
                      className="mt-6 inline-flex h-11 items-center rounded-full bg-[#0B3B34] px-6 text-sm font-bold text-white transition hover:bg-[#115E59]"
                    >
                      Mulai Belanja
                    </Link>
                  </div>
                ) : (
                  <div className="mt-5 space-y-3">
                    {orders.map((order) => (
                      <Link
                        key={order.id}
                        to={`/pelanggan/pesanan/${order.id}`}
                        aria-label={`Lihat detail pesanan ${order.code}`}
                        className="block rounded-2xl bg-white p-5 ring-1 ring-[#E6DCCB] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(60,45,20,0.12)]"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono text-sm font-bold text-[#0B3B34]">{order.code}</p>
                          <p className="text-xs text-[#68766E]">{formatOrderDate(order.createdAt)}</p>
                          <span className="ml-auto rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                            {ORDER_STATUS_LABELS[order.status] ?? order.status}
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                            {ORDER_FULFILLMENT_LABELS[order.fulfillment] ?? order.fulfillment}
                          </span>
                        </div>
                        <ul className="mt-3 divide-y divide-[#F3EFE6]">
                          {order.items.map((item, index) => (
                            <li
                              key={`${item.id}-${index}`}
                              className="flex items-baseline justify-between gap-3 py-2 text-sm"
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-semibold text-[#17231F]">
                                  {item.name}
                                </span>
                                <span className="block text-xs text-[#68766E]">
                                  {order.shop?.name ?? ''} • {item.quantity} ×{' '}
                                  {formatRupiah(item.unitPrice)}
                                </span>
                              </span>
                              <span className="shrink-0 font-bold text-[#17231F]">
                                {formatRupiah(item.subtotal)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {order.note ? (
                          <p className="mt-2 text-[13px] text-[#68766E]">
                            Catatan: <span className="font-medium text-[#44554D]">{order.note}</span>
                          </p>
                        ) : null}
                        <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-dashed border-[#E6DCCB] pt-3">
                          <span className="text-[13px] text-[#68766E]">{order.paymentMethod}</span>
                          <span className="text-sm font-extrabold text-[#17231F]">
                            Total {formatRupiah(order.total)}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {/* Panel: Alamat Pengiriman */}
            {activeTab === 'alamat' ? (
              <section
                role="tabpanel"
                id="panel-alamat"
                aria-labelledby="tab-alamat"
                className="pt-6"
              >
                {nextPath === '/checkout' ? (
                  <p className="mt-4 rounded-xl bg-[#FFFBEB] px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
                    Lengkapi alamat pengiriman untuk melanjutkan ke checkout.
                  </p>
                ) : null}


                <div className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-[#E6DCCB] sm:p-5">
                  <h2 className="text-lg font-bold text-[#17231F]">Alamat Pengiriman</h2>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <label className="relative block sm:max-w-[520px] sm:flex-1">
                    <span className="sr-only">Cari alamat pengiriman</span>
                    <Search
                      size={18}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#68766E]"
                    />
                    <input
                      type="search"
                      value={addressQuery}
                      onChange={(event) => setAddressQuery(event.target.value)}
                      placeholder="Tulis Nama Alamat / Kota / Kecamatan tujuan pengiriman"
                      className="h-11 w-full rounded-[10px] border border-[#D8D2C2] bg-white pr-4 pl-11 text-sm text-[#17231F] placeholder:text-[#9AA79D] focus:border-[#C05621] focus:ring-2 focus:ring-[#C05621]/25 focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setAddAddressOpen(true)}
                    aria-haspopup="dialog"
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] bg-[#C05621] px-5 text-sm font-bold whitespace-nowrap text-white transition hover:bg-[#9C4218] sm:ml-auto"
                  >
                    <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
                    Tambah Alamat Baru
                  </button>
                </div>

                {filteredAddresses.length > 0 ? (
                  <div className="mt-4 space-y-3">
                    {filteredAddresses.map((address) => {
                      const region = [address.kelurahan, address.kecamatan, address.city]
                        .map((part) => (part ?? '').trim())
                        .filter(Boolean)
                        .join(', ');
                      const detailLine =
                        [address.detail?.trim(), address.postalCode?.trim()]
                          .filter(Boolean)
                          .join(', ') || formatSavedAddress(address);
                      return (
                        <section
                          key={address.id}
                          aria-label={`Alamat ${address.label}`}
                          className="relative overflow-hidden rounded-xl bg-[#FFF4E8] p-5 pl-6 ring-1 ring-[#C05621]/70"
                        >
                          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-[#C05621]" />
                          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#17231F]">
                            {address.label?.trim() || 'Rumah'}
                            {address.isDefault ? (
                              <span className="rounded bg-white/80 px-1.5 py-0.5 text-[11px] font-semibold text-[#68766E] ring-1 ring-[#E6DCCB]">
                                Utama
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-1.5 text-base font-bold text-[#17231F]">
                            {address.recipientName?.trim() || displayName || 'Penerima'}
                          </p>
                          {address.phone?.trim() ? (
                            <p className="mt-0.5 text-sm text-[#44554D]">{address.phone.trim()}</p>
                          ) : null}
                          <p className="mt-0.5 text-sm text-[#44554D]">{detailLine}</p>
                          {region ? (
                            <p className="mt-3 flex items-center gap-1.5 text-sm font-bold text-[#C05621]">
                              <MapPin size={16} className="shrink-0" aria-hidden="true" />
                              {region}
                            </p>
                          ) : null}
                          {address.isDefault ? (
                            <>
                              <Check
                                size={22}
                                strokeWidth={2.5}
                                aria-hidden="true"
                                className="absolute top-1/2 right-5 -translate-y-1/2 text-[#C05621]"
                              />
                              <span className="sr-only">(alamat utama)</span>
                            </>
                          ) : null}
                          <div className="mt-4 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setEditingAddress(address)}
                              aria-label={`Ubah alamat ${address.label}`}
                              className="text-sm font-bold text-[#C05621] transition hover:underline"
                            >
                              Ubah Alamat
                            </button>
                            {!address.isDefault ? (
                              <button
                                type="button"
                                onClick={() => handleSetDefaultAddress(address.id)}
                                className="text-[13px] font-bold text-[#9C4218] transition hover:underline"
                              >
                                Jadikan Utama
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleDeleteAddress(address.id)}
                              aria-label={`Hapus alamat ${address.label}`}
                              className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full text-[#9C4218]/70 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                ) : null}
                </div>

              </section>
            ) : null}
          </div>
        </div>
      </div>
      {addAddressOpen || editingAddress ? (
        <AddAddressModal
          editingAddress={editingAddress}
          onClose={() => {
            setAddAddressOpen(false);
            setEditingAddress(null);
          }}
          onSaved={() => {
            void syncAddressesFromServer().then((synced) => setAddresses(synced));
            if (nextPath === '/checkout') navigate('/checkout');
          }}
        />
      ) : null}
    </CustomerShell>
  );
}
