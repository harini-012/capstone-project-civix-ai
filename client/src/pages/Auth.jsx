import {departments} from '../../../shared/departments.js';
import React, {useEffect,useRef,useState} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {ShieldCheck,ArrowRight,Copy,Download} from 'lucide-react';
import {api} from '../api';
import {ErrorNote} from '../components';
import {PasswordField} from './PasswordRecovery';

function Auth({mode,onLogin,onOfficerLogin}) {
  const register=mode==='register';
  const navigate=useNavigate();
  const [params,setParams]=useSearchParams();
  const officer=!register && params.get('role')==='officer';
  const field=!register && params.get('role')==='field';
  const department=field||(!register && params.get('role')==='department');
  const staff=officer||department;
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [account,setAccount]=useState(null);
  const [signedInAccount,setSignedInAccount]=useState(null);
  const reminderHeading=useRef(null);

  useEffect(()=>{
    if(signedInAccount) reminderHeading.current?.focus();
  },[signedInAccount]);
  const [saved,setSaved]=useState(false);
  const [copied,setCopied]=useState('');

  const nextPage=params.get('next')==='report'
    ? '/citizen/report?category='+encodeURIComponent(params.get('category')||'')
    : '/citizen';

  const accountLink=(register?'/login':'/register')+(params.has('next')?'?'+params.toString():'');

  function enter(user, destination=nextPage){
    onLogin({name:user.name,email:user.email});
    navigate(destination,{replace:true,state:destination==='/citizen/security'?{nextPage}:null});
  }

  async function submit(event){
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const credentials=Object.fromEntries(new FormData(event.currentTarget));
      if(department){
        await api('/department/login',{...credentials,duty:field?'field':'nodal'});
        navigate(field?'/department/field':'/department',{replace:true});
        return;
      }
      if(officer){
        await api('/officer/login',credentials);
        onOfficerLogin(await api('/officer/session'));
        navigate('/officer',{replace:true});
        return;
      }
      const result=await api('/'+mode,credentials);
      if (register && result.recoveryCode) setAccount(result);
      else if (register) enter(result);
      else setSignedInAccount(result);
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

  if(signedInAccount) return <main className="recovery-check-page">
    <section className="card recovery-check" aria-labelledby="recovery-reminder-title">
      <span className="icon"><ShieldCheck size={23} aria-hidden="true"/></span>
      <p className="recovery-check-label">Account security</p>
      <h1 id="recovery-reminder-title" ref={reminderHeading} tabIndex={-1}>Do you have your recovery code?</h1>
      <p>Keep your latest code somewhere private. You’ll need it if you forget your CIVIX AI password.</p>
      <div className="recovery-check-actions">
        <button type="button" className="btn primary" onClick={()=>enter(signedInAccount)}>
          {nextPage==='/citizen'?'Yes, go to dashboard':'Yes, continue to report'} <ArrowRight size={17} aria-hidden="true"/>
        </button>
        <button type="button" className="btn outline" onClick={()=>enter(signedInAccount,'/citizen/security')}>
          No, open Account security
        </button>
      </div>
      <p className="recovery-check-note">Creating a replacement code invalidates any previous code.</p>
    </section>
  </main>;

  if(account) return <main className="auth-wrap"><div className="card auth">
    <span className="icon"><ShieldCheck size={23}/></span>
    <h1>Save your recovery code</h1>
    <p>Your account was created. Save this one-time code before continuing. You can use it with your registered email to reset your CIVIX AI password. No email is sent.</p>
    <div className="recovery-code"><code>{account.recoveryCode}</code></div>
    <p className="auth-note">Keep this code private. If you lose it while you can still sign in, you can replace it in Account security.</p>
    <div className="inline-actions code-actions">
      <button type="button" className="btn outline" onClick={copy}><Copy size={17}/> Copy code</button>
      <button type="button" className="btn outline" onClick={download}><Download size={17}/> Download code</button>
    </div>
    <p role="status">{copied}</p>
    <label className="confirm"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/> I have saved this code</label>
    <button type="button" className="btn primary wide" disabled={!saved} onClick={()=>enter({name:account.name,email:account.email})}>{nextPage==='/citizen'?'Continue to dashboard':'Continue to report'} <ArrowRight size={17}/></button>
  </div></main>;

  return <main className="auth-wrap"><div className="card auth">
    <span className="icon"><ShieldCheck size={23}/></span>
    <h1>{register?'Create a citizen account':officer?'Grievance officer sign-in':field?'Field officer sign-in':department?'Department officer sign-in':'Sign in to CIVIX AI'}</h1>
    <p>{register ? 'Create an account to submit reports and follow their progress.' : staff ? 'Use your assigned staff account.' : 'Sign in with your registered email to manage your complaints.'}</p>
    {!register&&<label className="auth-role">Account role
      <select value={officer?'officer':field?'field':department?'department':'citizen'} disabled={busy} onChange={event=>{
        setError('');
        const next=new URLSearchParams(params);
        if(event.target.value!=='citizen')next.set('role',event.target.value);
        else next.delete('role');
        setParams(next,{replace:true});
      }}>
        <option value="citizen">Citizen</option>
        <option value="officer">Public Grievance Officer</option>
        <option value="department">Department Nodal Officer</option>
        <option value="field">Field Officer</option>
      </select>
    </label>}
    <form key={officer?'officer':field?'field':department?'department':'citizen'} onSubmit={submit}>
      {register&&<label>Full name<input name="name" minLength={2} maxLength={80} autoComplete="name" required/></label>}
      {department&&<DepartmentPicker disabled={busy}/>}
      <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
      <PasswordField newPassword={register}/>
      <ErrorNote message={error}/><button className="btn primary wide" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={17}/></button>
    </form>
    {register
      ? <div><p className="auth-note">After registering, save the recovery code shown on the next screen. You will only need it if you forget your password.</p><Link to="/login?role=field">Field officer sign-in</Link></div>
      : !staff && <div className="auth-help">
          <Link className="btn outline wide" to="/forgot-password">Forgot password?</Link>
          <p>Use your saved recovery code to set a new CIVIX AI password.</p>
        </div>}
    {!staff&&<p className="auth-switch">{register?'Already have an account?':'New to CIVIX AI?'} <Link to={accountLink}>{register?'Sign in':'Create an account'}</Link></p>}
  </div></main>;
}

function DepartmentPicker({disabled}){
  const [value,setValue]=useState('');
  const [open,setOpen]=useState(false);
  return <fieldset className="department-picker" disabled={disabled}>
    <legend>Department</legend>
    <button type="button" className="btn outline" aria-expanded={open} onClick={()=>setOpen(current=>!current)}>
      {value||'Choose your department'}
    </button>
    <input type="hidden" name="department" value={value}/>
    {open&&<div className="department-picker-options">{departments.map(name=>
      <button key={name} type="button" className="btn outline" aria-pressed={value===name} onClick={()=>{setValue(name);setOpen(false);}}>{name}</button>
    )}</div>}
  </fieldset>;
}

export default Auth;