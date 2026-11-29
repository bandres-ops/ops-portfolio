import { useCallback,useEffect,useRef,useState } from 'react';
import api from '../services/api';
export function useIdentityReview(filters){
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const generation=useRef(0),controller=useRef(null);
 const reload=useCallback(async()=>{
   const request=++generation.current;controller.current?.abort();
   const current=new AbortController();controller.current=current;
   setLoading(true);setData(null);setError('');
   try{const response=await api.get('/api/organization/identity-review',{params:filters,signal:current.signal});if(request===generation.current)setData(response.data.data);}
   catch(failure){if(request===generation.current&&!current.signal.aborted)setError(failure.response?.data?.error?.message||'No pudimos revisar la identidad de los participantes.');}
   finally{if(request===generation.current)setLoading(false);}
 },[filters]);
 const stop=useCallback(()=>{generation.current++;controller.current?.abort();},[]);
 useEffect(()=>{void reload();return stop;},[reload,stop]);
 return{data,error,loading,reload};
}
