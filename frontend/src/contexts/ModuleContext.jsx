import {createContext,useContext,useEffect,useState,useRef,useCallback} from "react";
import {api} from "../services/api";
const Context=createContext(null);
export function ModuleProvider({children}) {
 const [modules,setModules]=useState({});
 const [error,setError]=useState("");
 const [ready,setReady]=useState(false);
 const seq=useRef(0);
 const refresh=useCallback(async()=>{
   const id=++seq.current;
   try {const data=await api.getModules();if(id===seq.current){setModules(data);setError("");setReady(true);}}
   catch(e){if(id===seq.current){setModules({});setError(e.message);setReady(true);}}
 },[]);
 useEffect(()=>{refresh();const timer=setInterval(refresh,30000);window.addEventListener("focus",refresh);return()=>{++seq.current;clearInterval(timer);window.removeEventListener("focus",refresh);};},[refresh]);
 async function save(key,enabled){await api.saveModule(key,enabled);await refresh();}
 return <Context.Provider value={{modules,error,ready,refresh,save}}>{children}</Context.Provider>;
}
export function useModules(){return useContext(Context);}
