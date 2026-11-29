const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parsePrintSelection(value){
 if(!value)return [];
 const ids=value.split(',');
 return ids.length<=25&&ids.every(id=>uuid.test(id))&&new Set(ids).size===ids.length?ids:[];
}
export const validPrintJobId=value=>uuid.test(value||'');
export function printPdfFilename(jobId,headers){
 const raw=headers?.['x-card-print-document-sequence']??headers?.get?.('X-Card-Print-Document-Sequence');
 const sequence=Number(raw);
 return `identifikte-cards-${jobId}${Number.isSafeInteger(sequence)&&sequence>0?'-v'+sequence:''}.pdf`;
}
export const printHistoryStatus={DRAFT:'Borrador',PREPARING:'Preparando',READY:'Preparado',COMPLETED:'Lote cerrado',FAILED:'Con fallos',EXPIRED:'Material temporal vencido'};
export const printItemStatus={PENDING:'Pendiente',ISSUED:'Emitido',REPLACED:'Reemplazado',READY:'Preparado',FAILED:'Falló',BLOCKED:'Bloqueado',COMPLETED:'Cerrado',EXPIRED:'Material vencido'};
