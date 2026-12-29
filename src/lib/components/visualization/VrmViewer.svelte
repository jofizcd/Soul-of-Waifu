<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruVisualization, enVisualization } from '../../i18n/visualization';
  import { convertFileSrc } from '@tauri-apps/api/core';
  import type * as THREE_NS from 'three';
  import type { VRM as VRM_TYPE } from '@pixiv/three-vrm';
  import {
    emotionToVrmPreset,
    emotionFbxUrl,
    VRM_PRESETS,
    PRESET_ALIASES,

    type VrmPreset,
  } from './vrm-emotions';
  import {
    loadTransform,
    saveTransform,
    zoomStep,
    clampScale,
  } from './model-transform';
  import { resolveModelBaseUrl } from './model-paths';
  import { isTauri } from '../../ipc';
  import { appLogger } from '../../utils/logger';
  import { platformUnsupportedMessage } from '../../utils/platform-errors';
  import { companionPhysics } from './companion-physics';
  const FPS_MIN = 15;
  import { avatar,desktopRig } from './desktop-avatar';
  let rig:ReturnType<typeof desktopRig>|undefined;
  const FPS_MAX = 120;
  const FPS_DEFAULT = 60;
  function clampFps(fps: unknown): number {
    const n = Number(fps);
    if (!Number.isFinite(n) || n <= 0) return FPS_DEFAULT;
    return Math.max(FPS_MIN, Math.min(FPS_MAX, Math.round(n)));
  }
  let {
    modelPath = null,
    emotion = 'neutral',
    motionStyle = 'natural',
    mouthOpen = 0,
    mouthVowel = 0,
    targetFps = 60,
    transformScope = '',
    showHints = true,
    status = $bindable('idle'),
    eyeTracking = false,
  }: {
    modelPath?: string | null;
    emotion?: string;
    motionStyle?: string;
    mouthOpen?: number;
    mouthVowel?: number;
    targetFps?: number;
    transformScope?: string;
    showHints?: boolean;
    status?: 'idle' | 'loading' | 'ready' | 'error';
    eyeTracking?: boolean;
  } = $props();
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let statusText = $state('');
  const t = $derived(i18n.pick(ruVisualization, enVisualization));
  let liveEmotion: string = $state('neutral');
  let liveMouth = $state(0);
  let liveVowel = $state(0);
  $effect(()=>{liveVowel=mouthVowel});
  import { createMotion } from './vrm-motion';
  let movement: ReturnType<typeof createMotion> | undefined;
  import { createFace } from './vrm-face';
  import { clearMotion, customMotion, parseMotion, gestures, gestureFor } from './vrm-library';
  let face: ReturnType<typeof createFace> | undefined;
  let smoothMouth = 0;
  let finish: ((event:any)=>void) | undefined;
  let gestureUntil = 0;
  let headCue = '';
  let headStart = 0;
  onMount(()=>{
    const invalidate=(event:Event)=>{
      if(!vrm) return;
      const slot=(event as CustomEvent).detail;
      const clip=clearMotion(vrm,slot);
      if(clip && clip!==currentAction?.getClip() && clip!==idleAction?.getClip()) mixer?.uncacheClip(clip);
      if(slot==='neutral'){
        pendingIdle=undefined;
        if(!currentAction && !blend?.transitioningToIdle) void startIdleLoop();
      }
    };
    window.addEventListener('sow-vrma',invalidate);
    return ()=>window.removeEventListener('sow-vrma',invalidate);
  });

  export async function directText(text:string, suggested?:string|null, explicit?:string){
    const gesture = explicit&&gestures.includes(explicit)?explicit:gestureFor(text) || suggested;
    if(!gesture || !gestures.includes(gesture) || performance.now()<gestureUntil) return;
    const target=vrm;
    const messageEmotion=liveEmotion;
    const clip=await customMotion(gesture,target).catch(()=>null);
    if(target!==vrm || messageEmotion!==liveEmotion || disposed) return;
    if(!clip){
      if(rig && ['wave','shrug','cross_arms'].includes(gesture)){
        avatar.gesture=gesture;
        avatar.gestureAt=performance.now();
        gestureUntil=avatar.gestureAt+1900;
      }else if(['nod','shake_head','curious_tilt','bow'].includes(gesture)){
        headCue=gesture;
        headStart=performance.now();
        gestureUntil=headStart+2600;
      }
      return;
    }
    gestureUntil=performance.now()+Math.min(8000,clip.duration*1000+1200);

    await playEmotionAnimation(gesture,clip);
  }
  let jawNode: any = null;
  let jawForVrm: any = null;
  $effect(() => {
    liveEmotion = (emotion || 'neutral').toLowerCase();
  });
  $effect(() => {
    const v = Number(mouthOpen);
    liveMouth = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  });
  $effect(() => {
    liveTargetFps = clampFps(targetFps);
  });
  let THREE: typeof THREE_NS | null = null;
  let vrm: VRM_TYPE | null = null;
  let renderer: any = null;
  let scene: any = null;
  let camera: any = null;
  let controlsRef: any = null;
  let mixer: any = null;
  let clock: any = null;
  let rafId = 0;
  let disposed = false;
  let currentAction: any = null;
  import { createBlend } from './vrm-blend';
  let blend: ReturnType<typeof createBlend> | undefined;
  let pendingIdle: Promise<void> | undefined;
  let idleAction: any = null;
  let currentPreset: VrmPreset = 'neutral';
  let nextBlinkAt = 0;
  let blinkUntil = 0;
  let fbxInFlight = 0;
  let modelLoadToken = 0;
  let emotionClipCache = new Map<string, any>();
  let liveTargetFps = 60;
  let lastFrameAt = 0;
  let tOffset = { x: 0, y: 0 };
  let tScale = 1;
  let transformKey: string | null = null;
  let lookTarget: any = null;
  function attachLookTarget() {
    if (!THREE || !scene || !vrm) return;
    try {
      if (!lookTarget) {
        lookTarget = new THREE.Object3D();
        scene.add(lookTarget);
      }
      const lookAt = (vrm as any)?.lookAt;
      if (lookAt) {
        lookAt.autoUpdate = true;
        lookTarget.position.set(0, 1.35, 4);
        lookAt.target = lookTarget;
      }
    } catch {}
  }
  function clearLookTarget() {
    try {
      const lookAt = (vrm as any)?.lookAt;
      if (lookAt) lookAt.target = null;
    } catch {}
  }
  function setLookTarget(nx: number, ny: number) {
    if (!lookTarget || !vrm) return;
    try {
      const lookAt = (vrm as any)?.lookAt;
      if (!lookAt || !lookAt.target) return;
      const cx = Math.max(-1, Math.min(1, nx));
      const cy = Math.max(-1, Math.min(1, ny));
      lookTarget.position.set(cx * 3, 1.35 + cy * 1.4, 4);
    } catch {}
  }
  let eyeTimer: ReturnType<typeof setTimeout> | null = null;
  let eyeUnsupported = false;
  function stopEyeLoop() {
    if (eyeTimer) {
      clearTimeout(eyeTimer);
      eyeTimer = null;
    }
    clearLookTarget();
  }
  function scheduleEye(ms: number) {
    if (eyeTimer) clearTimeout(eyeTimer);
    eyeTimer = setTimeout(() => {
      eyeTimer = null;
      void eyeTick();
    }, ms);
  }
  async function eyeTick() {
    if (disposed || !vrm || !canvasEl || document.hidden) {
      if (eyeTracking) scheduleEye(300);
      return;
    }
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      const [pos, scale, winPos] = await Promise.all([
        invoke<[number, number]>('companion_get_cursor_pos'),
        win.scaleFactor(),
        win.outerPosition(),
      ]);
      const rect = canvasEl.getBoundingClientRect();
      const centerX = winPos.x / scale + rect.left + rect.width / 2;
      const centerY = winPos.y / scale + rect.top + rect.height / 2;
      const dx = pos[0] / scale - centerX;
      const dy = pos[1] / scale - centerY;
      if(rig){
        const x=dx+rect.width/2,y=dy+rect.height/2,at=performance.now();
        const old=avatar.pointer;
        const fast=old&&Math.hypot(x-old.x,y-old.y)>Math.max(80,at-old.at);
        const face=avatar.zoneAt(x,y);
        avatar.pointer={x,y,at,flinch:fast&&(face==='head'||face.endsWith('Cheek'))?at+340:old?.flinch||0};
      }
      const rawX = Math.abs(dx) < 8 ? 0 : dx / 600;
      const rawY = Math.abs(dy) < 8 ? 0 : dy / 600;
      gaze.x += (rawX - gaze.x) * 0.35;
      gaze.y += (rawY - gaze.y) * 0.35;
      setLookTarget(gaze.x, -gaze.y);
      eyeFailStreak = 0;
      eyeUnsupported = false;
      if (eyeTracking) scheduleEye(120);
    } catch (err) {
      eyeFailStreak += 1;
      if (!cursorUnsupportedLogged) {
        cursorUnsupportedLogged = true;
        const msg = platformUnsupportedMessage(err);
        if (msg) appLogger.warn('platform', msg);
      }
      if (eyeFailStreak >= 5) eyeUnsupported = true;
      if (eyeTracking) scheduleEye(eyeFailStreak >= 5 ? 1500 : 120);
    }
  }
  const gaze = { x: 0, y: 0 };
  let eyeFailStreak = 0;
  let cursorUnsupportedLogged = false;
  $effect(() => {
    if (eyeTracking && isTauri()) {
      eyeFailStreak = 0;
      eyeUnsupported = false;
      gaze.x = 0;
      gaze.y = 0;
      attachLookTarget();
      scheduleEye(0);
    } else {
      stopEyeLoop();
      if(vrm) attachLookTarget();
    }
  });
  function persistTransform() {
    saveTransform(transformKey, { x: tOffset.x, y: tOffset.y, scale: tScale }, transformScope);
  }
  function worldPerPixel(): number {
    try {
      if (!camera || !canvasEl || !controlsRef || !THREE) return 0.01;
      const dist = camera.position.distanceTo(controlsRef.target);
      const hWorld = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      return hWorld / Math.max(1, canvasEl.clientHeight);
    } catch {
      return 0.01;
    }
  }
  const EXPRESSION_BLEND_SPEED = 0.85 / 0.3;
  function setExpressionManager(preset: VrmPreset) {
    currentPreset = preset;
  }
  export function setExpression(nextEmotion: string) {
    liveEmotion = (nextEmotion || 'neutral').toLowerCase();
  }
  async function loadEmotionClip(nextEmotion: string): Promise<any | null> {
    if (!vrm || !mixer || !THREE) return null;
    const owner=vrm;
    const custom=await customMotion(nextEmotion,owner).catch(()=>null);
    if(owner!==vrm || disposed) return null;
    if(custom) return custom;
    if(gestures.includes(nextEmotion)) return null;
    const cached = emotionClipCache.get(nextEmotion);
    if (cached) return cached;
    try {
      const base = (import.meta as any)?.env?.BASE_URL || '';
      const url = emotionFbxUrl(nextEmotion, base);
      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`[VRM] emotion clip unreachable (HTTP ${res.status}): ${url}`);
        return null;
      }
      const buf = await res.arrayBuffer();
      const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
      const asset = new FBXLoader().parse(buf, '');
      const { AnimationClip } = THREE;


      const raw = AnimationClip.findByName(asset.animations, 'mixamo.com') || asset.animations[0];
      if (!raw) {
        console.warn(`[VRM] no animation tracks in ${url}`);
        return null;
      }
      const { retargetMixamoTracks } = await import('./mixamo-retarget');
      if(owner!==vrm || disposed) return null;
      const clip = retargetMixamoTracks(asset, raw, owner as any);
      if (clip && owner===vrm) emotionClipCache.set(nextEmotion, clip);
      return clip;
    } catch (e) {
      console.warn('[VRM] emotion clip failed:', e);
      return null;
    }
  }


  function startIdleLoop():Promise<void>{
    if(pendingIdle) return pendingIdle;
    const owner=mixer;
    const job=loadEmotionClip('neutral').then(clip=>{
      if(!clip || !THREE || !owner || owner!==mixer || disposed || pendingIdle!==job) return;
      const jaw=vrm?.humanoid.getNormalizedBoneNode('jaw')?.name;
      clip.tracks=clip.tracks.filter((track:any)=>track.name.split('.')[0]!==jaw);
      if(idleAction?.getClip()===clip) return;
      owner.stopAllAction();
      idleAction=owner.clipAction(clip);
      idleAction.setLoop(THREE.LoopRepeat,Infinity);
      blend=createBlend(owner,idleAction);
    }).catch(err=>console.warn('[VRM] idle loop failed:',err));
    pendingIdle=job;
    return job;
  }

  function returnToIdle(){
    if(finish) mixer.removeEventListener('finished',finish);
    finish=undefined;
    currentAction=null;
    blend?.rest();
    if(!pendingIdle && !blend) void startIdleLoop();
  }

  export async function playEmotionAnimation(nextEmotion: string, supplied?: any) {
    if (!vrm || !mixer || !THREE) return;
    if(nextEmotion==='neutral' && !supplied){
      ++fbxInFlight;
      returnToIdle();
      return;
    }
    const ready=startIdleLoop();
    const my = ++fbxInFlight;
    const clip = supplied || await loadEmotionClip(nextEmotion);
    await ready;
    if (!clip || my !== fbxInFlight || !mixer || disposed) {
      if (!idleAction && !currentAction && mixer && my === fbxInFlight) void startIdleLoop();
      return;
    }
    try {
      try {
        const jawName = String(
          (vrm as any)?.humanoid?.getNormalizedBoneNode?.('jaw')?.name || 'jaw',
        ).toLowerCase();
        const kept = (clip as any).tracks?.filter?.((tr: any) => {
          const node = String(tr?.name || '').split('.')[0].toLowerCase();
          return node !== jawName && node !== 'jaw' && !node.endsWith('_jaw');
        });
        if (Array.isArray(kept)) (clip as any).tracks = kept;
      } catch {}
      if (finish) mixer.removeEventListener('finished',finish);
      const idle=idleAction?.getClip();
      const driven=new Set(clip.tracks.map((track:any)=>track.name));
      const free=idle?.tracks.filter((track:any)=>!driven.has(track.name));
      const support=free?.length && free.length!==idle.tracks.length
        ? mixer.clipAction(new THREE.AnimationClip('idle-support',idle.duration,free))
        : undefined;
      const action=mixer.clipAction(mixer.existingAction(clip)?.isScheduled()?clip.clone():clip);
      action.setLoop(THREE.LoopOnce,1);
      action.clampWhenFinished=true;
      if(blend) blend.play(action,support,!!idle && free.length===idle.tracks.length);
      else {
        currentAction?.stop();
        action.reset().play();
      }
      currentAction=action;
      const onDone=(event:any)=>{
        if(event.action===action && currentAction===action) returnToIdle();
      };
      finish=onDone;
      mixer.addEventListener('finished', onDone);
      return true;
    } catch {

      if (!idleAction && !currentAction && mixer && my === fbxInFlight) void startIdleLoop();
    }
  }


  export function setMouthOpen(v: number, form = mouthVowel) {
    liveVowel = form;
    liveMouth = Math.max(0, Math.min(1, Number(v) || 0));
  }


  export function setBackground(type: 'color' | 'transparent', color = '#1b1b1b') {
    if (!renderer) return;
    if (type === 'transparent') {
      renderer.setClearColor(0x000000, 0);
    } else {
      renderer.setClearAlpha(1);
      renderer.setClearColor(color);
    }
  }

  let raycaster: any = null;
  let mouseVec: any = null;


  export function isPointOnModel(clientX: number, clientY: number): boolean {
    if (disposed || !canvasEl || !camera || !vrm || !THREE) return false;
    try {
      const rect = canvasEl.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return false;
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
        return false;
      }
      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((clientY - rect.top) / rect.height) * 2 + 1;
      if (!raycaster) raycaster = new THREE.Raycaster();
      if (!mouseVec) mouseVec = new THREE.Vector2();
      mouseVec.set(x, y);
      raycaster.setFromCamera(mouseVec, camera);
      const vrmScene = (vrm as any).scene;
      if (!vrmScene) return false;
      const hits = raycaster.intersectObject(vrmScene, true);
      return hits.length > 0;
    } catch {
      return false;
    }
  }

  function applyExpressionBlend(dt: number) {
    const mgr = (vrm as any)?.expressionManager;
    if (!face) return;

    const animated = new Map<string,number>();
    const source = currentAction || idleAction;
    if(source?.enabled && mgr){
      for(const track of source.getClip().tracks){
        const id = /^VRMExpression_(.+)\.weight$/.exec(track.name)?.[1];
        if(!id || (liveMouth>0.02 && /^(aa|ih|ou|ee|oh|jawOpen|mouth.*)$/i.test(id))) continue;
        const value = mgr.getValue(id);
        if(value!=null) animated.set(id,value);
      }
    }
    for (const preset of VRM_PRESETS) {
      const aliases = PRESET_ALIASES[preset] || [preset];
      const strength = /curiosity|nervousness|embarrassment|relief|approval|confusion/.test(liveEmotion)?0.38:0.82;
      const goal = preset === currentPreset ? strength*(face.count>=20?0.48:1)*(1-smoothMouth*0.32) : 0;
      for (const alias of aliases) {
        if (preset==='happy' && /fun/i.test(alias)) continue;
        try {
          const cur = mgr?.getValue?.(alias);
          if (cur == null || isNaN(cur)) continue;
          if (Math.abs(cur - goal) < 1e-4) {
            if (cur !== goal) mgr.setValue?.(alias, goal);
            continue;
          }
          const next = cur + Math.sign(goal - cur) * Math.min(Math.abs(goal - cur), EXPRESSION_BLEND_SPEED * dt);
          mgr.setValue?.(alias, next);
        } catch {}
      }
    }


    try {
      smoothMouth += (liveMouth - smoothMouth) * Math.min(1, dt * 22);
      const now = performance.now() / 1000;
      if (now >= nextBlinkAt) {
        blinkUntil = now + 0.19;
        nextBlinkAt = now + 2.5 + Math.random() * 2;
      }
      const blinkVal = Math.max(rig?avatar.eyes:0,now < blinkUntil ? Math.sin(Math.PI*(blinkUntil-now)/0.19)**2 : 0);
      face.update(dt,liveEmotion,smoothMouth,liveVowel,blinkVal);
      for (const b of (mgr?.getValue('blink')!=null ? ['blink'] : ['Blink','blinkLeft','blinkRight','blink_l','blink_r'])) {
        try {
          if (mgr.getValue?.(b) != null) {
            mgr.setValue?.(b, blinkVal);
          }
        } catch {}
      }
      for(const [id,value] of animated) mgr.setValue(id,value);
    } catch {}
  }

  const frameTimes:number[]=[],maskTimes:number[]=[];
  let lastReport=0;
  function frame() {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const target = clampFps(liveTargetFps);
    const now = performance.now();
    if (target < 55) {
      const minFrameMs = (1000 / target) - 3;
      if (now - lastFrameAt < minFrameMs) return;
    }
    const raw = clock ? clock.getDelta() : (now - lastFrameAt) / 1000;
    if(rig && lastFrameAt && !document.hidden){
      frameTimes.push(now-lastFrameAt);
      maskTimes.push(avatar.maskAge);
      if(now-lastReport>=30000 && frameTimes.length>=100){
        const p95=(xs:number[])=>Math.round(xs.sort((a,b)=>a-b)[Math.floor(xs.length*.95)]);
        appLogger.debug('companion','VRM p95 ms frame='+p95(frameTimes)+' mask='+p95(maskTimes));
        lastReport=now;frameTimes.length=maskTimes.length=0;
      }
    }
    lastFrameAt = now;
    const dt = Math.min(0.1, Math.max(0.0005, raw));
    const steps = Math.max(1, Math.min(6, Math.ceil(dt / (1 / 60))));
    const h = dt / steps;
    try {
      face?.reset();
      if (mixer) {
        for (let i = 0; i < steps; i++) {
          blend?.update(h);
          if(blend && !pendingIdle && !currentAction && !blend.transitioningToIdle) void startIdleLoop();
          mixer.update(h);
        }
      }
      applyExpressionBlend(dt);
      try {
        if (jawForVrm !== vrm) {
          jawForVrm = vrm;
          jawNode = (vrm as any)?.humanoid?.getNormalizedBoneNode?.('jaw') ?? null;
        }
        if (jawNode && !face?.jaw) jawNode.rotation.x = smoothMouth * 0.32;
      } catch {}
      if (vrm) {
        const s = (vrm as any).scene;
        if (s) {
          let phys = companionPhysics.update(h);
          for (let i = 1; i < steps; i++) phys = companionPhysics.update(h);
          const wp = worldPerPixel();
          const isV0 = (vrm as any)?.meta?.metaVersion === '0';
          const baseRotY = isV0 ? Math.PI : 0;
          s.position.set(
            tOffset.x + phys.dispX * wp,
            tOffset.y - phys.dispY * wp,
            phys.rotY * wp * 12,
          );
          s.rotation.set(
            phys.rotX,
            baseRotY + (isV0 ? -phys.rotY : phys.rotY),
            phys.rotZ,
          );
          s.scale.setScalar(tScale);
        }
        const maybeUpdate = (vrm as any).update;
        if (typeof maybeUpdate === 'function') {
          const phase=(performance.now()-headStart)/1250;
          const head=headCue && phase<1 ? (vrm as any).humanoid?.getNormalizedBoneNode('head') : null;
          movement?.apply(dt,motionStyle,liveEmotion,smoothMouth,eyeTracking,!!currentAction || !!blend?.transitioningToIdle,!!head);
          if(!eyeTracking && lookTarget && vrm.lookAt?.target===lookTarget){
            const glance=movement?.glance || 0;
            setLookTarget(glance*.26,-Math.abs(glance)*.14);
          }
          const restorePose=rig?.pose(vrm as any,dt,camera,motionStyle,liveEmotion,smoothMouth,!!currentAction);
          const before=head?.quaternion.clone();
          if(head){
            const envelope=Math.sin(phase*Math.PI)**2;
            if(headCue==='shake_head') head.rotateY(Math.sin(phase*4*Math.PI)*envelope*0.32);
            else if(headCue==='curious_tilt') head.rotateZ(envelope*0.18);
            else head.rotateX(envelope*(headCue==='bow'?0.38:0.22*Math.sin(phase*3*Math.PI)));
          }
          try {
          for (let i = 0; i < steps; i++) {
            const r = maybeUpdate.call(vrm, h);
            if (r && typeof r.catch === 'function') r.catch(() => {});
          }
          } finally { if(head) head.quaternion.copy(before); restorePose?.(); movement?.restore(); }
        }
      }
      face?.apply();
      if (renderer && scene && camera) {
        controlsRef?.update?.();
        if(rig && vrm)rig.anchor(vrm as any,camera,worldPerPixel());
        renderer.render(scene, camera);
        if(rig && vrm) void rig.sample(renderer,scene,camera,vrm as any).catch(()=>{});
      }
    } catch {}
  }

  async function loadModel(path: string) {
    if (!THREE || !renderer || !scene || !camera) return;
    const loadToken = ++modelLoadToken;
    status = 'loading';
    statusText = '';
    try {




      const src = isTauri() ? convertFileSrc(path) : path;
      const res = await fetch(src);
      if (!res.ok) throw new Error(`VRM file unreachable (HTTP ${res.status}): ${path}`);
      const buf = await res.arrayBuffer();
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const { VRMLoaderPlugin, VRMUtils } = await import('@pixiv/three-vrm');
      const manager = new THREE.LoadingManager();
      manager.onError = (url) => console.warn(`[VRM] resource failed: ${url}`);
      manager.setURLModifier((url) => url.replace(/\\/g, '/'));
      const loader = new GLTFLoader(manager);
      loader.register((parser: any) => new VRMLoaderPlugin(parser));
      const gltf = await loader.parseAsync(buf, resolveModelBaseUrl(src)).catch((err) => {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('colorSpace') || message.includes('Cannot set properties of undefined')) {
          throw new Error('VRM references a texture that could not be loaded. Keep all texture files next to the .vrm file.');
        }
        throw err;
      });
      const next = gltf.userData.vrm as VRM_TYPE | undefined;
      if (!next) throw new Error('No VRM extension in model');
      if (disposed || loadToken !== modelLoadToken) {
        try {
          const { VRMUtils } = await import('@pixiv/three-vrm');
          (VRMUtils as any)?.deepDispose?.(next.scene);
        } catch {}
        return;
      }

      if (vrm) {
        scene.remove((vrm as any).scene);
        try {
          const { VRMUtils } = await import('@pixiv/three-vrm');
          (VRMUtils as any)?.deepDispose?.((vrm as any).scene);
        } catch {}
        vrm = null;
      }
      if (currentAction) {
        try { mixer?.uncacheAction?.(currentAction); } catch {}
        currentAction.stop();
        currentAction = null;
      }
      idleAction = null;
      try {
        for (const clip of emotionClipCache.values()) {
          try { mixer?.uncacheClip?.(clip); } catch {}
        }
      } catch {}
      emotionClipCache.clear();
      fbxInFlight += 1;
      try {
        (VRMUtils as any)?.removeUnnecessaryVertices?.(gltf.scene);
      } catch {}
      ++fbxInFlight;
      finish=undefined;
      pendingIdle=undefined;
      blend=undefined;
      gestureUntil=0;
      headCue='';
      smoothMouth=0;
      rig?.dispose();
      rig=transformScope==='companion'?desktopRig():undefined;
      vrm = next;
      const ownerRig=rig;
      if(ownerRig){
        for(const name of ['roll','glance']){
          void fetch(((import.meta as any).env.BASE_URL||'/')+'companion/'+name+'.vrma')
            .then(response=>response.arrayBuffer()).then(parseMotion).then(async motion=>{
              const {createVRMAnimationClip}=await import('@pixiv/three-vrm-animation');
              if(!disposed&&ownerRig===rig)ownerRig.install(next,name,createVRMAnimationClip(motion,next));
            }).catch(error=>console.warn('[VRM]',name,error));
        }
      }
      face=createFace(next);
      movement=createMotion(next);
      try {localStorage.setItem('vrm.cap.'+path,JSON.stringify([face.count,face.vowels]))}catch{}
      const vrmAny = vrm as any;
      if (vrmAny?.meta?.metaVersion === '0') {
        vrmAny.scene.rotation.y = Math.PI;
      }
      scene.add(vrmAny.scene);
      mixer = new THREE.AnimationMixer(vrmAny.scene);
      attachLookTarget();
      currentPreset = emotionToVrmPreset(liveEmotion);

      transformKey = path;
      const saved = loadTransform(path, transformScope);
      tOffset = { x: saved.x, y: saved.y };
      tScale = saved.scale;
      vrmAny.scene.visible=false;
      await startIdleLoop();
      if(disposed || loadToken!==modelLoadToken) return;
      vrmAny.scene.visible=true;
      status = 'ready';
      const emo = (liveEmotion || 'neutral').toLowerCase();
      lastEmotion = emo;
      if (emo && emo !== 'neutral') {
        void playEmotionAnimation(emo);
      }
    } catch (e) {
      status = 'error';
      statusText = e instanceof Error ? e.message : String(e);
    }
  }

  function resize() {
    if (!renderer || !canvasEl || !camera) return;
    const w = canvasEl.clientWidth;
    const h = canvasEl.clientHeight;
    if (!w || !h || w <= 10 || h <= 10) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyQualityPolicy(w);
  }











  function applyQualityPolicy(width: number) {
    if (!renderer) return;
    const wantDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2.0);
    if (Math.abs(renderer.getPixelRatio() - wantDpr) > 0.01) renderer.setPixelRatio(wantDpr);
  }

  onMount(() => {
    let resizeObs: ResizeObserver | null = null;
    let dragState: { x: number; y: number; wpp: number } | null = null;
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        persistTransform();
      }, 400);
    };


    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || !canvasEl) return;
      dragState = { x: e.clientX, y: e.clientY, wpp: worldPerPixel() };
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {}
      canvasEl.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragState || !camera || !THREE) return;
      const dx = e.clientX - dragState.x;
      const dy = e.clientY - dragState.y;
      dragState.x = e.clientX;
      dragState.y = e.clientY;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      tOffset.x += (right.x * dx - up.x * dy) * dragState.wpp;
      tOffset.y += (right.y * dx - up.y * dy) * dragState.wpp;
    };
    const onPointerUp = () => {
      if (!dragState) return;
      dragState = null;
      if (canvasEl) canvasEl.style.cursor = 'grab';
      persistTransform();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      tScale = clampScale(tScale * zoomStep(e.deltaY));
      scheduleSave();
    };
    const onDblClick = () => {
      tOffset = { x: 0, y: 0 };
      tScale = 1;
      persistTransform();
    };
    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        clock?.getDelta();
        cancelAnimationFrame(rafId);
        frame();
        requestAnimationFrame(() => {
          if (!disposed && canvasEl) resize();
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);

    (async () => {
      if (!canvasEl || disposed) return;
      THREE = await import('three');
      const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      } as any);
      renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2.0));
      renderer.setClearColor(0x000000, 0);



      renderer.shadowMap.enabled = true;
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(30, 1, 0.1, 1000);
      camera.position.set(0, 1, 5);
      const ambient = new THREE.AmbientLight(0x404040, 0.5);
      scene.add(ambient);
      const dir = new THREE.DirectionalLight(0xffffff, Math.PI);
      dir.position.set(2, 4, 4);
      dir.castShadow = true;
      scene.add(dir);
      const controls = new OrbitControls(camera, canvasEl);
      controls.target.set(0, 1, 0);
      controls.enableDamping = true;



      controls.mouseButtons = {
        LEFT: -1,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.ROTATE,
      } as any;
      controls.enablePan = true;
      controls.enableZoom = false;
      controls.minDistance = 2;
      controls.maxDistance = 10;
      controls.update();
      controlsRef = controls;
      clock = new THREE.Clock();
      lastFrameAt = performance.now();
      resizeObs = new ResizeObserver(resize);
      resizeObs.observe(canvasEl);
      resize();
      canvasEl.style.cursor = 'grab';
      canvasEl.addEventListener('pointerdown', onPointerDown);
      canvasEl.addEventListener('pointermove', onPointerMove);
      canvasEl.addEventListener('pointerup', onPointerUp);
      canvasEl.addEventListener('pointercancel', onPointerUp);
      canvasEl.addEventListener('wheel', onWheel, { passive: false });
      canvasEl.addEventListener('dblclick', onDblClick);
      nextBlinkAt = performance.now() / 1000 + 2;
      frame();
      if (modelPath) await loadModel(modelPath);
    })().catch((e) => {
      status = 'error';
      statusText = e instanceof Error ? e.message : String(e);
    });
    return () => {
      disposed = true;
      rig?.dispose();
      cancelAnimationFrame(rafId);
      stopEyeLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      try {
        resizeObs?.disconnect();
        canvasEl?.removeEventListener('pointerdown', onPointerDown);
        canvasEl?.removeEventListener('pointermove', onPointerMove);
        canvasEl?.removeEventListener('pointerup', onPointerUp);
        canvasEl?.removeEventListener('pointercancel', onPointerUp);
        canvasEl?.removeEventListener('wheel', onWheel);
        canvasEl?.removeEventListener('dblclick', onDblClick);
        if (currentAction) currentAction.stop();
        mixer?.stopAllAction?.();
        if (renderer) renderer.dispose();
      } catch {}
      vrm = null;
      renderer = null;
      scene = null;
      camera = null;
      mixer = null;
    };
  });


  let lastModelPath: string | null = null;
  $effect(() => {
    const p = modelPath;
    if (p && p !== lastModelPath && renderer) {
      lastModelPath = p;
      void loadModel(p);
    } else if (p) {
      lastModelPath = p;
    }
  });
  let lastEmotion = '';
  $effect(() => {
    const e = (liveEmotion || 'neutral').toLowerCase();
    if (e !== lastEmotion) {
      lastEmotion = e;
      setExpressionManager(emotionToVrmPreset(e));
      if (vrm && mixer) {
        void playEmotionAnimation(e);
      }
    }
  });
</script>

<div class="relative w-full h-full min-h-0">
  <canvas bind:this={canvasEl} class="w-full h-full block"></canvas>
  {#if status === 'loading'}
    <div class="absolute inset-0 flex items-center justify-center text-white/50 text-xs">{t.vrmLoading}</div>
  {:else if status === 'error' && statusText}
    <div class="absolute inset-x-2 bottom-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 text-[11px] px-2.5 py-1.5">
      VRM: {statusText}
    </div>
  {:else if status === 'ready' && showHints}
    <div class="absolute left-2 bottom-2 text-[10px] font-mono text-white/35 bg-black/40 rounded-md px-2 py-1 pointer-events-none">
      {t.vrmControls}
    </div>
  {/if}
</div>
