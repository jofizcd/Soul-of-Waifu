import type { AnimationAction, AnimationMixer } from 'three';

export function createBlend(mixer: AnimationMixer, idle: AnimationAction) {
  const weights = new Map<AnimationAction, { from:number; to:number }>();
  let elapsed=0;
  let duration=0;
  idle.reset().setEffectiveWeight(1).play();
  weights.set(idle,{from:1,to:1});

  function transition(targets:AnimationAction[], seconds:number) {
    for(const action of targets){
      if(!weights.has(action)){
        action.reset().setEffectiveWeight(0).play();
        weights.set(action,{from:0,to:1});
      }
    }
    for(const [action,weight] of weights){
      weight.from=action.getEffectiveWeight();
      weight.to=targets.includes(action)?1:0;
    }
    elapsed=0;
    duration=seconds;
  }

  return {
    get transitioningToIdle(){return duration>0 && weights.get(idle)?.to===1;},
    play(action:AnimationAction, support?:AnimationAction, keepIdle=false){
      transition(support?[action,support]:keepIdle?[action,idle]:[action],.34);
      if(support) support.time=idle.time;
    },
    rest(){
      transition([idle],.58);
    },
    update(dt:number){
      if(!duration) return;
      elapsed+=dt;
      const t=Math.min(1,elapsed/duration);
      const mix=t*t*(3-2*t);
      for(const [action,weight] of weights){
        action.setEffectiveWeight(weight.from+(weight.to-weight.from)*mix);
        if(t===1 && !weight.to && action!==idle){
          action.stop();
          mixer.uncacheAction(action.getClip());
          weights.delete(action);
        }
      }
      if(t===1) duration=0;
    }
  };
}
