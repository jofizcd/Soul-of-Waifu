export function withoutRefs(text:string):string {
  return String(text??'').replace(/[ \t]*\[\s*ref\s*[:=]\s*(?:\[\s*ref\s*[:=][^\]\r\n]*\]\s*|[^\]\r\n]*)\]/gi,'');
}
export function evidenceId(value:unknown):string {
  const id=String(value??'').trim().replace(/^(?:\[\s*ref\s*[:=]\s*)+/i,'').replace(/\]+$/,'').trim();
  return /^[^\s\[\]]{1,512}$/.test(id)?id:'';
}
