import {useState,useEffect} from "react";
import {Sun,Moon,Monitor} from "lucide-react";
import {getTheme,setTheme} from "../theme";
export default function ThemeSwitch(){
 const [mode,update]=useState(getTheme);
 useEffect(()=>{const sync=()=>update(getTheme());window.addEventListener("storage",sync);return()=>window.removeEventListener("storage",sync);},[]);
 const Icon=mode==="dark"?Moon:mode==="light"?Sun:Monitor;
 return <label className="kh-theme-switch"><Icon size={18}/><select aria-label="Farbschema" title="Farbschema" value={mode} onChange={e=>{update(e.target.value);setTheme(e.target.value);}}><option value="light">Hell</option><option value="dark">Dunkel</option><option value="system">System</option></select></label>;
}
