import {invoiceType, invoiceAmount} from '../services/invoiceRevenue.js';
import {offerSource} from '../services/offerCalculation.js';
import sql from 'mssql';
import pool from '../database/pool.js';
import { openEasyTec } from '../database/easytec.js';
import { requireRole } from '../middleware/auth.js';
import validateId from '../middleware/validateId.js';
const definitions = {
 offers: {table:'ETAngProjekt', customer:'adrenr', date:'erfdatum', number:'projektnummer', search:'projekt', fields:'projektnummer AS number, LTRIM(RTRIM(adrenr)) AS customer_number, projekt AS project, erfdatum AS date, wert AS amount, VerantwortlichId AS owner, statusid AS status, CONVERT(varchar(10),aufstatusdatum,23) AS commissionedDate, DATEDIFF(day,erfdatum,GETDATE()) AS ageDays, relevant AS versionRelevant, familyCount AS versionCount, commissionedCount AS commissionedCount, category AS offerCategory, baseNumber AS baseNumber, ruleKey AS ruleKey, revision AS offerRevision', order:'projektnummer'},
 orders: {table:'ETAufProjekt', customer:'adrenr', date:'erfdatum', number:'projektnummer', search:'projekt', fields:'projektnummer AS number, projekt AS project, erfdatum AS date, wert AS amount, VerantwortlichId AS owner, AufErledigt AS completed, StornoDatum AS cancelled', order:'projektnummer'},
 invoices: {table:'ETOffenePosten', customer:'kundennr', date:'belegdatum', number:'rechnung', search:'auftrag', fields:'rechnung AS number, auftrag AS project, belegdatum AS date, wert_netto AS original, endwert_netto AS amount, endwert_brutto AS gross, rechnungstyp AS type, rechnungsart AS kind, rg_status AS status, offener_posten AS openFlag', order:'rechnung, auftrag'}
};
export function registerCustomerBusiness(router) {
 router.get('/:id/business/:kind', requireRole('admin','sales','gf'), validateId, async (req,res) => {
  res.set('Cache-Control','no-store');
  const kind=req.params.kind;
  if (kind !== 'history' && !Object.hasOwn(definitions,kind)) return res.status(404).json({error:'Unbekannter Bereich'});
  const page=Number(req.query.page ?? 1), year=Number(req.query.year ?? 0);
  const search=String(req.query.search ?? '').trim().slice(0,100);
  if (!Number.isSafeInteger(page)||page<1||page>10000||!Number.isInteger(year)||(year!==0&&(year<1900||year>2100))) return res.status(400).json({error:'Ungültiger Filter'});
  const customer=await pool.query('SELECT customer_number, source FROM customers WHERE id=$1',[req.recordId]);
  if (!customer.rowCount || customer.rows[0].source!=='easytec') return res.status(404).json({error:'Kein EasyTec-Kunde'});
  let connection;
  try {
   connection=await openEasyTec();
   const request=connection.request().input('customer',sql.VarChar(50),customer.rows[0].customer_number).input('cid',sql.VarChar(10),'3').input('conid',sql.VarChar(10),'~').input('cgid',sql.VarChar(10),'~');
   const scope='CONID=@conid AND CID=@cid AND CGID=@cgid';
   if(kind==='history') {
    const result=await request.query(`SELECT YEAR(belegdatum) AS year, COUNT(*) AS count, SUM(${invoiceAmount}) AS amount FROM dbo.ETOffenePosten WHERE kundennr=@customer AND ${scope} AND ${invoiceType} GROUP BY YEAR(belegdatum) ORDER BY YEAR(belegdatum)`);
    return res.json({rows:result.recordset});
   }
   const d=definitions[kind];
   request.input('year',sql.Int,year).input('search',sql.NVarChar(210),'%'+search.replace(/[~%_\[]/g,c=>'~'+c)+'%').input('offset',sql.Int,(page-1)*50);
   let where=`${d.customer}=@customer AND ${scope} AND (@year=0 OR YEAR(${d.date})=@year) AND (${d.number} LIKE @search ESCAPE '~' OR ${d.search} LIKE @search ESCAPE '~')`;
   let source=`dbo.${d.table}`;
   if(kind==='invoices') where+=' AND '+invoiceType;
   if(kind==='offers') {
    source=await offerSource(request,`adrenr=@customer AND ${scope}`);
    const base=String(req.query.base??''); if(base&&!/^\d{9}$/.test(base))return res.status(400).json({error:'Ungültige Stammnummer'}); request.input('base',sql.VarChar(9),base); where+=" AND (@base='' OR baseNumber=@base)";
     const category=String(req.query.category??''); if(category&&!['base','revision','addition','separate','exclude','review'].includes(category))return res.status(400).json({error:'Ungültige Angebotsart'}); request.input('category',sql.VarChar(20),category); where+=" AND (@category='' OR category=@category)"; if(req.query.versions!=='all')where+=' AND relevant=1';
    const filter=String(req.query.offerStatus??'all'), owner=String(req.query.owner??'').trim().slice(0,100);
    const conditions={all:'',commissioned:' AND aufstatusdatum IS NOT NULL',pending:' AND aufstatusdatum IS NULL',age30:' AND aufstatusdatum IS NULL AND DATEDIFF(day,erfdatum,GETDATE())>=30',age60:' AND aufstatusdatum IS NULL AND DATEDIFF(day,erfdatum,GETDATE())>=60'};
    if(!Object.hasOwn(conditions,filter))return res.status(400).json({error:'Ungültiger Angebotsfilter'});
    request.input('owner',sql.NVarChar(100),owner);
    where+=conditions[filter]+" AND (@owner='' OR VerantwortlichId=@owner)";
   }
   const result=await request.query(`SELECT COUNT(*) AS total, SUM(${kind==='offers'?'CASE WHEN relevant=1 THEN wert ELSE 0 END':'NULLIF(0,0)'}) AS totalAmount, ${kind==='offers'?'SUM(CASE WHEN relevant=1 THEN 1 ELSE 0 END)':'COUNT(*)'} AS relevantCount FROM ${source} WHERE ${where}; SELECT ${d.fields} FROM ${source} WHERE ${where} ORDER BY ${d.date} DESC, ${d.order} DESC OFFSET @offset ROWS FETCH NEXT 50 ROWS ONLY;`);
   res.json({total:result.recordsets[0][0].total,totalAmount:result.recordsets[0][0].totalAmount,relevantCount:result.recordsets[0][0].relevantCount??0,rows:result.recordsets[1],page});
  } catch(error) {
   console.error('EasyTec business:',error.message);
   res.status(503).json({error:'EasyTec-Belegdaten derzeit nicht verfügbar.'});
  } finally { if(connection) await connection.close().catch(()=>{}); }
 });
}
