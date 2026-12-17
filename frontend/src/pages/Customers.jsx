import {FavoriteStar,FavoriteFilter,useWorkplace} from "../components/Workplace";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useAuth } from "../auth/AuthContext";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

import {
  Search,
  Building2,
  ArrowRight
} from "lucide-react";

import { api } from "../services/api";
import useApi from "../hooks/useApi";

// Keep a bounded, per-user history of list entries for browser Back.
const listHistory = new Map();
function remember(key, value) {
  listHistory.delete(key);
  listHistory.set(key, value);
  if (listHistory.size > 40) listHistory.delete(listHistory.keys().next().value);
}

export default function Customers() {
  const {user}=useAuth();
  const location=useLocation();
  const historyKey=JSON.stringify([String(user.id),location.key]);
  const initial=useRef(listHistory.get(historyKey) || (location.state?.customerList?.userId===String(user.id)?location.state.customerList:null));
  const w=useWorkplace(); const [onlyFav,setOnlyFav]=useState(initial.current?.onlyFav===true);
  const [search, setSearch] = useState(initial.current?.search || "");
  const [page, setPage] = useState(initial.current?.page || 1);
  const restored=useRef(false);
  const tableRef=useRef(null);

  const {
    data,
    loading,
    error
  } = useApi(api.getCustomers);

  const commercial=["admin","sales","gf"].includes(user.role);
  const [metrics,setMetrics]=useState(null);
  const [metricsError,setMetricsError]=useState("");
  useEffect(()=>{
    if(!commercial)return;
    const c=new AbortController();
    api.getCustomerActivity(c.signal).then(v=>{if(!c.signal.aborted)setMetrics(v)}).catch(e=>{if(!c.signal.aborted)setMetricsError(e.message)});
    return ()=>c.abort();
  },[commercial]);
  const byId=new Map((metrics?.rows||[]).map(r=>[String(r.id),r]));
  function activityCells(customer){
    const r=byId.get(String(customer.id));
    if(!r||!metrics?.updatedAt)return <><td>–</td><td>–</td><td>–</td></>;
    const d=r.lastOrder?Math.floor((Date.parse(metrics.today)-Date.parse(r.lastOrder))/86400000):null;
    const [label,color]=d===null?["Keine Auftragshistorie","var(--kh-hex-64748b-a7b6c9, #64748b)"]:d>=365?["Inaktiv","var(--kh-hex-b91c1c-fca5a5, #b91c1c)"]:d>90?["Nachlassend","var(--kh-hex-a16207-fde68a, #a16207)"]:r.reactivated===r.lastOrder?["Reaktiviert","var(--kh-hex-2563eb-93c5fd, #2563eb)"]:["Aktiv","var(--kh-hex-15803d-86efac, #15803d)"];
    const trend=Number(r.priorAmount)>0?(Number(r.currentAmount||0)/Number(r.priorAmount)-1)*100:null;
    return <><td style={{color}}>{label}</td><td>{r.lastOrder?new Date(r.lastOrder).toLocaleDateString("de-DE",{timeZone:"UTC"}):"–"}</td><td>{trend===null?"–":trend.toLocaleString("de-DE",{maximumFractionDigits:1})+" %"}</td></>;
  }
  const customers = data || [];
  const [teamFilter,setTeamFilter]=useState(initial.current?.teamFilter || "all");
  const [statusFilter,setStatusFilter]=useState(initial.current?.statusFilter || "all");
  const [staff,setStaff]=useState([]);
  useEffect(()=>{api.getTeamUsers().then(setStaff).catch(()=>{})},[]);

  const filteredCustomers = customers.filter(
    (customer) =>
      (!onlyFav||w.ids.has(String(customer.id))) &&
      (statusFilter==='all'||customer.status===statusFilter) &&
      (teamFilter==='all'||(teamFilter==='none'?!customer.team?.some(m=>m.kind==='owner'):customer.team?.some(m=>teamFilter==='mine'?String(m.user_id)===String(user.id):teamFilter==='member'?String(m.user_id)===String(user.id)&&m.kind!=='owner':String(m.user_id)===teamFilter))) &&
      [
        customer.name,
        customer.name2, customer.name3, customer.match_code, customer.street, customer.zip,
        customer.number,
        customer.city,
        customer.email,
        customer.phone, customer.phoneDisplay, customer.phoneDial
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  const pageCount = Math.max(1, Math.ceil(filteredCustomers.length / 50));
  const currentPage = Math.min(page, pageCount);
  const visible = filteredCustomers.slice((currentPage - 1) * 50, currentPage * 50);

  function listState(customerId) {
    const row=Array.from(tableRef.current?.querySelectorAll('tr[data-customer-id]') || []).find(r=>r.dataset.customerId===String(customerId));
    return {userId:String(user.id),onlyFav,search,page:currentPage,teamFilter,statusFilter,scrollY:window.scrollY,customerId:String(customerId),rowTop:row?.getBoundingClientRect().top};
  }
  function recordClick(event,customerId) {
    if(event.button!==0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    remember(historyKey,listState(customerId));
  }
  // Wait for real list data and favorites before restoring; never restore to a loading skeleton.
  useLayoutEffect(()=>{
    if(restored.current || loading || (onlyFav&&!w.data&&!w.error)) return;
    restored.current=true;
    const saved=initial.current;
    if(!saved) return;
    const row=Array.from(tableRef.current?.querySelectorAll('tr[data-customer-id]') || []).find(r=>r.dataset.customerId===saved.customerId);
    const top=row&&Number.isFinite(saved.rowTop)?window.scrollY+row.getBoundingClientRect().top-saved.rowTop:saved.scrollY;
    window.scrollTo({top:Math.max(0,Number(top)||0),behavior:'instant'});
  },[loading,onlyFav,w.data,w.error]);

  return (
    <>
      <div className="page-heading">
        <h1>Kundenverwaltung</h1>
        <p>Übersicht aller Kunden und Interessenten</p>
      </div>

      {commercial&&<p className="muted"><Link to="/customer-development">Kundenentwicklung öffnen</Link> · {metrics?.updatedAt?"Kennzahlen: "+new Date(metrics.updatedAt).toLocaleString("de-DE"):"Noch keine Kennzahlen geladen"} · Auftragsampel: 90 / 365 Tage{metricsError&&" · "+metricsError}</p>}
      <section className="card">
        <div className="toolbar">
          <div className="search-field">
            <Search size={19} />

            <input
              placeholder="Kunde, Kundennummer oder Ort suchen ..."
              value={search}
              onChange={(event) =>
                { setSearch(event.target.value); setPage(1); }
              }
            />
          </div>

          <select aria-label="Kundenstatus" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="all">Alle Status</option><option value="Aktiv">Aktive Kunden</option><option value="Interessent">Interessenten</option><option value="Inaktiv">Inaktive Kunden</option></select>
          <FavoriteFilter value={onlyFav} onChange={v=>{setOnlyFav(v);setPage(1)}}/>
          <select value={teamFilter} onChange={e=>{setTeamFilter(e.target.value);setPage(1)}}><option value="all">Alle Kunden</option><option value="mine">Meine Kunden</option><option value="member">Mitbetreute Kunden</option><option value="none">Ohne Hauptverantwortlichen</option>{staff.map(u=><option key={u.id} value={u.id}>{u.display_name}</option>)}</select>
          <span className="muted">
            {loading
              ? "Kunden werden geladen ..."
              : `${filteredCustomers.length} Kunden`}
          </span>
        </div>

        {w.error&&<p role="alert" className="api-error">{w.error}</p>}
        {error && (
          <p role="alert" className="api-error">
            {error}
          </p>
        )}

        <div className="table-wrapper mobile-cards mobile-customers">
          <table ref={tableRef}>
            <thead>
              <tr>
                <th>Kundennummer</th>
                <th>Firma</th>
                <th>Ort</th>
                <th>Telefon</th>
                <th>Status</th>
                {commercial&&<><th>Auftragsaktivität</th><th>Letzter Auftrag</th><th>Nettotrend (YTD)</th></>}
                <th></th>
              </tr>
            </thead>

            <tbody>
              {visible.map((customer) => (
                <tr key={customer.id} data-customer-id={String(customer.id)}>
                  <td><FavoriteStar id={customer.id}/>{customer.number}</td>

                  <td>
                    <Link
                      className="customer-name"
                      to={`/customers/${customer.id}`}
                      state={{customerListOrigin:{userId:String(user.id),key:location.key}}}
                      onClick={event=>recordClick(event,customer.id)}
                    >
                      <Building2 size={19} />
                      {customer.name}
                    </Link>
                    <small className="muted">{customer.team?.find(m=>m.kind==='owner')?.name||'Ohne Hauptverantwortlichen'}</small>
                  </td>

                  <td>{customer.city || "–"}</td>
                  <td>{customer.phoneDial ? <a href={`tel:${customer.phoneDial}`}>{customer.phoneDisplay}</a> : customer.phoneDisplay || "–"}</td>

                  <td>
                    <span
                      className={
                        customer.status === "Aktiv"
                          ? "badge active-badge"
                          : "badge prospect-badge"
                      }
                    >
                      {customer.status}
                    </span>
                  </td>

                  {commercial&&activityCells(customer)}
                  <td>
                    <Link
                      className="icon-button"
                      aria-label="Kundenakte öffnen"
                      to={`/customers/${customer.id}`}
                      state={{customerListOrigin:{userId:String(user.id),key:location.key}}}
                      onClick={event=>recordClick(event,customer.id)}
                    >
                      <ArrowRight size={19} />
                    </Link>
                  </td>
                </tr>
              ))}

              {!loading &&
                !error &&
                filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={commercial?9:6}>
                      Keine Kunden gefunden.
                    </td>
                  </tr>
                )}
            </tbody>
          </table>
        </div>
        <div className="toolbar" style={{marginTop: 20, marginBottom: 0}}>
          <button className="primary-button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Zurück</button>
          <span>Seite {currentPage} von {pageCount}</span>
          <button className="primary-button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Weiter</button>
        </div>
      </section>
    </>
  );
}
