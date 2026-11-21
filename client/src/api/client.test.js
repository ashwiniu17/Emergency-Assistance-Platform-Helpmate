import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, qs } from './client';

const mockFetch = (status, body) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 400, status, json: async () => body })));
afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('returns parsed JSON on success and always sends credentials', async () => {
    mockFetch(200, { ok: true });
    expect(await api.get('/health')).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith('/api/health', expect.objectContaining({ credentials: 'same-origin', method: 'GET' }));
  });
  it('sends JSON bodies with a content-type header', async () => {
    mockFetch(201, {});
    await api.post('/contacts', { name: 'A' });
    const [, opts] = fetch.mock.calls[0];
    expect(opts.body).toBe('{"name":"A"}');
    expect(opts.headers['Content-Type']).toBe('application/json');
  });
  it('throws ApiError with server message, code and field errors', async () => {
    mockFetch(400, { error: { code: 'validation_error', message: 'Bad', fields: { email: 'Invalid' } } });
    await expect(api.post('/auth/register', {})).rejects.toMatchObject({ name: 'Error', status: 400, code: 'validation_error', fields: { email: 'Invalid' }, message: 'Bad' });
  });
  it('turns a network failure into a friendly ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const err = await api.get('/x').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('network');
    expect(err.message).toMatch(/Cannot reach the server/);
  });
  it('broadcasts an unauthorized event for 401s outside /auth, but not for login failures', async () => {
    const spy = vi.fn(); window.addEventListener('helpmate:unauthorized', spy);
    mockFetch(401, { error: { message: 'Nope' } });
    await api.get('/requests').catch(() => {});
    expect(spy).toHaveBeenCalledTimes(1);
    await api.post('/auth/login', {}).catch(() => {});
    expect(spy).toHaveBeenCalledTimes(1);
    window.removeEventListener('helpmate:unauthorized', spy);
  });
  it('returns null for 204', async () => { vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 204 }))); expect(await api.del('/contacts/1')).toBeNull(); });
  it('qs drops empty values and encodes the rest', () => { expect(qs({ a: 'x y', b: '', c: undefined, d: 0 })).toBe('?a=x+y&d=0'); expect(qs({})).toBe(''); });
});
