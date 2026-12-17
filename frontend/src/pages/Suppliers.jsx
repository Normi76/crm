import LinkedOutlookContacts from '../components/LinkedOutlookContacts';
import {PurchaseStatistics} from './PurchaseCockpit';
import {useEffect,useState,useMemo,useCallback} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Building2,MapPin,Phone,Mail,Search,Settings2} from 'lucide-react';
import {api} from '../services/api';
import {useAuth} from '../auth/AuthContext';
import {useModules} from '../contexts/ModuleContext';
import './customerBusiness.css';
import './Suppliers.css';

const date=v=>v?new Date(v).toLocaleString('de-DE'):'–';
const text=v=>v==null||v===''?'–':String(v);
const labels={exact:'Eindeutig',person_only:'Nur PersonId',ambiguous:'Mehrdeutig / Konflikt',unmatched:'Nicht zugeordnet'};
const addressRoles={'010':'Lieferadresse','020':'Standort','030':'Rechnungsempfänger','040':'Filiale'};
const tabs={master:'Stammdaten / Ansprechpartner',addresses:'Weitere Adressen',purchasing:'Einkaufsstammdaten',customers:'Verknüpfte Kunden',statistics:'Einkaufsstatistik'};
const namePart=v=>v!=null&&String(v).trim()!==''&&String(v).trim()!=='0';
function Fields({items}){return <dl className="customer-fields">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl>}
function Table({headers,rows,empty='Keine Einträge vorhanden.'}){return <div className="table-wrapper"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v??'–'}</td>)}</tr>)}{!rows.length&&<tr><td className="muted" colSpan={headers.length}>{empty}</td></tr>}</tbody></table></div>}
function SupplierBadge({supplier}){return <span className={'badge '+(supplier.blocked?'prospect-badge':'neutral-badge')}>{supplier.blocked?'Gesperrt':supplier.is_collective?'Sammelkonto':'Lieferant'}</span>}
function PhoneValue({value}){const dial=String(value??'').trim().replace(/[^\d+]/g,'');return /^\+?\d{3,}$/.test(dial)?<a href={'tel:'+dial}>{value}</a>:text(value)}
function MailValue({value}){return value&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)?<a href={'mailto:'+value}>{value}</a>:text(value)}
function SupplierRecord({detail,selectedRow,onBack,error}){
 const [tab,setTab]=useState('master');
 const d=detail?.data||{};
 const contacts=detail?.contacts||[],addresses=detail?.addresses||[],customers=detail?.customers||[],purchasing=detail?.purchasing||[];
 return <>
  <button type="button" className="back-link supplier-back" onClick={onBack}><ArrowLeft size={18}/>Zur Lieferantenübersicht</button>
  {!detail?<section className="card"><p className="muted">{error?'Lieferantenakte konnte nicht geladen werden.':'Lieferantenakte wird geladen …'}</p></section>:<>
   <div className="page-heading customer-heading"><Building2 size={38}/><div><h1>{detail.company_name}</h1><p>Lieferantennummer: {detail.supplier_number}</p></div><div className="supplier-heading-badges"><SupplierBadge supplier={{...detail,blocked:selectedRow?.blocked||purchasing.some(p=>String(p.blocked)==='1')}}/></div></div>
   <nav className="business-tabs" aria-label="Lieferantenakte">{Object.entries(tabs).map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}{key==='addresses'?` (${addresses.length})`:key==='purchasing'?` (${purchasing.length})`:key==='customers'?` (${customers.length})`:''}</button>)}</nav>
   {tab==='statistics'&&<PurchaseStatistics number={detail.supplier_number}/>}
   {tab==='master'&&<div className="detail-grid supplier-detail-grid">
    <section className="card"><h2>Stammdaten</h2><p className="muted">EasyTec · Stammdaten nur lesbar</p>
     <div className="detail-row"><div><strong>{detail.company_name}</strong>{[d.company_name2,d.company_name3].filter(namePart).map((v,i)=><div key={i}>{v}</div>)}</div></div>
     <div className="detail-row"><MapPin size={20}/><div>{d.street||'–'}<br/>{[d.zip_code,d.city].filter(Boolean).join(' ')}<br/>{d.country}</div></div>
     <div className="detail-row"><Phone size={20}/><PhoneValue value={d.phone}/></div>
     <div className="detail-row"><Mail size={20}/><MailValue value={d.email}/></div>
     <Fields items={[["Kurzname",d.short_name],["Matchcode",d.match_code],["Durchwahl",d.phone_extension],["Fax",d.fax],["Mobiltelefon",d.mobile],["Webseite",d.website],["ERP-Person-ID",detail.person_id]]}/>
     <div className="detail-row"><strong>Status:</strong><SupplierBadge supplier={{...detail,blocked:selectedRow?.blocked||purchasing.some(p=>String(p.blocked)==='1')}}/></div>
    </section>
    <section className="card"><h2>Ansprechpartner <span className="muted supplier-count">({contacts.length})</span></h2><p className="muted">EasyTec · Ansprechpartner</p>
     {contacts.length?contacts.map((c,i)=><article className="contact-card" key={c.external_id??i}><strong>{[c.name1,c.name2,c.name3].filter(namePart).join(' ')||'–'}</strong><p>{c.position||'Ansprechpartner'}</p>{c.phone&&<p><PhoneValue value={c.phone}/>{c.phone_extension!=null&&c.phone_extension!==''?' · Durchwahl '+c.phone_extension:''}</p>}{c.mobile&&<p>Mobil: <PhoneValue value={c.mobile}/></p>}{c.email&&<p><MailValue value={c.email}/></p>}</article>):<p className="muted">Keine Ansprechpartner in EasyTec vorhanden.</p>}
     <LinkedOutlookContacts kind="supplier" partnerKey={detail.supplier_number}/>
    </section>
   </div>}
   {tab==='addresses'&&<section className="card"><h2>Weitere Adressen</h2><Table headers={['Art','Name','Straße','Ort']} rows={addresses.map(a=>[addressRoles[a.role_id]||a.role_id,a.name1,a.street,[a.zip_code,a.city].filter(Boolean).join(' ')])}/></section>}
   {tab==='customers'&&<section className="card"><h2>Verknüpfte Kunden</h2>{customers.length?customers.map(c=><div className="detail-row" key={c.id}><Building2 size={20}/><Link to={'/customers/'+c.id}>{c.number} · {c.name}</Link></div>):<p className="muted">Keine Übereinstimmung über PersonId.</p>}</section>}
   {tab==='purchasing'&&<section className="card"><h2>Einkaufsstammdaten</h2><p className="muted">EasyTec · eindeutig zugeordnete Einkaufskennungen</p>{!purchasing.length&&<p className="muted">Keine eindeutige Einkaufszuordnung.</p>}<div className="detail-grid supplier-detail-grid">{purchasing.map(p=><article className="contact-card" key={JSON.stringify([p.cid,p.cgid,p.purchasing_id])}><h3>{p.description||p.purchasing_id}</h3><Fields items={[["Einkaufskennung",p.purchasing_id],["Ansprechpartner (Text)",p.contact_name],["Händlernummer (ETHDLNR)",p.dealer_number],["Sperrkennzeichen (Rohwert)",p.blocked],["Zahlungsart",p.payment_type],["Zahlungsbedingung ID",p.payment_terms_id],["Lieferart",p.delivery_type],["Versandart",p.shipping_id],["Letzte Bestellung",p.last_order_number],["Bestelldatum",date(p.last_order_date)],["Letzter Bestellwert EUR",p.last_order_eur],["Info 1",p.info1],["Info 2",p.info2],["Info 3",p.info3]]}/></article>)}</div></section>}
  </>}
 </>;
}
export default function Suppliers(){const {user}=useAuth(),{modules,ready}=useModules();if(!ready)return <p>Module werden geladen …</p>;if(!modules.suppliers||!['admin','gf','purchase'].includes(user.role))return <p>Lieferantenmodul deaktiviert oder Zugriff nicht erlaubt.</p>;return <SupplierPage admin={user.role==='admin'}/>;}
function SupplierPage({admin}){
 const [params,setParams]=useSearchParams();
 const [rows,R]=useState([]),[status,S]=useState(null),[unmatched,U]=useState([]),[tab,T]=useState('list'),[query,Q]=useState(''),[filter,F]=useState('all'),[page,P]=useState(1),[detail,D]=useState(null),[selected,Sel]=useState(params.get('number')||''),[error,E]=useState(''),[detailError,DE]=useState(''),[busy,B]=useState(false),[loading,L]=useState(true),[automatic,A]=useState(false),[interval,I]=useState(60);
 useEffect(()=>{Sel(params.get('number')||'');},[params]);
 const refresh=useCallback(async()=>{const [r,s]=await Promise.all([api.suppliers(),api.suppliers('/status')]);R(r);S(s);return s;},[]);
 useEffect(()=>{let alive=true;refresh().then(s=>{if(alive){A(s.schedule.automatic);I(s.schedule.interval_minutes);}}).catch(e=>{if(alive)E(e.message)}).finally(()=>{if(alive)L(false)});return()=>{alive=false};},[refresh]);
 useEffect(()=>{const timer=setInterval(()=>refresh().catch(e=>E(e.message)),15000);return()=>clearInterval(timer)},[refresh]);
 useEffect(()=>{let alive=true;if(tab==='unmatched')api.suppliers('/unmatched').then(r=>{if(alive)U(r)}).catch(e=>{if(alive)E(e.message)});return()=>{alive=false}},[tab,status?.runs?.[0]?.finished_at]);
 useEffect(()=>{let alive=true;DE('');if(selected)api.suppliers('/detail?'+new URLSearchParams({number:selected})).then(d=>{if(alive)D(d)}).catch(e=>{if(alive)DE(e.message)});return()=>{alive=false}},[selected,status?.runs?.[0]?.finished_at]);
 const filtered=useMemo(()=>rows.filter(s=>(filter==='all'||filter==='collective'&&s.is_collective||filter==='blocked'&&s.blocked||filter==='normal'&&!s.is_collective)&&[s.supplier_number,s.company_name,...Object.values(s.data||{})].join(' ').toLowerCase().includes(query.toLowerCase())),[rows,query,filter]);
 const pages=Math.max(1,Math.ceil(filtered.length/50)),current=Math.min(page,pages);
 async function action(fn){B(true);E('');try{await fn();await refresh()}catch(e){E(e.message)}finally{B(false)}}
 const running=status?.runs?.[0]?.status==='running';
 const open=number=>{D(null);DE('');Sel(number);setParams({number});};
 const back=()=>{Sel('');D(null);DE('');setParams({});};
 if(selected)return <div className="supplier-page">{detailError&&<p role="alert" className="api-error">{detailError}</p>}<SupplierRecord key={selected} detail={detail?.supplier_number===selected?detail:null} selectedRow={rows.find(s=>s.supplier_number===selected)} onBack={back} error={detailError}/></div>;
 return <div className="supplier-page"><div className="page-heading"><h1>Lieferantenverwaltung</h1><p>Übersicht aller Lieferanten</p></div>
 {error&&<div className="settings-error" role="alert">{error}</div>}
 <nav className="business-tabs" aria-label="Lieferantenverwaltung"><button aria-pressed={tab==='list'} onClick={()=>T('list')}>Lieferanten ({rows.length})</button><button aria-pressed={tab==='unmatched'} onClick={()=>T('unmatched')}>Offene Zuordnungen ({(status?.counts||[]).filter(x=>x.match_state!=='exact').reduce((n,x)=>n+Number(x.count),0)})</button><button aria-pressed={tab==='sync'} onClick={()=>T('sync')}><Settings2 size={16}/> Synchronisation</button></nav>
 {tab==='list'&&<section className="card"><div className="toolbar"><div className="search-field"><Search size={19}/><input aria-label="Lieferant suchen" placeholder="Lieferant, Nummer oder Ort suchen …" value={query} onChange={e=>{Q(e.target.value);P(1)}}/></div><select aria-label="Lieferantenfilter" value={filter} onChange={e=>{F(e.target.value);P(1)}}><option value="all">Alle Lieferanten</option><option value="normal">Ohne Sammelkonten</option><option value="collective">Sammelkonten</option><option value="blocked">Gesperrt</option></select><span className="muted">{loading?'Lieferanten werden geladen …':`${filtered.length} Lieferanten`}</span></div>
 <Table headers={['Lieferantennummer','Firma','Ort','Telefon','Status','']} empty={loading?'Lieferanten werden geladen …':'Keine Lieferanten gefunden.'} rows={filtered.slice((current-1)*50,current*50).map(s=>[s.supplier_number,<button type="button" className="customer-name supplier-link" onClick={()=>open(s.supplier_number)}><Building2 size={19}/>{s.company_name}</button>,s.data?.city||'–',<PhoneValue value={s.data?.phone}/>,<SupplierBadge supplier={s}/>,<button type="button" className="icon-button supplier-open" aria-label={'Lieferantenakte öffnen: '+s.company_name} onClick={()=>open(s.supplier_number)}><ArrowRight size={19}/></button>])}/>
 <div className="toolbar supplier-pagination"><button className="primary-button" disabled={current<=1} onClick={()=>P(current-1)}>Zurück</button><span>Seite {current} von {pages}</span><button className="primary-button" disabled={current>=pages} onClick={()=>P(current+1)}>Weiter</button></div></section>}
 {tab==='unmatched'&&<section className="card"><h2>Offene Einkaufszuordnungen</h2><p className="muted">Nicht automatisch verbunden. Die ursprünglichen Kennungen bleiben erhalten. Manuelle Zuordnung folgt in einer späteren Version.</p><Table headers={['CID / CGID','Einkaufskennung','Bezeichnung','PersonId','Status']} rows={unmatched.map(p=>[p.cid+' / '+p.cgid,p.purchasing_id,p.description,p.person_id,labels[p.match_state]])}/></section>}
 {tab==='sync'&&<section className="card"><h2>Synchronisation</h2><p className="muted">Letzter erfolgreicher Lauf: {date(status?.runs?.find(x=>x.status==='success')?.finished_at)} {running&&' · Synchronisation läuft'}</p>{admin&&<><div className="toolbar supplier-sync"><button className="primary-button" disabled={busy||running} onClick={()=>action(()=>api.suppliers('/sync','POST'))}>Jetzt synchronisieren</button><label><input type="checkbox" checked={automatic} onChange={e=>A(e.target.checked)}/> Automatisch</label><select aria-label="Synchronisationsintervall" value={interval} onChange={e=>I(Number(e.target.value))}>{[15,30,60,120,240,720,1440].map(n=><option key={n} value={n}>{n} Minuten</option>)}</select><button className="primary-button" disabled={busy} onClick={()=>action(()=>api.suppliers('/schedule','PUT',{automatic,interval_minutes:interval}))}>Speichern</button></div><p>Nächster Lauf: {date(status?.schedule?.next_run)}</p></>}<Table headers={['Start','Ende','Art','Status','Ergebnis']} rows={(status?.runs||[]).map(r=>[date(r.started_at),date(r.finished_at),r.mode==='manual'?'Manuell':'Automatisch',({running:'Läuft',success:'Erfolgreich',error:'Fehler'})[r.status],r.error|| (r.counts?`${r.counts.suppliers} Lieferanten · ${r.counts.contacts} Ansprechpartner · ${r.counts.addresses} Adressen · ${r.counts.exact} eindeutige Einkaufszuordnungen`:'–')])}/></section>}
 </div>;
}
