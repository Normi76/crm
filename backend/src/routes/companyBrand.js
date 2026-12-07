import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
const router=Router();
const read=async()=> (await pool.query('SELECT data FROM company_brand WHERE id=1')).rows[0].data;
export async function publicBrand(req,res,next){try{const d=await read();res.set('Cache-Control','no-store').json({logo:d.logo,darkLogo:d.darkLogo});}catch(e){next(e);}}
router.get('/',async(req,res,next)=>{try{res.set('Cache-Control','no-store').json(await read());}catch(e){next(e);}});
function image(v){if(v==='')return v;if(typeof v!=='string'||v.length>2800000)throw Error('Logo zu groß');const m=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);if(!m)throw Error('Nur PNG/JPG');const b=Buffer.from(m[2],'base64');if(b.length>2097152||!(m[1]==='png'?b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):b[0]===255&&b[1]===216&&b[2]===255))throw Error('Ungültiges Bild');return v;}
router.put('/',requireRole('admin'),async(req,res,next)=>{let d={};try{for(const k of ['name','address','phone','email','website']){if(typeof req.body?.[k]!=='string'||req.body[k].length>500)throw Error('Ungültiges Feld: '+k);d[k]=req.body[k].trim();}d.logo=image(req.body.logo);d.darkLogo=image(req.body.darkLogo);}catch(e){return res.status(400).json({error:e.message});}try{await pool.query('UPDATE company_brand SET data=$1,updated_at=now() WHERE id=1',[JSON.stringify(d)]);res.json(d);}catch(e){next(e);}});
export default router;
