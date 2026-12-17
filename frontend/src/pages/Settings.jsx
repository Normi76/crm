import {exportExcel,exportWorkbook,excelDate,excelNumber,styleSheet} from '../services/excelExport';
import BrandSettings from "./BrandSettings";
import ModuleSettings from "./ModuleSettings";
import OfferSettings from "./OfferSettings";
import {VisitSettings} from "./Visits";
import BackupSettings from "./BackupSettings";
import { useEffect, useState } from "react";
import {
  Users, ShieldCheck, History,
  RefreshCw, Save, Settings as SettingsIcon
} from "lucide-react";

import { api } from "../services/api";
import { useAuth, roleNames } from "../auth/AuthContext";

import "./Settings.css";
import EasyTecSettings from "./EasyTecSettings";

export default function Settings() {
  const { user } = useAuth();

  if (user.role !== "admin") {
    return (
      <section className="card">
        <h2>Zugriff verweigert</h2>
        <p>Administratorberechtigung erforderlich.</p>
      </section>
    );
  }

  return <AdminSettings />;
}

function AdminSettings() {
  const [tab, setTab] = useState("users");
  const [presence,setPresence]=useState(null);
  const [loginHistory,setLoginHistory]=useState(null);
  const fmt=v=>v?new Date(v).toLocaleString('de-DE'):'–';
  const stat=id=>presence?.find(p=>String(p.id)===String(id));
  async function exportLogins(){try{
    const history=await api.getLoginHistory();const stats=await api.getPresence();
    const {default:ExcelJS}=await import('exceljs');const wb=new ExcelJS.Workbook();
    const sheet=wb.addWorksheet('Benutzer');sheet.addRow(['Benutzer','E-Mail','Letzte CRM-Sitzung','Letzte Rückmeldung','Sitzungen gesamt']);
    users.forEach(u=>{const p=stats.find(x=>String(x.id)===String(u.id));sheet.addRow([u.display_name,u.email,fmt(p?.last_login),fmt(p?.seen),Number(p?.login_count||0)])});
    const h=wb.addWorksheet('Historie 90 Tage');h.addRow(['Benutzer','E-Mail','Sitzungsbeginn']);history.forEach(r=>h.addRow([r.display_name,r.email,fmt(r.login_at)]));
    for(const ws of [sheet,h])styleSheet(ws);
    const url=URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download='KH-CRM-Anmeldestatistik.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e.message)}}

  useEffect(()=>{if(tab!=="users")return;let stopped=false,running=false;async function tick(){if(stopped||running)return;running=true;try{const list=await api.getPresence();if(!stopped)setPresence(list)}catch{if(!stopped)setPresence(null)}finally{running=false}}tick();const timer=setInterval(tick,30000);return()=>{stopped=true;clearInterval(timer)}},[tab]);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [audit, setAudit] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");

    try {
      const [u, r, a] = await Promise.all([
        api.getUsers(),
        api.getRoles(),
        api.getAudit()
      ]);

      setUsers(u);
      setRoles(r);
      setAudit(a);

      setDrafts(Object.fromEntries(
        u.map(item => [
          item.id,
          {
            role: item.role === "user"
              ? "reader" : item.role,
            active: item.active
          }
        ])
      ));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function change(id, key, value) {
    setDrafts(previous => ({
      ...previous,
      [id]: {
        ...previous[id],
        [key]: value
      }
    }));
  }

  async function save(id) {
    setSaving(id);
    setError("");
    setMessage("");

    try {
      await api.updateUser(id, drafts[id]);
      await load();
      setMessage("Benutzer wurde gespeichert.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  const tabs = [
    { id: "visits", name: "Besuchsplanung", icon: SettingsIcon },
    { id: "users", name: "Benutzer", icon: Users },
    { id: "roles", name: "Rollen", icon: ShieldCheck },
    { id: "audit", name: "Audit-Protokoll", icon: History },
    { id: "offers", name: "Angebotsberechnung", icon: SettingsIcon },
    { id: "easytec", name: "EasyTec", icon: RefreshCw },
    { id: "backup", name: "Backup & Restore", icon: History },
    { id: "brand", name: "Firmendesign", icon: SettingsIcon },
    { id: "modules", name: "Module", icon: SettingsIcon },
    { id: "system", name: "System", icon: SettingsIcon }
  ];

  return (
    <>
      <div className="page-heading">
        <h1>Einstellungen</h1>
        <p>Benutzer, Berechtigungen und Systemverwaltung</p>
      </div>

      <div className="settings-tabs">
        {tabs.map(({ id, name, icon: Icon }) => (
          <button
            key={id}
            className={tab === id ? "selected" : ""}
            onClick={() => setTab(id)}
          >
            <Icon size={18} />
            {name}
          </button>
        ))}
      </div>

      {error && (
        <div className="settings-error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="settings-success">
          {message}
        </div>
      )}

      {loading ? (
        <section className="card">
          Daten werden geladen ...
        </section>
      ) : (
        <>
          {tab === "users" && (
            <section className="card">
              <div className="settings-toolbar">
                <div>
                  <h2>Benutzerverwaltung</h2>
                  <p className="muted">
                    {users.length} registrierte Benutzer,
                    {" "}
                    {users.filter(u => u.active).length} aktiv
                  </p>
                </div>

                <button
                  className="primary-button"
                  onClick={load}
                  disabled={saving !== null}
                >
                  <RefreshCw size={17} />
                  Aktualisieren
                </button>
              </div>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Benutzer</th>
                      <th>E-Mail</th>
                      <th>Rolle</th>
                      <th>Freigabe</th>
                      <th>Status</th>
                      <th>CRM-Anwesenheit</th><th>Letzte Sitzung</th><th>Letzte Rückmeldung</th><th>Sitzungen gesamt</th>
                      <th>Aktion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(item => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.display_name}</strong>
                        </td>
                        <td>{item.email}</td>
                        <td>
                          <select
                            value={drafts[item.id]?.role || "reader"}
                            disabled={saving !== null}
                            onChange={e =>
                              change(item.id, "role", e.target.value)
                            }
                          >
                            {roles.map(role => (
                              <option key={role.id} value={role.id}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <label className="user-toggle">
                            <input
                              type="checkbox"
                              checked={!!drafts[item.id]?.active}
                              disabled={saving !== null}
                              onChange={e =>
                                change(item.id, "active", e.target.checked)
                              }
                            />
                            Freigeben
                          </label>
                        </td>
                        <td>
                          <span className={
                            item.active
                              ? "badge active-badge"
                              : "badge prospect-badge"
                          }>
                            {item.active ? "Aktiv" : "Gesperrt"}
                          </span>
                        </td>
                        <td>{!item.active ? "–" : presence===null ? "Nicht verfügbar" : stat(item.id)?.online ? <span className="badge active-badge">Online</span> : "Offline"}</td>
                        <td>{fmt(stat(item.id)?.last_login)}</td><td>{fmt(stat(item.id)?.seen)}</td><td>{presence===null?'–':stat(item.id)?.login_count||0}</td>
                        <td>
                          <button
                            className="primary-button"
                            disabled={saving !== null}
                            onClick={() => save(item.id)}
                          >
                            <Save size={16} />
                            Speichern
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="settings-toolbar"><button className="primary-button" onClick={exportLogins}>Excel-Export</button><button className="primary-button" onClick={async()=>{try{setLoginHistory(await api.getLoginHistory())}catch(e){setError(e.message)}}}>Anmeldehistorie laden</button></div>
              {loginHistory!==null&&<div className="table-wrapper" style={{maxHeight:400,overflow:'auto'}}><table><thead><tr><th>Benutzer</th><th>E-Mail</th><th>Sitzungsbeginn</th></tr></thead><tbody>{loginHistory.map((r,i)=><tr key={i}><td>{r.display_name}</td><td>{r.email}</td><td>{fmt(r.login_at)}</td></tr>)}</tbody></table></div>}
              <p className="muted">Statistik ab Version 3.14.6. Eine neue CRM-Sitzung wird nach mehr als zwei Minuten ohne Rückmeldung gezählt, nicht jede Microsoft-Anmeldung. Historie: 90 Tage.</p>
              <p className="muted">
                Online bedeutet eine CRM-Rückmeldung innerhalb der letzten zwei Minuten. Hintergrund-Tabs können verzögert reagieren. Neue Benutzer erscheinen nach ihrer ersten
                Microsoft-Anmeldung automatisch in dieser Liste.
              </p>
            </section>
          )}

          {tab === "roles" && (
            <section className="card">
              <h2>Rollen und Berechtigungen</h2>

              {[
                ["Administrator", "Vollzugriff und Benutzerverwaltung"],
                ["Vertrieb", "Kunden, Kontakte, Notizen und Umsätze"],
                ["Geschäftsführung", "Vertriebsrechte und kaufmännische Dashboard-Kennzahlen"],
                ["Service", "Kunden, Kontakte und Notizen ohne Umsätze"],
                ["Einkauf", "Lieferanten und Einkaufsstammdaten; allgemeiner CRM-Lesezugriff"],
                ["Leser", "Lesender Zugriff ohne Umsätze"]
              ].map(([name, description]) => (
                <div className="integration-row" key={name}>
                  <div>
                    <strong>{name}</strong>
                    <p className="muted">{description}</p>
                  </div>
                </div>
              ))}
            </section>
          )}

          {tab === "audit" && (
            <section className="card">
              <h2>Audit-Protokoll</h2>
              <p className="muted">
                Die letzten 200 administrativen Änderungen.
              </p>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Administrator</th>
                      <th>Benutzer</th>
                      <th>Vorher</th>
                      <th>Nachher</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map(item => (
                      <tr key={item.id}>
                        <td>
                          {new Date(item.created_at)
                            .toLocaleString("de-DE")}
                        </td>
                        <td>{item.actor || "System"}</td>
                        <td>
                          {item.new_values?.display_name ||
                            item.entity_id}
                        </td>
                        <td>
                          {roleNames[item.old_values?.role]}
                          {" / "}
                          {item.old_values?.active
                            ? "Aktiv" : "Gesperrt"}
                        </td>
                        <td>
                          {roleNames[item.new_values?.role]}
                          {" / "}
                          {item.new_values?.active
                            ? "Aktiv" : "Gesperrt"}
                        </td>
                      </tr>
                    ))}

                    {!audit.length && (
                      <tr>
                        <td colSpan={5}>
                          Noch keine Änderungen vorhanden.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === "visits" && <VisitSettings />}
          {tab === "offers" && <OfferSettings />}
          {tab === "easytec" && <EasyTecSettings />}
          {tab === "backup" && <BackupSettings />}
          {tab === "brand" && <BrandSettings />}
          {tab === "modules" && <ModuleSettings />}

          {tab === "system" && (
            <section className="card">
              <h2>Systeminformationen</h2>

              {[
                ["PostgreSQL", "Verbunden"],
                ["Microsoft Entra ID", "Verbunden"],
                ["EasyTec", "Eingerichtet"],
                ["Microsoft Graph", "Geplant"],
                ["Kendox", "Geplant"],
                ["STARFACE", "Geplant"]
              ].map(([name, status]) => (
                <div className="integration-row" key={name}>
                  <strong>{name}</strong>
                  <span className={
                    status === "Verbunden"
                      ? "badge active-badge"
                      : "badge neutral-badge"
                  }>
                    {status}
                  </span>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </>
  );
}
