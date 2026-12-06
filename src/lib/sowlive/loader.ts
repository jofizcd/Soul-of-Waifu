import type { SowExpressionFile, SowGroup, SowLoadedModel, SowModel, SowMotionFile, SowRole } from './types';
import { sanitizeRigContours } from './contours';
import { validateSowMotion } from './motion';
import { decodeImage } from './image';
const MAX_MODEL_JSON_BYTES = 4 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 2048;
const MAX_ZIP_BYTES = 256 * 1024 * 1024;
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_LAYERS = 512;
const MAX_TEXTURE_PX = 8192;
const MAX_TOTAL_PIXELS = 64 * 1024 * 1024;
const KNOWN_GROUPS: SowGroup[] = ['head', 'body', 'hair_back', 'hair_side', 'hair_front'];
const KNOWN_ROLES: SowRole[] = ['eye_L', 'eye_R', 'lid_L', 'lid_R', 'iris_L', 'iris_R', 'brow_L', 'brow_R', 'mouth', 'expr', 'blush', 'shadow', 'eyes', 'foreground', 'accessory', 'tears', 'sweat'];
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}
function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
export function validateSowModel(raw: unknown): string[] {  const errors: string[] = [];
  if (!isRecord(raw)) return ['root must be an object'];
  if (raw.format !== 'sowlive-model') errors.push('format must be "sowlive-model"');
  if (raw.version !== 1) errors.push('version must be 1');
  if (typeof raw.name !== 'string' || !raw.name.trim() || raw.name.length > 64) errors.push('name must be 1..64 chars');
  const meta = raw.meta;
  if (!isRecord(meta)) errors.push('meta must be an object');
  else {
    const author = meta.author;
    if (!isRecord(author) || typeof author.name !== 'string' || !author.name) errors.push('meta.author.name required');
    const license = meta.license;
    if (!isRecord(license) || typeof license.id !== 'string' || !license.id) errors.push('meta.license.id required');
    const gen = meta.generator;
    if (!isRecord(gen) || typeof gen.name !== 'string' || typeof gen.build !== 'string') errors.push('meta.generator.{name,build} required');
  }
  const canvas = raw.canvas;
  if (!Array.isArray(canvas) || canvas.length !== 2 || !canvas.every((n) => Number.isInteger(n) && n >= 16 && n <= 8192)) {
    errors.push('canvas must be [w,h] integers 16..8192');
  }
  const anchors = raw.anchors;
  if (!isRecord(anchors)) errors.push('anchors must be an object');
  else {
    for (const key of ['head', 'face', 'neck_y', 'eyes', 'jaw', 'chest']) {
      if (anchors[key] === undefined) errors.push(`anchors.${key} required`);
    }
    if (anchors.mouth !== undefined) {
      const m = anchors.mouth as unknown;
      if (
        !Array.isArray(m) ||
        m.length !== 4 ||
        !m.every((n) => typeof n === 'number' && Number.isFinite(n)) ||
        !((m[2] as number) > (m[0] as number)) ||
        !((m[3] as number) > (m[1] as number))
      ) {
        errors.push('anchors.mouth must be [x0,y0,x1,y1]');
      }
    }
    if (anchors.eyeContours !== undefined) {
      const ec = anchors.eyeContours as unknown;
      const okPoly = (p: unknown): boolean =>
        Array.isArray(p) &&
        p.length >= 3 &&
        p.every(
          (q) =>
            Array.isArray(q) &&
            q.length === 2 &&
            q.every((n) => typeof n === 'number' && Number.isFinite(n)),
        );
      if (
        !Array.isArray(ec) ||
        ec.length !== 2 ||
        !(ec as Array<Record<string, unknown>>).every(
          (c) => isRecord(c) && okPoly(c.opening) && okPoly(c.roi),
        )
      ) {
        errors.push('anchors.eyeContours must be [left, right] {opening, roi} polygons');
      }
    }
    if (anchors.mouthLine !== undefined) {
      const ml = anchors.mouthLine as Record<string, unknown>;
      if (
        !isRecord(ml) ||
        !['cx', 'cy', 'angle', 'halfLen', 'bow'].every((k) => typeof ml[k] === 'number' && Number.isFinite(ml[k] as number)) ||
        (ml.halfLen as number) <= 0
      ) {
        errors.push('anchors.mouthLine must be {cx,cy,angle,halfLen,bow}');
      }
    }
    if (anchors.mouthCenter !== undefined) {
      const mc = anchors.mouthCenter as unknown;
      if (
        !Array.isArray(mc) ||
        mc.length !== 2 ||
        !mc.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        errors.push('anchors.mouthCenter must be [cx, cy]');
      }
    }
  }
  const layers = raw.layers;
  if (!Array.isArray(layers) || layers.length < 1 || layers.length > MAX_LAYERS) {
    errors.push(`layers must be an array of 1..${MAX_LAYERS}`);
  } else {
    const ids = new Set<string>();
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (!isRecord(l)) {
        errors.push(`layers[${i}] must be an object`);
        continue;
      }
      if (typeof l.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(l.id)) errors.push(`layers[${i}].id invalid`);
      else if (ids.has(l.id)) errors.push(`layers[${i}].id duplicate: ${l.id}`);
      else ids.add(l.id);
      if (typeof l.texture !== 'string' || !l.texture.startsWith('textures/') || l.texture.includes('..')) {
        errors.push(`layers[${i}].texture must be inside textures/`);
      }
      for (const key of ['x', 'y', 'w', 'h']) {
        if (!Number.isInteger(l[key])) errors.push(`layers[${i}].${key} must be an integer`);
      }
      if (typeof l.w === 'number' && typeof l.h === 'number' && (l.w <= 0 || l.h <= 0)) {
        errors.push(`layers[${i}] box must be positive`);
      }
      if (!KNOWN_GROUPS.includes(l.group as SowGroup)) errors.push(`layers[${i}].group unknown: ${String(l.group)}`);
      if (l.role !== undefined && !KNOWN_ROLES.includes(l.role as SowRole)) errors.push(`layers[${i}].role unknown: ${String(l.role)}`);
      if (Array.isArray(canvas) && canvas.length === 2 && Number.isFinite(canvas[0]) && Number.isFinite(canvas[1])) {
        const cw = canvas[0] as number;
        const ch = canvas[1] as number;
        const lx = l.x as number;
        const ly = l.y as number;
        const lw = l.w as number;
        const lh = l.h as number;
        if (lx < 0 || ly < 0 || lx + lw > cw || ly + lh > ch) {
          errors.push(`layers[${i}] outside canvas bounds`);
        }
      }
      if (l.frames !== undefined) {
        if (!Array.isArray(l.frames) || l.frames.length < 3) errors.push(`layers[${i}].frames must be an array of at least 3`);
        else if (!l.frames.every((f) => typeof f === 'string' && f.startsWith('textures/') && !f.includes('..'))) {
          errors.push(`layers[${i}].frames must point inside textures/`);
        }
        if (l.role !== 'mouth' && l.role !== 'eyes' && l.role !== 'eye_L' && l.role !== 'eye_R') {
          errors.push(`layers[${i}].frames only allowed on a mouth or eye layer`);
        }
      }
      if (l.visemes !== undefined) {
        if (!Array.isArray(l.visemes)) errors.push(`layers[${i}].visemes must be an array`);
        else if (Array.isArray(l.frames) && l.visemes.length !== l.frames.length) {
          errors.push(`layers[${i}].visemes length must match frames`);
        }
      }
      if (typeof l.mask === 'string' && l.mask === l.id) errors.push(`layers[${i}] cannot mask itself`);
      if (l.maskInvert !== undefined && typeof l.maskInvert !== 'boolean') errors.push(`layers[${i}].maskInvert must be boolean`);
      if (l.opacity !== undefined && (!isNum(l.opacity) || l.opacity < 0 || l.opacity > 1)) errors.push(`layers[${i}].opacity must be 0..1`);
      if (l.blend !== undefined && l.blend !== 'normal' && l.blend !== 'add' && l.blend !== 'multiply') errors.push(`layers[${i}].blend invalid`);
      if (l.weight !== undefined && (!isNum(l.weight) || l.weight < 0 || l.weight > 2)) errors.push(`layers[${i}].weight must be 0..2`);
      if (l.part !== undefined && (typeof l.part !== 'string' || !l.part || l.part.length > 64)) errors.push(`layers[${i}].part invalid`);
      if (l.pivot !== undefined) {
        if (!Array.isArray(l.pivot) || l.pivot.length !== 2 || !l.pivot.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)) {
          errors.push(`layers[${i}].pivot must be [0..1, 0..1]`);
        }
      }
      if (l.parent !== undefined && (typeof l.parent !== 'string' || !l.parent || l.parent.length > 64)) errors.push(`layers[${i}].parent invalid`);
      if (l.follow !== undefined && (typeof l.follow !== 'string' || !l.follow || l.follow.length > 64)) errors.push(`layers[${i}].follow invalid`);
      if (l.bone !== undefined && (typeof l.bone !== 'string' || !l.bone || l.bone.length > 64)) errors.push(`layers[${i}].bone invalid`);
      if (l.iris !== undefined) {
        if (!isRecord(l.iris)) errors.push(`layers[${i}].iris must be an object`);
        else {
          const iris = l.iris as Record<string, unknown>;
          if (!isNum(iris.cx) || iris.cx < 0 || iris.cx > 1) errors.push(`layers[${i}].iris.cx must be 0..1`);
          if (!isNum(iris.cy) || iris.cy < 0 || iris.cy > 1) errors.push(`layers[${i}].iris.cy must be 0..1`);
          if (!isNum(iris.radius) || iris.radius <= 0 || iris.radius > 1) errors.push(`layers[${i}].iris.radius must be 0..1`);
        }
      }
      if (l.boneWeights !== undefined) {
        if (!Array.isArray(l.boneWeights) || l.boneWeights.length > 8) {
          errors.push(`layers[${i}].boneWeights must be an array of up to 8`);
        } else {
          for (const weight of l.boneWeights) {
            if (!isRecord(weight)) {
              errors.push(`layers[${i}].boneWeights entries must be objects`);
              break;
            }
            if (typeof weight.bone !== 'string' || !weight.bone) errors.push(`layers[${i}].boneWeights.bone invalid`);
            if (!isNum(weight.weight) || weight.weight <= 0 || weight.weight > 1) {
              errors.push(`layers[${i}].boneWeights.weight must be 0..1`);
            }
          }
        }
      }
      if (l.angle !== undefined && !isNum(l.angle)) errors.push(`layers[${i}].angle must be a finite number`);
      if (l.depth !== undefined && !isNum(l.depth)) errors.push(`layers[${i}].depth must be a finite number`);
      if (
        l.zMode !== undefined &&
        l.zMode !== 'behind_all' &&
        l.zMode !== 'behind_body' &&
        l.zMode !== 'behind_face' &&
        l.zMode !== 'above_face' &&
        l.zMode !== 'above_hair' &&
        l.zMode !== 'above_all'
      ) {
        errors.push(`layers[${i}].zMode invalid`);
      }
      if (l.zOffset !== undefined && !isNum(l.zOffset)) errors.push(`layers[${i}].zOffset must be a finite number`);
      if (l.parallax !== undefined && (!isNum(l.parallax) || l.parallax < 0 || l.parallax > 3)) errors.push(`layers[${i}].parallax must be 0..3`);
      if (l.emotionTags !== undefined) {
        if (!Array.isArray(l.emotionTags) || l.emotionTags.length > 32 || !l.emotionTags.every((t) => typeof t === 'string' && t.length > 0 && t.length <= 32)) {
          errors.push(`layers[${i}].emotionTags must be up to 32 strings`);
        }
      }
      if (l.emotionMode !== undefined && l.emotionMode !== 'any' && l.emotionMode !== 'all' && l.emotionMode !== 'not') {
        errors.push(`layers[${i}].emotionMode invalid`);
      }
      if (l.alwaysOn !== undefined && typeof l.alwaysOn !== 'boolean') errors.push(`layers[${i}].alwaysOn must be boolean`);
      if (l.visible !== undefined && typeof l.visible !== 'boolean') errors.push(`layers[${i}].visible must be boolean`);
    }
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (isRecord(l) && typeof l.mask === 'string' && l.mask && !ids.has(l.mask)) {
        errors.push(`layers[${i}].mask references unknown layer: ${l.mask}`);
      }
      if (isRecord(l) && typeof l.parent === 'string' && l.parent && !ids.has(l.parent)) {
        errors.push(`layers[${i}].parent references unknown layer: ${l.parent}`);
      }
      if (isRecord(l) && typeof l.parent === 'string' && l.parent === (l as Record<string, unknown>).id) {
        errors.push(`layers[${i}] cannot parent itself`);
      }
      if (isRecord(l) && typeof l.follow === 'string' && l.follow && !ids.has(l.follow)) {
        errors.push(`layers[${i}].follow references unknown layer: ${l.follow}`);
      }
    }
    const parentOf = new Map<string, string>();
    for (const l of layers) {
      if (isRecord(l) && typeof l.id === 'string' && typeof l.parent === 'string' && l.parent) {
        parentOf.set(l.id, l.parent);
      }
    }
    for (const start of ids) {
      let cur: string | undefined = start;
      const seen = new Set<string>();
      while (cur) {
        if (seen.has(cur)) {
          errors.push(`layers form a parent cycle at: ${start}`);
          break;
        }
        seen.add(cur);
        cur = parentOf.get(cur);
      }
    }
  }
  if (raw.expressions !== undefined) {
    if (!Array.isArray(raw.expressions)) errors.push('expressions must be an array');
    else {
      const seen = new Set<string>();
      for (let i = 0; i < raw.expressions.length; i++) {
        const e = raw.expressions[i];
        if (!isRecord(e) || typeof e.id !== 'string' || !/^[a-z0-9_]{1,48}$/.test(e.id)) {
          errors.push(`expressions[${i}].id invalid`);
          continue;
        }
        if (seen.has(e.id)) errors.push(`expressions[${i}].id duplicate`);
        seen.add(e.id);
      }
    }
  }
  if (raw.camera !== undefined && raw.camera !== 'full' && raw.camera !== 'bust' && raw.camera !== 'face') {
    errors.push('camera must be full, bust or face');
  }
  if (raw.portrait !== undefined && typeof raw.portrait !== 'boolean') errors.push('portrait must be boolean');
  if (raw.autoRig !== undefined) {
    const a = raw.autoRig;
    if (!isRecord(a)) errors.push('autoRig must be an object');
    else {
      const hb = a.headBox;
      if (!Array.isArray(hb) || hb.length !== 4 || !hb.every((n) => isNum(n))) errors.push('autoRig.headBox must be [x,y,w,h]');
      if (typeof a.confidence !== 'number' || !Number.isFinite(a.confidence) || a.confidence < 0 || a.confidence > 1) errors.push('autoRig.confidence must be 0..1');
      if (!['face-detector', 'mediapipe', 'skin', 'template'].includes(String(a.source))) errors.push('autoRig.source invalid');
      if (a.maxTurn !== undefined && (!isNum(a.maxTurn) || a.maxTurn < 4 || a.maxTurn > 30)) errors.push('autoRig.maxTurn must be 4..30');
      if (a.roll !== undefined && !isNum(a.roll)) errors.push('autoRig.roll must be a number');
      if (a.yaw !== undefined && !isNum(a.yaw)) errors.push('autoRig.yaw must be a number');
    }
  }
  if (raw.emotionMap !== undefined) {
    if (!isRecord(raw.emotionMap)) errors.push('emotionMap must be an object');
    else {
      for (const [id, b] of Object.entries(raw.emotionMap)) {
        if (!/^[a-z_]{2,32}$/.test(id)) errors.push(`emotionMap.${id} invalid id`);
        if (!isRecord(b)) {
          errors.push(`emotionMap.${id} must be an object`);
          continue;
        }
        if (b.expression !== undefined && (typeof b.expression !== 'string' || b.expression.length > 64)) errors.push(`emotionMap.${id}.expression invalid`);
        if (b.motion !== undefined && (typeof b.motion !== 'string' || b.motion.length > 64)) errors.push(`emotionMap.${id}.motion invalid`);
        if (b.intensity !== undefined && (!isNum(b.intensity) || b.intensity < 0 || b.intensity > 1)) errors.push(`emotionMap.${id}.intensity must be 0..1`);
        if (b.params !== undefined) {
          if (!isRecord(b.params)) errors.push(`emotionMap.${id}.params must be an object`);
          else {
            const entries = Object.entries(b.params);
            if (entries.length > 64) errors.push(`emotionMap.${id}.params too many`);
            for (const [key, value] of entries) {
              if (!/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(key)) errors.push(`emotionMap.${id}.params.${key} invalid`);
              else if (!isNum(value)) errors.push(`emotionMap.${id}.params.${key} must be a number`);
            }
          }
        }
      }
    }
  }
  if (raw.bodyEmotion !== undefined) {
    if (!isRecord(raw.bodyEmotion)) errors.push('bodyEmotion must be an object');
    else {
      const b = raw.bodyEmotion;
      if (b.enabled !== undefined && typeof b.enabled !== 'boolean') errors.push('bodyEmotion.enabled must be a boolean');
      if (b.style !== undefined && !['calm', 'natural', 'expressive', 'playful'].includes(String(b.style))) errors.push('bodyEmotion.style invalid');
      if (b.variant !== undefined && !['A', 'B'].includes(String(b.variant))) errors.push('bodyEmotion.variant must be A or B');
      if (b.strength !== undefined && (!isNum(b.strength) || b.strength < 0 || b.strength > 1.5)) errors.push('bodyEmotion.strength must be 0..1.5');
      if (b.gestureDensity !== undefined && (!isNum(b.gestureDensity) || b.gestureDensity < 0 || b.gestureDensity > 1)) errors.push('bodyEmotion.gestureDensity must be 0..1');
      if (b.profile !== undefined) {
        if (!isRecord(b.profile) || b.profile.version !== 1) errors.push('bodyEmotion.profile must be version 1');
        else {
          const profile = b.profile;
          for (const side of ['L', 'R'] as const) {
            const s = profile[side];
            if (!isRecord(s)) {
              errors.push(`bodyEmotion.profile.${side} invalid`);
              continue;
            }
            if (s.enabled !== undefined && typeof s.enabled !== 'boolean') errors.push(`bodyEmotion.profile.${side}.enabled must be boolean`);
            for (const key of ['raiseSign', 'spreadSign', 'bendSign'] as const) {
              if (s[key] !== undefined && s[key] !== 1 && s[key] !== -1) errors.push(`bodyEmotion.profile.${side}.${key} must be 1 or -1`);
            }
            for (const key of ['maxRaise', 'maxSpread', 'maxElbow', 'neutralUpper', 'neutralFore', 'handLength', 'faceClearance', 'torsoClearance'] as const) {
              if (s[key] !== undefined && !isNum(s[key])) errors.push(`bodyEmotion.profile.${side}.${key} must be a number`);
            }
            if (s.drawOrder !== undefined && !['near', 'far', 'auto'].includes(String(s.drawOrder))) errors.push(`bodyEmotion.profile.${side}.drawOrder invalid`);
          }
        }
      }
    }
  }
  if (Array.isArray(raw.motions)) {
    if (raw.motions.length > 128) errors.push('motions too many');
    const seen = new Set<string>();
    for (let i = 0; i < raw.motions.length; i++) {
      const e = raw.motions[i];
      if (!isRecord(e) || typeof e.id !== 'string' || !/^[a-z0-9_]{1,48}$/.test(e.id)) {
        errors.push(`motions[${i}].id invalid`);
        continue;
      }
      if (seen.has(e.id)) errors.push(`motions[${i}].id duplicate`);
      seen.add(e.id);
    }
  } else if (raw.motions !== undefined) {
    errors.push('motions must be an array');
  }
  if (Array.isArray(raw.slots)) {
    if (raw.slots.length > 32) errors.push('slots too many');
    const seen = new Set<string>();
    for (let i = 0; i < raw.slots.length; i++) {
      const s = raw.slots[i];
      if (!isRecord(s) || typeof s.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(s.id)) {
        errors.push(`slots[${i}].id invalid`);
        continue;
      }
      if (seen.has(s.id)) errors.push(`slots[${i}].id duplicate`);
      seen.add(s.id);
      if (!isNum(s.x) || !isNum(s.y)) errors.push(`slots[${i}] coordinates invalid`);
    }
  } else if (raw.slots !== undefined) {
    errors.push('slots must be an array');
  }
  if (raw.skeleton !== undefined) {
    if (!isRecord(raw.skeleton)) errors.push('skeleton must be an object');
    else {
      const bones = raw.skeleton.bones;
      if (!Array.isArray(bones) || bones.length === 0 || bones.length > 128) {
        errors.push('skeleton.bones must be an array of 1..128');
      } else {
        const ids = new Set<string>();
        for (let i = 0; i < bones.length; i++) {
          const b = bones[i];
          if (!isRecord(b) || typeof b.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(b.id)) {
            errors.push(`skeleton.bones[${i}].id invalid`);
            continue;
          }
          if (ids.has(b.id)) errors.push(`skeleton.bones[${i}].id duplicate`);
          ids.add(b.id);
          if (b.parent !== undefined && (typeof b.parent !== 'string' || !b.parent)) errors.push(`skeleton.bones[${i}].parent invalid`);
          for (const k of ['x', 'y', 'angle', 'length']) {
            if (!isNum(b[k])) errors.push(`skeleton.bones[${i}].${k} must be a number`);
          }
          if (isNum(b.length) && b.length <= 0) errors.push(`skeleton.bones[${i}].length must be > 0`);
          for (const k of ['min', 'max']) {
            if (b[k] !== undefined && !isNum(b[k])) errors.push(`skeleton.bones[${i}].${k} must be a number`);
          }
          if (typeof b.parent === 'string' && !ids.has(b.parent) && !bones.some((x) => isRecord(x) && x.id === b.parent)) {
            errors.push(`skeleton.bones[${i}].parent missing`);
          }
        }
      }
      if (raw.skeleton.ik !== undefined) {
        if (!Array.isArray(raw.skeleton.ik) || raw.skeleton.ik.length > 32) errors.push('skeleton.ik must be an array of up to 32');
        else {
          for (let i = 0; i < raw.skeleton.ik.length; i++) {
            const c = raw.skeleton.ik[i];
            if (!isRecord(c) || typeof c.id !== 'string' || typeof c.upper !== 'string' || typeof c.lower !== 'string') {
              errors.push(`skeleton.ik[${i}] invalid`);
            } else if (c.bend !== undefined && c.bend !== 1 && c.bend !== -1) {
              errors.push(`skeleton.ik[${i}].bend must be 1 or -1`);
            }
          }
        }
      }
    }
  }
  if (raw.defaultPose !== undefined) {
    if (!isRecord(raw.defaultPose)) errors.push('defaultPose must be an object');
    else {
      for (const [id, value] of Object.entries(raw.defaultPose)) {
        if (!id || !isNum(value)) errors.push(`defaultPose.${id} must be a finite number`);
      }
    }
  }
  if (raw.defaultIk !== undefined) {
    if (!isRecord(raw.defaultIk)) errors.push('defaultIk must be an object');
    else {
      for (const [id, value] of Object.entries(raw.defaultIk)) {
        if (!isRecord(value) || !isNum((value as Record<string, unknown>).x) || !isNum((value as Record<string, unknown>).y)) {
          errors.push(`defaultIk.${id} must be {x,y}`);
        }
      }
    }
  }
  if (Array.isArray(raw.effects)) {
    if (raw.effects.length > 16) errors.push('effects too many');
    const seen = new Set<string>();
    for (let i = 0; i < raw.effects.length; i++) {
      const e = raw.effects[i];
      if (!isRecord(e) || typeof e.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(e.id)) {
        errors.push(`effects[${i}].id invalid`);
        continue;
      }
      if (seen.has(e.id)) errors.push(`effects[${i}].id duplicate`);
      seen.add(e.id);
      if (!['sparkle', 'petals', 'glow', 'notes'].includes(String(e.kind))) errors.push(`effects[${i}].kind unknown`);
      for (const k of ['x', 'y', 'w', 'h']) {
        if (!isNum(e[k]) || (e[k] as number) < 0) errors.push(`effects[${i}].${k} invalid`);
      }
    }
  } else if (raw.effects !== undefined) {
    errors.push('effects must be an array');
  }
  if (raw.physics !== undefined && raw.physics !== null) {
    const ph = raw.physics;
    if (!isRecord(ph)) errors.push('physics must be an object or null');
    else if (ph.chains !== undefined) {
      if (!Array.isArray(ph.chains)) errors.push('physics.chains must be an array');
      else {
        if (ph.chains.length > 32) errors.push('physics.chains too many');
        const cids = new Set<string>();
        for (let i = 0; i < ph.chains.length; i++) {
          const c = ph.chains[i];
          if (!isRecord(c) || typeof c.id !== 'string' || !c.id) {
            errors.push(`physics.chains[${i}].id invalid`);
            continue;
          }
          if (cids.has(c.id)) errors.push(`physics.chains[${i}].id duplicate`);
          cids.add(c.id);
          if (!KNOWN_GROUPS.includes(c.group as SowGroup)) errors.push(`physics.chains[${i}].group unknown`);
          const pts = c.points;
          if (!Array.isArray(pts) || pts.length < 2 || pts.length > 8) {
            errors.push(`physics.chains[${i}].points must have 2..8 points`);
          } else {
            for (const p of pts) {
              if (!Array.isArray(p) || p.length !== 2 || !p.every((n) => typeof n === 'number' && Number.isFinite(n))) {
                errors.push(`physics.chains[${i}].points invalid`);
                break;
              }
            }
          }
        }
      }
    }
  }
  return errors;
}
export function describeSowModel(raw: unknown): string {
  if (!isRecord(raw)) return 'invalid: root is not an object';
  const layers = Array.isArray(raw.layers) ? raw.layers.length : 0;
  const expressions = Array.isArray(raw.expressions) ? raw.expressions.length : 0;
  const motions = Array.isArray(raw.motions) ? raw.motions.length : 0;
  const chains = isRecord(raw.physics) && Array.isArray(raw.physics.chains) ? raw.physics.chains.length : 0;
  const emotions = isRecord(raw.emotionMap) ? Object.keys(raw.emotionMap).length : 0;
  const canvas = Array.isArray(raw.canvas) ? `${raw.canvas[0]}x${raw.canvas[1]}` : '?';
  const portrait = raw.portrait === true ? ' portrait' : '';
  return `SoW Live v${String(raw.version ?? '?')} "${String(raw.name ?? '')}" ${canvas}${portrait} | layers ${layers} | expressions ${expressions} | motions ${motions} | physics ${chains} | emotions ${emotions}`;
}

export function validateSowExpressionFile(raw: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(raw)) return ['root must be an object'];
  if (raw.Type !== 'SoWLive Expression') errors.push('Type must be "SoWLive Expression"');
  if (raw.version !== undefined && raw.version !== 1 && raw.version !== 2) errors.push('version must be 1 or 2');
  if (raw.name !== undefined && (typeof raw.name !== 'string' || raw.name.length === 0 || raw.name.length > 64)) {
    errors.push('name must be 1..64 chars');
  }
  if (!isNum(raw.FadeInTime) || !isNum(raw.FadeOutTime)) errors.push('FadeInTime/FadeOutTime must be numbers');
  if (!Array.isArray(raw.Parameters)) errors.push('Parameters must be an array');
  else {
    for (let i = 0; i < raw.Parameters.length; i++) {
      const p = raw.Parameters[i];
      if (!isRecord(p) || typeof p.Id !== 'string' || !isNum(p.Value)) {
        errors.push(`Parameters[${i}] must be {Id, Value, Blend}`);
        continue;
      }
      if (p.Blend !== 'Add' && p.Blend !== 'Multiply' && p.Blend !== 'Overwrite') {
        errors.push(`Parameters[${i}].Blend invalid`);
      }
    }
  }
  if (raw.layers !== undefined) {
    if (!Array.isArray(raw.layers) || raw.layers.length > 256) {
      errors.push('layers must be an array of up to 256 overrides');
    } else {
      for (let i = 0; i < raw.layers.length; i++) {
        const l = raw.layers[i];
        if (!isRecord(l) || typeof l.id !== 'string' || !l.id || l.id.length > 64) {
          errors.push(`layers[${i}].id invalid`);
          continue;
        }
        if (typeof l.visible !== 'boolean') errors.push(`layers[${i}].visible must be boolean`);
        if (l.opacity !== undefined && (!isNum(l.opacity) || l.opacity < 0 || l.opacity > 1)) {
          errors.push(`layers[${i}].opacity must be 0..1`);
        }
      }
    }
  }
  if (raw.priority !== undefined && (!Number.isInteger(raw.priority) || Number(raw.priority) < 0 || Number(raw.priority) > 9)) {
    errors.push('priority must be 0..9');
  }
  return errors;
}
function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}
async function collectExpressions(entries: Map<string, Blob>, base: string): Promise<Map<string, SowExpressionFile>> {
  const out = new Map<string, SowExpressionFile>();
  for (const [key, blob] of entries) {
    const norm = normalizePath(key);
    const rel = norm.startsWith(base) ? norm.slice(base.length) : norm;
    const m = rel.match(/^expressions\/([a-z0-9_]+)\.sowexp\.json$/);
    if (!m) continue;
    try {
      const raw = JSON.parse(await blob.text()) as unknown;
      if (validateSowExpressionFile(raw).length === 0) out.set(m[1], raw as SowExpressionFile);
    } catch {}
  }
  return out;
}
async function collectMotions(entries: Map<string, Blob>, base: string): Promise<Map<string, SowMotionFile>> {
  const out = new Map<string, SowMotionFile>();
  for (const [key, blob] of entries) {
    const norm = normalizePath(key);
    const rel = norm.startsWith(base) ? norm.slice(base.length) : norm;
    const m = rel.match(/^motions\/([a-z0-9_]+)\.sowmotion\.json$/);
    if (!m) continue;
    try {
      const raw = JSON.parse(await blob.text()) as unknown;
      if (validateSowMotion(raw).length === 0) out.set(m[1], raw as SowMotionFile);
    } catch {}
  }
  return out;
}
function pickModelJson(paths: string[]): string | null {
  let best: string | null = null;
  for (const p of paths) {
    if (!p.endsWith('/model.json') && p !== 'model.json') continue;
    if (best === null || p.length < best.length) best = p;
  }
  return best;
}
async function blobToImageBitmap(blob: Blob): Promise<ImageBitmap> {
  return await decodeImage(blob);
}
function expectedSizes(model: SowModel): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  const byId = new Map(model.layers.map((l) => [l.id, l]));
  for (const layer of model.layers) {
    out.set(layer.texture, [layer.w, layer.h]);
    for (const f of layer.frames || []) {
      const fid = f.replace(/^textures\//, '').replace(/\.[a-z]+$/i, '');
      const src = byId.get(fid);
      if (src) out.set(f, [src.w, src.h]);
    }
  }
  return out;
}
export async function loadSowModelFromFiles(input: FileList | File[] | Map<string, Blob>): Promise<SowLoadedModel> {
  const entries = new Map<string, Blob>();
  if (input instanceof Map) {
    for (const [k, v] of input) entries.set(normalizePath(k), v);
  } else {
    const list = Array.from(input as unknown as File[]);
    for (const f of list) {
      const rel = normalizePath((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
      entries.set(rel, f);
    }
  }
  const modelPath = pickModelJson([...entries.keys()]);
  if (!modelPath) throw new Error('model.json not found in files');
  const rawText = await entries.get(modelPath)!.text();
  if (rawText.length > MAX_MODEL_JSON_BYTES) throw new Error('model.json exceeds size limit');
  const raw = JSON.parse(rawText) as unknown;
  const errors = validateSowModel(raw);
  if (errors.length > 0) throw new Error(`invalid model.json: ${errors[0]}`);
  const model = raw as SowModel;
  const base = modelPath.includes('/') ? modelPath.slice(0, modelPath.lastIndexOf('/') + 1) : '';
  const images = new Map<string, ImageBitmap>();
  const needTextures = new Map<string, string>();
  for (const layer of model.layers) {
    needTextures.set(layer.texture, layer.texture);
    for (const f of layer.frames || []) needTextures.set(f, f);
  }
  const sizes = expectedSizes(model);
  let pixels = 0;
  try {
    for (const tex of needTextures.keys()) {
      const key = normalizePath(base + tex);
      const blob = entries.get(key) ?? entries.get(tex);
      if (!blob) throw new Error(`missing texture: ${tex}`);
      const bmp = await blobToImageBitmap(blob);
      const expected = sizes.get(tex);
      if (!bmp || bmp.width <= 0 || bmp.height <= 0) {
        bmp?.close?.();
        throw new Error(`texture failed to decode: ${tex}`);
      }
      if (bmp.width > MAX_TEXTURE_PX || bmp.height > MAX_TEXTURE_PX) {
        bmp.close();
        throw new Error(`texture too large: ${tex}`);
      }
      if (expected && (bmp.width !== expected[0] || bmp.height !== expected[1])) {
        bmp.close();
        throw new Error(`texture size ${bmp.width}x${bmp.height} does not match layer box ${expected[0]}x${expected[1]}: ${tex}`);
      }
      pixels += bmp.width * bmp.height;
      if (pixels > MAX_TOTAL_PIXELS) {
        bmp.close();
        throw new Error('texture pixel budget exceeded');
      }
      images.set(tex, bmp);
    }
  } catch (e) {
    for (const b of images.values()) {
      try {
        b.close();
      } catch {}
    }
    throw e;
  }
  const expressions = await collectExpressions(entries, base);
  const motions = await collectMotions(entries, base);
  return { model, images, expressions, motions, baseName: model.name };
}
interface ZipEntry {
  name: string;
  method: number;
  data: Uint8Array;
}
function readU16(d: DataView, o: number): number {
  return d.getUint16(o, true);
}
function readU32(d: DataView, o: number): number {
  return d.getUint32(o, true);
}
export function parseZipEntries(buf: ArrayBuffer): ZipEntry[] {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (readU32(view, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip: EOCD missing');
  const count = readU16(view, eocd + 10);
  let offset = readU32(view, eocd + 16);
  if (count > MAX_ZIP_ENTRIES) throw new Error('zip exceeds entry limit');
  const entries: ZipEntry[] = [];
  let totalCompressed = 0;
  for (let i = 0; i < count; i++) {
    if (readU32(view, offset) !== 0x02014b50) throw new Error('zip central directory corrupt');
    const method = readU16(view, offset + 10);
    const compSize = readU32(view, offset + 20);
    const uncompSize = readU32(view, offset + 24);
    const nameLen = readU16(view, offset + 28);
    const extraLen = readU16(view, offset + 30);
    const commentLen = readU16(view, offset + 32);
    const localOffset = readU32(view, offset + 42);
    totalCompressed += compSize;
    if (totalCompressed > MAX_ZIP_BYTES) throw new Error('zip entries exceed size limit');
    if (uncompSize > MAX_ENTRY_BYTES) throw new Error('zip entry declares an oversized payload');
    let name = '';
    for (let b = 0; b < nameLen; b++) name += String.fromCharCode(bytes[offset + 46 + b]);
    try {
      name = decodeURIComponent(escape(name));
    } catch {}
    if (readU32(view, localOffset) !== 0x04034b50) throw new Error('zip local header corrupt');
    const localNameLen = readU16(view, localOffset + 26);
    const localExtraLen = readU16(view, localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compSize > bytes.length) throw new Error('zip entry points outside the archive');
    entries.push({ name: normalizePath(name), method, data: bytes.slice(dataStart, dataStart + compSize) });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
export async function inflateEntry(entry: ZipEntry, maxBytes = MAX_ENTRY_BYTES): Promise<Uint8Array> {
  if (entry.method === 0) {
    if (entry.data.length > maxBytes) throw new Error('zip entry exceeds size limit');
    return entry.data;
  }
  if (entry.method === 8) {
    const stream = new DecompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    void writer.write(entry.data as unknown as Uint8Array<ArrayBuffer>);
    void writer.close();
    const reader = stream.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.length;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {}
        throw new Error('zip entry expands beyond the size limit');
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
  throw new Error(`unsupported zip method: ${entry.method}`);
}
export async function loadSowModelFromZipBlob(blob: Blob): Promise<SowLoadedModel> {
  if (blob.size > MAX_ZIP_BYTES) throw new Error('.sowlive exceeds size limit');
  const buf = await blob.arrayBuffer();
  const entries = parseZipEntries(buf);
  const files = new Map<string, Blob>();
  let total = 0;
  for (const e of entries) {
    if (e.name.endsWith('/')) continue;
    if (e.name.includes('..') || e.name.startsWith('/') || e.name.startsWith('__MACOSX')) continue;
    const remaining = MAX_ZIP_BYTES - total;
    if (remaining <= 0) throw new Error('.sowlive expands beyond the size limit');
    const data = await inflateEntry(e, Math.min(MAX_ENTRY_BYTES, remaining));
    total += data.length;
    files.set(e.name, new Blob([data as unknown as BlobPart]));
  }
  return loadSowModelFromFiles(files);
}
export async function loadSowModelFromUrl(url: string, doFetch: (url: string) => Promise<Response> = fetch): Promise<SowLoadedModel> {
  const clean = url.split('#')[0];
  if (/\.sowlive(\?.*)?$|\.zip(\?.*)?$/i.test(clean)) {
    const res = await doFetch(url);
    if (!res.ok) throw new Error(`model download failed (HTTP ${res.status})`);
    return loadSowModelFromZipBlob(await res.blob());
  }
  const base = clean.includes('/') ? clean.slice(0, clean.lastIndexOf('/') + 1) : clean;
  const res = await doFetch(url);
  if (!res.ok) throw new Error(`model.json unreachable (HTTP ${res.status})`);
  const text = await res.text();
  if (text.length > MAX_MODEL_JSON_BYTES) throw new Error('model.json exceeds size limit');
  const raw = JSON.parse(text) as unknown;
  const errors = validateSowModel(raw);
  if (errors.length > 0) throw new Error(`invalid model.json: ${errors[0]}`);
  const model = raw as SowModel;
  const images = new Map<string, ImageBitmap>();
  const needTextures = new Map<string, string>();
  for (const layer of model.layers) {
    needTextures.set(layer.texture, layer.texture);
    for (const f of layer.frames || []) needTextures.set(f, f);
  }
  const sizes = expectedSizes(model);
  let pixels = 0;
  try {
    for (const tex of needTextures.keys()) {
      const r = await doFetch(base + tex);
      if (!r.ok) throw new Error(`missing texture: ${tex}`);
      const blob = await r.blob();
      const bmp = await blobToImageBitmap(blob);
      const expected = sizes.get(tex);
      if (bmp.width > MAX_TEXTURE_PX || bmp.height > MAX_TEXTURE_PX) {
        bmp.close();
        throw new Error(`texture too large: ${tex}`);
      }
      if (expected && (bmp.width !== expected[0] || bmp.height !== expected[1])) {
        bmp.close();
        throw new Error(`texture size does not match layer box: ${tex}`);
      }
      pixels += bmp.width * bmp.height;
      if (pixels > MAX_TOTAL_PIXELS) {
        bmp.close();
        throw new Error('texture pixel budget exceeded');
      }
      images.set(tex, bmp);
    }
  } catch (e) {
    for (const b of images.values()) {
      try {
        b.close();
      } catch {}
    }
    throw e;
  }
  const exprFiles = new Map<string, Blob>();
  for (const ref of model.expressions || []) {
    const id = typeof ref?.id === 'string' ? ref.id.toLowerCase() : '';
    if (!id || exprFiles.has(id)) continue;
    try {
      const r = await doFetch(`${base}expressions/${id}.sowexp.json`);
      if (r.ok) exprFiles.set(id, await r.blob());
    } catch {}
  }
  const expressions = await collectExpressions(exprFiles, '');
  const motionFiles = new Map<string, Blob>();
  for (const ref of model.motions || []) {
    const id = typeof ref?.id === 'string' ? ref.id.toLowerCase() : '';
    if (!id || motionFiles.has(id)) continue;
    try {
      const r = await doFetch(`${base}motions/${id}.sowmotion.json`);
      if (r.ok) motionFiles.set(id, await r.blob());
    } catch {}
  }
  const motions = await collectMotions(motionFiles, '');
  return { model, images, expressions, motions, baseName: model.name };
}
export async function loadSowExpressionFile(url: string, doFetch: (url: string) => Promise<Response> = fetch): Promise<SowExpressionFile> {
  const res = await doFetch(url);
  if (!res.ok) throw new Error(`expression unreachable (HTTP ${res.status})`);
  const raw = (await res.json()) as unknown;
  const errors = validateSowExpressionFile(raw);
  if (errors.length > 0) throw new Error(`invalid expression: ${errors[0]}`);
  return raw as SowExpressionFile;
}
