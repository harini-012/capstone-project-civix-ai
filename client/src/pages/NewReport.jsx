import React, {useEffect,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {Sparkles,MapPin,UploadCloud,ArrowRight} from 'lucide-react';
import {api} from '../api';
import {Heading,ErrorNote} from '../components';

function photoData(file){
  if(!file) return Promise.resolve(null);
  if(file.size>1500000||!['image/jpeg','image/png','image/webp'].includes(file.type)) return Promise.reject(new Error('Choose a JPEG, PNG or WebP photo under 1.5 MB.'));
  return new Promise((resolve,reject)=>{const reader=new FileReader(); reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('The photo could not be read.'));reader.readAsDataURL(file);});
}
function NewReport(){
  const [params]=useSearchParams();
  const category=params.get('category');
  const examples={'Roads':'Pothole near the bus stop','Water and drainage':'Waterlogging near the school gate','Sanitation':'Uncollected waste on the main road','Street lighting':'Streetlight out near the park'};
  const example=Object.hasOwn(examples,category)?examples[category]:null;
  const [description,setDescription]=useState('');
  const [draft,setDraft]=useState('');
  const [aiBusy,setAiBusy]=useState(false);
  const [aiError,setAiError]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [pin,setPin]=useState(null);
  const [pinMessage,setPinMessage]=useState('');
  const navigate=useNavigate();
  async function assist(){
    setAiError('');setAiBusy(true);setDraft('');
    try{setDraft((await api('/assistant',{description})).draft);}
    catch(err){setAiError(err.message);}
    finally{setAiBusy(false);}
  }
  function locate(){
    if(!navigator.geolocation){setPinMessage('Location is unavailable on this device.');return;}
    setPinMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(({coords})=>{
      setPin({lat:Number(coords.latitude.toFixed(5)),lng:Number(coords.longitude.toFixed(5))});setPinMessage('');
    },()=>setPinMessage('Location unavailable. You can use a street or landmark.'),{timeout:8000});
  }
  async function submit(event){
    event.preventDefault();setBusy(true);setError('');
    const {title,location,photo}=Object.fromEntries(new FormData(event.currentTarget));
    try{const report=await api('/complaints',{title,location,description,pin,photo:await photoData(photo?.size?photo:null)});navigate('/citizen/complaints/'+report.reference,{state:{submitted:true}});}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <><Heading title="Report an issue" subtitle="Describe what happened and where. You’ll receive a tracking reference after submitting."/>
    {example&&<p className="auth-note">Reporting category: {category}. Include the specific problem in your title.</p>}
    <form className="report-form" onSubmit={submit}>
      <div className="card panel">
        <h2>Issue details</h2>
        <label>Report title<input name="title" required minLength={5} maxLength={100} placeholder={example||'Waterlogging near a school entrance'}/></label>
        <label>Description<textarea required minLength={10} maxLength={1500} rows={4} readOnly={aiBusy} value={description} onChange={e=>{setDescription(e.target.value);setDraft('');}} placeholder="Describe the issue, when you noticed it, and what is affected."/><small>{description.length} / 1,500</small></label>
        <section className="assistant"><div><Sparkles size={20}/><h3>AI writing assistant</h3></div>
          <p>Optional. Enter at least 10 characters to get a clearer draft. Leave out names, phone numbers, and private details. You can submit your own description at any time.</p>
          <button type="button" className="btn outline" disabled={busy||aiBusy||description.trim().length<10} onClick={assist}>{aiBusy?'Drafting…':'Suggest a clearer draft'}</button>
          <ErrorNote message={aiError}/>
          {draft&&<div className="draft"><p><strong>Your original</strong></p><p className="preserve">{description}</p><label>Suggested draft<textarea rows={4} value={draft} maxLength={1500} onChange={e=>setDraft(e.target.value)}/></label><div className="inline-actions"><button type="button" className="btn primary" onClick={()=>{setDescription(draft);setDraft('');}}>Use draft</button><button type="button" className="btn outline" onClick={()=>setDraft('')}>Keep original</button></div></div>}
        </section>
      </div>
      <div className="card panel">
        <h2>Location and photo</h2>
        <label>Street or landmark<input name="location" required minLength={3} maxLength={180} placeholder="School entrance, Example Street"/></label>
        {pin?<div className="inline-actions"><span>Pin: {pin.lat}, {pin.lng}</span><button type="button" className="btn outline" onClick={()=>setPin(null)}>Remove pin</button></div>:<button type="button" className="btn outline" onClick={locate}><MapPin size={17}/> Add current location pin</button>}
        {pinMessage&&<p role="status">{pinMessage}</p>}
        <label className="upload"><UploadCloud size={21}/> Optional photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/><small>JPEG, PNG or WebP · up to 1.5 MB</small></label>
      </div>
      <ErrorNote message={error}/><button className="btn primary" disabled={busy}>{busy?'Submitting…':'Submit complaint'} <ArrowRight size={18}/></button>
    </form>
  </>;
}

export default NewReport;