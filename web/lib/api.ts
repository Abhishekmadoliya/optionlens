import { RowError } from './types';

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
const KEY = 'optionlens_token';

export const auth = {
  get: (): string | null =>
    typeof window === 'undefined' ? null : window.localStorage.getItem(KEY),
  set: (t: string) => window.localStorage.setItem(KEY, t),
  clear: () => window.localStorage.removeItem(KEY),
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public rowErrors?: RowError[],
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; anon?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const token = auth.get();
  if (token && !opts.anon) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the API. Is it running?', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !opts.anon) {
      auth.clear();
      if (typeof window !== 'undefined') window.location.href = '/login';
    }
    const errs = Array.isArray(data.errors) ? data.errors : undefined;
    const rowErrors =
      errs && errs[0] && typeof errs[0] === 'object' && 'row' in errs[0]
        ? (errs as RowError[])
        : undefined;
    const msg = rowErrors
      ? data.message
      : errs
        ? errs.join('; ')
        : (data.message ?? `Request failed (${res.status})`);
    throw new ApiError(msg, res.status, rowErrors);
  }
  return data as T;
}
