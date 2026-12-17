// Shared XLSX export. Text stays text; only explicitly typed columns are converted.
export function excelDate(v){if(!v)return null;const d=new Date(v);return Number.isFinite(d.getTime())&&d.getUTCFullYear()>1900?d:null;}
export function excelNumber(v){if(v==null||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:String(v);}
export function styleSheet(ws,{money=[],dates=[],integers=[],filter=true}={}){
 ws.views=[{state:'frozen',ySplit:1}];
 const header=ws.getRow(1);header.font={bold:true,color:{argb:'FFFFFFFF'}};header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF0F766E'}};header.height=24;
 if(filter&&ws.columnCount)ws.autoFilter={from:{row:1,column:1},to:{row:1,column:ws.columnCount}};
 ws.columns.forEach((c,i)=>{let width=12;c.eachCell({includeEmpty:false},cell=>{width=Math.max(width,Math.min(65,String(cell.value??'').split('\n').reduce((n,s)=>Math.max(n,s.length),0)+2));});c.width=width;c.alignment={vertical:'top',wrapText:true};if(money.includes(i+1))c.numFmt='#,##0.00;[Red]-#,##0.00';if(dates.includes(i+1))c.numFmt='dd.mm.yyyy';if(integers.includes(i+1))c.numFmt='0';});
 return ws;
}
export async function exportWorkbook(name,sheets,{signal}={}){
 const {default:ExcelJS}=await import('exceljs');signal?.throwIfAborted();const wb=new ExcelJS.Workbook();wb.creator='KH-CRM';
 for(const s of sheets){const ws=wb.addWorksheet(s.name);ws.addRows(s.rows);styleSheet(ws,s);signal?.throwIfAborted();}
 const buffer=await wb.xlsx.writeBuffer();signal?.throwIfAborted();const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download=name+'-'+new Date().toISOString().slice(0,10)+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function exportExcel(name,sheets){return exportWorkbook(name,sheets).catch(e=>{window.alert('Excel-Export fehlgeschlagen: '+e.message);});}
