import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  CircleMinus,
  CirclePlus,
  Info,
  Minus,
  Package,
  PackageX,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import { staffApi } from '../../lib/api/services'
import type { StaffProduct } from '../../lib/api/types'
import { getStaffCode, getStaffSession } from '../../lib/staff-auth'

type Direction = 'tambah' | 'kurangi'

const reasonCategories: Record<Direction, string[]> = {
  tambah: [
    'Restock Masuk dari Dapur / Kitchen',
    'Koreksi Hitung Fisik (Stock Opname)',
    'Retur / Pembatalan Pesanan',
    'Sampel & Display Tester',
  ],
  kurangi: [
    'Produk Rusak / Botol Pecah',
    'Kedaluwarsa / Basi',
    'Sampel / Tester Pelanggan',
    'Koreksi Hitung Fisik (Stock Opname)',
  ],
}

const minReasonLength = 5
const maxReasonLength = 200

function Stepper({
  value,
  unit,
  onChange,
  disabled,
}: {
  value: string
  unit: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  const numeric = Math.max(0, Math.trunc(Number(value) || 0))

  return (
    <div className="mt-1.5 flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-1">
      <button
        type="button"
        disabled={disabled || numeric <= 1}
        onClick={() => onChange(String(Math.max(1, numeric - 1)))}
        aria-label="Kurangi jumlah unit"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F0E4] text-slate-600 transition hover:bg-[#e2e8f0] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="size-3.5" />
      </button>
      <input
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`Jumlah unit (${unit})`}
        className="min-w-0 flex-1 border-0 bg-transparent text-center text-[13px] font-extrabold text-ink outline-none focus:ring-0 disabled:opacity-60"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(String(numeric + 1))}
        aria-label="Tambah jumlah unit"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#0B3B34] text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  )
}

export default function StaffStockAdjustModal({
  product,
  readOnly = false,
  onClose,
  onSaved,
}: {
  product: StaffProduct
  readOnly?: boolean
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const session = getStaffSession()
  const staffCode = session ? getStaffCode(session) : '-'
  const actorName = session?.name ?? 'Staf Operasional'
  const actorRole = session?.staffRole ?? 'Kasir'

  const [direction, setDirection] = useState<Direction>('tambah')
  const [quantity, setQuantity] = useState('1')
  const [category, setCategory] = useState(reasonCategories.tambah[0])
  const [reasonDetail, setReasonDetail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [saving, onClose])

  const quantityValue = Math.max(0, Math.trunc(Number(quantity) || 0))
  const delta = (direction === 'tambah' ? 1 : -1) * quantityValue
  const nextStock = product.stock + delta
  const isDecrementLocked = product.stock <= 0
  const restoringFromEmpty = product.isOutOfStock && direction === 'tambah' && nextStock > 0

  const detailMaxLength = Math.max(
    0,
    maxReasonLength - category.length - ' - '.length,
  )
  const detailTrimmed = reasonDetail.trim()
  const reasonFull = detailTrimmed ? `${category} - ${detailTrimmed}` : ''
  const reasonLength = reasonFull.length
  const reasonValid =
    detailTrimmed.length >= minReasonLength && reasonLength <= maxReasonLength
  const valid =
    quantityValue > 0 && nextStock >= 0 && reasonValid && !saving && !readOnly

  function changeDirection(next: Direction) {
    if (next === 'kurangi' && isDecrementLocked) return
    setDirection(next)
    setCategory(reasonCategories[next][0])
  }

  async function handleSubmit() {
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      const result: any = await staffApi.adjustStock(product.id, {
        quantityDelta: delta,
        reason: reasonFull,
      })
      const updated: StaffProduct = result?.data?.product ?? result?.product
      onSaved(
        `Stok ${product.name} diperbarui menjadi ${updated?.stock ?? nextStock} ${product.stockUnit}.`,
      )
    } catch (err: any) {
      setError(
        err?.userMessage ||
          err?.response?.data?.message ||
          'Gagal menyesuaikan stok. Coba lagi.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
        onClick={() => (saving ? undefined : onClose())}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="staff-stock-adjust-title"
        className="relative max-h-[calc(100vh-2rem)] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-line bg-white shadow-[0_24px_64px_rgba(15,23,42,0.24)]"
      >
        <div className="flex items-start gap-3 p-5 pb-4">
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
              product.isOutOfStock
                ? 'bg-[#fee2e2] text-[#b91c1c]'
                : 'bg-[#e6f4f1] text-primary'
            }`}
          >
            {product.isOutOfStock ? (
              <PackageX className="size-5" />
            ) : (
              <Package className="size-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="staff-stock-adjust-title"
                className="text-[15px] font-extrabold leading-snug tracking-tight text-ink"
              >
                Sesuaikan Stok Fisik
              </h2>
              {product.isOutOfStock && (
                <span className="rounded-md bg-[#fee2e2] px-2 py-0.5 text-[8.5px] font-extrabold uppercase tracking-[0.08em] text-[#b91c1c]">
                  Stok Habis
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
              {product.isOutOfStock
                ? 'Catat penerimaan restock atau konfirmasi stok fisik 0 unit di etalase kasir.'
                : 'Catat mutasi inventaris kasir sesuai penghitungan riil.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup form penyesuaian stok"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 pb-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#F5F0E4] p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-primary shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
              <Package className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-extrabold text-ink">{product.name}</p>
              <p className="mt-0.5 truncate text-[9.5px] text-slate-500">
                SKU: {product.sku}{' '}
                <span className="text-slate-300">•</span> Ambang Min: {product.minStock}{' '}
                {product.stockUnit}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[8px] font-bold uppercase tracking-[0.06em] text-slate-400">
                Stok Sekarang
              </p>
              <span
                className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                  product.isOutOfStock
                    ? 'bg-[#fee2e2] text-[#b91c1c]'
                    : 'bg-[#fef3c7] text-[#b45309]'
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${
                    product.isOutOfStock ? 'bg-[#dc2626]' : 'bg-[#f59e0b]'
                  }`}
                />
                {product.stock} {product.stockUnit}
                {product.isOutOfStock ? ' (Kosong)' : ''}
              </span>
            </div>
          </div>

          {product.isOutOfStock && (
            <div className="flex items-start gap-2 rounded-xl border border-[#fde8c0] bg-[#fffbeb] px-3 py-2.5">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[#d97706]" />
              <p className="text-[9.5px] leading-relaxed text-[#92400e]">
                <span className="font-bold">Perhatian Kasir:</span> Produk saat ini 0 unit dan
                otomatis disembunyikan dari menu POS pelanggan untuk mencegah pesanan tertolak.
                Lakukan Tambah Stok (+) saat pasokan dari kitchen tiba.
              </p>
            </div>
          )}

          <div>
            <p className="text-[10.5px] font-bold text-slate-700">
              {product.isOutOfStock ? 'Tipe Penyesuaian Operasional' : 'Tipe Penyesuaian Inventaris'}{' '}
              <span className="text-[#dc2626]">*</span>
            </p>
            <div
              role="group"
              aria-label="Tipe penyesuaian inventaris"
              className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-[#F5F0E4] p-1"
            >
              <button
                type="button"
                onClick={() => changeDirection('tambah')}
                aria-pressed={direction === 'tambah'}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition ${
                  direction === 'tambah'
                    ? 'bg-white text-primary shadow-[0_1px_3px_rgba(15,23,42,0.12)]'
                    : 'text-slate-500 hover:text-ink'
                }`}
              >
                <CirclePlus className="size-3.5" />
                Tambah (+)
              </button>
              <button
                type="button"
                disabled={isDecrementLocked}
                onClick={() => changeDirection('kurangi')}
                aria-pressed={direction === 'kurangi'}
                title={isDecrementLocked ? 'Opsi kurangi stok terkunci saat saldo fisik 0 unit.' : undefined}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition ${
                  direction === 'kurangi'
                    ? 'bg-white text-[#dc2626] shadow-[0_1px_3px_rgba(15,23,42,0.12)]'
                    : 'text-slate-500 hover:text-ink'
                } disabled:cursor-not-allowed disabled:text-slate-400 disabled:opacity-60`}
              >
                <CircleMinus className="size-3.5" />
                Kurangi (−)
              </button>
            </div>
            <p
              className={`mt-1.5 text-[9px] leading-relaxed ${
                isDecrementLocked ? 'italic text-slate-400' : 'text-slate-500'
              }`}
            >
              {isDecrementLocked
                ? '* Opsi kurangi stok terkunci karena saldo fisik saat ini tidak dapat bernilai negatif.'
                : direction === 'tambah'
                  ? 'Dipilih: Penambahan stok dari restock dapur, retur pesanan, atau koreksi opname.'
                  : 'Dipilih: Pengurangan stok akibat kerusakan, kedaluwarsa, atau sampel.'}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold text-slate-700">
                {direction === 'tambah' ? 'Jumlah Unit Masuk (Restock / Koreksi)' : 'Jumlah Unit'}{' '}
                <span className="text-[#dc2626]">*</span>
              </p>
              <Stepper value={quantity} unit={product.stockUnit} onChange={setQuantity} disabled={saving} />
              <p className="mt-1 text-[9px] text-slate-400">Satuan: {product.stockUnit} (Pcs)</p>
              {nextStock < 0 && (
                <p className="mt-1 text-[9px] font-semibold leading-relaxed text-[#dc2626]">
                  Jumlah pengurangan melebihi stok fisik saat ini ({product.stock}{' '}
                  {product.stockUnit}).
                </p>
              )}
            </div>

            <div>
              <p className="text-[10px] font-bold text-slate-700">
                Kategori Alasan <span className="text-[#dc2626]">*</span>
              </p>
              <div className="relative mt-1.5">
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  disabled={saving}
                  aria-label="Kategori alasan penyesuaian"
                  className="h-10 w-full appearance-none rounded-xl border border-line bg-white pl-3 pr-8 text-[10.5px] font-semibold text-slate-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60"
                >
                  {reasonCategories[direction].map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              </div>
              <p className="mt-1 text-[9px] text-slate-400">Klasifikasi pencatatan audit</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold text-slate-700">
                Alasan &amp; Keterangan Rinci <span className="text-[#dc2626]">*</span>
              </p>
              <span className="text-[9px] text-slate-400">
                {reasonLength} / {maxReasonLength} karakter
              </span>
            </div>
            <textarea
              value={reasonDetail}
              onChange={(event) => setReasonDetail(event.target.value.slice(0, detailMaxLength))}
              rows={3}
              maxLength={detailMaxLength}
              disabled={saving}
              placeholder={
                direction === 'tambah'
                  ? 'Contoh: Batch baru 12 botol diterima dari kitchen pagi ini.'
                  : 'Contoh: Ditemukan 1 botol kemasan rusak di chiller display depan.'
              }
              aria-label="Alasan dan keterangan rinci"
              className="mt-1.5 w-full resize-none rounded-xl border border-line bg-[#f8fafc] p-3 text-[11.5px] leading-relaxed text-ink outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15 disabled:opacity-60"
            />
            <p className="mt-1 flex items-center gap-1.5 text-[9px] leading-relaxed text-slate-400">
              <Info className="size-3 shrink-0" />
              Wajib diisi min. {minReasonLength} karakter sesuai ketentuan SOP kasir &amp;
              operasional gerai.
            </p>
          </div>

          <div className="rounded-xl border border-line bg-[#f8fafc] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                <Calculator className="size-3" />
                {restoringFromEmpty ? 'Simulasi Stok Terkoreksi' : 'Pratinjau Dampak Stok Fisik'}
              </p>
              {restoringFromEmpty ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-[8.5px] font-bold text-[#15803d]">
                  <span className="size-1.5 rounded-full bg-[#16a34a]" />
                  Siap Tampil di Kasir
                </span>
              ) : (
                <span className="text-[8.5px] font-medium text-slate-400">Hitung langsung</span>
              )}
            </div>

            {restoringFromEmpty ? (
              <p className="mt-2 flex flex-wrap items-center gap-1 text-[10.5px] text-slate-600">
                Stok Saat Ini:{' '}
                <span className="font-bold text-[#dc2626]">
                  {product.stock} {product.stockUnit}
                </span>
                <span className="text-slate-400">+</span>
                Tambah:{' '}
                <span className="font-bold text-ink">
                  {quantityValue} {product.stockUnit}
                </span>
                <ArrowRight className="size-3 text-slate-400" />
                Stok Baru:{' '}
                <span className="font-extrabold text-[#15803d]">
                  {nextStock} {product.stockUnit}
                </span>
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[8.5px] font-medium text-slate-500">Stok Sekarang</p>
                  <p className="mt-0.5 text-[12px] font-extrabold text-ink">
                    {product.stock}{' '}
                    <span className="text-[9px] font-semibold text-slate-500">{product.stockUnit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[8.5px] font-medium text-slate-500">Penyesuaian</p>
                  <p
                    className={`mt-0.5 text-[12px] font-extrabold ${
                      delta === 0 ? 'text-slate-400' : delta > 0 ? 'text-[#15803d]' : 'text-[#b45309]'
                    }`}
                  >
                    {delta > 0 ? '+' : ''}
                    {delta}{' '}
                    <span className="text-[9px] font-semibold text-slate-500">{product.stockUnit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[8.5px] font-medium text-slate-500">Estimasi Stok Baru</p>
                  <p
                    className={`mt-0.5 text-[13px] font-extrabold ${
                      nextStock < 0 ? 'text-[#dc2626]' : 'text-ink'
                    }`}
                  >
                    {nextStock}{' '}
                    <span className="text-[9px] font-semibold text-slate-500">{product.stockUnit}</span>
                  </p>
                </div>
              </div>
            )}

            {nextStock < product.minStock && nextStock >= 0 && (
              <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-[#fef3c7] px-2.5 py-2 text-[9px] leading-relaxed text-[#92400e]">
                <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                <span>
                  <span className="font-bold">Peringatan Ambang Batas:</span> Stok setelah
                  penyesuaian menjadi {nextStock} {product.stockUnit} (di bawah batas minimum{' '}
                  {product.minStock} {product.stockUnit}). Dapur akan diberi notifikasi.
                  {nextStock === 0 &&
                    ' Produk otomatis disembunyikan dari menu POS pelanggan.'}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-[#f8fafc] px-3 py-2.5">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
            <p className="text-[9px] leading-relaxed text-slate-500">
              {product.isOutOfStock ? (
                <>
                  Operator:{' '}
                  <span className="font-bold text-ink">
                    {actorName} ({actorRole} On-Duty)
                  </span>{' '}
                  <span className="text-slate-300">•</span> Mutasi tercatat otomatis ke audit log
                  toko.
                </>
              ) : (
                <>
                  Perubahan dicatat ke log audit atas nama{' '}
                  <span className="font-bold text-ink">
                    {actorName} ({staffCode})
                  </span>{' '}
                  <span className="text-slate-300">•</span> {actorRole}. Pemilik toko dan manajer
                  gerai menerima ringkasan mutasi ini pada penutupan shift.
                </>
              )}
            </p>
          </div>

          {readOnly && (
            <p className="rounded-xl border border-[#fde8c0] bg-[#fffbeb] px-3 py-2 text-[9.5px] font-semibold leading-relaxed text-[#92400e]">
              Toko sedang tidak aktif. Penyesuaian stok dinonaktifkan sampai toko kembali
              beroperasi.
            </p>
          )}

          {error && (
            <p className="flex items-start gap-1.5 rounded-xl border border-[#fecaca] bg-[#fee2e2] px-3 py-2 text-[10px] font-semibold leading-relaxed text-[#b91c1c]">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line p-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex h-10 items-center rounded-xl border border-line bg-white px-4 text-[11px] font-semibold text-slate-600 transition hover:bg-[#FAF7F1] disabled:opacity-60"
          >
            Batal / Tutup
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!valid}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0B3B34] px-4 text-[11px] font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            {saving ? (
              <span className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <Check className="size-3.5" />
            )}
            {saving
              ? 'Menyimpan...'
              : restoringFromEmpty
                ? 'Simpan & Aktifkan Kembali Stok'
                : 'Simpan Penyesuaian Stok'}
          </button>
        </div>
      </div>
    </div>
  )
}
