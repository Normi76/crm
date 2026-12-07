import {useState,useRef} from 'react';
import {useAuth} from '../auth/AuthContext';
import {api} from '../services/api';
export default function ContactPosition({contact,onSaved}){
 const {user}=useAuth();const [editing,E]=useState(false),[value,V]=useState(''),[busy,B]=useState(false),[msg,M]=useState('');const lock=useRef(false);
 const write=['admin','sales','gf','service'].includes(user.role);
 async function save(position){if(lock.current)return;lock.current=true;B(true);M('');try{const result=await api.saveContactPosition(contact.id,{position,expected:contact.crm_position??null});onSaved(result);E(false);M('Gespeichert');}catch(e){M(e.message)}finally{lock.current=false;B(false)}}
 return <div style={{whiteSpace:'normal',minWidth:140}}>{editing?<div style={{display:'grid',gap:6}}><label>Funktion<input aria-label="Funktion" maxLength={255} value={value} disabled={busy} onChange={e=>V(e.target.value)} style={{width:'100%',boxSizing:'border-box'}}/></label><small>EasyTec: {contact.easytec_position||'–'}</small><div style={{display:'flex',flexWrap:'wrap',gap:6}}><button type="button" disabled={busy} onClick={()=>save(value)}>Speichern</button><button type="button" disabled={busy} onClick={()=>{E(false);M('')}}>Abbrechen</button><button type="button" disabled={busy} onClick={()=>save(null)}>EasyTec-Wert übernehmen</button></div></div>:<><span>{contact.position||'–'}</span>{write&&<button type="button" style={{marginLeft:8}} onClick={()=>{V(contact.position||'');M('');E(true)}}>Bearbeiten</button>}</>}{msg&&<small role="status" style={{display:'block'}}>{msg}</small>}</div>
}
