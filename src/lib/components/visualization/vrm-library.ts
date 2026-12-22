import { gestureRules as rules } from '../../i18n/vrm-gestures';
export const gestures = ['nod','wave','shake_head','shrug','cross_arms','curious_tilt','bow'];
export function gestureFor(text:string){

  const action = text.match(/\*[^*]+\*/g)?.join(' ') || text.replace(/"[^"]*"|«[^»]*»/g,'');
  return gestures[rules.findIndex(r=>r.test(action))];
}
type Item = {name:string, data:ArrayBuffer};
export function clearMotion(vrm:object,key:string){
  const cache=motions.get(vrm);
  const old=cache?.get(key);
  cache?.delete(key);
  return old;
}
export async function library(key:string, item?:Item|null):Promise<Item|undefined>{
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('sow-vrma',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('motions');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try {
    return await new Promise<Item|undefined>((resolve,reject)=>{
      const tx=db.transaction('motions',item===undefined?'readonly':'readwrite');
      const store=tx.objectStore('motions');
      if(item===null) store.delete(key);
      else if(item) store.put(item,key);
      const query=store.get(key);
      tx.oncomplete=()=>{
        if(item!==undefined) window.dispatchEvent(new CustomEvent('sow-vrma',{detail:key}));
        resolve(query.result);
      };
      tx.onabort=()=>reject(tx.error);
    });
  } finally {db.close()}
}
export async function parseMotion(data:ArrayBuffer){
  const view=new DataView(data);
  if(view.getUint32(0,true)!==0x46546c67) throw Error();
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,view.getUint32(12,true))));
  if(!json.extensions?.VRMC_vrm_animation || json.buffers?.some((b:any)=>b.uri) || json.images?.length) throw Error();
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {VRMAnimationLoaderPlugin}=await import('@pixiv/three-vrm-animation');
  const loader=new GLTFLoader().register(parser=>new VRMAnimationLoaderPlugin(parser));
  const result=await loader.parseAsync(data,'');
  const animation=result.userData.vrmAnimations?.[0];
  if(!animation || !(animation.duration>0)) throw Error();
  return animation;
}
const motions=new WeakMap<object,Map<string,import('three').AnimationClip>>();
export async function customMotion(key:string,vrm:any){
  if(!vrm) return null;
  let cache=motions.get(vrm);
  if(!cache) motions.set(vrm,cache=new Map());
  if(cache.has(key)) return cache.get(key);
  const file=await library(key);
  if(!file) return null;
  const {createVRMAnimationClip}=await import('@pixiv/three-vrm-animation');
  const clip=createVRMAnimationClip(await parseMotion(file.data),vrm);
  if(!clip.tracks.length) return null;
  cache.set(key,clip);
  return clip;
}
