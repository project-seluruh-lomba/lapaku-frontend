import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCustomerSession } from '../customer-auth';
import { customerFollowingApi } from '../api/services';
import type { CustomerFollowingShop } from '../api/types';
import { apiErrorMessage, apiErrorStatus } from './api-error';

/**
 * Status mengikuti toko pelanggan dari server (`/orders/me/following`) —
 * dipakai halaman detail produk dan halaman toko.
 * Tamu diarahkan ke login dengan `next` kembali ke `returnPath`;
 * sesi berakhir (401) diperlakukan sama. Bukan state lokal sekali render,
 * jadi tetap benar setelah muat ulang dan antar-perangkat.
 */
export function useShopFollowing(shopSlug: string | undefined, returnPath: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [session] = useState(() => getCustomerSession());
  const [error, setError] = useState<string | null>(null);

  // Pindah toko: pesan error mengikuti toko sebelumnya tidak ikut terbawa.
  useEffect(() => {
    setError(null);
  }, [shopSlug]);

  const queryKey = ['customer-following', session?.id ?? session?.email ?? 'anon'] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => customerFollowingApi.list(),
    enabled: Boolean(session && shopSlug),
  });
  const following = Boolean(
    shopSlug && query.data?.some((shop) => shop.shopSlug === shopSlug),
  );

  const mutation = useMutation({
    mutationFn: async () => {
      if (!shopSlug) throw new Error('Toko tidak ditemukan');
      return following
        ? customerFollowingApi.unfollow(shopSlug)
        : customerFollowingApi.follow(shopSlug);
    },
    onSuccess: (result) => {
      setError(null);
      queryClient.setQueryData<CustomerFollowingShop[]>(queryKey, (prev = []) => {
        if (!result.following) {
          return prev.filter((shop) => shop.shopSlug !== result.shopSlug);
        }
        return prev.some((shop) => shop.shopSlug === result.shopSlug)
          ? prev
          : [
              ...prev,
              {
                shopId: result.shopId,
                shopSlug: result.shopSlug,
                shopName: result.shopName,
                createdAt: new Date().toISOString(),
              },
            ];
      });
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      if (apiErrorStatus(err) === 401) {
        navigate(`/masuk?next=${encodeURIComponent(returnPath)}`);
        return;
      }
      setError(apiErrorMessage(err, 'Gagal mengubah status mengikuti toko. Coba lagi.'));
    },
  });

  function toggle() {
    if (!session) {
      navigate(`/masuk?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    if (query.isLoading || mutation.isPending) return;
    setError(null);
    mutation.mutate();
  }

  return {
    session,
    following,
    isLoading: query.isLoading,
    isPending: mutation.isPending,
    error,
    toggle,
  };
}
