/** Status HTTP dari error API (interceptor `api` menempelkan `statusCode`). */
export function apiErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const candidate = error as { statusCode?: unknown; response?: { status?: unknown } };
  if (typeof candidate.statusCode === 'number') return candidate.statusCode;
  return typeof candidate.response?.status === 'number' ? candidate.response.status : undefined;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') return fallback;
  const candidate = error as { userMessage?: unknown; message?: unknown };
  if (typeof candidate.userMessage === 'string' && candidate.userMessage) return candidate.userMessage;
  return typeof candidate.message === 'string' && candidate.message ? candidate.message : fallback;
}
