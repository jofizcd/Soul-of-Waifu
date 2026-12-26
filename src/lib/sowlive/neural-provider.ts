import { fetch as nativeFetch } from '@tauri-apps/plugin-http';
import { isTauri } from '../ipc';
import type { ImageGenSettings } from '../utils/imagegen-settings';

export type Graph = Record<string,{class_type:string;inputs:Record<string,unknown>;_meta?:{title?:string}}>;
export type Part = { name:string; blob:Blob; x:number; y:number; width:number; height:number };
export type Edit = { image:Blob; mask?:Blob; references?:Blob[]; prompt:string; strength:number; seed:number; count?:number };
export function dataUrl(blob:Blob):Promise<string> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
export function parseGraph(text:string):Graph {
  const graph=JSON.parse(text);
  if (!graph || typeof graph!=='object' || Array.isArray(graph) || !Object.keys(graph).length ||
      !Object.values(graph).every((n:any)=>typeof n?.class_type==='string' && n.inputs && typeof n.inputs==='object'))
    throw Error('ComfyUI: export workflow in API format');
  for(const node of Object.values(graph as Graph)){
    if(node.class_type==='SeeThrough_SavePSD' && node.inputs.parts){
      node.class_type='SowLiveLayers';
      node.inputs={parts:node.inputs.parts};
    }
  }
  return graph;
}
export class RigProvider {
  comfy:boolean;
  base:string;
  constructor(public config:ImageGenSettings, public signal:AbortSignal, public graph?:Graph) {
    this.comfy=config.provider==='ComfyUI';
    const url=new URL(this.comfy?config.comfyUiApiUrl:config.automatic1111ApiUrl);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash) throw Error('Invalid image API URL');
    this.base=url.href.replace(/\/+$/,'').replace(/\/sdapi\/v1(?:\/(?:img2img|txt2img))?$/,'');
  }
  async request(path:string,body?:object,binary=false) {
    this.signal.throwIfAborted();
    const headers:Record<string,string>={};
    if(this.config.apiKey) headers.Authorization='Bearer '+this.config.apiKey;
    if(body && !(body instanceof FormData))headers['Content-Type']='application/json';
    const ctl=new AbortController();
    const abort=()=>ctl.abort();
    this.signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,body?300000:30000);
    try {
      const response=await (isTauri()?nativeFetch:fetch)(this.base+path,{
        method:body?'POST':'GET',signal:ctl.signal,headers,redirect:'error',
        body:body instanceof FormData?body:body?JSON.stringify(body):undefined
      });
      if(!response.ok){
        const body=await response.text();
        let message=body;
        try{const info=JSON.parse(body);message=info.message||info.detail||info.error||body}catch{}
        throw Error((this.comfy?'ComfyUI':'Automatic1111 / Forge')+' '+path.split('?')[0]+' HTTP '+response.status+' · '+String(message).slice(0,200));
      }
      if(binary)return await response.blob();
      return await response.json();
    } finally {clearTimeout(timer);this.signal.removeEventListener('abort',abort)}
  }
  async probe(){
    if(!this.comfy){
      const scripts=await this.request('/sdapi/v1/scripts');
      if(!Array.isArray(scripts.img2img))throw Error('img2img unavailable');
      return String((await this.request('/sdapi/v1/options')).sd_model_checkpoint||'Automatic1111');
    }
    const nodes=await this.request('/object_info');
    if(!this.graph)throw Error('ComfyUI: API workflow required');
    const missing=Object.values(this.graph).map(n=>n.class_type).filter(k=>!nodes[k]);
    if(missing.length)throw Error('Missing nodes: '+[...new Set(missing)].join(', '));
    const inputs=Object.values(this.graph).filter(n=>n.class_type==='LoadImage');
    if(!inputs.some(n=>!/mask/i.test(n._meta?.title||'')))throw Error('LoadImage required');
    if(!this.seeThrough&&(!inputs.some(n=>/mask/i.test(n._meta?.title||''))||!Object.values(this.graph).some(n=>n.class_type==='SaveImage')))
      throw Error('ComfyUI: LoadImage (Mask) + SaveImage required');
    return this.seeThrough?'See-through':'ComfyUI';
  }
  get seeThrough(){return Object.values(this.graph||{}).some(n=>/seethrough.*savepsd|SowLiveLayers/i.test(n.class_type))}
  async edit(job:Edit):Promise<Blob[]>{
    if(this.comfy)return (await this.workflow(job)).map(p=>p.blob);
    const c=this.config;
    const init=await dataUrl(job.image);
    const mask=job.mask?await dataUrl(job.mask):undefined;
    const refs=job.references||[];
    if(refs.length)throw Error('Extra reference inputs require a ComfyUI workflow');
    const result=await this.request('/sdapi/v1/img2img',{
      init_images:[init],mask,mask_blur:3,inpainting_fill:1,inpaint_full_res:false,
      prompt:[c.prefixPrompt,job.prompt].filter(Boolean).join(', '),negative_prompt:c.negativePrompt,
      denoising_strength:job.strength,seed:job.seed,width:512,height:512,
      steps:Number.isFinite(c.steps)&&c.steps>0?Math.min(50,Math.max(6,Math.round(c.steps))):20,
      sampler_name:c.sampler?.trim()||'Euler a',
      cfg_scale:Number.isFinite(c.cfgScale)&&c.cfgScale>0?c.cfgScale:7,
      batch_size:1,n_iter:Math.min(4,Math.max(1,job.count||1)),include_init_images:false,
      do_not_save_samples:true,do_not_save_grid:true
    });
    if(!result.images?.length)throw Error('img2img: no images');
    let first=0;
    try{first=JSON.parse(result.info).index_of_first_image||0}catch{}
    return result.images.slice(first).map((s:string)=>{
      const raw=atob(s.split(',').pop()!);
      return new Blob([Uint8Array.from(raw,x=>x.charCodeAt(0))],{type:'image/png'});
    });
  }
  async workflow(job:Edit):Promise<Part[]> {
    if(!this.graph)throw Error('Missing workflow');
    const graph=JSON.parse(JSON.stringify(this.graph)) as Graph;
    const nodes=Object.values(graph);
    const inputs=nodes.filter(n=>n.class_type==='LoadImage').sort((a,b)=>Number(/reference/i.test(a._meta?.title||''))-Number(/reference/i.test(b._meta?.title||'')));
    const title=(n:Graph[string])=>n._meta?.title?.toLowerCase()||'';
    const refs=[job.image,...job.references||[]];
    let index=0,masked=false;
    for(const n of inputs){
      const isMask=title(n).includes('mask');
      const blob=isMask?job.mask:refs[index++];
      if(!blob)throw Error('Missing reference: '+title(n));
      const form=new FormData();
      form.append('image',blob,'sow-'+crypto.randomUUID()+'.png');
      form.append('type','input');
      const {name,subfolder}=await this.request('/upload/image',form);
      if(!name)throw Error('Upload failed');
      n.inputs.image=subfolder?subfolder+'/'+name:name;
      if(isMask)masked=true;
    }
    if(index!==refs.length||job.mask&&!masked)throw Error('Workflow needs LoadImage for each reference and a Mask input');
    if(!this.seeThrough)for(const n of nodes){
      if(n.class_type==='CLIPTextEncode'&&typeof n.inputs.text==='string')n.inputs.text=title(n).includes('negative')?this.config.negativePrompt:job.prompt;
      if(n.class_type==='KSampler'){
        if(!Array.isArray(n.inputs.seed))n.inputs.seed=job.seed;
        if(!Array.isArray(n.inputs.denoise))n.inputs.denoise=job.strength;
      }
    }
    const {prompt_id:id}=await this.request('/prompt',{prompt:graph,client_id:crypto.randomUUID()});
    if(!id)throw Error('Workflow rejected');
    const result:Part[]=[];
    for(let i=0;i<900;i++){
      await new Promise(r=>setTimeout(r,1000));
      this.signal.throwIfAborted();
      const run=(await this.request('/history/'+encodeURIComponent(id)))[id];
      if(!run)continue;
      if(run.status?.status_str==='error')throw Error('ComfyUI: execution failed');
      for(const [key,out] of Object.entries(run.outputs||{}) as [string,any][]){
        const layers=out.sow_layers?.[0];
        if(this.seeThrough&&!layers)continue;
        if(!layers&&graph[key]?.class_type!=='SaveImage')continue;
        for(const entry of layers?.layers||out.images||[]){
          if(!entry.filename||result.length>=64)throw Error('Invalid layer list');
          const query=new URLSearchParams({filename:entry.filename,subfolder:entry.subfolder||'',type:entry.type||'output'});
          const blob=await this.request('/view?'+query,undefined,true);
          result.push({name:entry.name||entry.filename,blob,x:entry.left||0,y:entry.top||0,width:layers?.width||512,height:layers?.height||512});
        }
      }
      if(!result.length)throw Error(this.seeThrough?'Add SoW Live Layers to the parts output':'SaveImage output required');
      return result;
    }
    throw Error('ComfyUI timeout');
  }
}
