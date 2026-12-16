import CompanyLogo from "../components/CompanyLogo";
import { AuthContext } from "./AuthContext";
import {
  useEffect,
  useState
} from "react";

import {
  ShieldCheck,
  LogOut,
  LockKeyhole,
  RefreshCw
} from "lucide-react";

import {
  authReady,
  login,
  logout,
  getAccessToken,
  recoverLogin
} from "./msal";

import "./auth.css";

function withDeadline(promise, ms, message) {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));
}
let profileRequest = null;
async function loadProfile() {
  if (profileRequest) return profileRequest;
  profileRequest = (async () => {
    const token = await withDeadline(getAccessToken(),45000,"Microsoft-Token konnte nicht rechtzeitig abgerufen werden. Bitte Anmeldung erneuern.");
    for (let attempt = 0; attempt < 3; attempt++) {
      let response, data;
      const signal = AbortSignal.timeout(15000);
      try {
        response = await fetch('/api/auth/me', {
          cache: 'no-store', signal,
          headers: { Authorization: `Bearer ${token}` }
        });
        data = await response.json().catch(error=>{if(signal.aborted)throw error;return null;});
      } catch (error) {
        if (signal.aborted) throw new Error("CRM-Profilabfrage: Backend antwortet nicht innerhalb von 15 Sekunden.");
        if (attempt === 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
        continue;
      }
      if ([502, 503, 504].includes(response.status) && attempt < 2) {
        await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
        continue;
      }
      if (!response.ok || !data) throw new Error(data?.error || `CRM-Anmeldung: HTTP ${response.status}`);
      return data;
    }
  })().finally(() => { profileRequest = null; });
  return profileRequest;
}

export default function AuthGate({ children }) {
  const [account, setAccount] = useState(null);
  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        const activeAccount = await withDeadline(authReady,45000,"Microsoft-Anmeldung antwortet nicht rechtzeitig. CRM in einem neuen privaten Browserfenster öffnen.");

        if (cancelled) return;

        setAccount(activeAccount);

        if (!activeAccount) return;

        const data = await loadProfile();

        if (!cancelled) {
          setUser(data);
        }

      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handler = event => setError(event.detail);
    window.addEventListener('kh-auth-recovery', handler);
    return () => window.removeEventListener('kh-auth-recovery', handler);
  }, []);

  async function handleRecovery() {
    if (signingIn) return;
    if (user && !window.confirm('Erneute Anmeldung lädt das CRM neu. Nicht gespeicherte Eingaben können verloren gehen. Fortfahren?')) return;
    setSigningIn(true);
    setError('');
    try { await recoverLogin(); }
    catch (err) { setError(err.message); setSigningIn(false); }
  }

  async function handleLogin() {
    if (signingIn) return;
    setSigningIn(true);
    setError("");

    try {
      await (error ? recoverLogin() : login());
    } catch (err) {
      setError(err.message);
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    try {
      await logout();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <ShieldCheck size={48} />
          <h2>KH-CRM</h2>
          <p>Anmeldung wird überprüft ...</p>
        </div>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="auth-page">
        <div className="auth-card">

          <div className="auth-logo">
            <ShieldCheck size={38} />
          </div>

          <CompanyLogo />
          <h1>KH-CRM</h1>

          <p className="auth-company">
            Klebs + Hartmann
          </p>

          <p className="auth-description">
            Zentrales Kundenmanagement
          </p>

          <button
            className="microsoft-login"
            onClick={handleLogin}
            disabled={signingIn}
          >
            <span className="ms-logo">
              <i></i><i></i><i></i><i></i>
            </span>

            {signingIn ? "Anmeldung läuft ..." : "Mit Microsoft anmelden"}
          </button>

          {error && (
            <p className="auth-error">
              {error}
            </p>
          )}

          <small>
            Anmeldung mit Ihrem Firmenkonto
          </small>

        </div>
      </div>
    );
  }

  if (!user || !user.active) {
    return (
      <div className="auth-page">
        <div className="auth-card">

          <div className="auth-logo">
            <LockKeyhole size={38} />
          </div>

          <h2>
            {error
              ? "Anmeldung fehlgeschlagen"
              : "Zugriff noch nicht freigegeben"}
          </h2>

          <p>{account.name}</p>
          <p>{account.username}</p>

          {error ? (
            <p className="auth-error">
              {error}
            </p>
          ) : (
            <p>
              Ihr Microsoft-Konto wurde erkannt.
              Der CRM-Administrator muss Ihren
              Zugang noch freischalten.
            </p>
          )}

          <button
            className="microsoft-login"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={18} />
            Erneut überprüfen
          </button>

          {error && <button className="microsoft-login" disabled={signingIn} onClick={handleRecovery}>Microsoft-Anmeldung erneuern</button>}

          <button
            className="auth-secondary"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            Abmelden
          </button>

        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{
      user,
      logout: handleLogout
    }}>
      {error && (
        <p className="auth-error" role="alert">
          {error} <button type="button" disabled={signingIn} onClick={handleRecovery}>Erneut anmelden</button>
        </p>
      )}
      {children}
    </AuthContext.Provider>
  );
}
