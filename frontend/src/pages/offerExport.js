import {jsPDF} from 'jspdf';
const date=v=>v?new Date(v).toLocaleDateString('de-DE',{timeZone:'UTC'}):'';
const money=v=>v==null?'':Number(v).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});
const csvCell=v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s)&&!/^[-+]?\d+(,\d+)?$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
const labels=['Angebotsnummer','Kunde','Bezeichnung','Angebotsdatum','Verantwortlichen-ID','Wert (Belegwährung)','Alter (Tage)','Status','Beauftragungsdatum'];
export async function exportOffers({api,id,filters,format,progress}){
 const customer=await api.getCustomer(id), rows=[];let total=null;
 for(let page=1;;page++){
  const r=await api.getCustomerBusiness(id,'offers',{...filters,page});
  if(total===null)total=Number(r.total);
  if(!Number.isSafeInteger(total)||total<0||total>20000)throw Error('Export auf maximal 20.000 Angebote begrenzt. Bitte Zeitraum eingrenzen.');
  if(Number(r.total)!==total||!Array.isArray(r.rows))throw Error('Datenbestand geändert. Bitte Export erneut starten.');
  rows.push(...r.rows);progress(`Export: ${rows.length} / ${total}`);
  if(rows.length>=total)break;
  if(!r.rows.length)throw Error('Export unvollständig. Bitte erneut starten.');
 }
 if(rows.length!==total)throw Error('Datenbestand geändert. Bitte erneut starten.');
 const relevant=rows.filter(r=>r.versionRelevant!==0), sum=relevant.reduce((n,r)=>n+Number(r.amount??0),0), name=String(customer.name??customer.number??id), filename='Angebote-'+String(customer.number??id).replace(/[^\w.-]/g,'_')+'-'+new Date().toISOString().slice(0,10);
 const values=r=>[r.number,name,r.project,date(r.date),r.owner,money(r.amount),r.ageDays,(({base:'Original',revision:'Revision',addition:'Nachtrag',separate:'Teilangebot',exclude:'Ausgeschlossen',review:'Prüfen'})[r.offerCategory]||'')+' / '+(r.versionRelevant===0?'Nicht berücksichtigt / ':r.commissionedCount>1?'Mehrfach beauftragt / ':'')+(r.commissionedDate?'Beauftragt':'Nicht beauftragt'),date(r.commissionedDate)];
 if(format==='csv'){
  const lines=[labels,...rows.map(values),[],['Anzahl angezeigt',rows.length],['Anzahl berechnet',relevant.length],['Gesamtwert (Belegwährung)',money(sum)]];
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
 }
 const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'}), widths=[28,74,24,28,30,17,37,35], heads=['Nummer','Bezeichnung','Datum','Verantwortlich','Wert','Tage','Status','Beauftragt am'];let y=0;
 function header(){doc.setTextColor(0);doc.setFontSize(15);doc.text('Angebotsnachverfolgung',10,12);doc.setFontSize(9);doc.text(doc.splitTextToSize(name+' | '+rows.length+' angezeigt / '+relevant.length+' berechnet | Bereinigter Wert: '+money(sum)+' (Belegwährung)',277),10,19);doc.text('Nicht beauftragt bedeutet nicht zwingend offen. Stand: '+date(new Date()),10,30);let x=10;doc.setFillColor(225,235,235);doc.rect(10,35,273,9,'F');heads.forEach((v,i)=>{doc.text(v,x+1,41);x+=widths[i];});y=44;}
 header();doc.setFontSize(8);
 for(const r of rows){const v=values(r);const cells=[v[0],v[2],v[3],v[4],v[5],v[6],v[7],v[8]].map((s,i)=>doc.splitTextToSize(String(s??''),widths[i]-3));const max=Math.max(...cells.map(c=>c.length));for(let start=0;start<max;){if(y+8>195){doc.addPage();header();doc.setFontSize(8);}const count=Math.min(max-start,Math.max(1,Math.floor((195-y-3)/4)));let x=10;cells.forEach((c,i)=>{doc.setTextColor(...(i===6&&r.commissionedDate?[22,101,52]:[0,0,0]));doc.text(c.slice(start,start+count),x+1,y+4);x+=widths[i];});y+=count*4+3;doc.setDrawColor(220);doc.line(10,y,283,y);start+=count;}}
 for(let i=1;i<=doc.getNumberOfPages();i++){doc.setPage(i);doc.setTextColor(90);doc.setFontSize(8);doc.text('KH-CRM | Seite '+i+' / '+doc.getNumberOfPages(),283,203,{align:'right'});}doc.save(filename+'.pdf');
}
