import { life } from './desktop-life';
import {everyday,everydayPose} from './desktop-routines';
import { desktopProps } from './desktop-props';
import { solveLimb, grip } from './desktop-ik';
import { invoke } from '@tauri-apps/api/core';
import type { VRM } from '@pixiv/three-vrm';
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';
import { Quaternion, Vector3, WebGLRenderTarget, type AnimationClip } from 'three';

type Point = { x: number; y: number; z: number; };
type Zone = [string, Point, Point, number];
export const avatar = {
  sill:null as number|null,climb:0,squeeze:0,shuffle:0,balance:0,bump:-Infinity,startle:-Infinity,
  cover:null as null|{left:number;right:number;top:number;bottom:number},
  lead:0,lowering:0,dragVertical:0,torsoSide:0,
  activity:'', started:0, until:0, target:null as {x:number;y:number}|null,
  perform(name:string,seconds=8){
    this.target=null;
    this.started=performance.now();
    this.gesture='';
    this.gestureAt=-Infinity;
    if(['wave','shrug','cross_arms'].includes(name)){
      this.gesture=name; this.gestureAt=this.started; seconds=1.6;
    }
    this.activity=name==='stop'?'':name;
    this.until=this.started+(this.activity?seconds*1000:0);
  },
  pointer:null as null|{x:number;y:number;at:number;flinch:number},
  lean:0, eyes:0, interest:0, landed:0,
  listening:false, sleeping:false, tired:false, tempo:1, dragSpeed:0, dragAt:0,
  gesture: '', gestureAt: -Infinity,
  action: 'idle', direction: 1, distance: 0, zone: '', touched: 0,
  anchor: null as null | { id: string; x: number; y: number; fraction: number; },
  zones: [] as Zone[], crown: .2, foot: .82, hip: .55, center: .5, frame: 0, maskAge: 0,
  zoneAt(x: number, y: number) {
    let best = Infinity, name = 'body';
    for (const [id, a, b, radius] of this.zones) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - a.x - t * dx, y - a.y - t * dy) / radius;
      const score = d + (a.z + (b.z - a.z) * t) * 10;
      if (d < 1.6 && score < best) {
        best = score;
        name = id === 'head' && y > a.y && Math.abs(x - a.x) > radius * .23 ? (x < a.x ? 'leftCheek' : 'rightCheek') : id;
      }
    }
    return name;
  }
};

export function desktopRig() {
  let target: WebGLRenderTarget | undefined, reading = false, closed = false, last = -Infinity;
  let narrow=0, cueSide=1, emphasis=0;
  let calibrated:VRM|undefined;
  let previous: VRM | undefined, step = 0, sit = 0, grab = 0, fall = 0, yaw = 0, peek = 0;
  let pendulum=0, momentum=0;
  let idleClock=0, idleBlend=0, cycle=0, lastDistance=0;
  let sleep=0, attention=0, reach=0, dodge=0, talk=0, focus=0;
  let cueTime=0, current='', seated='', lastSeat='', handSide=1;
  const recent:string[]=[];
  const routines=new Map<string,(elapsed:number,weight:number,undo:Array<()=>void>)=>void>();
  function install(model:VRM,key:string,clip:AnimationClip){
    const tracks=clip.tracks.flatMap(track=>{
      if(!track.name.endsWith('.quaternion'))return [];
      const bone=model.scene.getObjectByName(track.name.slice(0,-11));
      return bone?[{bone,sampler:track.InterpolantFactoryMethodLinear(new Float32Array(4))}]:[];
    });
    if(!tracks.length)return;
    routines.set(key,(elapsed,weight,undo)=>{
      for(const {bone,sampler} of tracks){
        const q=bone.quaternion.clone();
        undo.push(()=>bone.quaternion.copy(q));
        const offset=new Quaternion().fromArray(sampler.evaluate(elapsed));
        bone.quaternion.multiply(new Quaternion().slerp(offset,weight));
      }
    });
  }
  let surface:HTMLCanvasElement|undefined;
  const props=desktopProps();
  const feet=new Map<string,Vector3>();
  function pose(model: VRM, dt: number,camera:Camera,style:string,emotion:string,mouth:number,acting:boolean) {
    const undo: Array<() => void> = [];
    const turn = (id: string, x: number, y = 0, z = 0) => {
      const bone = model.humanoid.getNormalizedBoneNode(id as any);
      if (!bone) return;
      const q = bone.quaternion.clone();
      undo.push(() => bone.quaternion.copy(q));
      bone.rotateX(x); bone.rotateY(y); bone.rotateZ(z);
    };
    if(calibrated!==model){
      calibrated=model;
      feet.clear();
      for(const side of ['left','right'] as const){
        const foot=model.humanoid.getNormalizedBoneNode(side==='left'?'leftFoot':'rightFoot');
        if(foot)feet.set(side,model.scene.worldToLocal(foot.getWorldPosition(new Vector3())));
      }
    }
    const a = avatar.action;
    const ease = (v: number, to: number) => v + (to - v) * (1 - Math.exp(-dt * 12));
    const now=performance.now();
    if(now>=avatar.until||avatar.sleeping||a==='grab')avatar.activity='';
    const resting=a==='idle'||a==='sit';
    const scene=life.frame(now,dt,avatar.listening,resting,!!avatar.activity||avatar.sleeping||acting||now-avatar.gestureAt<1600);
    const speaking=life.speaking&&!avatar.listening;
    emphasis=ease(emphasis,resting&&!acting&&!avatar.sleeping&&now-avatar.gestureAt>1600?scene.accent:0);
    const accent=emphasis*(1-scene.weight);
    const response=resting&&!avatar.sleeping?scene.response:0;
    const lively=style==='lively', shy=style==='shy'||style==='quiet';
    const subdued=/sad|grief|nervous|remorse/.test(emotion);
    avatar.tempo=(lively?1.26:shy?.78:1)*(subdued||avatar.tired?.8:1);
    sleep=ease(sleep,+avatar.sleeping);
    attention=ease(attention,scene.attention);
    talk=ease(talk,speaking||mouth>.025?1:0);
    focus=ease(focus,avatar.interest);
    if(a==='sit'&&!seated){
      const seats=['lean','cross','brace'].filter(v=>v!==lastSeat);
      seated=lastSeat=seats[Math.floor(Math.random()*seats.length)];
    }else if(a!=='sit'&&sit<.02)seated='';
    const climbing=a==='cling';
    const guided=a==='grab'?avatar.lead:0;
    const brace=(a==='sit'&&!avatar.activity)?Math.max(0,1-(now-avatar.bump)/820):0;
    const surprise=Math.max(0,1-(now-avatar.startle)/570);
    const gripArm=avatar.anchor?.id.includes('Arm');
    const torso=avatar.anchor?.id==='body';
    const carried=a==='grab'&&!gripArm && torso;
    step = ease(step,a==='walk'?1:guided*Math.min(1,Math.abs(avatar.dragSpeed)*4));
    sit = ease(sit,climbing?avatar.climb**2:+(a==='sit'||a==='hide'));
    grab = ease(grab,a==='grab'?(1-guided)*(1-avatar.lowering*.84):0);
    fall = ease(fall, +(a === 'fall' || a === 'jump'));
    peek = ease(peek, a==='peek'||a==='hide'?avatar.lean:0);
    narrow=ease(narrow,a==='walk'?avatar.squeeze:0);
    yaw = ease(yaw,a==='walk'?avatar.direction*(1.36+.2*narrow):guided*avatar.direction*.62+grab*avatar.torsoSide*.44+(a==='sit'&&!avatar.activity?avatar.direction*.81*sit*(1-scene.weight):0));
    model.scene.rotation.y += yaw;
    const stride = Math.max(60,innerHeight*Math.max(.2,Math.min(.36,(avatar.foot-avatar.hip)*1.10)));
    cycle=(cycle+Math.max(0,avatar.distance-lastDistance)/stride)%1;
    lastDistance=avatar.distance;
    const phase = cycle * 2 * Math.PI;
    const gait=(k:number)=>{
      const t=(cycle+(k<0?.5:0))%1;
      const u=Math.max(0,2*t-1);
      const travel=t<.5?.25-t:.5*u*u*(3-2*u)-.25;
      return {travel,lift:Math.sin(Math.PI*u)**2};
    };
    const age = (performance.now() - avatar.touched) / 600;
    const pulse = age >= 0 && age < 1 ? Math.sin(age * Math.PI) : 0;
    const land = a === 'land' ? pulse : 0;
    const held = a==='grab'&&avatar.anchor?avatar.anchor.id:avatar.zone;
    const visible=resting&&scene.weight>.001;
    const object=visible?scene.kind:'';
    const task=object||avatar.activity;
    const t=object?scene.time:(now-avatar.started)/1000;
    const blend=object?scene.weight:task?Math.max(0,Math.min(1,t*3,(avatar.until-now)/330)):0;
    props.show(object,t);
    if(object)turn('head',blend*(1-attention)*(task==='music'?.08*Math.sin(6*t):.23),0,blend*(task==='music'?.12*Math.cos(3*t):.04*Math.sin(t*2)));
    if(task==='stretch')turn('spine',-.15*blend,0,.16*Math.sin(t*2)*blend);
    const atRest = !life.busy && !task && !acting && style!=='off' && !avatar.sleeping && !avatar.listening && talk<.15 && (a==='idle'||a==='sit') && performance.now()-avatar.touched>700 && performance.now()-avatar.gestureAt>1700;
    idleBlend = ease(idleBlend,+atRest);
    if(atRest){
      idleClock+=dt*avatar.tempo;
      cueTime-=dt*avatar.tempo;
      if(cueTime<=0){
        const choices=['cuff','relax','fold','pocket','roll','glance','tilt','sway',...everyday].filter(v=>{
          if(recent.includes(v))return false;
          if(['legSwing','knees','ankleCircle','cheekRest','chinRest'].includes(v))return a==='sit';
          if(['heelLift','lookShoes','claspBack','smoothHem','restHip'].includes(v))return a==='idle';
          return true;
        });
        cueSide=Math.random()<.5?1:-1;
        current=choices[Math.floor(Math.random()*choices.length)];
        recent.push(current);
        if(recent.length>14)recent.shift();
        cueTime=5+Math.random()*3;
      }
    }
    const breath=Math.sin(idleClock*1.78)*idleBlend;
    const shift=Math.sin(idleClock*.97)*idleBlend;
    const cue=(name:string)=>name===current && cueTime<4 ? idleBlend*Math.sin(cueTime*Math.PI/4)**2 : 0;
    const daily=cue(current);
    const local=4-cueTime;
    everydayPose(current,daily,local,cueSide,turn);
    const routine=routines.get(current);
    if(routine&&cueTime<=4&&idleBlend>.001)routine(4-cueTime,idleBlend,undo);
    const glance=routine?0:cue('glance'),curious=cue('tilt'),cuff=cue('cuff'),relax=cue('relax');
    const roll=routine?0:cue('roll'),fold=cue('fold'),pocket=cue('pocket');
    const pointer=avatar.pointer;
    const near=pointer && now-pointer.at<450 && a==='idle' && atRest && !avatar.tired;
    const px=pointer?pointer.x/innerWidth-avatar.center:0;
    const py=pointer?pointer.y/innerHeight-avatar.hip:0;
    if(reach<.1)handSide=px>0?1:-1;
    dodge=ease(dodge,near&&pointer.flinch>now?1:0);
    reach=ease(reach,near&&Math.abs(px)<.4&&Math.abs(px)>.12&&py>-.32&&py<.08&&Math.sign(px)===handSide?1:0);
    const pet=avatar.zone==='head' && a!=='land'?pulse:0;
    avatar.eyes=Math.max(sleep,pet,dodge,cue('coverYawn'),cue('rubEye'),avatar.tired?.3:0);
    const sad=now-avatar.landed<1900&&avatar.landed>0?Math.sin((now-avatar.landed)*Math.PI/1900):0;
    turn('head',sleep*.45+attention*.1+.085*cuff+.12*sad+.08*talk*Math.sin(now/135),
      .12*cuff+.28*focus-.32*dodge*Math.sign(px),.22*sleep+.11*attention+.12*pet);
    turn('chest',sleep*.23+.12*attention-.21*dodge+sit*(seated==='lean'?.21:seated==='brace'?-.15:0),.12*focus,.12*sad);

    const beat=scene.beat;
    const swingBeat=Math.sin(now/155);
    const headNod=beat==='yes'?.18*swingBeat:beat==='sorry'?.26:beat==='ask'?-.085:.07;
    turn('head',.14*scene.nod+accent*headNod+.135*Math.max(0,response),
      (beat==='no'?.24*swingBeat*accent:0)+.07*attention*scene.listeningTilt,
      .085*attention*scene.listeningTilt+.21*Math.min(0,response)+(beat==='ask'||beat==='maybe'?.17*scene.side*accent:0));
    turn('chest',beat==='sorry'?.13*accent:0,.085*scene.side*accent);
    turn('hips',0,.055*shift,.022*shift);
    turn('spine',.032*breath+.035*fold,.08*glance,-.06*shift+.075*cue('sway'));
    turn('chest',-.025*breath,0,.085*curious);
    turn('head',.045*breath+.14*curious,.34*glance,.19*curious-.055*shift);
    for(const [side,k] of [['left',1],['right',-1]] as const){
      const hand=k===1?relax:0;
      turn(side+'Shoulder',roll*.23*Math.sin(cueTime*5),roll*.18*Math.cos(cueTime*5),k*.08*talk);
      turn(side+'UpperLeg',0,0,-k*sit*(seated==='cross'?.19:.115));
      if(seated==='cross'&&k===1)turn(side+'UpperLeg',-.07*sit);
      for(const finger of ['Index','Middle','Ring','Little'])
        turn(side+finger+'Proximal',0,0,-k*(.08*breath+.23*grab+.15*relax));
      turn(side+'Shoulder',0,0,k*(.035*breath-.04*relax));
      turn(side+'UpperArm',.045*shift-.09*hand,0,k*(.044*idleBlend+.035*hand));
      turn(side+'LowerArm',-.07*idleBlend-.12*hand,0,k*hand*.08);
      turn(side+'Hand',.07*breath,hand*.18,k*.045*shift);
      turn(side+'LowerLeg',k*Math.sin(idleClock*3.1)*.23*idleBlend*sit);
    }
    turn('spine',.14*brace+.15*avatar.shuffle,0,.24*avatar.balance*brace);
    turn('head',-.18*surprise,-.44*yaw*sit+.42*avatar.torsoSide*grab,-.17*avatar.balance*brace);
    turn('chest',-.12*surprise,0,-.12*avatar.shuffle*Math.sin(now/75));
    const time = (performance.now() - avatar.gestureAt) / 1600;
    const gesture = (a === 'idle' || a === 'sit' || a === 'walk') && time < 1 ? Math.sin(Math.PI * time) ** 2 : 0;
    const force=performance.now()-avatar.dragAt<100?avatar.dragSpeed:0;
    const interval=Math.min(.04,dt);
    momentum+=(-48*pendulum-6*momentum+force*18)*interval;
    pendulum+=momentum*interval;
    const sway = (Math.sin(performance.now()/220)*.36+pendulum*2)*grab;
    turn('hips',0,0,.24*sway);
    turn('spine',.04*step*Math.abs(Math.sin(phase)),.13*step*Math.sin(phase));
    for (const [side, k] of [['left', 1], ['right', -1]] as const) {
      const swing = gait(k).travel * 4 * step*(1-.44*narrow);
      turn(side+'LowerArm',-.55*narrow);
      const bend = gait(k).lift * step;
      turn(side + 'UpperLeg', -sit * 1.04 - swing * .44 - bend * .22 - land * .47 - fall * (.3 + k * .2) + sway * .13 + k*.26*grab*Math.sin(performance.now()/150));
      turn(side + 'LowerLeg', grab*(.38+k*.2*Math.cos(performance.now()/150))+sit * 1.18 + bend * .66 + land * .9 + fall * .44);
      turn(side + 'Foot', -.34 * land - .23 * bend);
      const lift = held.startsWith(side) && held.includes('Arm') ? grab : 0;
      const legHold=held.includes('Leg')?grab:0;
      const raised=held.startsWith(side)?legHold:0;
      turn(side+'UpperLeg',-.61*raised,0,k*.16*raised);
      turn(side+'LowerLeg',.32*(legHold-raised));
      turn(side+'UpperArm',0,0,k*(.36*legHold+(held==='head'?.15*grab:0)));
      const tuck=carried?grab*.62:climbing?(1-avatar.climb)*(.46+.22*k):0;
      const kick=avatar.shuffle*Math.max(0,k*Math.sin(now/62));
      turn(side+'UpperLeg',-tuck-kick*.22);
      turn(side+'LowerLeg',tuck*1.28+kick*.41);
      turn(side+'Foot',grab*.24-avatar.lowering*.15);
      turn(side+'UpperArm',0,0,k*(.42*surprise+.21*avatar.shuffle));
      turn(side + 'UpperArm', swing * .42 - .24 * sit, 0, k * (grab*.35+lift * 1.62 + fall * .67 + land * .19));
      turn(side + 'LowerArm', -Math.abs(swing) * .2);
      if(avatar.gesture==='shrug')turn(side+'Shoulder',0,0,k*gesture*.24);
    }
    const lean=peek*avatar.direction*(model.meta.metaVersion==='0'?-1:1);
    turn('spine', .25 * land + .09 * sit + .12 * grab, 0, sway * .16 + lean * (a==='hide'?.22:.46));
    turn('chest',0,-peek*avatar.direction*.2,lean*.17);
    turn('head',.09*peek,-peek*avatar.direction*.3,-lean*.28);
    if (a === 'idle' || a === 'sit') {
      const cheek = held.endsWith('Cheek');
      turn('head', pulse * (held === 'head' ? .24 : .08), 0, pulse * (cheek ? (held === 'leftCheek' ? -.26 : .26) : .09));
    }
    const node=(key:string)=>model.humanoid.getNormalizedBoneNode(key as any)?.getWorldPosition(new Vector3());
    const pelvis=model.humanoid.getNormalizedBoneNode('hips');
    if(pelvis && land>0){
      const height=pelvis.position.y;
      undo.push(()=>{pelvis.position.y=height});
      pelvis.position.y-=Math.abs(height)*.105*land;
    }
    const hip=node('hips'), head=node('head');
    if(hip&&head){
      const unit=hip.distanceTo(head);
      const forward=model.meta.metaVersion==='0'?-1:1;
      const rotation=model.scene.getWorldQuaternion(new Quaternion());
      const axis=(x:number,y:number,z:number)=>new Vector3(x*forward,y,z*forward).applyQuaternion(rotation);
      const sip=(.5-.5*Math.cos(t*1.16))**2;
      const root=props.root;
      const height=task==='tea'?.37+.475*sip:task==='phone'?.50:task==='read'?.43:.27;
      const depth=task==='tea'?.455-.18*sip:task==='draw'?.455:task==='laptop'?.435:.475;
      if(object){
        if(root.parent!==model.scene)model.scene.add(root);
        const center=task==='music'?head.clone().addScaledVector(axis(0,.085,0),unit):
          hip.clone().addScaledVector(axis(task==='tea'?.14*(1-sip):0,height,depth),unit);
        const lift=task==='music'?.25:task==='read'||task==='tea'?-.23:-.055;
        center.addScaledVector(axis(0,lift,task==='music'?0:-.09),unit*(1-blend));
        props.fade(blend);
        root.position.copy(model.scene.worldToLocal(center));
        root.scale.setScalar(unit*(.85+.15*blend)/model.scene.getWorldScale(new Vector3()).y);
        root.rotation.set(0,forward<0?Math.PI:0,0);
        root.rotateX(task==='tea'?-.44*sip:task==='read'?.21:task==='phone'?.18:task==='draw'?.43:0);
        root.updateWorldMatrix(true,false);
      }
      for(const [side,k] of [['left',1],['right',-1]] as const){
        const foot=node(side+'Foot');
        if(foot){
          if(!feet.has(side))feet.set(side,model.scene.worldToLocal(foot.clone()));
          const floor=feet.get(side)!;
          const {travel,lift}=gait(k);
          const pixel=2*hip.distanceTo(camera.position)*Math.tan(((camera as any).fov||30)*Math.PI/360)/Math.max(1,innerHeight);
          const goal=model.scene.localToWorld(floor.clone());
          goal.x+=avatar.direction*travel*stride*pixel*step;
          goal.y+=unit*.14*lift*step;
          solveLimb(model,side,false,goal,axis(0,0,1),Math.max(step,land,acting||a!=='idle'?0:(1-sit)*(1-(k===cueSide?cue('heelLift'):0))),undo);
        }
        const elbow=axis(k,-1,-.35);
        const aim=(base:Vector3,x:number,y:number,z:number,weight:number)=>{
          solveLimb(model,side,true,base.clone().addScaledVector(axis(x,y,z),unit),elbow,weight,undo);
        };
        aim(hip,k*.36,-.09,-.15,seated==='brace'?sit:0);
        const handAt=(x:number,y:number,z:number,dir:Vector3,normal:Vector3,curl:number,weight:number)=>{
          if(weight<.001)return;
          grip(model,side,hip.clone().addScaledVector(axis(x,y,z),unit),dir,normal,axis(k*.7,-1,-.28),curl,weight,undo);
        };
        if(!object&&gesture && avatar.gesture==='wave' && k===-1){
          const swing=Math.sin(time*8*Math.PI);
          handAt(-.55+.05*swing,.95,.31,axis(.38*swing,1,0),axis(0,0,1),.06,Math.min(1,gesture*2));
        }
        if(!object&&gesture && avatar.gesture==='shrug'){
          handAt(.66*k,.64,.34,axis(.73*k,.14,.62),axis(0,1,0),.16,Math.min(1,gesture*1.6));
        }
        if(!object&&gesture && avatar.gesture==='cross_arms'){
          handAt(-k*.224,.415+.063*k,.325+.054*k,axis(-k,.21,-.12),axis(0,0,-1),.31,Math.min(1,gesture*1.8));
        }
        handAt(.045*k,.063+.025*k,.294+.044*k,axis(-k,-.24,0),axis(0,0,-1),.24,fold);
        handAt(k===1?.282:.165,.045+.014*Math.sin(t*5),k===1?.232:.307,axis(k===1?-.22:1,k===1?-1:.05,0),axis(0,0,-1),.36,cuff);
        if(k===-1)aim(hip,-.285,.025,.17,pocket);
        if(a==='sit'&&!task&&!daily&&!speaking&&!gesture){
          const steady=Math.max(brace,seated==='brace'?sit:0);
          if(steady)handAt(k*.37,-.065,.11,axis(-k*.13,-.24,1),axis(0,-1,0),.35,steady);
        }
        if(daily>.001&&resting){
          const selected=k===cueSide;
          const flick=Math.sin(local*6);
          const palm=(x:number,y:number,z:number,curl=.25)=>handAt(x,y,z,axis(-k,.12,.24),axis(0,0,-1),curl,daily);
          if(current==='warmHands')palm(k*.054,.37+k*.037*flick,.37+.05*k,.35);
          if(current==='thumbs')aim(hip,k*.11,.18,.33,daily);
          if(current==='dustSleeve'){
            if(selected)aim(hip,k*.18,.22,.38,daily);
            else palm(-k*(.23+.055*flick),.29+.065*flick,.45);
          }
          if(current==='smoothHem')palm(k*.29,-.06+.055*flick,.19);
          if(current==='claspBack')palm(k*.062,.068,-.31+.048*k);
          if(current==='knees')palm(k*.16,-.15,.51);
          if(selected){
            if(current==='checkClock')handAt(k*.055,.47,.405,axis(-k,.11,.08),axis(0,-1,.1),.43,daily);
            if(current==='countFingers')aim(hip,k*.26,.48,.42,daily);
            if(current==='restHip')palm(k*.34,.13,.115);
            if(current==='straightenCollar')palm(k*.125,.68+.019*flick,.235,.59);
            if(current==='checkNails')handAt(k*.24,.61,.41,axis(-k*.23,1,.2),axis(0,0,-1),.18+.16*flick,daily);
            const face=(x:number,y:number,z:number,curl:number)=>{
              grip(model,side,head.clone().addScaledVector(axis(k*x,y,z),unit),axis(-k*.44,.85,.1),axis(0,0,-1),elbow,curl,daily,undo);
            };
            if(current==='brushHair')face(.285,.09+.075*Math.cos(local*1.5),.115+.09*Math.sin(local*1.5),.21);
            if(current==='rubEye')face(.11+.013*flick,.071,.25,.92);
            if(current==='coverYawn')face(.055,-.035,.285,.32);
            if(current==='chinRest')face(.065,-.142,.19,1.14);
            if(current==='cheekRest')face(.179,-.035,.163,.42);
          }
        }
        if(accent>.001&&!task&&resting&&beat!=='sorry'&&beat!=='no'&&beat!=='yes'){
          const both=beat==='maybe'||beat==='compare'||beat==='excited';
          if(both||k===scene.side){
            const spread=beat==='maybe'?.54:beat==='excited'?.48:.35;
            const y=beat==='compare'?.44+.105*k*swingBeat:beat==='ask'?.55:.385;
            if(beat==='count'){
              handAt(k*.32,.56,.42,axis(.11*k,1,0),axis(0,0,1),.98,accent);
              for(const joint of ['Proximal','Intermediate','Distal']){
                const finger=model.humanoid.getNormalizedBoneNode((side+'Index'+joint) as any);
                if(finger){
                  const saved=finger.quaternion.clone();
                  undo.push(()=>finger.quaternion.copy(saved));
                  finger.quaternion.slerp(new Quaternion(),accent);
                }
              }
            }else handAt(k*spread,y,.45,axis(k*.31,.24,1),axis(0,1,0),.19,accent);
          }
        }
        if(carried)handAt(k*.405,.25,.35,axis(k*.34,-.6,.7),axis(-k,0,0),.28,grab);
        if(climbing&&avatar.sill!==null){
          const p=hip.clone().addScaledVector(axis(k*(.38-.12*avatar.climb),0,.23-.17*avatar.climb**4),unit).project(camera);
          p.y=1-2*(avatar.sill-3)/innerHeight;
          grip(model,side,p.unproject(camera),axis(-k*.1,-.28-.95*avatar.climb**5,.96),axis(0,-1,0),axis(k,-1,-.3),.67,1,undo);
        }
        if(a==='grab'&&gripArm&&avatar.anchor?.id.startsWith(side)){
          const pin=avatar.anchor;
          const goal=new Vector3(pin.x*2/innerWidth-1,1-pin.y*2/innerHeight,hip.clone().project(camera).z).unproject(camera);
          goal.z+=unit*.24;
          solveLimb(model,side,true,goal,axis(k,-1,-.3),1,undo);
          turn(side+'Hand',.14,0,-k*.12);
        }
        const hold=(x:number,y:number,z:number,dir:Vector3,normal:Vector3,curl:number,precision=false)=>{
          const target=root.localToWorld(new Vector3(x,y,z));
          grip(model,side,target,dir.transformDirection(root.matrixWorld),normal.transformDirection(root.matrixWorld),elbow,curl,Math.min(1,blend*2),undo,precision);
        };
        const vec=(x:number,y:number,z:number)=>new Vector3(x,y,z);
        if(task==='read'){
          hold(k*.238,-.069,-.018,vec(-k,.48,.08),vec(0,0,-1),.29);
        }else if(task==='laptop'){
          if(k===1)hold(.188,-.058,.09,vec(-1,.03,.19),vec(0,1,0),.12);
          else hold(-.103+.061*Math.sin(t*2),.077+.012*Math.sin(13*t),-.095,vec(.25,-.08,1),vec(0,-1,0),.35);
        }else if(task==='draw'){
          if(k===-1){
            const {x,y,z}=props.tip;
            hold(x-.054,y+.028,z+.056,vec(1,-.29,-.06),vec(0,-.3,-1),1.13,true);
          }else hold(.174,-.042,.086,vec(-1,.02,.1),vec(0,1,0),.15);
        }else if(task==='tea'&&k===1){
          hold(.208,-.008,.053,vec(-.79,.12,.56),vec(-.5,0,-1),1.22);
        }else if(task==='phone'){
          hold(k*.109,-.065+.017*k,.029,vec(-k*.045,1,.04),vec(-k,0,-.38),.27);
        }
        if(task==='music')aim(head,k*.25,.06,0,blend*(.5+.5*Math.cos(t*1.3)));
        if(task==='stretch')handAt(k*.39,1.43+.06*Math.sin(t*2),.075,axis(.17*k,1,0),axis(0,0,1),.14,blend);
        if(task==='point'&&avatar.target){
          const {x,y}=avatar.target;
          if(k===(x<innerWidth*.5?1:-1)){
            const point=new Vector3(x*2/innerWidth-1,1-y*2/innerHeight,hip.clone().project(camera).z).unproject(camera);
            const shoulder=node(side+'UpperArm');
            if(shoulder){
              const ray=point.clone().sub(shoulder).normalize();
              grip(model,side,point,ray,axis(0,-1,-.35),elbow,.92,blend,undo,true);
              for(const joint of ['Proximal','Intermediate','Distal']){
                const finger=model.humanoid.getNormalizedBoneNode((side+'Index'+joint) as any);
                if(finger){
                  const saved=finger.quaternion.clone();
                  undo.push(()=>finger.quaternion.copy(saved));
                  finger.quaternion.slerp(new Quaternion(),blend);
                }
              }
            }
          }
        }
        if(!task&&!daily&&!speaking&&k===handSide&&pointer&&reach>.001){
          const depth=hip.clone().project(camera).z;
          const point=new Vector3(pointer.x*2/innerWidth-1,1-pointer.y*2/innerHeight,depth).unproject(camera);
          point.z=hip.z+unit*.38;
          solveLimb(model,side,true,point,elbow,reach,undo);
        }
      }
    }
    return () => { for (let i=undo.length-1;i>=0;i--) undo[i](); };
  }
  function anchor(model: VRM, camera: Camera, wp: number) {
    const pin = avatar.anchor;
    if (!pin || avatar.action !== 'grab') return;
    const limb = pin.id.endsWith('Arm') || pin.id.endsWith('Leg');
    const start = limb ? pin.id : pin.id === 'body' ? 'hips' : 'head';
    const end = limb ? (start.includes('Upper') ? start.replace('Upper', 'Lower') : start.slice(0, start.indexOf('Lower')) + (start.endsWith('Arm') ? 'Hand' : 'Foot')) : pin.id === 'body' ? 'neck' : 'head';
    const a = model.humanoid.getRawBoneNode(start as any), b = model.humanoid.getRawBoneNode(end as any);
    if (!a || !b) return;
    const pos = a.getWorldPosition(new Vector3()).lerp(b.getWorldPosition(new Vector3()), pin.fraction).project(camera);
    const dx = pin.x - (1 + pos.x) * innerWidth / 2, dy = pin.y - (1 - pos.y) * innerHeight / 2;
    model.scene.position.x += dx * wp;
    model.scene.position.y -= dy * wp;
  }
  function project(model: VRM, camera: Camera, w: number, h: number) {
    const point = (key: string) => {
      const bone = model.humanoid.getRawBoneNode(key as any) as Object3D | null;
      if (!bone) return null;
      const p = bone.getWorldPosition(new Vector3()).project(camera);
      return { x: (1 + p.x) * w / 2, y: (1 - p.y) * h / 2, z: p.z };
    };
    const zones: Zone[] = [];
    const zone = (id: string, a: Point | null, b: Point | null, r: number) => { if (a && b) zones.push([id, a, b, r]); };
    const hips = point('hips'), head = point('head');
    if (!hips || !head) return;
    const unit = Math.max(h * .13, Math.abs(hips.y - head.y));
    const face = { ...head, y: head.y - unit * .11 };
    zone('head', face, face, unit * .23);
    zone('body', hips, point('neck') || head, unit * .24);
    let feet = 0;
    for (const side of ['left', 'right']) {
      for (const limb of ['Arm', 'Leg']) {
        const top = point(side + 'Upper' + limb), mid = point(side + 'Lower' + limb);
        const end = point(side + (limb === 'Arm' ? 'Hand' : 'Foot'));
        zone(side + 'Upper' + limb, top, mid, unit * .13);
        zone(side + 'Lower' + limb, mid, end, unit * .11);
        if (limb === 'Leg' && end) feet = Math.max(feet, end.y);
      }
    }
    if(avatar.action!=='grab')avatar.crown = Math.max(0,(face.y-unit*.31)/h);
    avatar.zones = zones;
    avatar.center = hips.x / w;
    if ((avatar.action === 'idle'||!previous) && feet > hips.y) avatar.foot = Math.min(1, (feet + unit * .096) / h);
    if(avatar.action!=='grab')avatar.hip = (hips.y + unit * .11) / h;
  }
  async function sample(renderer: WebGLRenderer, scene: Scene, camera: Camera, model: VRM) {
    const canvas = renderer.domElement;
    surface=canvas;
    const w = canvas.clientWidth, h = canvas.clientHeight, now = performance.now();
    avatar.frame = last > 0 ? now - last : 0;
    if (!w || !h || closed || reading || now - last < 32 || !model.scene.visible) return;
    last = now; previous = model;
    const cover=avatar.cover;
    const clip=cover?'polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+
      [cover.left+'px '+cover.top+'px',cover.right+'px '+cover.top+'px',cover.right+'px '+cover.bottom+'px',cover.left+'px '+cover.bottom+'px',cover.left+'px '+cover.top+'px'].join(',')+')':'';
    if(canvas.style.clipPath!==clip)canvas.style.clipPath=clip;
    project(model, camera, w, h);
    const width = Math.min(256, Math.ceil(w / 3)), height = Math.min(384, Math.ceil(h / 3));
    reading = true;
    const bits = new Uint8Array(Math.ceil(width * height / 8));
    try {
      try {
        target ??= new WebGLRenderTarget(width, height);
        target.setSize(width, height);
        const saved = renderer.getRenderTarget();
        const shadows = renderer.shadowMap.autoUpdate;
        try {
          renderer.shadowMap.autoUpdate = false;
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
        } finally { renderer.setRenderTarget(saved); renderer.shadowMap.autoUpdate = shadows; }
        const rgba = new Uint8Array(width * height * 4);
        await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, rgba);
        if (closed || previous !== model || w !== canvas.clientWidth || h !== canvas.clientHeight || performance.now() - now > 240) return;
        for (let y = 0; y < height; y++)for (let x = 0; x < width; x++) {
          const i = y * width + x;
          if (rgba[((height - y - 1) * width + x) * 4 + 3] >= 32) bits[i >> 3] |= 1 << (i & 7);
        }
      } catch {
        if (closed) return;
        for (const [, a, b, r] of avatar.zones) {
          const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - r) * width / w));
          const y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - r) * height / h));
          const dx = b.x - a.x, dy = b.y - a.y;
          for (let y = y0; y < height && y * h / height < Math.max(a.y, b.y) + r; y++) {
            for (let x = x0; x < width && x * w / width < Math.max(a.x, b.x) + r; x++) {
              const u = x * w / width - a.x, v = y * h / height - a.y;
              const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy || 1)));
              const i = y * width + x;
              if (Math.hypot(u - dx * t, v - dy * t) < r) bits[i >> 3] |= 1 << (i & 7);
            }
          }
        }
      }
      if(cover){
        const left=Math.max(0,Math.floor(cover.left*width/w)),right=Math.min(width,Math.ceil(cover.right*width/w));
        for(let row=Math.max(0,Math.floor(cover.top*height/h));row<Math.min(height,cover.bottom*height/h);row++){
          for(let col=left;col<right;col++){
            const i=row*width+col;
            bits[i>>3]&=~(1<<(i&7));
          }
        }
      }
      avatar.maskAge = performance.now() - now;
      await invoke('companion_mask', { width, height, bits: btoa(String.fromCharCode(...bits)) });
    } finally { reading = false; if (closed) target?.dispose(); }
  }
  return { install, pose, sample, anchor, dispose() { if(surface)surface.style.clipPath='';props.dispose(); avatar.perform('stop'); closed = true; previous = undefined; if (!reading) target?.dispose(); avatar.pointer=null;avatar.eyes=0;avatar.interest=0;avatar.zones = []; avatar.gesture = ''; } };
}
