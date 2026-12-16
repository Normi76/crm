import {Component, lazy, Suspense} from "react";
import {Link, useLocation} from "react-router-dom";

// A failure in the prospect module must not unmount the authenticated CRM.
const Prospects = lazy(() => import("../pages/Prospects"));

class ProspectBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch(error, info) {
    console.error("KH-CRM Interessenten:", error, info.componentStack);
  }
  render() {
    if (this.state.failed) return <section className="card" role="alert">
      <h2>Interessentenverwaltung konnte nicht geladen werden</h2>
      <p>Die anderen CRM-Bereiche bleiben verfügbar. Technische Details stehen in der Browserkonsole.</p>
      <Link to="/">Zur Startseite</Link>{" · "}
      <button type="button" onClick={() => window.location.reload()}>Seite neu laden</button>
    </section>;
    return this.props.children;
  }
}

export default function ProspectRoute() {
  const location = useLocation();
  return <ProspectBoundary key={location.pathname}>
    <Suspense fallback={<p role="status">Interessentenverwaltung wird geladen …</p>}>
      <Prospects />
    </Suspense>
  </ProspectBoundary>;
}
