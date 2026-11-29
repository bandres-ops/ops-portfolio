import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
export function usePendingOperations(base, filters) {
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const generation=useRef(0),controller=useRef(null);
 const reload=useCallback(async () => {
   const request=++generation.current; controller.current?.abort();
   const current=new AbortController(); controller.current=current;
   setLoading(true); setError(''); setData(null);
   try {
     const response=await api.get(base,{ params:filters,signal:current.signal });
     if(request===generation.current) setData(response.data.data);
   } catch(failure) {
     if(request===generation.current&&!current.signal.aborted) setError(failure.response?.data?.error?.message||'No pudimos actualizar las operaciones pendientes.');
   } finally { if(request===generation.current) setLoading(false); }
 },[base,filters]);
 const stop=useCallback(() => { generation.current++; controller.current?.abort(); },[]);
 useEffect(() => {
   void reload();
   const visible=() => { if(document.visibilityState==='visible') void reload(); };
   const timer=window.setInterval(visible,60000); window.addEventListener('focus',visible);
   return () => { stop(); window.clearInterval(timer); window.removeEventListener('focus',visible); };
 },[reload,stop]);
 return { data,error,loading,reload };
}
