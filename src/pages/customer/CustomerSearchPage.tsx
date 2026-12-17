import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SearchX } from 'lucide-react';
import CustomerShell from '../../components/customer/CustomerShell';
import { ProductCard, ShopCard } from '../../components/customer/ui';
import { publicStorefrontApi } from '../../lib/api/services';
import {
  fetchAllPublicProducts,
  mapPublicShop,
} from '../../lib/customer/public-catalog';

type SearchTab = 'produk' | 'toko';

/**
 * Halaman hasil pencarian (`/pencarian?q=…`): tab Produk dan Toko dari API
 * publik backend — produk dicari berdasarkan nama, toko berdasarkan
 * nama/deskripsi (perilaku parameter `q` di backend).
 */
export default function CustomerSearchPage() {
  const [searchParams] = useSearchParams();
  const queryText = (searchParams.get('q') ?? '').trim();
  const [tab, setTab] = useState<SearchTab>('produk');

  const productsQuery = useQuery({
    queryKey: ['public-search-products', queryText],
    queryFn: () => fetchAllPublicProducts({ q: queryText }),
    enabled: Boolean(queryText),
  });
  const shopsQuery = useQuery({
    queryKey: ['public-search-shops', queryText],
    queryFn: async () =>
      (await publicStorefrontApi.shops({ q: queryText, limit: 50 })).data.map(mapPublicShop),
    enabled: Boolean(queryText),
  });

  const products = productsQuery.data ?? [];
  const shops = shopsQuery.data ?? [];

  const tabs: Array<{ id: SearchTab; label: string; count?: number }> = [
    {
      id: 'produk',
      label: 'Produk',
      count: productsQuery.isSuccess ? products.length : undefined,
    },
    {
      id: 'toko',
      label: 'Toko',
      count: shopsQuery.isSuccess ? shops.length : undefined,
    },
  ];

  return (
    <CustomerShell>
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10">
        <h1 className="font-display text-2xl font-semibold text-[#17231F] md:text-3xl">
          Hasil Pencarian
        </h1>

        {!queryText ? (
          <div className="mt-6 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-[#E6DCCB]">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F1E8D8] text-[#0B3B34]">
              <SearchX size={28} aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-[#17231F]">Ketik kata kunci dulu</h2>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-[#68766E]">
              Gunakan kolom pencarian di bagian atas untuk menemukan produk atau toko.
            </p>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-[#68766E]">
              Menampilkan hasil untuk{' '}
              <span className="font-bold text-[#17231F]">“{queryText}”</span>
            </p>

            <div role="tablist" aria-label="Jenis hasil pencarian" className="mt-5 flex gap-2">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex h-11 items-center rounded-full px-5 text-sm font-bold transition ${
                    tab === item.id
                      ? 'bg-[#0B3B34] text-white'
                      : 'bg-white text-[#44554D] ring-1 ring-[#E6DCCB] hover:bg-[#F1E8D8]'
                  }`}
                >
                  {item.label}
                  {item.count !== undefined ? (
                    <span className="ml-1.5 text-xs font-semibold opacity-80">
                      ({item.count.toLocaleString('id-ID')})
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            {tab === 'produk' ? (
              <section aria-label="Hasil pencarian produk" className="mt-6">
                {productsQuery.isLoading ? (
                  <p className="text-sm text-[#68766E]" role="status">
                    Memuat produk…
                  </p>
                ) : productsQuery.isError ? (
                  <p className="text-sm text-[#68766E]">
                    Produk gagal dimuat. Pastikan backend berjalan, lalu{' '}
                    <button
                      type="button"
                      onClick={() => void productsQuery.refetch()}
                      className="font-bold text-[#0F766E] hover:underline"
                    >
                      coba lagi
                    </button>
                  </p>
                ) : products.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#D8CDB4] bg-white/60 p-8 text-center text-sm text-[#68766E]">
                    Tidak ada produk yang cocok dengan “{queryText}”. Coba kata kunci lain.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
                    {products.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section aria-label="Hasil pencarian toko" className="mt-6">
                {shopsQuery.isLoading ? (
                  <p className="text-sm text-[#68766E]" role="status">
                    Memuat toko…
                  </p>
                ) : shopsQuery.isError ? (
                  <p className="text-sm text-[#68766E]">
                    Toko gagal dimuat. Pastikan backend berjalan, lalu{' '}
                    <button
                      type="button"
                      onClick={() => void shopsQuery.refetch()}
                      className="font-bold text-[#0F766E] hover:underline"
                    >
                      coba lagi
                    </button>
                  </p>
                ) : shops.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#D8CDB4] bg-white/60 p-8 text-center text-sm text-[#68766E]">
                    Tidak ada toko yang cocok dengan “{queryText}”. Coba kata kunci lain.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {shops.map((shop) => (
                      <ShopCard key={shop.id} shop={shop} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </CustomerShell>
  );
}
