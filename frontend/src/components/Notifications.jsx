import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bell} from 'lucide-react';
import {api} from '../services/api';
export default function Notifications(){
 const [data,setData]=useState({items:[],unread:0}),[open,setOpen]=useState(false),[error,setError]=useState('');
 async function load(){try{setData(await api.notifications());setError('')}catch(e){setError(e.message)}}
 useEffect(()=>{load();const timer=setInterval(load,30000);return()=>clearInterval(timer)},[]);
 async function read(id){try{if(id)await api.readNotification(id);else await api.readAllNotifications();await load()}catch(e){setError(e.message)}}
 return <div style={{position:'relative',padding:'8px 16px',textAlign:'right'}}><button aria-expanded={open} onClick={()=>{setOpen(!open);load()}}><Bell size={18}/> Benachrichtigungen ({data.unread})</button>{open&&<section className="card" style={{position:'absolute',right:16,top:'100%',width:'min(420px,90vw)',maxHeight:'60vh',overflow:'auto',zIndex:100,textAlign:'left'}}><button onClick={()=>read(null)}>Alle als gelesen markieren</button>{error&&<p role="alert">{error}</p>}{!data.items.length&&<p>Keine Benachrichtigungen</p>}{data.items.map(n=><div key={n.id} style={{padding:'10px 0',borderBottom:'1px solid var(--kh-hex-e2e8f0-334155, #e2e8f0)',fontWeight:n.read_at?'normal':'bold'}}>{n.message}<div><small>{new Date(n.created_at).toLocaleString('de-DE')}</small></div>{n.customer_id&&<Link to={`/customers/${n.customer_id}`} onClick={()=>setOpen(false)}>Kunde öffnen</Link>} {!n.read_at&&<button onClick={()=>read(n.id)}>Gelesen</button>}</div>)}</section>}</div>
}
