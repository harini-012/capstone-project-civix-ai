export const updateKey=email=>'civix-read-updates:'+encodeURIComponent(email||'');
export function updatesFor(rows){
  return rows.flatMap(row=>(row.timeline||[]).map(event=>({...event,reference:row.reference,title:row.title})))
    .sort((a,b)=>new Date(b.at)-new Date(a.at));
}
export function readTime(email){
  try{return Number(localStorage.getItem(updateKey(email)))||0;}
  catch{return 0;}
}
export function writeReadTime(email,time){
  try{localStorage.setItem(updateKey(email),String(time));}
  catch{ /* The current page can still mark updates as read. */ }
}