import ProspectRoute from "./components/ProspectRoute";
import PurchaseCockpit from "./pages/PurchaseCockpit";
import Suppliers from "./pages/Suppliers";
import OutlookContacts from "./pages/OutlookContacts";
import { ModuleProvider } from "./contexts/ModuleContext";
import OfferFollowups from "./pages/OfferFollowups";
import Campaigns from "./pages/Campaigns";
import Workplace,{WorkplaceProvider} from "./components/Workplace";
import Visits from "./pages/Visits";
import Documents from "./pages/Documents";
import CustomerDevelopment from "./pages/CustomerDevelopment";
import ServiceCockpit from "./pages/ServiceCockpit";
import Reports from "./pages/Reports";
import PhonePage from "./pages/PhonePage";
import GraphCalendar from "./pages/GraphCalendar";
import GraphMail from "./pages/GraphMail";
import Activities from "./pages/Activities";
import {
  BrowserRouter,
  Routes,
  Route
} from "react-router-dom";

import MainLayout from "./layouts/MainLayout";
import Sales from "./pages/Sales";
import Tasks from "./pages/Tasks";
import Dashboard from "./pages/Dashboard";
import Customers from "./pages/Customers";
import CustomerDetail from "./pages/CustomerDetail";
import Contacts from "./pages/Contacts";
import Settings from "./pages/Settings";
import Placeholder from "./pages/Placeholder";

export default function App() {
  return (
    <BrowserRouter><ModuleProvider><WorkplaceProvider>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<Dashboard />} /><Route path="workplace" element={<Workplace/>}/>

          <Route path="suppliers" element={<Suppliers/>}/>
          <Route path="purchase" element={<PurchaseCockpit/>}/>
          <Route path="prospects" element={<ProspectRoute/>}/>
          <Route path="prospects/:number" element={<ProspectRoute/>}/>
          <Route path="customers" element={<Customers />} />
          <Route path="customer-development" element={<CustomerDevelopment />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="contacts" element={<Contacts />} />
          <Route path="outlook-contacts" element={<OutlookContacts />} />

          <Route path="sales" element={<Sales />} />
          <Route path="offer-followups" element={<OfferFollowups/>}/>
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="activities" element={<Activities />} />
          <Route path="visits" element={<Visits />} />
          <Route path="calendar" element={<GraphCalendar />} />
          <Route path="phone" element={<PhonePage />} />
          <Route path="emails" element={<GraphMail />} />
          <Route path="service" element={<ServiceCockpit />} />
          <Route path="documents" element={<Documents />} />
          <Route path="reports" element={<Reports />} />

          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Placeholder title="Seite nicht gefunden" />} />
        </Route>
      </Routes>
    </WorkplaceProvider></ModuleProvider></BrowserRouter>
  );
}
