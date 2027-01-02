import React, {useEffect,useRef,useState} from 'react';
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
  const [review,setReview]=useState(null);
  const fileInput=useRef(null);
  const reviewHeading=useRef(null);
  useEffect(()=>{if(review)reviewHeading.current?.focus();},[review]);
  const [hasPhoto,setHasPhoto]=useState(false);
  const [whatsappConsent,setWhatsappConsent]=useState(false);
  const [scope,setScope]=useState('');
  const [reported,setReported]=useState('');
  const [outcome,setOutcome]=useState('');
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
    event.preventDefault();
    const intent=event.nativeEvent.submitter?.value;
    if((!review&&intent!=='review')||(review&&intent!=='submit'))return;
    setBusy(true);setError('');
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    try{
      const payload={title:fields.title,location:fields.location,description,pin,photo:await photoData(fields.photo?.size?fields.photo:null)};
      if(!review){
        const check=await api('/complaints/intake',payload);
        setReview(check);setScope(check.scope==='uncertain'?'':check.scope);
        return;
      }
      const report=await api('/complaints',{...payload,intakeToken:review.token,scope,
        internal:fields,confirmPhoto:fields.confirmPhoto==='on',whatsappConsent,
        ...(whatsappConsent?{contactPhone:fields.contactPhone}:{})});
      navigate('/citizen/complaints/'+report.reference,{state:{submitted:true}});
    }
    catch(err){setError(err.message);if(err.status===409)setReview(null);}finally{setBusy(false);}
  }
  return <><Heading title="Report an issue" subtitle="Describe what happened and where. You’ll receive a tracking reference after submitting."/>
    {example&&<p className="auth-note">Reporting category: {category}. Include the specific problem in your title.</p>}
    <form className="report-form" onSubmit={submit} onChange={event=>{
      if(['title','location','photo','description'].includes(event.target.name))setReview(null);
    }}>
      <div className="card panel">
        <h2>Issue details</h2>
        <label>Report title<input name="title" required minLength={5} maxLength={100} placeholder={example||'Waterlogging near a school entrance'}/></label>
        <label>Description<textarea name="description" required minLength={10} maxLength={1500} rows={4} readOnly={aiBusy} value={description} onChange={e=>{setDescription(e.target.value);setDraft('');}} placeholder="Describe the issue, when you noticed it, and what is affected."/><small>{description.length} / 1,500</small></label>
        <section className="assistant"><div><Sparkles size={20}/><h3>AI writing assistant</h3></div>
          <p>Optional. Enter at least 10 characters to get a clearer draft. Leave out names, phone numbers, and private details. You can submit your own description at any time.</p>
          <button type="button" className="btn outline" disabled={busy||aiBusy||description.trim().length<10} onClick={assist}>{aiBusy?'Drafting…':'Suggest a clearer draft'}</button>
          <ErrorNote message={aiError}/>
          {draft&&<div className="draft"><p><strong>Your original</strong></p><p className="preserve">{description}</p><label>Suggested draft<textarea rows={4} value={draft} maxLength={1500} onChange={e=>setDraft(e.target.value)}/></label><div className="inline-actions"><button type="button" className="btn primary" onClick={()=>{setDescription(draft);setDraft('');setReview(null);}}>Use draft</button><button type="button" className="btn outline" onClick={()=>setDraft('')}>Keep original</button></div></div>}
        </section>
      </div>
      <div className="card panel">
        <h2>Location and photo</h2>
        <label>Street or landmark<input name="location" required minLength={3} maxLength={180} placeholder="School entrance, Example Street"/></label>
        {pin?<div className="inline-actions"><span>Pin: {pin.lat}, {pin.lng}</span><button type="button" className="btn outline" onClick={()=>setPin(null)}>Remove pin</button></div>:<button type="button" className="btn outline" onClick={locate}><MapPin size={17}/> Add current location pin</button>}
        {pinMessage&&<p role="status">{pinMessage}</p>}
        <label className="upload"><UploadCloud size={21}/> Optional photo<input ref={fileInput} name="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>setHasPhoto(Boolean(event.target.files.length))}/><small>JPEG, PNG or WebP · up to 1.5 MB</small></label>
        {hasPhoto&&<div className="intake-photo-controls">
          <p>The selected photo and report text may be sent to the configured AI service for screening. Remove the photo if it contains sensitive details.</p>
          <button className="btn outline" type="button" onClick={()=>{fileInput.current.value='';setHasPhoto(false);setReview(null);}}>Remove photo</button>
        </div>}
      </div>
      {review&&<section className="card panel intake-review" aria-live="polite">
        <h2 ref={reviewHeading} tabIndex={-1}>Review before submission</h2>
        <p>Review complete. Your complaint will be sent only when you select Submit complaint.</p>
        {review.photoMatch==='mismatch'&&<p className="error">The photo appears unrelated. Replace it or clear the photo field to continue.</p>}
        {review.photoMatch==='match'&&<p>The photo appears consistent with your description.</p>}
        {['uncertain','unavailable'].includes(review.photoMatch)&&<label className="confirm"><input type="checkbox" name="confirmPhoto" required/>
          {review.photoMatch==='unavailable'?'Image screening is unavailable. ':'The image match is uncertain. '}I confirm the photo shows this issue.</label>}
        <label>Who is responsible for the location or service?
          <select value={scope} onChange={event=>{setScope(event.target.value);setReported('');setOutcome('');}} required>
            <option value="">Choose the scope</option>
            {review.scope!=='internal'&&<option value="public">Public service or shared public space</option>}
            <option value="internal">An institution or organisation manages it internally</option>
          </select>
        </label>
        {review.scope==='internal'&&<p>This appears to be an internal issue. If the location or responsibility was unclear, update the report details and review them again.</p>}
        {scope==='internal'&&<>
          <label>Have you already reported it to the organisation?<select value={reported} onChange={event=>setReported(event.target.value)} required>
            <option value="">Choose an answer</option><option value="yes">Yes</option><option value="no">No</option>
          </select></label>
          {reported==='no'&&<p className="auth-note">Report it through the organisation’s internal channel first. Return here if it remains unresolved or you receive no response.</p>}
          {reported==='yes'&&<>
            <div className="work-form-row">
              <label>Organisation<input name="organisation" required maxLength={160}/></label>
              <label>Office or reporting channel<input name="channel" required maxLength={160}/></label>
              <label>Date reported<input name="reportedOn" type="date" required/></label>
              <label>Internal reference, if available<input name="reference" maxLength={100}/></label>
            </div>
            <label>Internal outcome<select name="outcome" value={outcome} onChange={event=>setOutcome(event.target.value)} required>
              <option value="">Select outcome</option><option value="no-response">No response yet</option>
              <option value="unresolved">Responded, but issue remains unresolved</option><option value="resolved">Resolved internally</option>
            </select></label>
            {outcome==='resolved'&&<p className="auth-note">An issue already resolved internally does not need a grievance referral.</p>}
            {outcome==='unresolved'&&<label>What did the organisation say or do?<textarea name="response" required minLength={10} maxLength={1000} rows={3}/></label>}
            {['no-response','unresolved'].includes(outcome)&&<label>What remains unresolved?<textarea name="remaining" required minLength={10} maxLength={1000} rows={3}/></label>}
          </>}
        </>}
      </section>}
      {review&&<section className="card panel">
        <h2>Contact for this complaint</h2>
        <p id="field-contact-notice">The field officer assigned to this complaint may contact you for inspection or clarification. WhatsApp is optional. Your number is shared only with the assigned field officer if you agree below. You can view and respond to case updates in the portal.</p>
        <label className="confirm">
          <input type="checkbox" checked={whatsappConsent} onChange={event=>setWhatsappConsent(event.target.checked)}
            aria-describedby="field-contact-notice"/>
          I agree to share my WhatsApp number with the assigned field officer for this complaint.
        </label>
        {whatsappConsent&&<label>WhatsApp number with country code
          <input name="contactPhone" type="tel" autoComplete="tel" maxLength={24} placeholder="+91XXXXXXXXXX" required/>
        </label>}
      </section>}
      <ErrorNote message={error}/>
      {!review?<button key="review" type="submit" name="intent" value="review" className="btn outline" disabled={busy||aiBusy}>
        {busy?'Reviewing…':'Review complaint'} <ArrowRight size={18}/>
      </button>:<button key="submit" type="submit" name="intent" value="submit" className="btn primary"
        disabled={busy||aiBusy||review.photoMatch==='mismatch'||!scope||
          scope==='internal'&&(reported!=='yes'||!['no-response','unresolved'].includes(outcome))}>
        {busy?'Submitting…':'Submit complaint'} <ArrowRight size={18}/>
      </button>}
    </form>
  </>;
}

export default NewReport;