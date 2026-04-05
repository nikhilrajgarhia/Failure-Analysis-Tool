import {
  AdminOverview,
  AuthSessionResponse,
  CommonFailureTag,
  CreateAdminUserPayload,
  Dataset,
  ExpectedFailureEntry,
  ExpectedFailurePayload,
  UpdateAdminUserPayload,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const AUTH_TOKEN_STORAGE_KEY = 'failure-analysis:auth-token';

function getAuthToken() {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
}

export function clearAuthToken() {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: { auth?: boolean },
): Promise<T> {
  const headers = new Headers(init?.headers || {});

  if (options?.auth !== false) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof payload.error === 'string'
        ? payload.error
        : response.status === 401
          ? 'Authentication required.'
          : 'Request failed.';

    throw new Error(message);
  }

  return payload as T;
}

export function fetchCurrentSession() {
  return apiFetch<{ user: AuthSessionResponse['user'] }>('/auth/session');
}

export function loginUser(username: string, password: string) {
  return apiFetch<AuthSessionResponse>(
    '/auth/login',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    },
    { auth: false },
  );
}

export function registerUser(
  username: string,
  email: string,
  displayName: string,
  password: string,
) {
  return apiFetch<AuthSessionResponse>(
    '/auth/register',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, email, displayName, password }),
    },
    { auth: false },
  );
}

export async function logoutUser() {
  await apiFetch<{ success: boolean }>('/auth/logout', {
    method: 'POST',
  });
}

export function fetchDatasets() {
  return apiFetch<Dataset[]>('/datasets');
}

export function fetchCommonFailureTags() {
  return apiFetch<Record<string, CommonFailureTag>>('/common-failure-tags');
}

export function fetchExpectedFailures() {
  return apiFetch<ExpectedFailureEntry[]>('/expected-failures');
}

export function fetchAdminOverview() {
  return apiFetch<AdminOverview>('/admin/overview');
}

export function createAdminUser(payload: CreateAdminUserPayload) {
  return apiFetch<{ user: AuthSessionResponse['user'] }>('/admin/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

export function updateAdminUser(
  id: string,
  payload: UpdateAdminUserPayload,
) {
  return apiFetch<{ user: AuthSessionResponse['user'] }>(
    `/admin/users/${id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteAdminUser(id: string) {
  return apiFetch<{ success: boolean }>(`/admin/users/${id}`, {
    method: 'DELETE',
  });
}

export function uploadDataset(file: File) {
  const formData = new FormData();
  formData.append('file', file);

  return apiFetch<Dataset>('/datasets/upload', {
    method: 'POST',
    body: formData,
  });
}

export async function deleteDataset(id: string) {
  await apiFetch<{ success: boolean }>(`/datasets/${id}`, {
    method: 'DELETE',
  });
}

export function updateFailureFix(
  datasetId: string,
  failureId: string,
  fixProvided: string,
) {
  return apiFetch<Dataset>(
    `/datasets/${datasetId}/failures/${failureId}/fix`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fixProvided }),
    },
  );
}

export function updateCommonFailureTag(
  errorCode: string,
  errorMessage: string,
  category: string,
  fixRequired: string,
) {
  return apiFetch<Record<string, CommonFailureTag>>(
    '/common-failure-tags',
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        errorCode,
        errorMessage,
        category,
        fixRequired,
      }),
    },
  );
}

export function createExpectedFailure(payload: ExpectedFailurePayload) {
  return apiFetch<ExpectedFailureEntry[]>('/expected-failures', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

export function updateExpectedFailure(
  id: string,
  payload: ExpectedFailurePayload,
) {
  return apiFetch<ExpectedFailureEntry[]>(`/expected-failures/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

export async function deleteExpectedFailure(id: string) {
  return apiFetch<ExpectedFailureEntry[]>(`/expected-failures/${id}`, {
    method: 'DELETE',
  });
}
