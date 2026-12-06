import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import type { VRM } from '@pixiv/three-vrm';
export const mixamoVRMRigMap: Record<string, string> = {
  mixamorigHips: 'hips',
  mixamorigSpine: 'spine',
  mixamorigSpine1: 'chest',
  mixamorigSpine2: 'upperChest',
  mixamorigNeck: 'neck',
  mixamorigHead: 'head',
  mixamorigLeftShoulder: 'leftShoulder',
  mixamorigLeftArm: 'leftUpperArm',
  mixamorigLeftForeArm: 'leftLowerArm',
  mixamorigLeftHand: 'leftHand',
  mixamorigLeftHandThumb1: 'leftThumbMetacarpal',
  mixamorigLeftHandThumb2: 'leftThumbProximal',
  mixamorigLeftHandThumb3: 'leftThumbDistal',
  mixamorigLeftHandIndex1: 'leftIndexProximal',
  mixamorigLeftHandIndex2: 'leftIndexIntermediate',
  mixamorigLeftHandIndex3: 'leftIndexDistal',
  mixamorigLeftHandMiddle1: 'leftMiddleProximal',
  mixamorigLeftHandMiddle2: 'leftMiddleIntermediate',
  mixamorigLeftHandMiddle3: 'leftMiddleDistal',
  mixamorigLeftHandRing1: 'leftRingProximal',
  mixamorigLeftHandRing2: 'leftRingIntermediate',
  mixamorigLeftHandRing3: 'leftRingDistal',
  mixamorigLeftHandPinky1: 'leftLittleProximal',
  mixamorigLeftHandPinky2: 'leftLittleIntermediate',
  mixamorigLeftHandPinky3: 'leftLittleDistal',
  mixamorigRightShoulder: 'rightShoulder',
  mixamorigRightArm: 'rightUpperArm',
  mixamorigRightForeArm: 'rightLowerArm',
  mixamorigRightHand: 'rightHand',
  mixamorigRightHandPinky1: 'rightLittleProximal',
  mixamorigRightHandPinky2: 'rightLittleIntermediate',
  mixamorigRightHandPinky3: 'rightLittleDistal',
  mixamorigRightHandRing1: 'rightRingProximal',
  mixamorigRightHandRing2: 'rightRingIntermediate',
  mixamorigRightHandRing3: 'rightRingDistal',
  mixamorigRightHandMiddle1: 'rightMiddleProximal',
  mixamorigRightHandMiddle2: 'rightMiddleIntermediate',
  mixamorigRightHandMiddle3: 'rightMiddleDistal',
  mixamorigRightHandIndex1: 'rightIndexProximal',
  mixamorigRightHandIndex2: 'rightIndexIntermediate',
  mixamorigRightHandIndex3: 'rightIndexDistal',
  mixamorigRightHandThumb1: 'rightThumbMetacarpal',
  mixamorigRightHandThumb2: 'rightThumbProximal',
  mixamorigRightHandThumb3: 'rightThumbDistal',
  mixamorigLeftUpLeg: 'leftUpperLeg',
  mixamorigLeftLeg: 'leftLowerLeg',
  mixamorigLeftFoot: 'leftFoot',
  mixamorigLeftToeBase: 'leftToes',
  mixamorigRightUpLeg: 'rightUpperLeg',
  mixamorigRightLeg: 'rightLowerLeg',
  mixamorigRightFoot: 'rightFoot',
  mixamorigRightToeBase: 'rightToes',
};
export interface RetargetVrm {
  humanoid?: {
    getNormalizedBoneNode?: (name: string) => { name: string } | null;
    normalizedRestPose?: { hips?: { position?: number[] } };
  };
  meta?: { metaVersion?: string };
}
function vrmBoneNodeName(vrm: RetargetVrm, boneName: string): string | null {
  try {
    const node =
      vrm.humanoid?.getNormalizedBoneNode?.(boneName) ||
      (vrm.humanoid as any)?.getRawBoneNode?.(boneName) ||
      (vrm.humanoid as any)?.getBoneNode?.(boneName);
    if (!node) return null;
    if (!node.name || typeof node.name !== 'string') {
      node.name = `vrm_bone_${boneName}`;
    }
    return node.name;
  } catch {
    return null;
  }
}

function findMixamoNode(asset: THREE.Group, name: string): THREE.Object3D | null {
  const direct = asset.getObjectByName(name);
  if (direct) return direct;
  const colName = name.replace('mixamorig', 'mixamorig:');
  const colHit = asset.getObjectByName(colName);
  if (colHit) return colHit;
  const underName = name.replace('mixamorig', 'mixamorig_');
  const underHit = asset.getObjectByName(underName);
  if (underHit) return underHit;
  const shortName = name.replace('mixamorig', '');
  const shortHit = asset.getObjectByName(shortName);
  if (shortHit) return shortHit;
  return null;
}


export function retargetMixamoTracks(
  asset: THREE.Group,
  clip: THREE.AnimationClip,
  vrm: RetargetVrm,
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  const restRotationInverse = new THREE.Quaternion();
  const parentRestWorldRotation = new THREE.Quaternion();
  const quatA = new THREE.Quaternion();

  const hipsObj = findMixamoNode(asset, 'mixamorigHips');
  const motionHipsHeight = hipsObj?.position.y ?? 1;
  const restHips = vrm.humanoid?.normalizedRestPose?.hips?.position;
  const vrmHipsHeight = Array.isArray(restHips) && typeof restHips[1] === 'number' ? restHips[1] : 1;
  const hipsPositionScale = motionHipsHeight !== 0 ? vrmHipsHeight / motionHipsHeight : 1;
  const isVrm0 = (vrm.meta?.metaVersion ?? '') === '0';

  for (const track of clip.tracks) {
    const parts = track.name.split('.');
    const rawRigName = parts[0].replace(':', '').replace('_', '');
    const mixamoRigName = rawRigName.startsWith('mixamorig') ? rawRigName : `mixamorig${rawRigName}`;
    const vrmBoneName = mixamoVRMRigMap[mixamoRigName] || mixamoVRMRigMap[parts[0]];
    if (!vrmBoneName) continue;
    const vrmNodeName = vrmBoneNodeName(vrm, vrmBoneName);
    const mixamoRigNode = findMixamoNode(asset, parts[0]) || findMixamoNode(asset, mixamoRigName);
    if (vrmNodeName == null || !mixamoRigNode) continue;

    const propertyName = parts[1] ?? 'quaternion';
    mixamoRigNode.getWorldQuaternion(restRotationInverse).invert();
    mixamoRigNode.parent?.getWorldQuaternion(parentRestWorldRotation);

    if (track instanceof THREE.QuaternionKeyframeTrack) {
      const values = track.values.slice();
      for (let i = 0; i < values.length; i += 4) {
        quatA.fromArray(values as unknown as number[], i);
        quatA.premultiply(parentRestWorldRotation).multiply(restRotationInverse);
        quatA.toArray(values as unknown as number[], i);
      }
      const out = values.map((v, i) => (isVrm0 && i % 2 === 0 ? -v : v));
      tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNodeName}.${propertyName}`, track.times, out));
    } else if (track instanceof THREE.VectorKeyframeTrack) {
      const out = track.values.map((v, i) => (isVrm0 && i % 3 !== 1 ? -v : v) * hipsPositionScale);
      tracks.push(new THREE.VectorKeyframeTrack(`${vrmNodeName}.${propertyName}`, track.times, out));
    }
  }

  return new THREE.AnimationClip('vrmAnimation', clip.duration, tracks);
}


export async function loadMixamoAnimation(url: string, vrm: VRM): Promise<THREE.AnimationClip> {
  const loader = new FBXLoader();
  const asset = await loader.loadAsync(url);
  const clip = THREE.AnimationClip.findByName(asset.animations, 'mixamo.com');
  if (!clip) {
    throw new Error(`mixamo.com clip not found in ${url}`);
  }
  return retargetMixamoTracks(asset, clip, vrm as unknown as RetargetVrm);
}
