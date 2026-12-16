import {useEffect} from "react";
import {api} from "../services/api";
import {setBrand} from "../services/companyBrand";
import CompanyLogo from "./CompanyLogo";
import { useModules } from "../contexts/ModuleContext";
import { Target } from "lucide-react";
import { CRM_VERSION } from "../crmVersion";
import { PhoneCall } from "lucide-react";
import { Activity } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Star,
  Building2, Truck,
  TrendingUp,
  Users,
  Handshake,
  ListTodo,
  CalendarDays,
  Mail,
  Wrench,
  FolderOpen,
  ChartNoAxesColumn,
  Settings,
  Layers
} from "lucide-react";

const navigation = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "Mein Arbeitsplatz", path: "/workplace", icon: Star },
  { name: "Interessenten", path: "/prospects", icon: Users },
  { name: "Kunden", path: "/customers", icon: Building2 },
  { name: "Lieferanten", path: "/suppliers", icon: Truck },
  { name: "Einkaufscockpit", path: "/purchase", icon: ChartNoAxesColumn },
  { name: "Kundenentwicklung", path: "/customer-development", icon: TrendingUp },
  { name: "Kontakte", path: "/contacts", icon: Users },
  { name: "Outlook-Geschäftskontakte", path: "/outlook-contacts", icon: Users },
  { name: "Vertrieb", path: "/sales", icon: Handshake },
  { name: "Angebotswiedervorlage", path: "/offer-followups", icon: ListTodo },
  { name: "Vertriebskampagnen", path: "/campaigns", icon: Target },
  { name: "Aufgaben", path: "/tasks", icon: ListTodo },
  { name: "Aktivitäten", path: "/activities", icon: Activity },
  { name: "Besuchsplanung", path: "/visits", icon: CalendarDays },
  { name: "Kalender", path: "/calendar", icon: CalendarDays },
  { name: "Telefonie", path: "/phone", icon: PhoneCall },
  { name: "E-Mails", path: "/emails", icon: Mail },
  { name: "Service", path: "/service", icon: Wrench },
  { name: "Dokumente", path: "/documents", icon: FolderOpen },
  { name: "Auswertungen", path: "/reports", icon: ChartNoAxesColumn },
  { name: "Einstellungen", path: "/settings", icon: Settings }
];

export default function Sidebar({onNavigate,closeRef,onClose}) {
  const { user } = useAuth();
  const { modules } = useModules();
  useEffect(()=>{const load=()=>api.getCompanyBrand().then(setBrand).catch(()=>{});load();window.addEventListener("focus",load);return()=>window.removeEventListener("focus",load);},[]);
  return (
    <aside className="sidebar" id="crm-sidebar">
      <button className="mobile-close" ref={closeRef} onClick={onClose}>Menü schließen ×</button>
      <div style={{padding:"10px 12px"}}><CompanyLogo /></div>
      <div className="brand">
        <Layers size={32} />
        <div>
          <strong>KH-CRM</strong>
          <small>Klebs + Hartmann</small>
        </div>
      </div>

      <div className="nav-heading">ARBEITSPLATZ</div>

      <nav>
        {navigation.filter(item => {
          if (["/suppliers","/purchase"].includes(item.path)) return modules.suppliers === true && ["admin","gf","purchase"].includes(user.role);
          if (item.path === "/prospects") return modules.outlook_contacts === true && ["admin","sales","gf"].includes(user.role);
          if (item.path === "/outlook-contacts") return modules.outlook_contacts === true;
          if (item.path === "/offer-followups") return modules.offer_followups === true && ["admin","sales","gf"].includes(user.role);
          if (item.path === "/campaigns") return modules.sales_campaigns === true && ["admin","sales","gf"].includes(user.role);
          if (item.path === "/service") return ["admin", "sales", "gf", "service"].includes(user.role);
          if (item.path === "/settings")
            return user.role === "admin";

          if (["/sales", "/reports", "/customer-development", "/visits"].includes(item.path))
            return ["admin", "sales", "gf"].includes(user.role);

          return true;
        }).map(({ name, path, icon: Icon }) => (
          <NavLink
            key={path}
            onClick={onNavigate}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              `nav-link ${isActive ? "active" : ""}`
            }
          >
            <Icon size={19} />
            <span>{name}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className="status-dot"></span>
        Version {CRM_VERSION}
        <small style={{display: "block", fontSize: "11px", opacity: 0.85}}>Entwickler: Norman Kraft</small>
      </div>
    </aside>
  );
}
