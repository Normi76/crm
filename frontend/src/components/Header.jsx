import ThemeSwitch from "./ThemeSwitch";
import { CircleUserRound, LogOut } from "lucide-react";
import { useAuth, roleNames } from "../auth/AuthContext";

export default function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="header">
      <div className="header-title">
        Customer Relationship Management
      </div>

      <div className="header-actions">
        <ThemeSwitch />
        <div className="user-info">
          <CircleUserRound size={30} />
          <div>
            <strong>{user.display_name}</strong>
            <small>
              {roleNames[user.role] || user.role}
            </small>
          </div>
        </div>

        <button
          className="icon-button"
          title="Abmelden"
          aria-label="Abmelden"
          onClick={logout}
        >
          <LogOut size={20} />
        </button>
      </div>
    </header>
  );
}
