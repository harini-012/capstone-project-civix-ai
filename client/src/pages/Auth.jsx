import React, {useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ShieldCheck,ArrowRight,Copy,Download} from 'lucide-react';
import {api} from '../api';
import {ErrorNote} from '../components';
import {PasswordField} from './PasswordRecovery';

function Auth({mode,onLogin}) {
  const register=mode==='register';
  const navigate=useNavigate();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [account,setAccount]=useState(null);
  const [saved,setSaved]=useState(false);
  const [copied,setCopied]=useState('');

  function enter(user){onLogin(user); navigate('/citizen',{replace:true});}

  async function submit(event){
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const result=await api('/'+mode,Object.fromEntries(new FormData(event.currentTarget)));
      if(result.recoveryCode) setAccount(result); else enter(result);
    }
    catch(err){setError(err.message);} finally{setBusy(false);}
  }

  async function copy(){
    try{await navigator.clipboard.writeText(account.recoveryCode);setCopied('Code copied.');}
    catch{setCopied('Copy failed. Select the code and copy it yourself.');}
  }

  function download(){
    const text='CIVIX AI recovery code\nEmail: '+account.email+'\nCode: '+account.recoveryCode+'\n';
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
    link.download='civix-recovery-code.txt';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  if(account) return <main className="auth-wrap"><div className="card auth">
    <span className="icon"><ShieldCheck size={23}/></span>
    <h1>Save your recovery code</h1>
    <p>You need this code to reset a forgotten password. It is shown only once.</p>
    <div className="recovery-code"><code>{account.recoveryCode}</code></div>
    <div className="inline-actions code-actions">
      <button type="button" className="btn outline" onClick={copy}><Copy size={17}/> Copy code</button>
      <button type="button" className="btn outline" onClick={download}><Download size={17}/> Download code</button>
    </div>
    <p role="status">{copied}</p>
    <label className="confirm"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/> I have saved this code</label>
    <button type="button" className="btn primary wide" disabled={!saved} onClick={()=>enter({name:account.name,email:account.email})}>Continue to dashboard <ArrowRight size={17}/></button>
  </div></main>;

  return <main className="auth-wrap"><div className="card auth">
    <span className="icon"><ShieldCheck size={23}/></span>
    <h1>{register?'Create a citizen account':'Sign in to CIVIX AI'}</h1>
    <p>{register?'Create an account to submit reports and follow their progress.':'Access your reports, timelines, and notifications.'}</p>
    <form onSubmit={submit}>
      {register&&<label>Full name<input name="name" minLength={2} maxLength={80} autoComplete="name" required/></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
      <PasswordField newPassword={register}/>
      {!register && <p className="auth-switch"><Link to="/forgot-password">Forgot password?</Link></p>}
      <ErrorNote message={error}/><button className="btn primary wide" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={17}/></button>
    </form>
    <p className="auth-switch">{register?'Already have an account?':'New to CIVIX AI?'} <Link to={register?'/login':'/register'}>{register?'Sign in':'Create an account'}</Link></p>
  </div></main>;
}

export default Auth;