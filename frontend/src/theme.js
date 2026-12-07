const key = "kh-crm-theme";
const media = window.matchMedia("(prefers-color-scheme: dark)");
export function getTheme(){try{const v=localStorage.getItem(key);return ["light","dark","system"].includes(v)?v:"system";}catch{return "system";}}
export function applyTheme(mode=getTheme()){document.documentElement.dataset.khTheme=mode==="system"?(media.matches?"dark":"light"):mode;}
export function setTheme(mode){try{localStorage.setItem(key,mode);}catch{} applyTheme(mode);}
applyTheme();
media.addEventListener("change",()=>applyTheme());
window.addEventListener("storage",e=>{if(e.key===key||e.key===null)applyTheme();});
