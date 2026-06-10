import type {
  AnnotationDTO,
  AssignmentDTO,
  AuthResponse,
  CreateUserPayload,
  DatasetDTO,
  DatasetProgressDTO,
  ExportReportDTO,
  PairDTO,
  ReviewDTO,
  ResetUserPasswordPayload,
  SaveAnnotationPayload,
  SetUserActivePayload,
  StatsAnalyticsDTO,
  StatsDTO,
  TaskSchema,
  UpdateUserPayload,
  UserDTO,
} from '@fpa/shared';

const envApi = import.meta.env.VITE_API_URL as string | undefined;
export const API_URL =
  envApi !== undefined && envApi !== ''
    ? envApi
    : import.meta.env.PROD
      ? ''
      : 'http://localhost:4000';

const TOKEN_KEY = 'fpa_token';
const API_PREFIX = '/api';
const REQUEST_TIMEOUT_MS = 30_000;
const LOGIN_TIMEOUT_MS = 10_000;

const GATEWAY_TIMEOUT_MESSAGE =
  'Serwer nie odpowiedział w czasie. Spróbuj ponownie lub sprawdź logi.';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function apiUrl(pathname: string): string {
  if (pathname.startsWith('/api/')) return `${API_URL}${pathname}`;
  return `${API_URL}${API_PREFIX}${pathname}`;
}

interface RequestOptions {
  timeoutMs?: number;
}

async function request<T>(
  pathname: string,
  options: RequestInit = {},
  requestOptions: RequestOptions = {},
): Promise<T> {
  const token = getToken();
  const controller = new AbortController();
  const timeoutMs = requestOptions.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(apiUrl(pathname), {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(GATEWAY_TIMEOUT_MESSAGE);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'Serwer zwrocil strone HTML zamiast JSON (trasa API nie trafia do Node.js — sprawdz wdrozenie /api).',
    );
  }

  if (!res.ok) {
    if (res.status === 504) {
      throw new Error(GATEWAY_TIMEOUT_MESSAGE);
    }
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body.error ?? message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// Build an authenticated URL for <img> tags (token in query string).
// Prefer fetchImageBlob + useImage — query tokens are stripped on some hosts.
export function imageSrc(url: string): string {
  const token = getToken();
  return `${API_URL}${url}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

export async function fetchImageBlob(urlPath: string): Promise<Blob> {
  const token = getToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(apiUrl(urlPath), {
      signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Przekroczono czas oczekiwania na obraz.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body.error ?? message;
    } catch {
      /* ignore non-JSON bodies (e.g. HTML error pages from reverse proxy) */
    }
    throw new Error(message);
  }
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) {
    throw new Error(
      contentType.includes('text/html')
        ? 'Serwer zwrocil strone HTML zamiast obrazu (sprawdz trase /api/files).'
        : `Nieprawidlowy typ odpowiedzi: ${contentType || 'brak'}`,
    );
  }
  return res.blob();
}

export function revokeImageBlob(objectUrl: string): void {
  URL.revokeObjectURL(objectUrl);
}

export interface ExportDownloadResult {
  blob: Blob;
  report: ExportReportDTO | null;
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      { timeoutMs: LOGIN_TIMEOUT_MS },
    ),
  me: () => request<AuthResponse['user']>('/auth/me'),
  schema: () => request<TaskSchema>('/schema'),

  datasets: () => request<DatasetDTO[]>('/datasets'),
  datasetProgress: (datasetId: string) =>
    request<DatasetProgressDTO>(`/datasets/${datasetId}/progress`),
  importDataset: (body: { name: string; subdir?: string; manifest?: string }) =>
    request<DatasetDTO>('/datasets/import', { method: 'POST', body: JSON.stringify(body) }),
  importDatasetZip: async (name: string, file: File): Promise<DatasetDTO> => {
    const token = getToken();
    const form = new FormData();
    form.append('name', name);
    form.append('file', file);
    const res = await fetch(apiUrl('/datasets/import-zip'), {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        message = (await res.json()).error ?? message;
      } catch {
        /* ignore */
      }
      throw new Error(message);
    }
    return (await res.json()) as DatasetDTO;
  },
  assign: (body: { datasetId: string; userId: string; count?: number; pairIds?: string[] }) =>
    request<{ assigned: number }>('/datasets/assign', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  assignTeam: (datasetId: string, body: { userIds: string[]; count?: number; pairIds?: string[] }) =>
    request<{ assigned: number }>(`/datasets/${datasetId}/assign-team`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  assignments: (status?: string, datasetId?: string) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (datasetId) params.set('datasetId', datasetId);
    const qs = params.toString();
    return request<AssignmentDTO[]>(`/assignments${qs ? `?${qs}` : ''}`);
  },
  autoAssign: (datasetId?: string) =>
    request<AssignmentDTO | null>(
      `/assignments/auto${datasetId ? `?datasetId=${encodeURIComponent(datasetId)}` : ''}`,
      { method: 'POST' },
    ),

  pair: (id: string) =>
    request<{ pair: PairDTO; annotation: AnnotationDTO | null }>(`/pairs/${id}`),

  saveAnnotation: (payload: SaveAnnotationPayload) =>
    request<AnnotationDTO>('/annotations', { method: 'POST', body: JSON.stringify(payload) }),

  reviewQueue: () =>
    request<
      { annotation: AnnotationDTO; pair: PairDTO; author: { id: string; name: string; email: string } }[]
    >('/review/queue'),
  review: (body: {
    annotationId: string;
    decision: ReviewDTO['decision'];
    comment?: string;
    edited?: Partial<SaveAnnotationPayload>;
  }) => request<AnnotationDTO>('/review', { method: 'POST', body: JSON.stringify(body) }),

  stats: () => request<StatsDTO>('/stats'),
  statsAnalytics: (datasetId?: string) =>
    request<StatsAnalyticsDTO>(
      `/stats/analytics${datasetId ? `?datasetId=${encodeURIComponent(datasetId)}` : ''}`,
    ),

  users: () => request<UserDTO[]>('/users'),

  createUser: (body: CreateUserPayload) =>
    request<UserDTO>('/users', { method: 'POST', body: JSON.stringify(body) }),

  updateUser: (id: string, body: UpdateUserPayload) =>
    request<UserDTO>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  resetUserPassword: (id: string, password: string) =>
    request<void>(`/users/${id}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password } satisfies ResetUserPasswordPayload),
    }),

  setUserActive: (id: string, active: boolean) =>
    request<UserDTO>(`/users/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ active } satisfies SetUserActivePayload),
    }),

  // Download the COCO-like export with auth, triggering a file save.
  downloadExport: async (datasetId: string): Promise<ExportDownloadResult> => {
    const token = getToken();
    const res = await fetch(apiUrl(`/export?datasetId=${encodeURIComponent(datasetId)}`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let message = `Eksport nieudany: HTTP ${res.status}`;
      try {
        message = (await res.json()).error ?? message;
      } catch {
        /* ignore */
      }
      throw new Error(message);
    }
    const json = (await res.json()) as { export_report?: ExportReportDTO };
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'annotations-coco.json';
    a.click();
    URL.revokeObjectURL(url);
    return { blob, report: json.export_report ?? null };
  },
};
