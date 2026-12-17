export type ChatBlockCode =
  | 'CHAT_CONTACT_BLOCKED'
  | 'CHAT_ABUSE_BLOCKED'
  | 'CHAT_ATTACHMENT_NOT_ALLOWED';

export const CHAT_BLOCK_WARNINGS: Record<ChatBlockCode, string> = {
  CHAT_CONTACT_BLOCKED:
    'Pesan diblokir otomatis demi keamanan dan perlindungan data pribadi. Dilarang membagikan nomor telepon/WhatsApp atau kontak pribadi di chat; transaksi dan komunikasi dilakukan melalui Lapaku.',
  CHAT_ABUSE_BLOCKED:
    'Pesan diblokir otomatis karena mengandung kata kasar, ancaman, atau pelecehan. Jaga komunikasi tetap sopan dan sesuai aturan Lapaku.',
  CHAT_ATTACHMENT_NOT_ALLOWED:
    'Pesan diblokir otomatis: chat hanya mendukung pesan teks. Pengiriman gambar, video, suara, atau dokumen tidak diizinkan.',
};

export function isChatBlockCode(code: unknown): code is ChatBlockCode {
  return typeof code === 'string' && code in CHAT_BLOCK_WARNINGS;
}

export type ChatErrorInfo = {
  status?: number;
  code?: string;
  message?: string;
};

/** Ambil status/kode/pesan dari error axios yang sudah dinormalisasi api client. */
export function getChatErrorInfo(error: unknown): ChatErrorInfo {
  const err = error as {
    statusCode?: number;
    userMessage?: string;
    message?: string;
    response?: {
      status?: number;
      data?: { code?: string; message?: string | string[] };
    };
  };
  const raw = err?.response?.data?.message;
  return {
    status: err?.statusCode ?? err?.response?.status,
    code: err?.response?.data?.code,
    message:
      err?.userMessage ??
      (Array.isArray(raw) ? raw[0] : raw) ??
      err?.message,
  };
}

/** Peringatan untuk entri pelanggaran dari database (dengan fallback umum). */
export function getChatBlockWarning(code: unknown): string {
  return isChatBlockCode(code)
    ? CHAT_BLOCK_WARNINGS[code]
    : 'Pesan diblokir otomatis oleh sistem moderasi.';
}

export const CHAT_MODERATION_BANNER =
  'Dilarang membagikan kontak pribadi, mengirim gambar/video, atau berkata kasar. Pelanggaran dapat menyebabkan pembatasan akun.';
