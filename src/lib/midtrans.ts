import { api } from './api/client';

/**
 * Klien Midtrans Snap untuk checkout pelanggan.
 * Server key tidak pernah ada di frontend — transaksi dibuat backend,
 * frontend hanya menerima token, client key publik, dan URL snap.js
 * (sandbox/production mengikuti konfigurasi backend).
 */

export type SnapItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
};

export type CreateSnapPayload = {
  orderId: string;
  items: SnapItem[];
  customer: {
    firstName: string;
    lastName?: string;
    email: string;
    phone?: string;
  };
  enabledPayments?: string[];
};

export type SnapTransactionResult = {
  token: string;
  redirectUrl: string;
  clientKey: string;
  isProduction: boolean;
  snapScriptUrl: string;
};

export type SnapCallbacks = {
  onSuccess?: (result: unknown) => void;
  onPending?: (result: unknown) => void;
  onError?: (result: unknown) => void;
  onClose?: () => void;
};

interface MidtransSnap {
  pay: (token: string, callbacks?: SnapCallbacks) => void;
}

declare global {
  interface Window {
    snap?: MidtransSnap;
  }
}

function toError(error: unknown, fallback: string): Error {
  const err = error as {
    userMessage?: string;
    response?: { data?: { message?: unknown } };
    message?: string;
  };
  const raw = err.response?.data?.message;
  const message =
    err.userMessage ||
    (typeof raw === 'string' ? raw : undefined) ||
    err.message ||
    fallback;
  return new Error(message);
}

/** Buat transaksi Snap di backend (butuh login CUSTOMER). */
export async function createSnapTransaction(
  payload: CreateSnapPayload,
): Promise<SnapTransactionResult> {
  try {
    const { data } = await api.post<SnapTransactionResult>(
      '/payments/midtrans/snap',
      payload,
    );
    return data;
  } catch (error) {
    throw toError(error, 'Gagal membuat transaksi pembayaran online. Coba lagi.');
  }
}

let snapScriptPromise: Promise<void> | null = null;
let snapScriptKey = '';

/** Muat snap.js sekali (URL + data-client-key mengikuti environment backend). */
export function loadSnapScript(scriptUrl: string, clientKey: string): Promise<void> {
  if (window.snap) return Promise.resolve();
  const cacheKey = `${scriptUrl}|${clientKey}`;
  if (snapScriptPromise && snapScriptKey === cacheKey) return snapScriptPromise;
  snapScriptKey = cacheKey;
  snapScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.dataset.clientKey = clientKey;
    script.onload = () => resolve();
    script.onerror = () => {
      snapScriptPromise = null;
      reject(new Error('Gagal memuat popup pembayaran. Periksa koneksi lalu coba lagi.'));
    };
    document.body.appendChild(script);
  });
  return snapScriptPromise;
}

/** Buka popup Snap untuk token transaksi yang sudah dibuat backend. */
export function payWithSnap(token: string, callbacks?: SnapCallbacks): void {
  if (!window.snap) {
    throw new Error('Popup pembayaran belum siap. Muat ulang halaman lalu coba lagi.');
  }
  window.snap.pay(token, callbacks);
}
