// Thin fetch wrapper. Session is an httpOnly cookie, so no token ever touches JS or localStorage.
export class ApiError extends Error {
  constructor(status, message, code, fields) {
    super(message);
    this.status = status; this.code = code; this.fields = fields || {};
  }
}

async function request(method, path, body) {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.', 'network');
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) {
    const err = data?.error || {};
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('helpmate:unauthorized'));
    throw new ApiError(res.status, err.message || `Request failed (${res.status})`, err.code, err.fields);
  }
  return data;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b ?? {}),
  put: (p, b) => request('PUT', p, b),
  patch: (p, b) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
  upload: (p, formData) => request('POST', p, formData),
};

export const qs = (params) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') s.set(k, v); });
  const out = s.toString();
  return out ? `?${out}` : '';
};
