import pool from '../database/pool.js';
import {syncEasyTec} from './easytecSync.js';
let timer, active, stopped=false;
async function tick(){
 if(stopped || active) return;
 active=(async()=>{
  try {
   const due=await pool.query('SELECT 1 FROM easytec_schedule WHERE id=1 AND enabled AND next_run<=now()');
   if(due.rowCount) await syncEasyTec(null,true);
  } catch(e){console.error('EasyTec Automatik:',e.message);}
 })();
 try {await active;} finally {active=null;}
}
export function startScheduler(){timer=setInterval(tick,15000);}
export async function stopScheduler(){stopped=true;clearInterval(timer);await active;}
