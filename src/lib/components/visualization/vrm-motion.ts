import { Quaternion, Vector3, type Object3D } from 'three';
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';

export const styles = ['natural','quiet','shy','lively','proud','off'] as const;

const natural = {
  amount:1, tempo:1, tilt:0, avoid:1, gazeHold:1, posture:0, shoulder:0,
  elbow:.86, inward:.54, extension:1, turn:1, nod:1, pause:.34, lead:.68,
  reflect:1, first:1, second:.8, rise:2.15, settle:1.65
};
const profiles = {
  natural,
  quiet: {...natural, amount:.64, tempo:.78, avoid:.7, elbow:.55, inward:.42,
    extension:.58, turn:.45, nod:.55, pause:.48, lead:.85, first:.75, second:.42, rise:1.55, settle:1.3},
  shy: {...natural, amount:.76, tempo:.88, tilt:.075, avoid:1.8, gazeHold:1.4,
    posture:.055, shoulder:.065, elbow:.83, inward:.61, extension:.36, turn:.65,
    nod:.68, lead:.96, reflect:1.4, first:.52, second:.64, rise:1.85},
  lively: {...natural, amount:1.32, tempo:1.24, tilt:-.015, avoid:.82, gazeHold:.65,
    posture:.024, elbow:.98, inward:.46, extension:1.18, turn:1.28, nod:1.32,
    lead:.84, reflect:.72, first:.92, second:1.1, rise:2.65, settle:2},
  proud: {...natural, amount:.88, tempo:.9, tilt:-.08, avoid:.6, gazeHold:.74,
    posture:-.045, shoulder:-.05, elbow:.94, inward:.49, extension:.86, turn:.7,
    nod:.38, lead:.26, reflect:.45, first:.45, second:1.18, pause:.46, rise:1.72, settle:1.36},
  off: {...natural, amount:0, avoid:0}
};
const fields=Object.keys(natural) as (keyof typeof natural)[];
const smooth = (a:number,b:number,k:number,dt:number) => a+(b-a)*(1-Math.exp(-k*dt));
const pulse = (x:number) => x>0 && x<1 ? Math.sin(Math.PI*x)**2 : 0;

export function createMotion(model:VRM) {
  const node=(name:VRMHumanBoneName)=>model.humanoid.getNormalizedBoneNode(name);
  const bones=new Map<VRMHumanBoneName,{bone:Object3D,rest:Quaternion}>();
  const hips=node('hips');
  const forward=model.meta.metaVersion==='0' ? -1 : 1;
  const hipPosition=new Vector3();
  const axis=new Vector3();
  const parentRotation=new Quaternion();
  const delta=new Quaternion();
  function lift(name:VRMHumanBoneName,radians:number,inward=0){
    const bone=bones.get(name)?.bone;
    if(!bone?.parent || !radians) return;
    bone.parent.getWorldQuaternion(parentRotation).invert();
    axis.set(1,0,0).applyQuaternion(parentRotation);
    bone.quaternion.premultiply(delta.setFromAxisAngle(axis,-radians));
    if(inward){
      axis.set(0,1,0).applyQuaternion(parentRotation);
      bone.quaternion.premultiply(delta.setFromAxisAngle(axis,-inward));
    }
  }
  const scale=Math.abs(model.humanoid.normalizedRestPose.hips?.position?.[1] || 1);
  function rotate(name:VRMHumanBoneName,x:number,y:number,z:number){
    let entry=bones.get(name);
    if(!entry){
      const bone=node(name);
      if(!bone) return;
      entry={bone,rest:bone.quaternion.clone()};
      bones.set(name,entry);
    }
    entry.bone.rotateX(x);
    entry.bone.rotateY(y);
    entry.bone.rotateZ(z);
  }
  let phase=0, time=0, speed=1, power=0, chin=0, free=1;
  let gaze=0, gazeTarget=0, glanceAt=2+Math.random()*3, returnAt=0;
  let shift=0, weight=0, shiftAt=1.5, breath=0;
  let voice=0, talkTime=0, talkBlend=0, hold=0;
  let applied=false;
  const pose={...natural};
  let initialized=false;
  const chest=node('chest')?'chest':'spine';
  return {
    glance:0,
    apply(dt:number,style:string,emotion:string,level:number,tracking:boolean,acting:boolean,cue:boolean){
      const target=Object.hasOwn(profiles,style)?profiles[style as keyof typeof profiles]:natural;
      for(const field of fields) pose[field]=initialized?smooth(pose[field],target[field],6,dt):target[field];
      initialized=true;
      const {amount,tempo,tilt,avoid}=pose;
      const active=/^(joy|anger|excitement|surprise|fear|amusement|nervousness)$/.test(emotion);
      const subdued=/^(sadness|grief|remorse|disappointment|relief|embarrassment)$/.test(emotion);
      speed=smooth(speed,tempo*(active ? 1.2 : subdued ? .82 : 1),2,dt);
      power=smooth(power,amount*(active ? 1.18 : subdued ? .74 : 1),3,dt);
      chin=smooth(chin,amount?tilt+(subdued ? .06 : emotion==='pride' ? -.06 : 0):0,3,dt);
      free=smooth(free,acting?0:1,acting?13:3,dt);
      this.glance=0;
      if(!target.amount && power<.001){
        hold=talkTime=talkBlend=voice=0;
        return;
      }
      applied=true;
      for(const {bone,rest} of bones.values()) rest.copy(bone.quaternion);
      if(hips) hipPosition.copy(hips.position);
      time+=dt;
      phase+=dt*speed;
      voice=smooth(voice,level,level>voice?16:6,dt);
      breath+=dt*(1.46*speed+.23*voice+.11*Math.sin(phase*.56));
      const inhale=Math.sin(breath)+.13*Math.sin(2*breath);
      if(phase>shiftAt){
        weight=(weight>0?-1:1)*(.36+.64*Math.random());
        shiftAt=phase+4+Math.random()*6;
      }
      shift=smooth(shift,weight,1.1,dt);
      if(time>glanceAt){
        gazeTarget=(Math.random()<.5?-1:1)*(.5+Math.random()*.5);
        returnAt=time+(.55+Math.random()*.9)*pose.gazeHold;
        glanceAt=returnAt+(3+Math.random()*5)/Math.max(.5,avoid);
      }
      gaze=smooth(gaze,tracking||time>returnAt?0:gazeTarget,6,dt);
      const quiet=free*power;
      const torso=power*(.24+.76*free);
      const lean=shift*quiet;
      if(hips && node('leftUpperLeg') && node('rightUpperLeg')){
        const offset=.012*lean;
        hips.position.x+=scale*offset;
        for(const leg of ['leftUpperLeg','rightUpperLeg'] as const) rotate(leg,0,0,-offset);
      }
      rotate(chest,forward*(.014*inhale*torso+pose.posture*quiet),.028*lean,-.021*lean);
      const look=quiet*(cue?0:1);
      this.glance=gaze*look;
      rotate('neck',.012*Math.sin(phase*1.1)*look,.09*gaze*look,.016*lean);
      rotate('head',forward*(chin*free+(.021*Math.abs(gaze)+.012*Math.sin(phase*1.57))*look),
        (.065*gaze+.021*Math.sin(phase*.87))*look,.022*Math.sin(phase*.68)*look);
      hold=level>.035 ? pose.pause : Math.max(0,hold-dt);
      talkBlend=Math.max(0,Math.min(1,talkBlend+dt*(hold>0 ? pose.rise : -pose.settle)));
      if(talkBlend>0) talkTime=(talkTime+dt*(.6+.4*speed))%9.6;
      else talkTime=0;
      const talk=talkBlend*talkBlend*(3-2*talkBlend)*free*Math.min(1,power*1.6);
      const explain=pulse((talkTime-.35)/2.65);
      const reflect=pose.reflect*pulse((talkTime-3.1)/2.75);
      const emphasize=pulse((talkTime-5.8)/2.1);
      const settle=pulse((talkTime-7.5)/1.95);
      const beat=Math.min(1.28,(pose.first*explain+pose.second*emphasize)*power*pose.extension);
      const turn=talk*pose.turn*(.055*explain-.065*reflect+.035*settle);
      rotate(chest,forward*talk*(.028*beat-.014*reflect),turn,-turn*.32);
      if(!cue) rotate('head',forward*talk*pose.nod*(.06*emphasize-.028*reflect+.032*settle),-turn*.6,talk*.046*reflect);
      for(const side of ['left','right'] as const){
        const sign=side==='left'?1:-1;
        const arm=side==='left'?'leftUpperArm':'rightUpperArm';
        const elbow=side==='left'?'leftLowerArm':'rightLowerArm';
        const lead=side==='right' ? 1 : pose.lead;
        const reach=talk*lead*beat;
        rotate(side==='left'?'leftShoulder':'rightShoulder',0,-sign*pose.shoulder*quiet,sign*(.014*inhale*torso+.021*reach));
        rotate(arm,0,0,sign*.009*torso*inhale);
        lift(arm,talk*(.14+.045*settle)+.16*reach);
        rotate(elbow,0,0,0);
        lift(elbow,talk*(pose.elbow+.12*lead+.16*reflect-.08*settle)-.07*reach,
          sign*(Math.min(.65,talk*(pose.inward+.11*reflect))-.38*reach));
        rotate(side==='left'?'leftHand':'rightHand',-.17*reach,sign*(.09*talk+.19*reach),sign*.08*talk*reflect);
      }
    },
    restore(){
      if(!applied) return;
      for(const {bone,rest} of bones.values()) bone.quaternion.copy(rest);
      if(hips) hips.position.copy(hipPosition);
      applied=false;
    }
  };
}
