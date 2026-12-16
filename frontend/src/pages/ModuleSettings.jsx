import {OutlookContactsAdmin} from "./OutlookContacts";
import {useState} from "react";
import {useModules} from "../contexts/ModuleContext";
export default function ModuleSettings(){
 const {modules,error,ready,save,refresh}=useModules();
 const [busy,B]=useState(false),[message,M]=useState("");
 async function change(enabled,key="sales_campaigns"){B(true);M("");try{await save(key,enabled);}catch(e){M(e.message);}finally{B(false);}}
 return <section className="card"><h2>Globale Modulverwaltung</h2><p className="muted">Deaktivierte Module sind für alle Benutzer gesperrt. Daten bleiben erhalten.</p>
 {(error||message)&&<div className="settings-error" role="alert">{error||message}</div>}
 <div className="integration-row"><div><strong>Vertriebskampagnen</strong><p className="muted">Neukundenakquise und Bestandskundenentwicklung</p></div><label className="user-toggle"><input type="checkbox" checked={modules.sales_campaigns===true} disabled={busy||!ready||!!error||typeof modules.sales_campaigns!=="boolean"} onChange={e=>change(e.target.checked)}/>Aktiviert</label></div>
 <div className="integration-row"><strong>Angebotswiedervorlage</strong><label><input type="checkbox" checked={modules.offer_followups===true} disabled={busy||!ready||!!error} onChange={e=>change(e.target.checked,"offer_followups")}/>Aktiviert</label></div>
 <div className="integration-row"><strong>Outlook-Geschäftskontakte</strong><label className="user-toggle"><input type="checkbox" checked={modules.outlook_contacts===true} disabled={busy||!ready||!!error||typeof modules.outlook_contacts!=="boolean"} onChange={e=>change(e.target.checked,"outlook_contacts")}/>Aktiviert</label></div>
 <div className="integration-row"><strong>Lieferantenmanagement</strong><label className="user-toggle"><input type="checkbox" checked={modules.suppliers===true} disabled={busy||!ready||!!error||typeof modules.suppliers!=="boolean"} onChange={e=>change(e.target.checked,"suppliers")}/>Aktiviert</label></div>
 <button className="primary-button" disabled={busy} onClick={refresh}>Aktualisieren</button><OutlookContactsAdmin/></section>;
}
