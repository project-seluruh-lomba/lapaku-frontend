import { useEffect, useState } from 'react'
import { ownerApi } from './api/services'
import { productCategories } from './owner-product-data'

/**
 * Kategori produk milik owner, diambil dari database lewat GET /owner/categories
 * agar selalu sama dengan daftar di halaman admin/kategori. Selama dimuat (atau
 * bila request gagal) dipakai daftar bawaan supaya dropdown tidak kosong.
 */
export function useOwnerProductCategories(): string[] {
  const [categories, setCategories] = useState<string[]>(() => [...productCategories])

  useEffect(() => {
    let cancelled = false
    ownerApi
      .categories()
      .then((res: any) => {
        if (cancelled) return
        const list = Array.isArray(res) ? res : res?.data ?? []
        const names = list
          .map((item: any) => String(item?.name ?? '').trim())
          .filter(Boolean)
        if (names.length > 0) setCategories(names)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return categories
}
