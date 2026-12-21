

async function api(path, data) {
  const response=await fetch('/api'+path,data===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json','X-Civix-Request':'1'},
    body:JSON.stringify(data)
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok) throw Object.assign(new Error(result.error||'The request failed. Please try again.'),{status:response.status});
  return result;
}
const date=value=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));

export { api, date };