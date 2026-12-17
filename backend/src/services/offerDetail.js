// Read-only EasyTec offer projection. Never return cost/margin fields.
const decoder = new TextDecoder('windows-1252');
const skip = new Set(['fonttbl','colortbl','stylesheet','info','pict','object','objdata','datastore','themedata','listtable','listoverridetable','listtext','pntext','fldinst','generator','header','footer','filetbl','xmlnstbl','nonshppict','shppict']);
export function plainOfferText(value) {
 if(value==null)return '';
 let s=Buffer.isBuffer(value)?(value[0]===0xff&&value[1]===0xfe||value.length>=4&&value[1]===0&&value[3]===0?value.toString('utf16le').replace(/^\uFEFF/,''):decoder.decode(value)):String(value);
 s=s.replace(/\0+$/g,'');
 if(!s.trimStart().startsWith('{\\rtf'))return s.replace(/\0/g,'').trim();
 let out='',state={skip:false,uc:1},stack=[],fallback=0;
 function put(v){if(state.skip)return;if(fallback){fallback--;return;}out+=v;}
 for(let i=0;i<s.length;i++){
  const ch=s[i];
  if(ch==='{'){stack.push({...state});continue;}
  if(ch==='}'){state=stack.pop()||{skip:false,uc:1};continue;}
  if(ch==='\r'||ch==='\n'||ch==='\0')continue;
  if(ch!=='\\'){put(ch);continue;}
  const next=s[++i];
  if(next==='*'){state.skip=true;continue;}
  if(next==="'"){const h=s.slice(i+1,i+3);if(/^[0-9a-f]{2}$/i.test(h)){put(decoder.decode(Uint8Array.of(parseInt(h,16))));i+=2;}continue;}
  if(['\\','{','}'].includes(next)){put(next);continue;}
  if(next==='~'){put(' ');continue;} if(next==='_'){put('-');continue;}
  if(!/[a-z]/i.test(next||''))continue;
  const m=/^([a-z]+)(-?\d+)? ?/i.exec(s.slice(i));if(!m)continue;
  i+=m[0].length-1;const w=m[1].toLowerCase(),n=Number(m[2]);
  if(skip.has(w)){state.skip=true;continue;}
  if(w==='bin'){if(Number.isInteger(n)&&n>=0)i+=n;continue;}
  if(w==='uc'&&Number.isInteger(n)){state.uc=Math.max(0,Math.min(n,10));continue;}
  if(state.skip)continue;
  if(w==='u'&&Number.isInteger(n)){out+=String.fromCharCode((n+65536)%65536);fallback=state.uc;continue;}
  const chars={par:'\n',line:'\n',tab:'\t',page:'\n',emdash:'—',endash:'–',bullet:'•',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”'};
  if(Object.hasOwn(chars,w))put(chars[w]);
 }
 return out.replace(/\0/g,'').replace(/\n{4,}/g,'\n\n\n').trim();
}
export function canSeeInternal(role){return ['admin','gf'].includes(role);}
export function isMain(p){return Number(p.ebene)===1&&!String(p.unterdr??'').trim();}
export function summarizePositions(rows,headValue){
 const main=rows.filter(isMain),internal=rows.filter(p=>!isMain(p));
 const valid=main.length>0&&main.every(p=>p.gespreis!==null&&p.gespreis!==undefined&&Number.isSafeInteger(Math.round(Number(p.gespreis)*100)));
 const total=valid?main.reduce((sum,p)=>sum+Math.round(Number(p.gespreis)*100),0):null;const cents=Number.isSafeInteger(total)?total:null;const headerCents=headValue==null?null:Math.round(Number(headValue)*100);
 return {mainCount:main.length,internalCount:internal.length,positionSum:cents===null?null:cents/100,difference:cents===null||!Number.isSafeInteger(headerCents)?null:(headerCents-cents)/100};
}
const textField=(field,limit=65536,aggregate=false)=>`CASE WHEN DATALENGTH(${field})<=${limit}${aggregate?` AND SUM(CONVERT(bigint,COALESCE(DATALENGTH(${field}),0))) OVER()<=8388608`:''} THEN CONVERT(varbinary(max),${field}) END AS ${field}, DATALENGTH(${field}) AS ${field}_bytes`;
const scope="CONID='~' AND CID='3' AND CGID='~' AND projektnummer=@number";
export const headerSql=`SELECT TOP (2) LTRIM(RTRIM(projektnummer)) number, LTRIM(RTRIM(adrenr)) customer_number, projekt, CONVERT(varchar(10),erfdatum,23) created, CONVERT(varchar(10),abgabedatum,23) submitted, CONVERT(varchar(10),aufstatusdatum,23) commissioned, CONVERT(varchar(10),vorlagedatum,23) erp_due, wert, waehnr, gesnachproz, gesnachwert, gesnachproz2, gesnachwert2, erfkz, anstechname, anskaufname, anfragenr, KundenAnfrageNr, CONVERT(varchar(10),anfragedatum,23) inquiry_date, ${textField('projekttext')}, ${textField('deckblatt')}, ${textField('schlussbemerk')} FROM dbo.ETAngProjekt WHERE ${scope}`;
// TOP guard: never silently show a partial offer. Select binary long text only within explicit size limit.
export function positionsSql(internal=false){return `SELECT TOP (2001) losnr,absnr,uabsnr,htitelnr,titelnr,posnr,lfdnr,unterpos,ebene,objekt,kz,unterdr,druckknz,artknr,ktext1,ktext2,artikurztext1,artikurztext2,menge,mengnr,epreis,gespreis,${textField('ltext',65536,true)} FROM dbo.ETAngPosition WHERE ${scope} ${internal?'':"AND ebene=1 AND NULLIF(LTRIM(RTRIM(unterdr)),'') IS NULL"} ORDER BY losnr,absnr,uabsnr,htitelnr,titelnr,lfdnr,unterpos,ebene,posnr`;}
export function decodeFields(row,fields){const result={...row};for(const k of fields){result[k]=plainOfferText(row[k]);if(Number(row[k+'_bytes'])>0&&row[k]==null)result[k+'_limited']=true;delete result[k+'_bytes'];}return result;}
export class OfferDetailError extends Error{constructor(status,message){super(message);this.status=status;}}
export async function readOfferDetail({db,pg,number,customerNumber,role,signal}){
 if(typeof number!=='string'||number.trim()!==number||!number||number.length>20||/[\x00-\x1f\x7f]/.test(number)||customerNumber!==undefined&&(typeof customerNumber!=='string'||customerNumber.length>50||/[\x00-\x1f\x7f]/.test(customerNumber)))throw new OfferDetailError(400,'Ungültige Angebots- oder Kundennummer.');
 if(!['admin','sales','gf'].includes(role))throw new OfferDetailError(403,'Kein Zugriff auf Angebote.');
 const query=async sql=>{if(signal?.aborted)throw new OfferDetailError(499,'Abruf beendet.');const r=db.request();r.input('number',number);const cancel=()=>{try{r.cancel()}catch{}};signal?.addEventListener('abort',cancel,{once:true});try{return (await r.query(sql)).recordset;}finally{signal?.removeEventListener('abort',cancel);}};
 const heads=await query(headerSql);
 if(!heads.length)throw new OfferDetailError(404,'Angebot in EasyTec nicht gefunden.');
 if(heads.length!==1)throw new OfferDetailError(409,'Angebotsnummer in EasyTec nicht eindeutig.');
 const head=heads[0];
 if(String(head.number)!==number||customerNumber!==undefined&&customerNumber!==String(head.customer_number))throw new OfferDetailError(409,'Angebots- oder Kundennummer stimmt nicht mit EasyTec überein.');
 const canInternal=canSeeInternal(role),positions=await query(positionsSql(canInternal));
 if(positions.length>2000)throw new OfferDetailError(413,'Mehr als 2.000 Positionszeilen. Detailabruf für dieses Angebot zu groß.');
 const hierarchy=await query(`SELECT TOP (2001) losnr,absnr,uabsnr,htitelnr,titelnr,lfdnr,ktext,objekt,kz,wert,nachlass FROM dbo.ETAngHierarchie WHERE ${scope} ORDER BY lfdnr,losnr,absnr,uabsnr,htitelnr,titelnr`);
 if(hierarchy.length>2000)throw new OfferDetailError(413,"Zu viele Hierarchiezeilen.");
 const allowed=positions.filter(p=>canInternal||isMain(p));
 const summary=summarizePositions(allowed,head.wert);
 if(!canInternal)delete summary.internalCount;
 const main=allowed.filter(isMain).map(p=>decodeFields(p,['ltext']));
 const internal=canInternal?allowed.filter(p=>!isMain(p)).map(p=>decodeFields(p,['ltext'])):undefined;
 const base=number.replace(/\.\d+$/,'');
 const revRequest=db.request();revRequest.input('base',base);revRequest.input('customer',head.customer_number);
 const revisions=(await revRequest.query(`SELECT TOP (101) LTRIM(RTRIM(projektnummer)) number FROM dbo.ETAngProjekt WHERE CONID='~' AND CID='3' AND CGID='~' AND LTRIM(RTRIM(adrenr))=@customer AND (projektnummer=@base OR LEFT(projektnummer,LEN(@base)+1)=@base+'.') ORDER BY projektnummer`)).recordset.filter(x=>typeof x.number==='string'&&(x.number===base||x.number.startsWith(base+'.')&&/^\d+$/.test(x.number.slice(base.length+1)))).map(x=>x.number);
 const customer=(await pg.query("SELECT id,customer_number,company_name,street,zip_code,city,country FROM customers WHERE customer_number=$1 AND source='easytec'",[head.customer_number])).rows[0]||null;
 return {header:{...decodeFields(head,['projekttext','deckblatt','schlussbemerk']),customer},main,summary,hierarchy,revisions,...(canInternal?{internal}:{})};
}
