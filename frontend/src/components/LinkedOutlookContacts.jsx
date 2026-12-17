import {useEffect,useState} from 'react';
import {api} from '../services/api';
import {useModules} from '../contexts/ModuleContext';
import {ContactStatus,InactiveLabel,InactiveActions,matchesStatus} from './InactiveContact';
export default function LinkedOutlookContacts({kind,partnerKey,status}){
 const {modules}=useModules(),[rows,R]=useState(null),[err,E]=useState(''),[localStatus,S]=useState('all'),[rev,V]=useState(0),enabled=modules.outlook_contacts===true;
 useEffect(()=>{if(!enabled||!partnerKey)return;let live=true;R(null);E('');api.outlookContacts('/management/linked-partner?'+new URLSearchParams({kind,key:partnerKey})).then(x=>{if(live)R(x)}).catch(e=>{if(live)E(e.message)});return()=>{live=false}},[enabled,kind,partnerKey,rev]);
 if(!enabled)return null;const visible=rows?.filter(r=>matchesStatus(r.inactive_at,status??localStatus));
 return <div className="oc"><h3>{kind==='supplier'?'Outlook-Ansprechpartner':'Zusätzlich zugeordnete Outlook-Kontakte'}</h3>{status===undefined&&<div className="oc-actions"><ContactStatus value={localStatus} onChange={S}/></div>}{err&&<p className="settings-error">{err}</p>}{!rows&&!err&&<p className="muted">Wird geladen …</p>}{visible&&!visible.length&&<p className="muted">Keine passenden zusätzlichen Kontakte zugeordnet.</p>}{visible?.map(r=><article key={r.graph_id} className="contact-card"><strong>{r.display_name}</strong><InactiveLabel at={r.inactive_at}/><p>{r.crm_position??r.data.jobTitle??'–'}</p>{(r.data.emailAddresses||[]).map((e,i)=><div key={i}>{e.address}</div>)}{(r.data.businessPhones||[]).map((p,i)=><div key={i}>{p}</div>)}{r.data.mobilePhone&&<div>{r.data.mobilePhone}</div>}{r.inactive_at&&<InactiveActions id={r.graph_id} kind={kind} partnerKey={partnerKey} onChanged={()=>V(x=>x+1)}/>}</article>)}</div>;
}
