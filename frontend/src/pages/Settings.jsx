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

              <p className="muted">
                Neue Benutzer erscheinen nach ihrer ersten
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
