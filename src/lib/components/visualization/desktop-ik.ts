import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { VRM } from '@pixiv/three-vrm';

export function solveLimb(model:VRM, side:string, arm:boolean, target:Vector3, pole:Vector3, weight:number, undo:Array<()=>void>){
  if(weight<.001)return;
  const node=(key:string)=>model.humanoid.getNormalizedBoneNode((side+key) as any);
  const upper=node(arm?'UpperArm':'UpperLeg'), lower=node(arm?'LowerArm':'LowerLeg'), tip=node(arm?'Hand':'Foot');
  if(!upper||!lower||!tip)return;
  const pos=(bone:Object3D)=>bone.getWorldPosition(new Vector3());
  const origin=pos(upper), elbow=pos(lower), end=pos(tip);
  const a=origin.distanceTo(elbow), b=elbow.distanceTo(end);
  if(Math.min(a,b)<.0001)return;
  const axis=target.clone().sub(origin);
  const length=Math.max(Math.abs(a-b)+.00001,Math.min(axis.length(),(a+b)*.998));
  if(axis.lengthSq()<1e-10)return;
  axis.normalize();
  const along=(length*length+a*a-b*b)/(2*length);
  const bend=pole.clone().addScaledVector(axis,-axis.dot(pole));
  if(bend.lengthSq()<1e-6){
    bend.copy(elbow).sub(origin);
    bend.addScaledVector(axis,-axis.dot(bend));
    if(bend.lengthSq()<1e-6)bend.crossVectors(axis,Math.abs(axis.x)<.8?new Vector3(1,0,0):new Vector3(0,1,0));
  }
  bend.normalize();
  const joint=origin.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
  function point(bone:Object3D,child:Object3D,to:Vector3){
    const from=pos(bone);
    const q=bone.quaternion.clone();
    undo.push(()=>bone.quaternion.copy(q));
    const delta=new Quaternion().setFromUnitVectors(pos(child).sub(from).normalize(),to.clone().sub(from).normalize());
    const parent=bone.parent?.getWorldQuaternion(new Quaternion())||new Quaternion();
    bone.quaternion.premultiply(delta.multiply(parent).premultiply(parent.clone().invert()));
  }
  const u=upper.quaternion.clone(), l=lower.quaternion.clone();
  point(upper,lower,joint);
  point(lower,tip,origin.addScaledVector(axis,length));
  upper.quaternion.slerp(u,1-weight);
  lower.quaternion.slerp(l,1-weight);
}

export function grip(model:VRM,side:string,contact:Vector3,direction:Vector3,palm:Vector3,pole:Vector3,
  curl:number,weight:number,undo:Array<()=>void>,precision=false){
  if(weight<.001)return;
  const node=(key:string)=>model.humanoid.getNormalizedBoneNode((side+key) as any);
  const hand=node('Hand');
  if(!hand?.parent)return;
  const sign=(side==='left'?1:-1)*(model.meta.metaVersion==='0'?-1:1);
  const x=direction.clone().normalize().multiplyScalar(sign);
  const z=x.clone().cross(palm).negate().normalize();
  if(z.lengthSq()<.5)return;
  const y=z.clone().cross(x);
  const world=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
  const knuckle=node(precision?'IndexProximal':'MiddleProximal')??node(precision?'MiddleProximal':'IndexProximal');
  const offset=knuckle?hand.worldToLocal(knuckle.getWorldPosition(new Vector3())):new Vector3();
  offset.multiply(hand.getWorldScale(new Vector3())).applyQuaternion(world);
  solveLimb(model,side,true,contact.clone().sub(offset),pole,weight,undo);
  const apply=(bone:Object3D,q:Quaternion)=>{
    const original=bone.quaternion.clone();
    undo.push(()=>bone.quaternion.copy(original));
    bone.quaternion.slerp(q,weight);
  };
  apply(hand,hand.parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  for(const [i,finger] of ['Index','Middle','Ring','Little'].entries()){
    for(const [j,segment] of ['Proximal','Intermediate','Distal'].entries()){
      const bone=node(finger+segment);
      if(!bone)continue;
      const bend=curl*[.67,.88,.55][j]*(precision&&i===0?.55:1+i*.06);
      apply(bone,new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-sign*bend));
    }
  }
  const thumb=node('ThumbMetacarpal');
  if(thumb)apply(thumb,new Quaternion().setFromAxisAngle(new Vector3(1,0,0),sign*curl*.67));
}
