import CustomerActivity from "./CustomerActivity";
import {useAuth} from "../auth/AuthContext";
export default function CustomerDevelopment(){
 const {user}=useAuth();
 if(!["admin","sales","gf"].includes(user.role))return <section className="card">Keine ausreichende Berechtigung.</section>;
 return <><div className="page-heading"><h1>Kundenentwicklung</h1><p>Kundenbindung, Umsatzentwicklung und Rückgewinnung</p></div><CustomerActivity/></>;
}
