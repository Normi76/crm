import Workplace from "../components/Workplace";
import {useState,useEffect} from 'react';
import {Link} from 'react-router-dom';
import {Building2,Users,ClipboardList,Clock,Target,Euro,Activity,TrendingUp} from 'lucide-react';
import {BarChart,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend,ResponsiveContainer} from 'recharts';
import {api} from '../services/api';
import {useAuth} from '../auth/AuthContext';
const money=v=>v==null?'–':new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(Number(v));
const date=v=>v?new Date(v).toLocaleString('de-DE'):'–';
function Cards({items}){return <div className="stats-grid">{items.map(([label,value,Icon])=><div className="stat-card" key={label}><div className="stat-icon"><Icon size={24}/></div><div><div className="stat-label">{label}</div><div className="stat-value">{value}</div></div></div>)}</div>}
export default function Dashboard(){
 const [activityScope,setActivityScope]=useState("mine");
 const {user}=useAuth();
 const [myCustomers,setMyCustomers]=useState([]);
 useEffect(()=>{api.getMyCustomers().then(setMyCustomers).catch(()=>{})},[]);
 const management=['admin','gf'].includes(user.role);
 const [data,setData]=useState(null),[erp,setErp]=useState(null),[error,setError]=useState(''),[erpError,setErpError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{const c=new AbortController();api.getDashboard(c.signal,activityScope).then(d=>{if(!c.signal.aborted){setData(d);setErp(d.erp);}}).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[activityScope]);
 async function refresh(){setBusy(true);setErpError('');try{setErp(await api.refreshDashboardERP());}catch(e){setErpError(e.message);}finally{setBusy(false);}}
 if(error)return <section className="card"><p className="api-error">{error}</p></section>;
 if(!data)return <section className="card">Dashboard wird geladen ...</section>;
 const {stats:s,pipeline:p}=data;
 const months=erp?Array.from({length:12},(_,i)=>({month:new Intl.DateTimeFormat('de-DE',{month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2000,i,1))),current:erp.months.find(x=>x.year===erp.year&&x.month===i+1)?.amount??(i+1<=Number(erp.asOf.slice(5,7))?0:null),prior:erp.months.find(x=>x.year===erp.year-1&&x.month===i+1)?.amount??0})):[];
 return <><div className="page-heading"><h1>Dashboard</h1><p>CRM-Arbeitsplatz und Unternehmenskennzahlen</p></div>
 <Workplace compact/>
 <Cards items={[["Kunden",s.customers,Building2],["Ansprechpartner",s.contacts,Users],["Offene Aufgaben",s.openTasks,ClipboardList],["Überfällig",s.overdueTasks,Clock]]}/>
 <section className="card" style={{marginBottom:22}}><h2>Meine Kunden ({myCustomers.length})</h2>{myCustomers.slice(0,10).map(c=><p key={c.id}><Link to={`/customers/${c.id}`}>{c.number} – {c.name}</Link></p>)}<Link to="/customers">Kundenübersicht</Link></section>
 {p&&<><h2>Vertriebspipeline</h2><Cards items={[["Offene Chancen",p.count,Target],["Pipeline",money(p.amount),Euro],["Gewichteter Forecast",money(p.forecast),TrendingUp],["Gewonnen (alle Jahre)",money(p.wonAmount),Target]]}/><p><Link to="/sales">Vertriebspipeline öffnen</Link></p></>}
 <div className="dashboard-grid" style={{marginBottom:22}}><section className="card"><h2>Meine Wiedervorlagen</h2><p className="muted">Heute fällig: {s.todayTasks} · Überfällig: {s.overdueTasks}</p>{data.tasks.map(t=><div className="activity" key={t.id}><ClipboardList size={18}/><div><strong>{t.title}</strong><p>{t.customer||'Ohne Kunde'} · {date(t.due_date)}</p></div></div>)}{!data.tasks.length&&<p>Keine offenen Aufgaben.</p>}<Link to="/tasks">Alle Aufgaben öffnen</Link></section><section className="card"><h2>Letzte Aktivitäten</h2><label>Ansicht <select value={activityScope} onChange={e=>setActivityScope(e.target.value)}><option value="mine">Meine Aktivitäten</option><option value="team">Meine Kunden</option><option value="favorites">Meine Favoriten</option><option value="all">Alle Aktivitäten</option></select></label>{data.activities.map(a=><div className="activity" key={a.id}><Activity size={18}/><div><strong>{a.title}</strong><p><Link to={`/customers/${a.customer_id}`}>{a.customer}</Link></p><small>{date(a.date)}</small></div></div>)}{!data.activities.length&&<p>Keine Aktivitäten vorhanden.</p>}</section></div>
 {management&&<section className="card" style={{marginBottom:22}}><div className="toolbar"><div><h2>EasyTec · Kaufmännische Kennzahlen</h2><p className="muted">{erp?`Datenstand: ${date(erp.updatedAt)}`:'Noch keine ERP-Kennzahlen geladen.'}</p></div><button className="primary-button" disabled={busy} onClick={refresh}>{busy?'Wird geladen …':'EasyTec aktualisieren'}</button></div>{erpError&&<p role="alert" className="api-error">{erpError}</p>}{erp&&<><Cards items={[[`Nettozuwachs ${erp.year} bis Stichtag`,money(erp.totals.currentAmount),Euro],[`Vorjahreszeitraum`,money(erp.totals.priorAmount),Euro],[`Angebote ${erp.year}`,money(erp.offers.amount),Target],[`Aufträge ${erp.year} ohne Storno`,money(erp.orders.amount),ClipboardList]]}/><p className="muted">Nettobeträge laut EasyTec; keine buchhalterisch abgestimmten Umsätze. Angebote und Aufträge nach Erfassungsdatum.</p><h2>Monatlicher Vergleich</h2><ResponsiveContainer width="100%" height={300}><BarChart data={months}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="month"/><YAxis tickFormatter={v=>`${v/1000}k`}/><Tooltip formatter={money}/><Legend/><Bar dataKey="prior" name={String(erp.year-1)} fill="#94a3b8"/><Bar dataKey="current" name={String(erp.year)} fill="#0d9488"/></BarChart></ResponsiveContainer><p className="muted">Vorjahr: vollständige Monate; laufendes Jahr: bis Datenstichtag.</p><h2>Top-10-Kunden nach fakturierten Nettobeträgen</h2><div className="table-wrapper"><table><thead><tr><th>Kundennummer</th><th>Kunde</th><th>Netto</th></tr></thead><tbody>{erp.top.map((t,i)=><tr key={i}><td>{t.number}</td><td>{t.customer?<Link to={`/customers/${t.customer.id}`}>{t.customer.company_name}</Link>:'Nicht im CRM zugeordnet'}</td><td>{money(t.amount)}</td></tr>)}</tbody></table></div></>}</section>}
 {data.system&&<section className="card"><h2>Systemstatus</h2><p>CRM-Datenbank: {data.system.database}</p><p>ERP-Zwischenspeicher: {date(erp?.updatedAt)}</p></section>}</>;
}
