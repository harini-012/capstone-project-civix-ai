import React, {useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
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
  const {state}=useLocation();
  const reportPath=typeof state?.nextPage==='string' && state.nextPage.startsWith('/citizen/report?')?state.nextPage:null;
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
    <Heading title="Account security" subtitle="Manage the recovery code you use if you forget your password."/>
    <div className="security-layout">
      <section className="card panel">
        <h2>Create a new recovery code</h2>
        <p>Enter your current password to confirm it’s you.</p>
        <form onSubmit={submit}>
          <PasswordField label="Current password"/>
          <ErrorNote message={error}/>
          <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create new code'}</button>
        </form>
        {code && <div className="recovery-code" role="status">
          <p>Your new code is below. Save it now. Your old code no longer works.</p>
          <code>{code}</code>
          {reportPath&&<Link className="btn outline" to={reportPath}>Continue to report</Link>}
          <Link className="btn outline recovery-next" to="/citizen">Continue to dashboard</Link>
        </div>}
      </section>
      <aside className="card panel security-info">
        <h2>Before you create one</h2>
        <ol>
          <li>You only need a new code if you lost yours or have already used it.</li>
          <li>Your old code stops working as soon as you create a new one.</li>
          <li>Save the new code somewhere private.</li>
        </ol>
      </aside>
    </div>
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
    <p>Enter your email, your latest recovery code and a new password.</p>
    {notice ? <p className="success" role="status">{notice}</p> : <form onSubmit={submit}>
      <label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required/></label>
      <label>Recovery code<input name="code" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={64} required/></label>
      <PasswordField label="New password" newPassword/>
      <PasswordField label="Confirm password" name="confirmation" newPassword/>
      <ErrorNote message={error}/>
      <button className="btn primary wide" disabled={busy}>{busy ? 'Resetting…' : 'Reset password'}</button>
    </form>}
    {!notice && <p className="auth-note">No recovery code? If you can still sign in, create a new one under Account security. We can’t send password reset emails.</p>}
    <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
  </div></main>;
}