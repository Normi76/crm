import sql from 'mssql';
import pool from '../database/pool.js';
import {openEasyTec} from '../database/easytec.js';
import validateId from '../middleware/validateId.js';
import {requireRole} from '../middleware/auth.js';
const scope="CID='3' AND CONID='~' AND CGID='~' AND kunde=@customer AND (beleg_geloescht IS NULL OR beleg_geloescht=0)";
// Plain-text preview, not a full RTF renderer.
function plain(value) {
 if(value==null)return '';
 let s=Buffer.isBuffer(value)?new TextDecoder('windows-1252').decode(value):String(value);
 s=s.replace(/\0/g,'');
 if(!s.trimStart().startsWith('{\\rtf'))return s.trim();
 const stack=[]; let skip=false, uc=1, fallback=0, out='';
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(c==='{'){stack.push([skip,uc]);continue;}
  if(c==='}'){[skip,uc]=stack.pop()||[false,1];continue;}
  if(c==='\\'){
   const m=/^([a-z]+)(-?\d+)? ?/i.exec(s.slice(i+1));
   if(m){i+=m[0].length;const w=m[1],n=Number(m[2]);
    if(['fonttbl','colortbl','stylesheet','info','pict','object','header','footer','filetbl','listtable','listoverridetable'].includes(w))skip=true;
    if(w==='bin'&&n>0){i+=n;continue;}
    if(w==='uc'&&Number.isInteger(n))uc=Math.max(0,n);
    if(!skip){if(w==='u'&&Number.isFinite(n)){out+=String.fromCharCode(n&65535);fallback=uc;}else if(w==='par'||w==='line')out+='\n';else if(w==='tab')out+='\t';}
    continue;
   }
   const x=s[++i]; if(x==='*'){skip=true;continue;}
   let v=x;
   if(x==="'"){v=new TextDecoder('windows-1252').decode(Uint8Array.of(parseInt(s.slice(i+1,i+3),16)));i+=2;}
   else if(x==='~')v=' ';else if(!['\\','{','}'].includes(x))continue;
   if(fallback>0)fallback--;else if(!skip)out+=v;
  }else if(c!=='\r'&&c!=='\n'){if(fallback>0)fallback--;else if(!skip)out+=c;}
 }
 return out.trim();
}
function handler(action){return async(req,res)=>{
 res.set('Cache-Control','no-store');
 const customer=await pool.query('SELECT customer_number FROM customers WHERE id=$1 AND source=$2',[req.recordId,'easytec']);
 if(!customer.rowCount)return res.status(404).json({error:'Kein EasyTec-Kunde'});
 let connection;
 try{connection=await openEasyTec();await action(req,res,connection.request().input('customer',sql.VarChar(50),customer.rows[0].customer_number));}
 catch(e){console.error('EasyTec service:',e.message);res.status(503).json({error:'Kundendienst derzeit nicht verfügbar.'});}
 finally{if(connection)await connection.close().catch(()=>{});}
};}
export function registerCustomerService(router){
 const roles=requireRole('admin','sales','gf','service','reader','user','purchase');
 router.get('/:id/service',roles,validateId,handler(async(req,res,r)=>{
 const page=Number(req.query.page??1),year=Number(req.query.year??0),kind=String(req.query.kind??''),search=String(req.query.search??'').trim().slice(0,100);
 if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(year)||(year!==0&&(year<1900||year>2100))||!['','RG','RAP','LS','ANG','AUF','GUT','BBS','STO','ZA','BV','GAR'].includes(kind))return res.status(400).json({error:'Ungültiger Filter'});
 r.input('year',sql.Int,year).input('kind',sql.VarChar(10),kind).input('search',sql.NVarChar(210),'%'+search.replace(/[~%_\[]/g,c=>'~'+c)+'%').input('offset',sql.Int,(page-1)*50);
 const filter=`${scope} AND NULLIF(LTRIM(RTRIM(beleg)),'') IS NOT NULL AND (@year=0 OR YEAR(belegdatum)=@year) AND (@kind='' OR belegart=@kind) AND (beleg LIKE @search ESCAPE '~' OR betreff LIKE @search ESCAPE '~')`;
 const result=await r.query(`SELECT COUNT(DISTINCT beleg) AS total FROM dbo.ETkdienst_kopf WHERE ${filter}; SELECT beleg AS number, MAX(belegdatum) AS date, MAX(CONVERT(nvarchar(500),betreff)) AS subject, COUNT(*) AS count FROM dbo.ETkdienst_kopf WHERE ${filter} GROUP BY beleg ORDER BY MAX(belegdatum) DESC, beleg DESC OFFSET @offset ROWS FETCH NEXT 50 ROWS ONLY;`);
 res.json({total:result.recordsets[0][0].total,rows:result.recordsets[1]});
 }));
 router.get('/:id/service/details',roles,validateId,handler(async(req,res,r)=>{
 const number=String(req.query.number??'');if(!number||number.length>100)return res.status(400).json({error:'Ungültige Belegnummer'});
 r.input('number',sql.VarChar(100),number);
 const amount=['admin','sales','gf'].includes(req.user.role)?', gesamtwert AS amount':'';
 const result=await r.query(`SELECT belegart AS kind, belegdatum AS date, betreff AS subject, beschreibung AS description, rechnung AS invoice, projektnummer AS project, beleg_fakturiert AS billed, arbeitsstatus AS status ${amount} FROM dbo.ETkdienst_kopf WHERE ${scope} AND beleg=@number ORDER BY belegdatum DESC, belegart`);
 res.json(result.recordset.map(row=>({...row,description:plain(row.description)})));
 }));
}
