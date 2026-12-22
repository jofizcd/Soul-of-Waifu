const paired = 'browDown browOuterUp cheekSquint eyeBlink eyeLookDown eyeLookIn eyeLookOut eyeLookUp eyeSquint eyeWide mouthDimple mouthFrown mouthLowerDown mouthPress mouthSmile mouthStretch mouthUpperUp noseSneer'.split(' ');
export const channels = [...paired.flatMap(k => [k+'Left', k+'Right']), ...'browInnerUp cheekPuff jawForward jawLeft jawOpen jawRight mouthClose mouthFunnel mouthLeft mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper tongueOut'.split(' ')];
const key = (s:string) => s.toLowerCase().replace(/[^a-z]/g,'').replace(/^arkit/,'');
const aliases = new Map(channels.map(c => [key(c), c]));
const vowels = [['ou','u'],['oh','o'],['aa','a','mouthopen'],['ee','e'],['ih','i']];
export function createFace(vrm:any) {
  const mgr = vrm.expressionManager;
  const names = new Map<string,string>((mgr?.expressions || []).map((e:any)=>[key(e.expressionName),e.expressionName]));
  const shapes = new Map<string,Array<[number[],number]>>();
  vrm.scene.traverse((mesh:any)=>{
    if (!mesh.morphTargetInfluences) return;
    for(const [name,index] of Object.entries(mesh.morphTargetDictionary || {})){
      const c = aliases.get(key(name));
      if(!c || names.has(key(c))) continue;
      if(!shapes.has(c)) shapes.set(c,[]);
      shapes.get(c)!.push([mesh.morphTargetInfluences,Number(index)]);
    }
  });
  const has = (c:string)=>names.has(key(c)) || shapes.has(c);
  const slots = vowels.map(group=>group.map(v=>names.get(v)).find(Boolean));
  const baseline = slots[2] || slots.find(Boolean);
  const weights = new Map<string,number>();
  const raw = new Map<number[],Map<number,number>>();
  let vowel = 0;
  return {
    count:channels.filter(has).length,
    vowels:slots.filter(Boolean).length,
    jaw:!!baseline || has('jawOpen'),
    reset(){
      for(const [arr,values] of raw) for(const [idx,v] of values) arr[idx]=v;
      raw.clear();
    },
    apply(){
      for(const [c,targets] of shapes){
        for(const [arr,i] of targets){
          if(!raw.has(arr)) raw.set(arr,new Map());
          raw.get(arr)!.set(i,arr[i]);
          arr[i]=Math.max(arr[i],weights.get(c)||0);
        }
      }
    },
    update(dt:number,emotion:string,open:number,form:number,blink:number){
      vowel += (Math.max(-1,Math.min(1,form||0))-vowel)*(1-Math.exp(-16*dt));
      const position = 2+2*vowel;
      const mouth = new Map<string,number>();
      if(baseline) slots.forEach((s,i)=>{
        const id=s||baseline;
        mouth.set(id,(mouth.get(id)||0)+open*Math.max(0,1-Math.abs(position-i)));
      });
      for(const [id,value] of mouth) mgr.setValue(id,value);
      const target:Record<string,number> = {};
      const both=(k:string,v:number)=>{target[k+'Left']=target[k+'Right']=v};
      if(!baseline) target.jawOpen=open;
      if(has('mouthPucker') && has('mouthFunnel')){
        target.mouthPucker=open*Math.max(0,-vowel)*0.38;
        target.mouthFunnel=open*Math.max(0,1-Math.abs(position-1))*0.24;
        target.mouthUpperUpLeft=target.mouthUpperUpRight=open*Math.max(0,vowel)*0.16;
      }
      if(!slots[0]) target.mouthPucker=open*Math.max(0,-vowel);
      if(!slots[1]) target.mouthFunnel=open*Math.max(0,1-Math.abs(position-1));
      if(!slots[4]) both('mouthStretch',open*Math.max(0,vowel)*0.6);
      if(!names.has('blink') && !names.has('blinkleft')) both('eyeBlink',blink);
      if(/joy|love|amusement|pride|admiration|gratitude|excitement|approval|optimism|caring|desire|relief/.test(emotion)){
        both('mouthSmile',0.48*(1-open*0.65)); both('cheekSquint',0.27);
        if(emotion==='pride') target.browOuterUpLeft=0.46;
        if(emotion==='love') both('eyeSquint',0.22);
      }else if(/anger|annoyance|disapproval|disgust/.test(emotion)){
        both('browDown',0.55);both('noseSneer',emotion==='disgust'?0.55:0.14);
        both('mouthPress',0.32*(1-open));
      }else if(/sadness|grief|remorse|disappointment/.test(emotion)){
        target.browInnerUp=0.58;both('mouthFrown',0.42);
      }else if(/fear|surprise|realization/.test(emotion)){
        both('eyeWide',0.5*(1-blink));target.browInnerUp=0.5;
        if(emotion==='fear') both('mouthStretch',0.32);
      }else if(/embarrassment|nervousness/.test(emotion)){
        target.browInnerUp=0.35;target.mouthSmileLeft=0.24;target.mouthRollLower=0.25*(1-open);
      }else if(/confusion|curiosity/.test(emotion)){
        target.browOuterUpRight=0.58;target.eyeSquintLeft=0.22;
      }
      for(const c of channels){
        if(!has(c)) continue;
        const old=weights.get(c)||0;
        const v=old+((target[c]||0)-old)*(c.startsWith('eyeBlink')?1:1-Math.exp(-dt*(c.startsWith('mouth')||c==='jawOpen'?22:8)));
        weights.set(c,v);
        const id=names.get(key(c));
        if(id) mgr.setValue(id,v);
      }
    }
  };
}
