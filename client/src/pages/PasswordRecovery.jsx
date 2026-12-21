import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {Eye, EyeOff, ShieldCheck} from 'lucide-react';
import {api} from '../api';
import {ErrorNote, Heading} from '../components';

export function PasswordField({label = 'Password', name = 'password', newPassword = false}) {
  const [shown, setShown] = useState(false);
  return <label>{label}
    <span className="password-field">
      <input name={name} type={shown ? 'text' : 'password'} required
        minLength={newPassword ? 10 : undefined} maxLength={128}
        autoComplete={newPassword ? 'new-password' : 'current-password'}/>
      <button type="button" aria-label={shown ? 'Hide password' : 'Show password'}
        onClick={() => setShown(value => !value)}>
        {shown ? <EyeOff size={19} aria-hidden="true"/> : <Eye size={19} aria-hidden="true"/>}
      </button>
    </span>
    {newPassword && <small>Use 10–128 characters.</small>}
  </label>;
}

export function AccountSecurity() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = new FormData(form).get('password');
    setBusy(true);
    setError('');
    try {
      const result = await api('/recovery-code', {password});
      setCode(result.code);
      form.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Heading title="Account security" subtitle="Set up a recovery code for this CIVIX AI account."/>
    <section className="card panel security-card">
      <h2>One-time recovery code</h2>
      <p>Save the code in a password manager or another private place. Creating a new code replaces the previous one.</p>
      <form onSubmit={submit}>
        <PasswordField label="Current password"/>
        <ErrorNote message={error}/>
        <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Generate recovery code'}</button>
      </form>
      {code && <div className="recovery-code" role="status">
        <p>Save this code before leaving the page.</p>
        <code>{code}</code>
      </div>}
    </section>
  </>;
}

export default function PasswordRecovery({onReset}) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const {email, code, password, confirmation} = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    if (password !== confirmation) {
      setError('The two passwords must match.');
      return;
    }
    setBusy(true);
    try {
      const result = await api('/reset-password', {email, code, password});
      onReset?.();
      setNotice(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return <main className="auth-wrap"><div className="card auth">
    <span className="icon"><ShieldCheck size={23}/></span>
    <h1>Reset your CIVIX AI password</h1>
    <p>Enter the recovery code you saved when you created your account.</p>
    {notice ? <p className="success" role="status">{notice}</p> : <form onSubmit={submit}>
      <label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required/></label>
      <label>Recovery code<input name="code" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={64} required/></label>
      <PasswordField label="New password" newPassword/>
      <PasswordField label="Confirm password" name="confirmation" newPassword/>
      <ErrorNote message={error}/>
      <button className="btn primary wide" disabled={busy}>{busy ? 'Resetting…' : 'Reset password'}</button>
    </form>}
    <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
  </div></main>;
}