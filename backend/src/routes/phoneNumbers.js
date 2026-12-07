export function normalize(value){
 let s=String(value??'').trim();
 if(!/^[+\d\s()./-]+$/.test(s))return '';
 s=s.replace(/^((?:\+|00)49)\s*\(0\)/,'$1').replace(/[^\d+]/g,'');
 if(s.startsWith('00'))s='+'+s.slice(2);else if(s.startsWith('0'))s='+49'+s.slice(1);
 return /^\+[1-9]\d{5,14}$/.test(s)?s:'';
}
export function phoneFields(phone,extension){
 const base=String(phone??'').trim(), ext=String(extension??'').trim();
 const valid=/^\d{1,8}$/.test(ext);
 // Only an explicitly separated suffix is evidence of an existing extension.
 const already=valid && new RegExp('[-/]\\s*'+ext+'$').test(base);
 const candidate=base && valid && !already ? base.replace(/[-/\s]+$/,'')+'-'+ext : base;
 const display=normalize(candidate)?candidate:base;
 return {phoneDisplay:display,phoneDial:normalize(display)};
}
export function withPhone(row){return {...row,...phoneFields(row.phone,row.phoneExtension)};}
