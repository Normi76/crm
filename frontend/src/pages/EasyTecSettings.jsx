import { useEffect, useState } from "react";

import {
    Database,
    RefreshCw,
    Eye,
    Plug,
    ShieldCheck
} from "lucide-react";

import { api } from "../services/api";

import "./EasyTecSettings.css";
import EasyTecSchedule from './EasyTecSchedule';

export default function EasyTecSettings() {
    const [status, setStatus] = useState(null);
    const [connection, setConnection] = useState(null);
    const [preview, setPreview] = useState(null);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    async function load() {
        setStatus(await api.easytecStatus());
    }

    useEffect(() => {
        load().catch(err => setError(err.message));
    }, []);

    async function run(action) {
        setBusy(action);
        setError("");
        setMessage("");

        try {
            if (action === "test") {
                setConnection(null);
                setConnection(await api.easytecTest());
                setMessage("SQL-Verbindung erfolgreich.");
            }

            if (action === "preview") {
                setPreview(null);
                setPreview(await api.easytecPreview());
                setMessage("Importvorschau erstellt.");
            }

            if (action === "sync") {
                const confirmed = window.confirm(
                    "EasyTec-Stammdaten jetzt nach " +
                    "PostgreSQL importieren?"
                );

                if (!confirmed) return;

                const result = await api.easytecSync();

                setPreview(null);

                setMessage(
                    "Import abgeschlossen. " +
                    result.customersNew + " neue Kunden, " +
                    result.customersChanged + " geänderte Kunden."
                );
            }

            await load();

        } catch (err) {
            setError(err.message);

            if (action === "sync") {
                setPreview(null);
            }

            await load().catch(() => {});

        } finally {
            setBusy("");
        }
    }

    const format = value =>
        Number(value || 0).toLocaleString("de-DE");

    return (
        <div className="easytec-page">
            <section className="card">
                <div className="easytec-heading">
                    <Database size={30} />

                    <div>
                        <h2>EasyTec ERP</h2>
                        <p>KH-SQL2\EASYTEC · tecnt</p>
                    </div>
                </div>

                <div className="easytec-security">
                    <ShieldCheck size={22} />
                    <div>
                        <strong>Lesender Programmzugriff</strong>
                        <p>
                            Ausschließlich SELECT auf EasyTec.
                            Schreibzugriffe erfolgen nur
                            in PostgreSQL.
                        </p>
                    </div>
                </div>

                <div className="easytec-grid">
                    <div className="easytec-stat">
                        <span>Kunden in EasyTec</span>
                        <strong>
                            {connection
                                ? format(connection.customer_count)
                                : preview
                                    ? format(preview.customersTotal)
                                    : "–"}
                        </strong>
                    </div>

                    <div className="easytec-stat">
                        <span>Importierte Kunden</span>
                        <strong>
                            {format(status?.customers)}
                        </strong>
                    </div>

                    <div className="easytec-stat">
                        <span>Importierte Kontakte</span>
                        <strong>
                            {format(status?.contacts)}
                        </strong>
                    </div>

                    <div className="easytec-stat">
                        <span>Automatische Synchronisierung</span>
                        <strong>{status?.automatic ? "Aktiviert" : "Deaktiviert"}</strong>
                    </div>
                </div>

                <div className="easytec-actions">
                    <button
                        className="primary-button"
                        disabled={!!busy}
                        onClick={() => run("test")}
                    >
                        <Plug size={18} />
                        Verbindung testen
                    </button>

                    <button
                        className="primary-button"
                        disabled={!!busy}
                        onClick={() => run("preview")}
                    >
                        <Eye size={18} />
                        Importvorschau
                    </button>

                    <button
                        className="primary-button"
                        disabled={
                            !!busy ||
                            status?.running
                        }
                        onClick={() => run("sync")}
                    >
                        <RefreshCw size={18} />
                        Jetzt synchronisieren
                    </button>
                </div>

                {busy && (
                    <p className="muted">
                        Vorgang wird ausgeführt ...
                    </p>
                )}

                {error && (
                    <div className="settings-error">
                        {error}
                    </div>
                )}

                {message && (
                    <div className="settings-success">
                        {message}
                    </div>
                )}
            </section>

            <EasyTecSchedule onSaved={load} />
            {preview && (
                <section className="card">
                    <h2>Importvorschau</h2>{preview.contactDeactivationSkipped && <p>Schutz aktiv: Kontaktdeaktivierung wegen auffälliger Datenmenge übersprungen.</p>}

                    <div className="easytec-grid">
                        {[
                            ["Kunden gesamt",
                                preview.customersTotal],
                            ["Neue Kunden",
                                preview.customersNew],
                            ["Geänderte Kunden",
                                preview.customersChanged],
                            ["Unveränderte Kunden",
                                preview.customersUnchanged],
                            ["Ansprechpartner gesamt",
                                preview.contactsTotal],
                            ["Neue Ansprechpartner",
                                preview.contactsNew],
                            ["Geänderte Ansprechpartner",
                                preview.contactsChanged],
                            ["Kontakte deaktiviert",preview.contactsDeactivated],
                            ["Kontakte reaktiviert",preview.contactsReactivated],
                            ["Kundenkonflikte",
                                preview.customersConflicts],
                            ["Kontaktkonflikte",
                                preview.contactsConflicts]
                        ].map(([label, value]) => (
                            <div
                                className="easytec-stat"
                                key={label}
                            >
                                <span>{label}</span>
                                <strong>{format(value)}</strong>
                            </div>
                        ))}
                    </div>

                    {!!preview.conflicts?.length && (
                        <>
                            <h3>Übersprungene Kunden</h3>

                            <div className="table-wrapper">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Kundennummer</th>
                                            <th>Firma</th>
                                            <th>Grund</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {preview.conflicts.map(
                                            item => (
                                                <tr key={item.number}>
                                                    <td>
                                                        {item.number}
                                                    </td>
                                                    <td>
                                                        {item.company}
                                                    </td>
                                                    <td>
                                                        {item.reason}
                                                    </td>
                                                </tr>
                                            )
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}

                    <p className="muted">
                        Die Vorschau verändert keine Daten.
                        Beim Import werden Konflikte übersprungen.
                        Die Daten werden vor dem Import erneut gelesen.
                    </p>
                </section>
            )}

            <section className="card">
                <h2>Synchronisierungsprotokoll</h2>

                <div className="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Zeitpunkt</th><th>Auslöser</th><th>Laufzeit</th>
                                <th>Status</th>
                                <th>Neue Kunden</th>
                                <th>Geänderte Kunden</th>
                                <th>Neue Kontakte</th><th>Deaktiviert</th><th>Reaktiviert</th>
                                <th>Fehler</th>
                            </tr>
                        </thead>

                        <tbody>
                            {status?.logs?.map(item => (
                                <tr key={item.id}>
                                    <td>
                                        {new Date(
                                            item.started_at
                                        ).toLocaleString("de-DE")}
                                    </td>

                                    <td>{item.user_id == null ? 'Automatisch' : 'Manuell'}</td>
                                    <td>{item.finished_at ? Math.round((new Date(item.finished_at)-new Date(item.started_at))/1000)+' s' : '–'}</td>
                                    <td>
                                        {{
                                            success: "Erfolgreich",
                                            error: "Fehler",
                                            running: "Laufend"
                                        }[item.status] || item.status}
                                    </td>

                                    <td>
                                        {format(
                                            item.statistics?.customersNew
                                        )}
                                    </td>

                                    <td>
                                        {format(
                                            item.statistics?.customersChanged
                                        )}
                                    </td>

                                    <td>
                                        {format(
                                            item.statistics?.contactsNew
                                        )}
                                    </td>

                                    <td>{format(item.statistics?.contactsDeactivated)}</td><td>{format(item.statistics?.contactsReactivated)}</td>
                                    <td>
                                        {item.error_message || (item.statistics?.contactDeactivationSkipped ? "Kontaktdeaktivierung übersprungen (Mengenschutz)" : "–")}
                                    </td>
                                </tr>
                            ))}

                            {!status?.logs?.length && (
                                <tr>
                                    <td colSpan={10}>
                                        Noch kein Import durchgeführt.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
