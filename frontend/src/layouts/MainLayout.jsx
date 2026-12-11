import {api} from "../services/api";
import {useAuth} from "../auth/AuthContext";
import Notifications from "../components/Notifications";
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { Menu, X, LayoutDashboard, Building2, ListTodo, Star } from "lucide-react";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
export default function MainLayout() {
 const {user}=useAuth();
 useEffect(()=>{let stopped=false,running=false;async function tick(){if(stopped||running)return;running=true;try{await api.presence()}catch{}finally{running=false}}tick();const timer=setInterval(tick,30000);window.addEventListener('focus',tick);return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',tick)}},[user.id]);
 const [open,setOpen]=useState(false); const location=useLocation(); const trigger=useRef(null); const close=useRef(null);
 useEffect(()=>{setOpen(false)},[location.key]);
 useEffect(()=>{if(!open)return;close.current?.focus();const key=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[open]);
 return <div className={'app-layout'+(open?' mobile-open':'')}>
 <button className="mobile-shade" aria-label="Menü schließen" onClick={()=>{setOpen(false);trigger.current?.focus()}} />
 <Sidebar onNavigate={()=>setOpen(false)} closeRef={close} onClose={()=>{setOpen(false);trigger.current?.focus()}} />
 <div className="main-layout"><div className="mobile-top"><button ref={trigger} aria-expanded={open} aria-controls="crm-sidebar" onClick={()=>setOpen(v=>!v)}><Menu size={23}/> Menü</button><strong>KH-CRM</strong></div><Header/><Notifications/><main className="main-content"><Outlet/></main></div>
 <nav className="mobile-bottom" aria-label="Schnellnavigation">{[["/",LayoutDashboard,"Start"],["/workplace",Star,"Arbeitsplatz"],["/customers",Building2,"Kunden"],["/tasks",ListTodo,"Aufgaben"]].map(([path,Icon,label])=><NavLink key={path} to={path} end={path==='/'}><Icon size={21}/><span>{label}</span></NavLink>)}<button onClick={()=>setOpen(v=>!v)} aria-expanded={open}><Menu size={21}/><span>Mehr</span></button></nav>
 </div>;
}
