export const updateKey=email=>'civix-read-updates:'+encodeURIComponent(email||'');

export function caseUpdates(rows){
  const groups=new Map();
  for(const report of rows){
    const reference=report.caseReference||report.reference;
    if(!groups.has(reference)){
      groups.set(reference,{
        reference,status:report.status,tasks:report.tasks||[],reports:[],events:new Map()
      });
    }
    const group=groups.get(reference);
    group.reports.push(report);
    for(const event of report.timeline||[]){
      const key=event.at+'|'+event.label;
      if(!group.events.has(key))group.events.set(key,{...event,key,reference:report.reference,title:report.title});
    }
  }
  return [...groups.values()].map(group=>({
    ...group,
    events:[...group.events.values()].sort((a,b)=>new Date(b.at)-new Date(a.at))
  })).sort((a,b)=>+new Date(b.events[0]?.at||0)-+new Date(a.events[0]?.at||0));
}

export function updatesFor(rows){
  return caseUpdates(rows).flatMap(group=>group.events).sort((a,b)=>new Date(b.at)-new Date(a.at));
}

export function readTime(email){
  try{return Number(localStorage.getItem(updateKey(email)))||0;}
  catch{return 0;}
}

export function writeReadTime(email,time){
  try{localStorage.setItem(updateKey(email),String(time));}
  catch{ /* The current page can still mark updates as read. */ }
}