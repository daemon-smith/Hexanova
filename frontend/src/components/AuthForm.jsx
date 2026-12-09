import { useState } from 'react';
import { api } from '../lib/api.js';

export default function AuthForm({ onSuccess }) {
  const [mode, setMode] = useState('login');
  const [accountType, setAccountType] = useState('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api('/session');
      const result = await api(`/auth/${mode}`, { method: 'POST', body: values });
      onSuccess(result.user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <>
    <p className="mt-3 text-sm text-muted">{mode === 'login' ? 'Welcome back. Your next opportunity is waiting.' : 'Choose an account type to get started.'}</p>
    <form className="mt-6 grid gap-4" onSubmit={submit}>
      {mode === 'register' && <>
        <label className="field-label">Account type<select name="accountType" value={accountType} onChange={(event) => { setAccountType(event.target.value); setError(''); }}><option value="member">Member</option><option value="company">Company</option></select></label>
        <label className="field-label">{accountType === 'company' ? 'Contact name' : 'Full name'}<input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>
        {accountType === 'company' && <>
          <label className="field-label">Company name<input name="companyName" autoComplete="organization" required minLength={2} maxLength={150} /></label>
          <label className="field-label">Company website<input name="website" type="url" autoComplete="url" required maxLength={2048} /></label>
          <p className="text-sm text-muted">Use your company email. An admin will review your company before you can submit a post.</p>
        </>}
      </>}
      <label className="field-label">{mode === 'register' && accountType === 'company' ? 'Company email address' : 'Email address'}<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label className="field-label">Password<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 10 : 1} maxLength={72} />{mode === 'register' && <span className="text-xs font-normal text-muted">Use 10–72 characters.</span>}</label>
      {error && <p role="alert" className="error-message">{error}</p>}
      <button disabled={busy} className="button-primary mt-2">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
    </form>
    <p className="mt-6 text-center text-sm text-muted">{mode === 'login' ? 'New to SkillUp?' : 'Already have an account?'}{' '}<button disabled={busy} className="font-semibold text-ink underline underline-offset-4" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
  </>;
}
