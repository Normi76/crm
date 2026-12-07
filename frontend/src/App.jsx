import AuthGate from "./auth/AuthGate";
import CrmApp from "./CrmApp";

export default function App() {
  return (
    <AuthGate>
      <CrmApp />
    </AuthGate>
  );
}
