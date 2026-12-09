import ContactPosition from "../components/ContactPosition";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";

import { api } from "../services/api";
import useApi from "../hooks/useApi";

export default function Contacts() {
  const [search, setSearch] = useState("");

  const {
    data,
    loading,
    error
  } = useApi(api.getContacts);

  const [updates,setUpdates]=useState({});
  const contacts = (data || []).map(c=>({...c,...updates[c.id]})).filter(
    (contact) =>
      Object.values(contact)
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()) || (/^[+\d\s()./-]+$/.test(search) && search.replace(/\D/g, "").length >= 3 && [contact.phoneDisplay,contact.phoneDial,contact.mobile].some(p=>String(p||"").replace(/\D/g, "").includes(search.replace(/\D/g, ""))))
  );

  return (
    <>
      <div className="page-heading">
        <h1>Kontakte</h1>
        <p>Alle Ansprechpartner unserer Kunden</p>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="search-field">
            <Search size={19} />

            <input
              placeholder="Ansprechpartner suchen ..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />
          </div>

          <span className="muted">
            {contacts.length} Kontakte
          </span>
        </div>

        {loading && (
          <p className="muted">
            Kontakte werden geladen ...
          </p>
        )}

        {error && (
          <p role="alert" className="api-error">
            {error}
          </p>
        )}

        <div className="table-wrapper mobile-cards mobile-contacts">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Firma</th>
                <th>Funktion</th>
                <th>Telefon</th>
                <th>E-Mail</th>
              </tr>
            </thead>

            <tbody>
              {contacts.map((contact) => (
                <tr key={contact.id}>
                  <td>{contact.name}{contact.easytec_inactive_at && <div style={{color:"#dc2626"}}>Inaktiv seit {new Date(contact.easytec_inactive_at).toLocaleDateString("de-DE")}</div>}</td>

                  <td>
                    <Link
                      to={`/customers/${contact.customerId}`}
                    >
                      {contact.customer}
                    </Link>
                  </td>

                  <td><ContactPosition contact={contact} onSaved={result=>setUpdates(prev=>({...prev,[contact.id]:result}))}/></td>

                  <td>
                    {contact.phoneDial ? (
                      <a href={`tel:${contact.phoneDial}`}>
                        {contact.phoneDisplay}
                      </a>
                    ) : contact.phoneDisplay || "–"}
                  </td>

                  <td>
                    {contact.email ? (
                      <a href={`mailto:${contact.email}`}>
                        {contact.email}
                      </a>
                    ) : "–"}
                  </td>
                </tr>
              ))}

              {!loading &&
                !error &&
                contacts.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      Keine Kontakte gefunden.
                    </td>
                  </tr>
                )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
