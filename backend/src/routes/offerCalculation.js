import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
import {configuration,defaults,modes} from '../services/offerCalculation.js';
const router=Router();router.use(requireRole('admin'));router.use((req,res,next)=>{res.set('Cache-Control','no-store');next()});
const valid=(key,mode)=>Object.hasOwn(defaults,key)&&modes.includes(mode)&&(mode!=='revision'||['dot','dash','slash','underscore','version'].includes(key));
router.get('/',async(req,res)=>res.json(await configuration()));
router.put('/',async(req,res)=>{const {rules,overrides,revision}=req.body||{};if(!rules||Object.keys(rules).length!==Object.keys(defaults).length||!Object.entries(rules).every(([k,v])=>valid(k,v))||!Array.isArray(overrides)||overrides.length>500||!Number.isInteger(revision)||overrides.some(o=>!o||typeof o.customer!=='string'||!/^\d{1,50}$/.test(o.customer)||typeof o.base!=='string'||!/^\d{9}$/.test(o.base)||!valid(o.rule,o.mode))||new Set(overrides.map(o=>[o.customer,o.base,o.rule].join('|'))).size!==overrides.length)return res.status(400).json({error:'Ungültige oder doppelte Angebotsregel'});const r=await pool.query('UPDATE offer_calculation SET rules=$1,overrides=$2,revision=revision+1,updated_at=now() WHERE id=1 AND revision=$3 RETURNING *',[JSON.stringify(rules),JSON.stringify(overrides),revision]);if(!r.rowCount)return res.status(409).json({error:'Regeln wurden geändert. Bitte neu laden.'});res.json(r.rows[0]);});
export default router;
