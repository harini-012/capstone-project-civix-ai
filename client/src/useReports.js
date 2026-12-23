import {useEffect,useState} from 'react';
import {api} from './api';

function useReports(){
  const [state,setState]=useState({busy:true,rows:[],error:''});
  useEffect(()=>{
    let active=true;
    let pending=false;
    async function load(){
      if(pending || document.hidden)return;
      pending=true;
      try{
        const rows=await api('/complaints');
        if(active)setState({rows,busy:false,error:''});
      }catch(error){
        if(active)setState(previous=>previous.busy?{rows:[],busy:false,error:error.message}:previous);
      }finally{pending=false;}
    }
    load();
    const timer=setInterval(load,15000);
    document.addEventListener('visibilitychange',load);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',load);};
  },[]);
  return state;
}

export default useReports;