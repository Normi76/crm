import {CustomerOutlookContacts,UnifiedContacts} from "./OutlookCustomerMatching";
import {useModules} from "../contexts/ModuleContext";
import CustomerChronicle from "./CustomerChronicle";
import {FavoriteStar,useRecent} from "../components/Workplace";
import Visits from "./Visits";
import CustomerExport from "./CustomerExport";
import CustomerTeam, {Presence} from "./CustomerTeam";
import Documents from "./Documents";
import CustomerActivity from "./CustomerActivity";
import GraphCalendar from "./GraphCalendar";
import GraphMail from "./GraphMail";
import Activities from "./Activities";
import Sales from "./Sales";
import Tasks from "./Tasks";
import CustomerService from "./CustomerService";
import CustomerBusiness from "./CustomerBusiness";
import { useEffect, useState } from "react";
import { Link, useParams, useLocation, useNavigate } from "react-router-dom";

import {
  ArrowLeft,
  Building2,
  Phone,
  Mail,
  MapPin,
  Plus,
  Trash2
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { api } from "../services/api";

export default function CustomerDetail() {
  const { id } = useParams();

  return <CustomerRecord key={id} id={id} />;
}

function CustomerRecord({ id }) {
  const { user } = useAuth();
  const {modules}=useModules();
  const location=useLocation();
  const navigate=useNavigate();
  function backToCustomers(event) {
    const origin=location.state?.customerListOrigin;
    if(origin?.userId!==String(user.id) || !origin.key || event.button!==0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    navigate(-1);
  }
  const [businessTab, setBusinessTab] = useState("master");
  const canWrite = ["admin", "sales", "gf", "service"].includes(user.role);
  const [customer, setCustomer] = useState(null);
  useRecent(id,!!customer);
  const [notes, setNotes] = useState([]);
  const [note, setNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      api.getCustomer(id, controller.signal),
      api.getNotes(id, controller.signal)
    ])
      .then(([customerData, noteData]) => {
        if (!controller.signal.aborted) {
          setCustomer(customerData);
          setNotes(noteData);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setLoadError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [id]);

  async function addNote(event) {
    event.preventDefault();

    if (!note.trim() || saving) return;

    setSaving(true);
    setError("");

    try {
      const saved = await api.addNote(
        id,
        note.trim()
      );

      setNotes((current) => [
        saved,
        ...current
      ]);

      setNote("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(noteId) {
    if (deleting !== null) return;

    const confirmed = window.confirm(
      "Soll diese Gesprächsnotiz wirklich gelöscht werden?"
    );

    if (!confirmed) return;

    setDeleting(noteId);
    setError("");

    try {
      await api.deleteNote(noteId);

      setNotes((current) =>
        current.filter(
          (item) => item.id !== noteId
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(null);
    }
  }

  if (loading) {
    return (
      <section className="card">
        <p>Kundenakte wird geladen ...</p>
      </section>
    );
  }

  if (loadError || !customer) {
    return (
      <section className="card">
        <h2>Kundenakte nicht verfügbar</h2>

        <p role="alert" className="api-error">
          {loadError || "Kunde nicht gefunden"}
        </p>

        <Link to="/customers" onClick={backToCustomers}>
          Zur Kundenübersicht
        </Link>
      </section>
    );
  }

  const erp = customer.erp || {};
  return (
    <>
      <Link
        to="/customers"
        onClick={backToCustomers}
        className="back-link"
      >
        <ArrowLeft size={18} />
        Zur Kundenübersicht
      </Link>

      <div className="page-heading customer-heading">
        <Building2 size={38} />

        <div>
          <h1><FavoriteStar id={id}/>{customer.name}</h1>
          <p>Kundennummer: {customer.number}</p>
        </div>
      </div>

      <CustomerExport customer={customer} />
      {<nav className="business-tabs" aria-label="Kundenakte">{Object.entries({master:"Stammdaten / Ansprechpartner",...(modules.outlook_contacts?{outlook:"Outlook-Kontakte"}:{}), ...(customer.source === "easytec" && ["admin","sales","gf"].includes(user.role) ? {offers:"Angebote",orders:"Aufträge",invoices:"Rechnungen",history:"Umsatzhistorie",development:"Kundenentwicklung"} : {}),...(customer.source === "easytec" ? {service:"Kundendienst"} : {}),...(["admin","sales","gf"].includes(user.role)?{pipeline:"Verkaufschancen",visits:"Besuche"}:{}),chronicle:"Kundenchronik",team:"Kundenbetreuung",tasks:"Aufgaben",activities:"Aktivitäten",emails:"E-Mails",calendar:"Termine",documents:"Dokumente",notes:"Notizen"}).map(([key,label])=><button key={key} aria-pressed={businessTab===key} onClick={()=>setBusinessTab(key)}>{label}</button>)}</nav>}
      <Presence id={id} />
      {businessTab === "outlook" && modules.outlook_contacts && <CustomerOutlookContacts id={id} />}
      {businessTab === "visits" && <Visits customerId={id} />}
      {businessTab === "team" && <CustomerTeam id={id} />}
      {businessTab === "development" && <CustomerActivity customerId={id} />}
      {businessTab === "pipeline" && <Sales customerId={id} />}
      {businessTab === "chronicle" && <CustomerChronicle key={id} id={id} />}
      {businessTab === "tasks" && <Tasks customerId={id} />}
      {businessTab === "emails" && <GraphMail customer={customer} />}
      {businessTab === "documents" && <Documents customer={customer} />}
      {businessTab === "calendar" && <GraphCalendar customer={customer} />}
      {businessTab === "activities" && <Activities customerId={id} />}
      {businessTab === "service" && customer.source === "easytec" && <CustomerService id={id} />}
      {businessTab === "master" && <div className="detail-grid">
        <section className="card">
          <h2>Stammdaten</h2>
          <p className="muted">{customer.source === "easytec" ? "EasyTec · Stammdaten nur lesbar" : "Lokale CRM-Stammdaten"}</p>
          <div className="detail-row"><div><strong>{customer.name}</strong>{erp.company_name2 && <div>{erp.company_name2}</div>}{erp.company_name3 && <div>{erp.company_name3}</div>}</div></div>

          <div className="detail-row">
            <MapPin size={20} />

            <div>
              {customer.street}<br />
              {customer.zip} {customer.city}<br />
              {customer.country}
            </div>
          </div>

          <div className="detail-row">
            <Phone size={20} />
            {customer.phoneDial && <Link to={`/phone?number=${encodeURIComponent(customer.phoneDial)}`}>Telefonat erfassen</Link>}

            {customer.phoneDial ? (
              <a href={`tel:${customer.phoneDial}`}>
                {customer.phoneDisplay}
              </a>
            ) : customer.phoneDisplay || "Keine Telefonnummer"}
          </div>

          <div className="detail-row">
            <Mail size={20} />

            {customer.email ? (
              <a href={`mailto:${customer.email}`}>
                {customer.email}
              </a>
            ) : "Keine E-Mail-Adresse"}
          </div>

          <dl className="customer-fields">
            {[["Kurzname", erp.short_name], ["Matchcode", erp.match_code], ["Durchwahl", erp.phone_extension], ["Fax", erp.fax], ["Mobiltelefon", erp.mobile], ["Webseite", customer.website], ["Rechnungs-E-Mail", erp.invoice_email], ["Mahnungs-E-Mail", erp.reminder_email], ["ERP-Person-ID", erp.person_id], ["Letzte lokale Aktualisierung", customer.updated_at ? new Date(customer.updated_at).toLocaleString("de-DE") : null]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "–"}</dd></div>)}
          </dl>
          <div className="detail-row">
            <strong>Status:</strong>
            {customer.status}
          </div>
        </section>

        <UnifiedContacts id={id} contacts={customer.contacts} enabled={modules.outlook_contacts===true} source={customer.source} onRemoved={contact=>setCustomer(prev=>({...prev,contacts:prev.contacts.filter(c=>String(c.id)!==String(contact.id))}))} onSaved={(contact,result)=>setCustomer(prev=>({...prev,contacts:prev.contacts.map(c=>String(c.id)===String(contact.id)?{...c,...result}:c)}))}/>
      </div>}
      {customer.source === "easytec" && ["admin", "sales", "gf"].includes(user.role) && ["offers","orders","invoices","history"].includes(businessTab) && <CustomerBusiness key={businessTab} id={id} kind={businessTab}/>}
      {(businessTab === "master" || businessTab === "notes") && <section className="card notes-card">
        <h2>Gesprächsnotizen und Kundenhistorie</h2>

        <p className="muted">
          Gesprächsnotizen werden zentral
          in der CRM-Datenbank gespeichert.
        </p>

        {canWrite && <form onSubmit={addNote}>
          <textarea
            value={note}
            onChange={(event) =>
              setNote(event.target.value)
            }
            placeholder="Telefonat, Kundenbesuch oder Gespräch dokumentieren ..."
            rows={4}
            maxLength={10000}
            disabled={saving}
          />

          <button
            className="primary-button"
            disabled={!note.trim() || saving}
            type="submit"
          >
            <Plus size={18} />

            {saving
              ? "Wird gespeichert ..."
              : "Notiz speichern"}
          </button>
        </form>}

        {error && (
          <p role="alert" className="api-error">
            {error}
          </p>
        )}

        <div className="notes-list">
          {notes.map((item) => (
            <div
              className="note-item"
              key={item.id}
            >
              <div className="note-header">
                <div>
                  <small>
                    {new Date(item.date)
                      .toLocaleString("de-DE")}
                  </small>

                  {item.author && (
                    <small>
                      {" · "}{item.author}
                    </small>
                  )}
                </div>

                {canWrite && (user.role === "admin" || (item.userId != null && String(item.userId) === String(user.id))) && <button
                  type="button"
                  className="note-delete"
                  title="Notiz löschen"
                  aria-label="Notiz löschen"
                  disabled={deleting !== null}
                  onClick={() =>
                    deleteNote(item.id)
                  }
                >
                  <Trash2 size={17} />
                </button>}
              </div>

              <p className="note-content">
                {item.text}
              </p>
            </div>
          ))}

          {notes.length === 0 && (
            <p className="muted">
              Noch keine Notizen vorhanden.
            </p>
          )}
        </div>
      </section>}
    </>
  );
}
