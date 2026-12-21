import React, {useEffect,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ShieldCheck,ArrowRight} from 'lucide-react';
import {api} from '../api';
import {ErrorNote} from '../components';

function Auth({mode,onLogin}) {
  const register=mode==='register';
  const navigate=useNavigate();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event){
    event.preventDefault(); setError(''); setBusy(true);
    try {onLogin(await api('/'+mode,Object.fromEntries(new FormData(event.currentTarget)))); navigate('/citizen',{replace:true});}
    catch(err){setError(err.message);} finally{setBusy(false);}
  }
  return <main className="auth-wrap"><div className="card auth">
    <span className="icon"><ShieldCheck size={23}/></span>
    <h1>{register?'Create a citizen account':'Sign in to CIVIX AI'}</h1>
    <p>{register?'Create an account to submit reports and follow their progress.':'Access your reports, timelines, and notifications.'}</p>
    <form onSubmit={submit}>
      {register&&<label>Full name<input name="name" minLength={2} maxLength={80} autoComplete="name" required/></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
      <label>Password<input name="password" type="password" minLength={register?10:undefined} maxLength={128} autoComplete={register?'new-password':'current-password'} required/>{register&&<small>Use at least 10 characters.</small>}</label>
      <ErrorNote message={error}/><button className="btn primary wide" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={17}/></button>
    </form>
    <p className="auth-switch">{register?'Already have an account?':'New to CIVIX AI?'} <Link to={register?'/login':'/register'}>{register?'Sign in':'Create an account'}</Link></p>
  </div></main>;
}

export default Auth;