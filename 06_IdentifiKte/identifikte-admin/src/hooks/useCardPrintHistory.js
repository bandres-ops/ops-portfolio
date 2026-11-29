import {useCallback,useEffect,useRef,useState} from 'react';
import api from '../services/api';
export function useCardPrintHistory(path,params){
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const request=useRef(0),controller=useRef(null);
 const reload=useCallback(async()=>{
  const current=++request.current;controller.current?.abort();const abort=new AbortController();controller.current=abort;
  if(!path){setData(null);return;}
  setLoading(true);setError('');setData(null);
  try{const response=await api.get(path,{params,signal:abort.signal});if(current===request.current)setData(response.data.data);}
  catch(failure){if(current===request.current&&!abort.signal.aborted)setError(failure.response?.data?.error?.message||'No se pudo consultar el historial de lotes.');}
  finally{if(current===request.current)setLoading(false);}
 },[path,params]);
 const stop=useCallback(()=>{request.current++;controller.current?.abort();},[]);
 useEffect(()=>{
  void reload();const visible=()=>{if(document.visibilityState==='visible')void reload();};
  window.addEventListener('focus',visible);const timer=window.setInterval(visible,60000);
  return()=>{stop();window.removeEventListener('focus',visible);window.clearInterval(timer);};
 },[reload,stop]);
 return{data,error,loading,reload};
}
