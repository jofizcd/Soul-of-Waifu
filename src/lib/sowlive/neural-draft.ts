import type { Masks, Patches, Plan, Task } from './neural-rig';
import type { Part } from './neural-provider';
import { plainClone } from './studio';

export type Draft = { signature:string; masks:Masks; patches:Patches; plan:Plan; enabled:Record<Task,boolean>; parts?:Part[] };
export function draft(id:string,value?:Draft|null):Promise<Draft|undefined>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('sow-rig-drafts',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('projects');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction('projects',value===undefined?'readonly':'readwrite');
        const store=tx.objectStore('projects');
        const op=value===undefined?store.get(id):value===null?store.delete(id):store.put(plainClone(value),id);
        tx.oncomplete=()=>resolve(value===undefined?op.result:undefined);
        tx.onabort=()=>reject(tx.error);
      }catch(e){reject(e)}finally{db.close()}
    };
  });
}
