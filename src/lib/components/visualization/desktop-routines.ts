export const everyday=[
  'neckSide','chinDown','checkClock','listenSide','lookUp','lookBack','traceFloor','lookShoes',
  'sigh','straighten','shoulderDrop','shoulderBack','warmHands','thumbs','countFingers','wrists',
  'dustSleeve','smoothHem','checkNails','claspBack','restHip','straightenCollar','brushHair','rubEye',
  'coverYawn','chinRest','cheekRest','knees','toeTap','ankleCircle','heelLift','legSwing'
];

type Turn=(id:string,x:number,y?:number,z?:number)=>void;
export function everydayPose(name:string,w:number,t:number,s:number,turn:Turn){
  if(w<.001)return;
  const wave=Math.sin(t*3.1),fast=Math.sin(t*8);
  const tilt=(joint:string,x:number,y=0,z=0)=>turn(joint,w*x,w*y,w*z);
  const arm=s>0?'left':'right';
  switch(name){
    case 'neckSide':tilt('neck',.07,.06*s,.18*s);tilt(arm+'Shoulder',0,0,-s*.09);break;
    case 'chinDown':tilt('head',.22+.045*wave);tilt('chest',.07);break;
    case 'checkClock':tilt('head',.22,.25*s);tilt('spine',.06);break;
    case 'listenSide':tilt('head',-.03,.27*s,.21*s);tilt('spine',0,0,s*.08);break;
    case 'lookUp':tilt('head',-.21,.24*wave);tilt('chest',-.065);break;
    case 'lookBack':tilt('chest',0,.32*s);tilt('head',0,.48*s,-.06*s);break;
    case 'traceFloor':tilt('head',.21,.38*wave);break;
    case 'lookShoes':tilt('spine',.19);tilt('head',.24,.15*s);tilt(arm+'Foot',-.18);break;
    case 'sigh':tilt('chest',-.12*wave);tilt('neck',.08-.09*wave);break;
    case 'straighten':tilt('spine',-.115);tilt('chest',-.07);tilt('head',.085);break;
    case 'shoulderDrop':tilt(arm+'Shoulder',0,0,s*(.09*wave-.07));tilt('neck',0,0,-.105*s);break;
    case 'shoulderBack':for(const k of [-1,1])tilt((k>0?'left':'right')+'Shoulder',0,.16*k,.055*k);break;
    case 'thumbs':for(const side of ['left','right'])tilt(side+'ThumbProximal',.26*fast,.15*wave);break;
    case 'countFingers':
      for(const [i,digit] of ['Index','Middle','Ring','Little'].entries()){
        const curl=.4*(1+Math.sin(4*t-i));
        tilt(arm+digit+'Intermediate',0,0,-s*curl);
        tilt(arm+digit+'Proximal',0,0,-s*curl*.6);
      }
      tilt('head',.21,.14*s);break;
    case 'wrists':for(const side of ['left','right'])tilt(side+'Hand',.14*wave,.17*Math.cos(t*3.1),.19*wave);break;
    case 'checkNails':tilt('head',.19,.18*s,.09*s);break;
    case 'rubEye':tilt('head',.11,0,s*.085);break;
    case 'coverYawn':tilt('head',-.15);tilt('chest',-.065);break;
    case 'chinRest':case 'cheekRest':tilt('head',.09,.06*s,.11*s);tilt('spine',.11);break;
    case 'toeTap':tilt(arm+'Foot',-.18*Math.abs(fast));break;
    case 'ankleCircle':tilt(arm+'Foot',.15*wave,.19*Math.cos(t*3),.12*wave);break;
    case 'heelLift':tilt(arm+'LowerLeg',.32);tilt(arm+'Foot',.24);break;
    case 'legSwing':tilt('rightLowerLeg',.28*wave);tilt('leftLowerLeg',-.28*wave);break;
  }
}
