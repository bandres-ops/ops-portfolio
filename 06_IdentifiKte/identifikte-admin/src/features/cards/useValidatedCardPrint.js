import {useCallback,useEffect,useRef} from 'react';
import {flushSync} from 'react-dom';
import api from '../../services/api';
export function useValidatedCardPrint({selected,oneTimeCard,setSelected,setOneTimeCard,setBusy,setError}){
 const profileId=selected?.participant?.id,qr=oneTimeCard?.qrPayload;
 const context=useRef(null);
 useEffect(()=>{context.current={profileId,qr};return()=>{context.current=null;};},[profileId,qr]);
 return useCallback(async()=>{
  if(!profileId||!qr)return;
  setBusy(true);setError('');
  try{
   const response=await api.get(`/api/organization/participants/${profileId}/print-readiness`);
   if(context.current?.profileId!==profileId||context.current?.qr!==qr)return;
   const verified=response.data.data;
   if(verified?.canPrint!==true||verified.participant?.id!==profileId)throw new Error('Unverified identity');
   // Render the verified current data before opening the browser's print dialog.
   flushSync(()=>{
    setSelected(current=>current?.participant?.id===profileId?{...current,participant:verified.participant}:current);
    setOneTimeCard(current=>current?.qrPayload===qr?{...current,participant:verified.participant}:current);
   });
   window.print();
  }catch(failure){if(context.current?.profileId===profileId)setError(failure.response?.data?.error?.message||'No se pudo verificar la identidad antes de imprimir.');}
  finally{if(context.current?.profileId===profileId)setBusy(false);}
 },[profileId,qr,setBusy,setError,setSelected,setOneTimeCard]);
}
