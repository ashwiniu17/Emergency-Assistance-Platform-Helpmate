import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { Login, Register } from './Auth';

const respond = (routes) => vi.stubGlobal('fetch', vi.fn(async (url, opts) => {
  const key = `${opts?.method || 'GET'} ${url}`;
  const r = routes[key] || { status: 401, body: { error: { message: 'no session' } } };
  return { ok: r.status < 400, status: r.status, json: async () => r.body };
}));
const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}><AuthProvider><Routes>
    <Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} />
    <Route path="/app" element={<div>DASHBOARD</div>} /><Route path="/verify" element={<div>VERIFY PAGE</div>} />
  </Routes></AuthProvider></MemoryRouter>);
afterEach(() => vi.unstubAllGlobals());

describe('Login', () => {
  it('keeps the submit button disabled until both fields are filled', async () => {
    respond({}); renderAt('/login');
    const btn = screen.getByRole('button', { name: 'Sign in' });
    expect(btn).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password', { selector: 'input' }), 'x');
    expect(btn).toBeEnabled();
  });
  it('shows the server error for bad credentials and stays on the page', async () => {
    respond({ 'POST /api/auth/login': { status: 401, body: { error: { code: 'invalid_credentials', message: 'Incorrect email or password' } } } });
    renderAt('/login');
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password', { selector: 'input' }), 'wrongpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
    expect(screen.queryByText('DASHBOARD')).not.toBeInTheDocument();
  });
  it('navigates to the app after a successful login', async () => {
    respond({ 'POST /api/auth/login': { status: 200, body: { user: { id: 1, fullName: 'A', role: 'user' } } } });
    renderAt('/login');
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password', { selector: 'input' }), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('DASHBOARD')).toBeInTheDocument();
  });
  it('toggles password visibility', async () => {
    respond({}); renderAt('/login');
    const input = screen.getByLabelText('Password', { selector: 'input' });
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
  });
});

describe('Register', () => {
  it('shows field-level errors from the server next to the right input', async () => {
    respond({ 'POST /api/auth/register': { status: 400, body: { error: { code: 'validation_error', message: 'x', fields: { password: 'Password must be at least 8 characters' } } } } });
    renderAt('/register');
    await userEvent.type(screen.getByLabelText('Full name'), 'Esha Verma');
    await userEvent.type(screen.getByLabelText('Email'), 'e@x.co');
    await userEvent.type(screen.getByLabelText('Phone'), '+91 98450 11111');
    await userEvent.type(screen.getByLabelText('Password', { selector: 'input' }), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument());
  });
  it('moves to OTP verification after registering', async () => {
    respond({ 'POST /api/auth/register': { status: 201, body: { email: 'e@x.co', emailDelivered: true } } });
    renderAt('/register');
    await userEvent.type(screen.getByLabelText('Full name'), 'Esha Verma');
    await userEvent.type(screen.getByLabelText('Email'), 'e@x.co');
    await userEvent.type(screen.getByLabelText('Phone'), '+91 98450 11111');
    await userEvent.type(screen.getByLabelText('Password', { selector: 'input' }), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('VERIFY PAGE')).toBeInTheDocument();
  });
});
