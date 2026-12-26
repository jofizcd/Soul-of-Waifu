<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { X, RotateCcw, Check, Play, Square, ChevronLeft, LoaderCircle } from 'lucide-svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SoWLiveCanvas from '../visualization/SoWLiveCanvas.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { normalizeImageGenSettings } from '../../utils/imagegen-settings';
  import { isTauri, readTextFile } from '../../ipc';
  import { plainClone, projectToFiles, type SowStudioProject } from '../../sowlive/studio';
  import { rigProviders, type RigLLM, exportRigPsd, assemble, makePatch, planFor, recipes, suggestMasks, thumbnail, png, type Task, type Masks, type Patches } from '../../sowlive/neural-rig';
  import { RigProvider, parseGraph, type Part } from '../../sowlive/neural-provider';
  import { draft, type Draft } from '../../sowlive/neural-draft';
  import { importPsdFile } from '../../sowlive/psd';

  let {source, close, accept, save}:{save:(blob:Blob,name:string,title:string,filter:string,extensions:string[])=>Promise<boolean>;source:SowStudioProject;close:()=>void;accept:(p:SowStudioProject)=>Promise<void>}=$props();
  const p=untrack(()=>plainClone(source));
  let llm=$state<RigLLM>(settingsStore.apiProviders.activeProvider);
  const models=$state<Record<string,string>>({...settingsStore.apiProviders.models});
  const llmKey=$derived(rigProviders[llm]);
  const cfg=normalizeImageGenSettings(settingsStore.imageGen);
  const tasks:Task[]=['normal','eyes','blink','eyeJoy','wide','eyeSad','iris','brows','rest','smile','open','vowelI','vowelO','angry','sad','neck','hair','sleeve'];
  const names=$derived({neck:i18n.t.neuralRig.neck,hair:i18n.t.neuralRig.bangs,sleeve:i18n.t.neuralRig.sleevesAndHands,eyes:i18n.t.neuralRig.halfClosedEyes,blink:i18n.t.neuralRig.closedEyes,eyeJoy:i18n.t.neuralRig.smilingEyes,eyeSad:i18n.t.neuralRig.sadEyes,wide:i18n.t.neuralRig.surprisedEyes,iris:i18n.t.neuralRig.irisesAndPupils,normal:i18n.t.neuralRig.openEyes,rest:i18n.t.neuralRig.closedMouth,smile:i18n.t.neuralRig.mouthHalfA,vowelI:i18n.t.neuralRig.mouthI,vowelO:i18n.t.neuralRig.mouthO,angry:i18n.t.neuralRig.mouthAnger,brows:i18n.t.neuralRig.brows,open:i18n.t.neuralRig.mouthA,sad:i18n.t.neuralRig.mouthSadness});
  const zones=$derived({head:i18n.t.neuralRig.head,hair:i18n.t.neuralRig.bangs,left:i18n.t.neuralRig.left,right:i18n.t.neuralRig.right});
  let dialog:HTMLDialogElement;
  let svg:SVGSVGElement=$state()!, view:SoWLiveCanvas=$state()!;
  let zone=$state<keyof Masks>('head'), drag=-1;
  let masks=$state(suggestMasks(p)), plan=$state({...recipes});
  const eyes=['eye_L','eye_R'].every(id=>p.layers.some(l=>l.id===id));
  const lips=p.layers.some(l=>l.id==='mouth')&&!!p.anchors.mouth;
  const ready={neck:true,hair:true,sleeve:true,eyes,blink:eyes,eyeJoy:eyes,eyeSad:eyes,wide:eyes,iris:eyes,normal:eyes,rest:lips,smile:lips,vowelI:lips,vowelO:lips,angry:lips,brows:eyes,open:lips,sad:lips};
  let opaqueBackground=$state(false);
  let enabled=$state({...ready,sleeve:false});
  let mouthState=$state('');
  const mouthOptions=$derived(['','closed','a_half','a','i','o','angry','sad'].map((value,i)=>({value,label:[i18n.t.neuralRig.mouthAuto,names.rest,names.smile,names.open,names.vowelI,names.vowelO,names.angry,names.sad][i]})));
  let hideIrises=$state(false);
  let eyeState=$state('');
  const eyeOptions=$derived(['','open','half','closed','smile','sad','surprise'].map((value,i)=>({value,label:[i18n.t.neuralRig.eyesAuto,i18n.t.neuralRig.openEyes,names.eyes,names.blink,names.eyeJoy,names.eyeSad,names.wide][i]})));
  let patches=$state<Patches>({}), parts=$state.raw<Part[]>();
  let comfy=$state(cfg.provider==='ComfyUI'), workflow=$state<File>(), refs=$state.raw<File[]>([]);
  let result=$state.raw<Awaited<ReturnType<typeof assemble>>>();
  let files=$derived(result?projectToFiles(result.project):null);
  let banner=$state(''), error=$state(''), warning=$state(''), busy=$state(false), pause=$state(false);
  let ctl=$state.raw<AbortController>(), saved=$state.raw<Draft>(), signature='', picture=$state('');
  let focus=$state(false), sample=$state<Task>(), sampleUrl=$state(''), mouth=$state(0);
  const viewport=$derived.by(()=>{
    if(!focus)return [0,0,p.canvasW,p.canvasH];
    const points=masks[zone];
    const xs=points.map(a=>a[0]),ys=points.map(a=>a[1]);
    const pad=Math.max(10,p.anchors.head.rx*.32);
    return [Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)-Math.min(...xs)+pad*2,Math.max(...ys)-Math.min(...ys)+pad*2];
  });
  let frozen=$state<number[]>();
  $effect(()=>{
    const blob=sample&&patches[sample]?.blob;
    if(!blob){sampleUrl='';return}
    const link=URL.createObjectURL(blob);
    sampleUrl=link;
    return ()=>URL.revokeObjectURL(link);
  });
  let before=$state(false), vision=$state(false), server=$state(''), active=$state(''), saving=$state(false);
  const url=$derived.by(()=>{try{const u=new URL(comfy?cfg.comfyUiApiUrl:cfg.automatic1111ApiUrl);return u.origin+u.pathname}catch{return '—'}});
  const chosen=$derived(tasks.filter(k=>enabled[k]));
  const done=$derived(chosen.filter(k=>patches[k]));
  const connected=$derived(!!workflow||comfy&&!!cfg.workflowPath);
  onMount(()=>{
    dialog.showModal();
    void work(i18n.t.neuralRig.preparing,async()=>{
      const img=await thumbnail(p,1280);
      picture=img.canvas.toDataURL();
      const {width,height}=img.canvas;
      opaqueBackground=[0,width-1].every(x=>[0,height-1].every(y=>img.getImageData(x,y,1,1).data[3]>245));
      if(opaqueBackground){enabled.neck=false;enabled.hair=false}
      const bytes=await crypto.subtle.digest('SHA-256',await (await png(img)).arrayBuffer());
      signature=JSON.stringify([4,p.canvasW,p.canvasH,p.anchors,{neck:ready.neck,hair:ready.hair,sleeve:ready.sleeve,eyes:ready.eyes,smile:ready.smile,open:ready.open,sad:ready.sad},...new Uint8Array(bytes)]);
      const d=await draft(p.id);
      if(d?.signature===signature)saved=d;
      else if(d)await draft(p.id,null);
    });
    return ()=>ctl?.abort();
  });
  async function work(label:string,fn:(signal:AbortSignal)=>Promise<void>){
    if(busy)return;
    const c=new AbortController();
    ctl=c;busy=true;pause=false;banner=label;error='';
    try{await fn(c.signal);banner=''}
    catch(e){banner='';error=c.signal.aborted?i18n.t.neuralRig.stoppedTheServerMayFinish:String(e)}
    finally{busy=false;active='';saving=false}
  }
  async function checkpoint(){
    if(!signature)return;
    try{await draft(p.id,{signature,masks,plan,patches,enabled,parts});saved=undefined}
    catch{warning=i18n.t.neuralRig.unableToStoreDraft}
  }
  function forget(){
    void work(i18n.t.neuralRig.removingDraft,async()=>{
      await draft(p.id,null);saved=undefined;
      parts=undefined;patches={};sample=undefined;
    });
  }
  function resume(d:Draft){
    masks=d.masks;plan={...recipes,...d.plan};enabled={...enabled,...d.enabled};patches=d.patches;parts=d.parts;saved=undefined;
  }
  async function provider(signal:AbortSignal){
    const text=comfy?(workflow?await workflow.text():cfg.workflowPath&&isTauri()?await readTextFile(cfg.workflowPath):''):'';
    const api=new RigProvider({...cfg,provider:comfy?'ComfyUI':'Automatic1111',apiKey:comfy===(cfg.provider==='ComfyUI')?cfg.apiKey:''},signal,text?parseGraph(text):undefined);
    server=await api.probe();
    return api;
  }
  async function build(signal:AbortSignal){
    signal.throwIfAborted();
    banner=i18n.t.neuralRig.checkingRig;
    const use:Patches={};
    if(!parts)for(const key of done)use[key]=patches[key];
    if(!parts&&!Object.keys(use).length)throw Error(i18n.t.neuralRig.selectRegions);
    const output=await assemble(p,masks,use,parts);
    signal.throwIfAborted();
    before=false;hideIrises=false;eyeState='';mouthState='';sample=undefined;mouth=0;result=output;
  }
  function generate(only?:Task){
    void work(i18n.t.neuralRig.connecting,async signal=>{
      sample=undefined;
      const api=await provider(signal);
      if(only&&api.seeThrough)throw Error(i18n.t.neuralRig.useGenerateForSeeThrough);
      if(api.seeThrough){
        banner='See-through';
        const layers=await api.workflow({image:await png(await thumbnail(p,1280)),references:refs,prompt:'',strength:1,seed:1});
        signal.throwIfAborted();parts=layers;await checkpoint();
      }else{
        const todo=only?[only]:chosen.filter(k=>!patches[k]);
        for(const [i,k] of todo.entries()){
          active=k;banner=(i+1)+' / '+todo.length+' · '+names[k];
          const patch=await makePatch(p,k,masks,plan,api,Math.floor(Math.random()*2147483646),comfy?refs:[]);
          signal.throwIfAborted();patches[k]=patch;
          await checkpoint();
          if(only)sample=k;
          if(pause||only)return;
        }
      }
      await build(signal);
    });
  }
  function loadPsd(file:File){
    void work('PSD',async signal=>{
      const psd=await importPsdFile(file);
      signal.throwIfAborted();
      parts=psd.layers.filter(l=>!l.hidden).map(l=>({...l,width:psd.width,height:psd.height}));
      signal.throwIfAborted();await checkpoint();await build(signal);
    });
  }
  function move(e:PointerEvent){
    if(drag<0||busy)return;
    const mat=svg.getScreenCTM();
    if(!mat)return;
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(mat.inverse());
    masks[zone][drag]=[Math.min(p.canvasW,Math.max(0,pt.x)),Math.min(p.canvasH,Math.max(0,pt.y))];
    invalidate();
  }
  function invalidate(){
    if(zone==='hair')delete patches.hair;
    if(zone==='left'||zone==='right')delete patches.sleeve;
  }
  function saveNode(){
    void work('ComfyUI',async signal=>{
      const response=await fetch('/sow_live_layers.py',{signal});
      const code=await response.text();
      if(!response.ok||!code.includes('class SowLiveLayers:'))throw Error('Missing sow_live_layers.py');
      await save(new Blob([code]),'sow_live_layers.py','ComfyUI · custom_nodes','Python',['py']);
    });
  }
  function psdExport(){
    if(!result)return;
    const project=result.project;
    void work('PSD',async signal=>{
      const blob=await exportRigPsd(project);
      signal.throwIfAborted();
      await save(blob,'SoW-Live.psd','SoW Live · PSD','Photoshop',['psd']);
    });
  }
  function finish(){
    if(!result)return;
    const copy=result.project;
    void work(i18n.t.neuralRig.saving,async()=>{saving=true;await accept(copy);await draft(p.id,null).catch(()=>{})});
  }
</script>

<dialog bind:this={dialog} oncancel={e=>{e.preventDefault();if(!busy)close()}} aria-label="SoW Live">
  <header><strong>{i18n.t.neuralRig.neuralRig}</strong><span>{p.name}</span><button disabled={busy} aria-label={i18n.t.neuralRig.close} onclick={close}><X size={16}/></button></header>
  <main>
    <section>
      {#if result}
        <div class="canvas" class:hide={before}><SoWLiveCanvas bind:this={view} modelSource={files} framing="bust" showHints={false}/></div>
        {#if before}<img src={picture} alt={p.name}/>{/if}
        <nav>
          <button onclick={()=>before=!before}>{before?i18n.t.neuralRig.result:i18n.t.neuralRig.original}</button>
          <button disabled={before} onclick={()=>view.playMotion('nod')}>{i18n.t.neuralRig.nod}</button>
          {#if result.project.layers.some(l=>l.visible&&l.part==='upperarm_L')}
            <button disabled={before} onclick={()=>view.playMotion('wave')}>{i18n.t.neuralRig.wave}</button>
          {/if}
          <button disabled={before} onclick={()=>view.setEmotion('joy')}>{i18n.t.neuralRig.joy}</button>
          <button disabled={before} onclick={()=>view.setEmotion('sadness')}>{i18n.t.neuralRig.sadness}</button>
          <button disabled={before} onclick={()=>{mouth=0;hideIrises=false;view.hidePreviewIrises(false);eyeState='';mouthState='';view.setForcedMouthState(null);view.setForcedEyeState(null);view.stopMotion();view.setEmotion('neutral');view.setMouthOpen(0)}}>{i18n.t.neuralRig.reset}</button>
        </nav>
      {:else}
        <svg bind:this={svg} role="img" aria-label={zones[zone]} viewBox={(frozen||viewport).join(' ')} onpointermove={move} onlostpointercapture={()=>{drag=-1;frozen=undefined;if(!saved&&Object.keys(patches).length)void checkpoint()}}>
          <image href={picture} width={p.canvasW} height={p.canvasH}/>
          {#if !parts}
            <polygon points={masks[zone].join(' ')} vector-effect="non-scaling-stroke"/>
            {#each masks[zone] as xy,i}
              <circle role="presentation" cx={xy[0]} cy={xy[1]} r={Math.max(...(frozen||viewport).slice(2))*.011} onpointerdown={e=>{if(!busy){frozen=viewport;svg.setPointerCapture(e.pointerId);drag=i}}}/>
            {/each}
          {/if}
        </svg>
        {#if sampleUrl}
          <button class="sample" onclick={()=>sample=undefined}><img src={sampleUrl} alt={sample||''}/>{i18n.t.neuralRig.closeCrop}</button>
        {/if}
        {#if !parts}
          <nav><button disabled={busy} class:current={focus} onclick={()=>{focus=!focus;sample=undefined}}>{focus?'1×':'+'}</button>{#each Object.entries(zones) as [key,title]}
            <button class:current={zone===key} disabled={busy} onclick={()=>{zone=key as keyof Masks;sample=undefined}}>{title}</button>
          {/each}
          <button disabled={busy} aria-label={i18n.t.neuralRig.resetOutline} onclick={()=>{masks[zone]=suggestMasks(p)[zone];invalidate()}}><RotateCcw size={14}/></button></nav>
        {/if}
      {/if}
    </section>
    <aside>
      {#if result}
        <strong>{i18n.t.neuralRig.reviewModel}</strong>
        <dl>
          <dt>{i18n.t.neuralRig.visibleLayers}</dt><dd>{result.report.layers}</dd>
          <dt>{i18n.t.neuralRig.posesChecked}</dt><dd>{result.report.frames}</dd>
          <dt>{i18n.t.neuralRig.silhouetteLoss}</dt><dd>{(result.report.lost*100).toFixed(2)}%</dd>
          <dt>{i18n.t.neuralRig.meanColorChange}</dt><dd>{(result.report.change*100).toFixed(2)}%</dd>
        </dl>
        <p>{i18n.t.neuralRig.checkHairNeckAndShoulders}</p>
        <SowSelect disabled={before} value={eyeState} options={eyeOptions} onchange={v=>{eyeState=v;view.setForcedEyeState(v?v as import('../../sowlive/sprites').SowEyeStateId:null)}}/>
        <label><input type="checkbox" disabled={before} bind:checked={hideIrises} onchange={e=>view.hidePreviewIrises(e.currentTarget.checked)}/>{i18n.t.neuralRig.hideIrisesInPreview}</label>
        <SowSelect disabled={before} value={mouthState} options={mouthOptions} onchange={v=>{mouthState=v;view.setForcedMouthState(v||null)}}/>
        <label>{i18n.t.neuralRig.mouthOpening}<input type="range" min="0" max="1" step=".01" disabled={before||!!mouthState} bind:value={mouth} oninput={e=>view.setMouthOpen(+e.currentTarget.value)}/></label>
      {:else}
        <fieldset disabled={busy}>
          {#if saved}
            <button class="primary" onclick={()=>saved&&resume(saved)}>{i18n.t.neuralRig.resumeDraft}</button>
          {/if}
          {#if saved||parts||Object.keys(patches).length}
            <button onclick={forget}>{i18n.t.neuralRig.discardDraft}</button>
          {/if}
          {#if parts}
            <p>{parts.length} · {i18n.t.neuralRig.layersFromFileOrSee}</p>
            <button onclick={()=>{parts=undefined;void checkpoint()}}>{i18n.t.neuralRig.backToMasks}</button>
          {:else}
            <strong>{i18n.t.neuralRig.generator}</strong>
            <SowSelect disabled={busy} value={comfy?'comfy':'auto'} options={[{value:'auto',label:'Automatic1111 / Forge'},{value:'comfy',label:'ComfyUI'}]} onchange={v=>{comfy=v==='comfy';server=''}}/>
            <div class="row"><span>{url}</span><button onclick={()=>work(i18n.t.neuralRig.connecting,async s=>{await provider(s)})}>{i18n.t.neuralRig.check}</button></div>
            {#if server}<p>{server}</p>{/if}
            {#if comfy}
              <label>Workflow API JSON<input type="file" accept=".json" onchange={e=>{workflow=e.currentTarget.files?.[0];server=''}}/></label>
              <p>{workflow?.name||cfg.workflowPath} · LoadImage + Mask → ImageToMask · SaveImage / See-through + SowLiveLayers</p>
              <label>{i18n.t.neuralRig.references}<input type="file" multiple accept="image/png" onchange={e=>refs=Array.from(e.currentTarget.files||[])}/></label>
              <button onclick={saveNode}>ComfyUI/custom_nodes/sow_live_layers.py</button>
            {/if}
            <details><summary>{i18n.t.neuralRig.usePSDLayers}</summary>
              <p>{i18n.t.neuralRig.requiresFaceAndBodyIn}</p>
              <input type="file" accept=".psd" onchange={e=>{const f=e.currentTarget.files?.[0];if(f)loadPsd(f)}}/>
            </details>
            <hr/>
            <strong>{i18n.t.neuralRig.languageModel}</strong>
            <SowSelect disabled={busy} value={llm} options={Object.keys(rigProviders).map(value=>({value,label:value}))} onchange={v=>llm=v as RigLLM}/>
            {#if llmKey}
              <label>{i18n.t.neuralRig.modelID}<input type="text" disabled={busy} placeholder={llm==='Player2'?'default':i18n.t.neuralRig.fromSettings} bind:value={models[llmKey]}/></label>
            {:else}
              <p>{i18n.t.neuralRig.usesTheModelRunningOn}</p>
            {/if}
              <p>{i18n.t.neuralRig.theLLMReceivesProjectName}</p>
              <div class="row"><label><input type="checkbox" bind:checked={vision}/>Vision</label><button onclick={()=>work('LLM',async s=>{plan=await planFor(p,vision,s,llm,models[llmKey]);await checkpoint()})}>{i18n.t.neuralRig.plan} · {llm}</button></div>
            <hr/>
            <strong>{i18n.t.neuralRig.regions} · {done.length} / {chosen.length}</strong>
            <p>{comfy?i18n.t.neuralRig.seeThroughSendsTheEntire:i18n.t.neuralRig.dragPointsOnThePortrait}</p>
            {#if opaqueBackground}<p>{i18n.t.neuralRig.thisPortraitHasABackground}</p>{/if}
            {#each tasks as k,i}
              <div class="row">
                <label><input type="checkbox" disabled={!ready[k]} bind:checked={enabled[k]} onchange={()=>{if(k==='sleeve')zone='left';if(k==='hair')zone='hair'}}/>{names[k]}</label>
                {#if active===k}<LoaderCircle size={14} class="animate-spin"/>{:else if patches[k]}<button title={i18n.t.neuralRig.previewCrop} onclick={()=>sample=sample===k?undefined:k}><Check size={14}/>{i18n.t.neuralRig.crop}</button>{/if}
                <button disabled={!enabled[k]||busy} title={i18n.t.neuralRig.regenerate} onclick={()=>generate(k)}><RotateCcw size={13}/></button>
              </div>
              {#if k==='iris'&&!ready.iris}<p>{i18n.t.neuralRig.addBothEyesInFace}</p>{/if}
            {/each}
            <details><summary>{i18n.t.neuralRig.generationPrompts}</summary>
              {#each tasks as k,i}<label>{names[k]}<textarea rows="3" bind:value={plan[k]}></textarea></label>{/each}
            </details>
          {/if}
        </fieldset>
      {/if}
    </aside>
  </main>
  <footer>
    <span role="status">{error||banner||warning||i18n.t.neuralRig.theOriginalWillStayIn}</span>
    {#if busy}
      {#if active}<button disabled={pause} onclick={()=>pause=true}>{i18n.t.neuralRig.pauseAfterStep}</button>{/if}
      {#if !saving}<button onclick={()=>ctl?.abort()}><Square size={12}/>{i18n.t.neuralRig.stop}</button>{/if}
    {:else if result}
      <button onclick={()=>result=undefined}><ChevronLeft size={14}/>{i18n.t.neuralRig.back}</button>
      <button onclick={psdExport}>{i18n.t.neuralRig.exportPSD}</button>
      <button class="primary" onclick={finish}>{i18n.t.neuralRig.createCopy}</button>
    {:else}
      {#if done.length||parts}<button onclick={()=>work('QA',build)}>{i18n.t.neuralRig.assemble}</button>{/if}
      {#if !parts}<button class="primary" disabled={comfy?!connected:done.length===chosen.length} onclick={()=>generate()}><Play size={13}/>{i18n.t.neuralRig.generate}</button>{/if}
    {/if}
  </footer>
</dialog>

<style>
  dialog{position:fixed;inset:0;margin:auto;width:min(1024px,95vw);height:min(740px,92vh);padding:0;border:1px solid #ffffff20;border-radius:20px;background:var(--bg-secondary,#161820);color:var(--text-primary,#eee);font-size:13px;overflow:hidden;box-shadow:0 24px 80px #0006}
  dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
  dialog::backdrop{background:#06090eb8;backdrop-filter:blur(6px)}
  header,footer,.row,nav,label,button{display:flex;align-items:center;gap:9px}
  header,footer{padding:12px 20px;gap:14px}
  header{border-bottom:1px solid #ffffff15;font-size:15px}
  footer{border-top:1px solid #ffffff15}
  span,p,dt{color:inherit;opacity:.72;font-size:12px;line-height:1.55;overflow-wrap:anywhere}
  span,.row label{min-width:0;flex:1}
  header span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  footer span{max-height:62px;overflow:auto}
  main{display:grid;grid-template-columns:1fr minmax(325px,38%);min-height:0}
  section{min-height:0;display:grid;grid-template-rows:minmax(0,1fr) auto;background:var(--bg-primary,#101116);position:relative}
  svg,img,.canvas{grid-area:1/1;width:100%;height:100%;min-height:0;object-fit:contain;position:relative}
  svg{padding:18px;touch-action:none;overflow:visible}
  polygon{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.5}
  circle{fill:var(--accent);stroke:#121317;stroke-width:1;cursor:grab}
  .sample{position:absolute;inset:10px 10px 66px;background:var(--bg-primary,#111);flex-direction:column;z-index:1}
  .sample img{min-height:0;flex:1}
  .hide{visibility:hidden}
  nav{justify-content:center;flex-wrap:wrap;padding:12px 6px}
  aside{overflow:auto;padding:20px;border-left:1px solid #ffffff12}
  fieldset{display:flex;flex-direction:column;gap:9px;min-width:0}
  button{font-weight:600;cursor:pointer;background:#ffffff08;border:1px solid #ffffff16;border-radius:10px;padding:8px 11px;font-size:12px;justify-content:center}
  button:hover,.current,summary:hover{background:var(--accent-soft);color:var(--accent-bright)}
  button.primary{background:var(--accent);color:#10141a}
  button:disabled{opacity:.42;cursor:default}
  .row button{padding:6px 9px}
  hr{margin:5px 0;border-color:#ffffff18}
  label,summary{cursor:pointer;font-size:12px}
  label{flex-wrap:wrap}
  input{accent-color:var(--accent);max-width:100%}
  input[type=checkbox]{width:15px;height:15px}
  input[type=text],input[type=file],textarea,details{width:100%;background:#0002;border:1px solid #ffffff16;border-radius:10px;padding:9px;font-size:12px}
  details[open]>*,aside>label{margin-top:12px}

  dl{display:grid;grid-template-columns:1fr auto;gap:12px;margin:18px 0}
  dd{font-variant-numeric:tabular-nums;text-align:right}
  @media(max-width:720px){main{grid-template-columns:1fr;grid-template-rows:48% 52%}nav{gap:4px;padding:4px}button{padding:6px}footer{flex-wrap:wrap;gap:6px}aside{padding:12px}}
</style>
