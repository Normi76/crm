import {useEffect} from "react";
import {setBrand} from "./services/companyBrand";
import AuthGate from "./auth/AuthGate";
import CrmApp from "./CrmApp";

export default function App() {
  useEffect(()=>{const load=()=>fetch("/api/public-brand",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setBrand).catch(()=>{});load();window.addEventListener("focus",load);return()=>window.removeEventListener("focus",load);},[]);
  return (
    <AuthGate>
      <CrmApp />
    </AuthGate>
  );
}
