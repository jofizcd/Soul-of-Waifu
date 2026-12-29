import { readFileBytesFromPath } from '../utils/file-content';

export const channelName='sow-desktop-actions';
export function requestActivity(action:string,seconds=8,x?:number,y?:number,automatic=false){
  return new Promise((resolve,reject)=>{
    const channel=new BroadcastChannel(channelName);
    const request=crypto.randomUUID();
    const send=()=>channel.postMessage({request,action,seconds,x,y,automatic});
    const retry=setInterval(send,500);
    const timer=setTimeout(()=>{clearInterval(retry);channel.close();reject(Error('VRM_UNAVAILABLE'))},automatic?2500:12000);
    channel.onmessage=({data})=>{
      if(data?.reply!==request)return;
      clearInterval(retry);
      clearTimeout(timer);
      channel.close();
      if(data.error)reject(Error(data.error));
      else resolve({action,started:true});
    };
    send();
  });
}

function notes(a:Record<string,unknown>){
  const prefix='sow.companion.note.';
  if(a.action==='list')return Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)??"").filter(k=>k.startsWith(prefix)).map(k=>{
    const {id,title,updated}=JSON.parse(localStorage.getItem(k)!);
    return {id,title,updated};
  }).sort((a,b)=>b.updated-a.updated).slice(0,100);
  const create=a.action==='create';
  const id=create?crypto.randomUUID():String(a.id);
  if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('INVALID_NOTE_ID');
  const key=prefix+id;
  const old=JSON.parse(localStorage.getItem(key)||'null');
  if(!create&&!old)throw Error('NOTE_NOT_FOUND');
  if(a.action==='read')return old;
  const title=a.title===undefined?old?.title:a.title;
  const text=a.text===undefined?old?.text:a.text;
  if(typeof title!=='string'||!title.trim()||title.length>160||typeof text!=='string'||text.length>32000)throw Error('INVALID_NOTE');
  const updated=Date.now();
  localStorage.setItem(key,JSON.stringify({id,title,text,updated}));
  return {id,title,updated};
}

export async function perform(id:string,a:Record<string,unknown>){
  if(id==='avatar_action')return requestActivity(String(a.action),Number(a.seconds??8));
  if(id==='point_at_screen')return requestActivity('point',5,Number(a.x),Number(a.y));
  if(id==='notes_manager')return navigator.locks.request('sow.notes',()=>notes(a));
  const path=String(a.path).trim();
  if(!/^(?:[a-z]:[\\/]|\/(?!\/))/i.test(path)||/[\\/]\.\.[\\/]/.test(path)||path.slice(2).includes(':')||!/\.(pdf|docx|txt|md|csv|json)$/i.test(path))throw Error('UNSUPPORTED_DOCUMENT');
  const {extractDocxText,extractPdfText,MAX_ATTACHMENT_BYTES}=await import('../chat-attachments');
  const bytes=await readFileBytesFromPath(path,MAX_ATTACHMENT_BYTES);
  const raw=/\.pdf$/i.test(path)?await extractPdfText(bytes):/\.docx$/i.test(path)?await extractDocxText(bytes):new TextDecoder().decode(bytes);
  if(!raw.trim())throw Error('DOCUMENT_NO_TEXT');
  const start=Number(a.offset??0);
  return {text:raw.slice(start,start+8000),next:start+8000<raw.length?start+8000:null,length:raw.length};
}
