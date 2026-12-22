const API_BASE = '/api';

export function getToken(): string | null {
  return localStorage.getItem('eventflow_token') || sessionStorage.getItem('eventflow_token');
}

export function setToken(token: string, remember = true) {
  if (remember) {
    localStorage.setItem('eventflow_token', token);
    sessionStorage.removeItem('eventflow_token');
  } else {
    sessionStorage.setItem('eventflow_token', token);
    localStorage.removeItem('eventflow_token');
  }
}

export function clearToken() {
  localStorage.removeItem('eventflow_token');
  sessionStorage.removeItem('eventflow_token');
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    if (res.status === 401 && !endpoint.startsWith('/auth/login')) {
      clearToken();
    }
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }

  return data as T;
}

export async function downloadFileWithAuth(endpoint: string, fallbackFilename: string) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Download failed');
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename=([^;]+)/);
  const filename = match ? match[1].replace(/["']/g, '') : fallbackFilename;

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
