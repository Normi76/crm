import { Construction } from "lucide-react";

export default function Placeholder({ title }) {
  return (
    <>
      <div className="page-heading">
        <h1>{title}</h1>
        <p>KH-CRM Modul</p>
      </div>

      <section className="card placeholder">
        <Construction size={48} />
        <h2>Modul in Vorbereitung</h2>
        <p>
          Dieser Bereich wird in einer späteren
          Entwicklungsphase integriert.
        </p>
      </section>
    </>
  );
}
