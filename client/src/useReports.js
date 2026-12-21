import {useEffect,useState} from 'react';
import {api} from './api';

function useReports(){
  const [state,setState]=useState({busy:true,rows:[],error:''});
  useEffect(()=>{
    let active=true;
    api('/complaints').then(rows=>{if(active)setState({rows,busy:false,error:''});}).catch(error=>{if(active)setState({rows:[],busy:false,error:error.message});});
    return ()=>{active=false;};
  },[]);
  return state;
}

export default useReports;