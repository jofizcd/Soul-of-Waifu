import { sstep } from './rig-math';

export type SowEyeStateId = 'open' | 'half' | 'closed' | 'smile' | 'sad' | 'surprise';
export type SowMouthStateId = 'closed' | 'a_half' | 'a' | 'i' | 'o' | 'angry' | 'sad';

export const EYE_OPEN_MIN = 0.75;
export const EYE_CLOSED_MAX = 0.22;
export const EYE_FADE_SEC = 0.06;
export const MOUTH_OPEN_MIN = 0.12;

export function eyeStateRank(state: SowEyeStateId): number {
  if (state === 'open') return -1;
  if (state === 'closed' || state === 'smile') return 1;
  return 0; 
}

export function selectEyeTargetState(
  open: number,
  smile: number,
  form: number,
  isBlinking = false,
): SowEyeStateId {
  const emotionalState: SowEyeStateId =
    form <= -0.4
      ? 'sad'
      : form >= 0.72
        ? 'surprise'
        : smile >= 0.75 || (form >= 0.52 && smile >= 0.4)
          ? 'smile'
          : form <= -0.15
            ? 'half'
            : 'open';

  if (isBlinking) {
    if (open < 0.45) {
      return smile >= 0.45 || (form >= 0.35 && form < 0.72) ? 'smile' : 'closed';
    }
    return emotionalState;
  }

  if (open < EYE_CLOSED_MAX) {
    return smile >= 0.45 || (form >= 0.35 && form < 0.72) ? 'smile' : 'closed';
  }

  if (smile >= 0.75) {
    return 'smile';
  }

  if (open < EYE_OPEN_MIN) {
    return 'half';
  }

  return emotionalState;
}

export interface EyeTransitionTracker {
  cur: SowEyeStateId;
  prev: SowEyeStateId;
  t: number; 
}

export function createEyeTransitionTracker(): EyeTransitionTracker {
  return { cur: 'open', prev: 'open', t: 1 };
}

export interface EyeDrawOrderItem {
  state: SowEyeStateId;
  alpha: number;
}

export interface IrisDrawState {
  visible: number;
  maskState: SowEyeStateId | null;
}

export function resolveIrisDrawState(items: readonly EyeDrawOrderItem[], separateStates?:string[]): IrisDrawState {
  let hiddenAlpha = 0;
  let maskState: SowEyeStateId | null = null;
  let maskAlpha = 0;
  for (const item of items) {
    const alpha = Math.max(0, Math.min(1, Number(item.alpha) || 0));
    if (item.state !== 'open' && item.state !== 'surprise' && !separateStates?.includes(item.state)) {
      hiddenAlpha += alpha;
      continue;
    }
    if (alpha > maskAlpha) {
      maskAlpha = alpha;
      maskState = item.state;
    }
  }
  const visible = Math.max(0, Math.min(1, 1 - hiddenAlpha));
  if (visible <= 0.01) return { visible: 0, maskState: null };
  return { visible, maskState: maskState || 'open' };
}







export function stepEyeTransition(
  tracker: EyeTransitionTracker,
  want: SowEyeStateId,
  dt: number,
  fadeSec = EYE_FADE_SEC,
): EyeDrawOrderItem[] {
  if (want !== tracker.cur) {
    tracker.t = want === tracker.prev ? 1 - tracker.t : 0;
    tracker.prev = tracker.cur;
    tracker.cur = want;
  }
  if (tracker.t < 1) {
    tracker.t = Math.min(1, tracker.t + dt / Math.max(0.001, fadeSec));
  }

  if (tracker.t >= 0.999 || tracker.cur === tracker.prev) {
    return [{ state: tracker.cur, alpha: 1 }];
  }

  const k = sstep(0, 1, tracker.t);
  const rCur = eyeStateRank(tracker.cur);
  const rPrev = eyeStateRank(tracker.prev);

  if (rCur > rPrev) {
    
    return [
      { state: tracker.prev, alpha: 1 },
      { state: tracker.cur, alpha: k },
    ];
  }
  if (rPrev > rCur) {
    
    return [
      { state: tracker.cur, alpha: 1 },
      { state: tracker.prev, alpha: 1 - k },
    ];
  }
  
  return [
    { state: tracker.prev, alpha: 1 },
    { state: tracker.cur, alpha: k },
  ];
}

export interface MouthSpriteChoice {
  restState: SowMouthStateId;
  activeState: SowMouthStateId;
  blendAlpha: number;
  squashY: number;
  widthX: number;
}





export function selectMouthSpriteChoice(
  mouthOpen: number,
  mouthForm: number,
  mouthShape: number,
  vowel: number,
): MouthSpriteChoice {
  
  let restState: SowMouthStateId = 'closed';
  if (mouthShape <= -0.55 || mouthForm <= -0.45) {
    restState = 'sad';
  } else if (mouthShape <= -0.2 || mouthForm <= -0.25) {
    restState = 'angry';
  } else if (mouthShape >= 0.68 && mouthOpen < MOUTH_OPEN_MIN) {
    
    return {
      restState: 'closed',
      activeState: 'o',
      blendAlpha: 0.92,
      squashY: 0.82,
      widthX: 0.95,
    };
  } else if (mouthShape >= 0.48 && mouthForm >= 0.45 && mouthOpen < MOUTH_OPEN_MIN) {
    
    return {
      restState: 'closed',
      activeState: 'i',
      blendAlpha: 0.95,
      squashY: 0.88,
      widthX: 1.0,
    };
  }

  if (mouthOpen < MOUTH_OPEN_MIN) {
    return {
      restState,
      activeState: restState,
      blendAlpha: 0,
      squashY: 1,
      widthX: 1,
    };
  }

  
  const blendAlpha = sstep(MOUTH_OPEN_MIN, MOUTH_OPEN_MIN + 0.06, mouthOpen);
  const v = vowel + mouthForm * 0.45;

  let activeState: SowMouthStateId = 'a_half';
  let ref = 0.55;
  let widthX = 1.0;

  if (v <= -0.52 || mouthShape >= 0.72) {
    activeState = 'o';
    ref = 0.72;
    const vFactor = Math.min(1, Math.max(0, (-v - 0.52) / 0.23));
    const sFactor = Math.min(1, Math.max(0, (mouthShape - 0.72) / 0.28));
    const oFactor = Math.max(vFactor, sFactor);
    widthX = 1.0 - 0.18 * oFactor; 
  } else if (v >= 0.42 || mouthForm >= 0.35) {
    if (mouthOpen >= 0.28 || mouthForm >= 0.45) {
      activeState = 'i';
      ref = 0.58;
      widthX = 1.0 + 0.05 * Math.max(0, mouthForm);
    } else {
      activeState = 'a_half';
      ref = 0.6;
      widthX = 1.06;
    }
  } else if (mouthOpen >= 0.58) {
    activeState = 'a';
    ref = 0.88;
    widthX = 1.0;
  } else {
    activeState = 'a_half';
    ref = 0.52;
    widthX = 1.0;
  }

  const squashY = Math.max(0.55, Math.min(1.12, mouthOpen / ref));
  return {
    restState,
    activeState,
    blendAlpha,
    squashY,
    widthX,
  };
}
