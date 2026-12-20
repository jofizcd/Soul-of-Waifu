import type { SowStudioProject } from './studio';

export interface SowPsdGuide {
  id: string;
  kind:
    | 'eyeLine'
    | 'eyeContour'
    | 'pupil'
    | 'mouthLine'
    | 'mouthCorner'
    | 'neck'
    | 'chin'
    | 'headTop'
    | 'shoulder'
    | 'elbow'
    | 'wrist'
    | 'slot';
  points: Array<[number, number]>;
  color?: string;
}

export interface SowPsdSlot {
  id: string;
  x: number;
  y: number;
  parent?: string;
}

export interface SowPsdManifest {
  format: 'sowtemplate';
  version: 1;
  templateId: 'face-masks' | 'body';
  canvas: [number, number];
  folders: Array<{ path: string; kind: 'ref' | 'body' | 'head' | 'face' | 'hair' | 'accessory' | 'fx' | 'meta' }>;
  guides: SowPsdGuide[];
  slots: SowPsdSlot[];
  skeleton?: {
    bones: Array<{ id: string; parent?: string; x: number; y: number; angle: number; length: number }>;
    ik?: Array<{ id: string; upper: string; lower: string; target?: string; bend?: 1 | -1 }>;
  };
  meta: {
    name: string;
    author?: string;
    created: string;
    generator: string;
  };
}

const FACE_FOLDERS: SowPsdManifest['folders'] = [
  { path: '#REF', kind: 'ref' },
  { path: '#ART/eye_L', kind: 'face' },
  { path: '#ART/eye_R', kind: 'face' },
  { path: '#ART/iris_L', kind: 'face' },
  { path: '#ART/iris_R', kind: 'face' },
  { path: '#ART/lid_L', kind: 'face' },
  { path: '#ART/lid_R', kind: 'face' },
  { path: '#ART/brow_L', kind: 'face' },
  { path: '#ART/brow_R', kind: 'face' },
  { path: '#ART/mouth', kind: 'face' },
  { path: '#GUIDE', kind: 'meta' },
  { path: '#SLOT', kind: 'meta' },
  { path: '#META', kind: 'meta' },
];

const BODY_FOLDERS: SowPsdManifest['folders'] = [
  { path: '#REF', kind: 'ref' },
  { path: '#ART/neck', kind: 'body' },
  { path: '#ART/torso', kind: 'body' },
  { path: '#ART/shoulder_L', kind: 'body' },
  { path: '#ART/shoulder_R', kind: 'body' },
  { path: '#ART/upperarm_L', kind: 'body' },
  { path: '#ART/upperarm_R', kind: 'body' },
  { path: '#ART/forearm_L', kind: 'body' },
  { path: '#ART/forearm_R', kind: 'body' },
  { path: '#ART/hand_L', kind: 'body' },
  { path: '#ART/hand_R', kind: 'body' },
  { path: '#ART/head', kind: 'head' },
  { path: '#ART/hair_back', kind: 'hair' },
  { path: '#ART/hair_side', kind: 'hair' },
  { path: '#ART/hair_front', kind: 'hair' },
  { path: '#ART/acc', kind: 'accessory' },
  { path: '#ART/fx', kind: 'fx' },
  { path: '#GUIDE', kind: 'meta' },
  { path: '#SLOT', kind: 'meta' },
  { path: '#META', kind: 'meta' },
];

export function buildSowPsdManifest(
  project: SowStudioProject,
  templateId: SowPsdManifest['templateId'],
  canvas?: [number, number],
): SowPsdManifest {
  const a = project.anchors;
  const guides: SowPsdGuide[] = [];
  const eyeCy = (a.eyes[0][1] + a.eyes[0][3] + a.eyes[1][1] + a.eyes[1][3]) / 4;
  guides.push({
    id: 'eyeLine',
    kind: 'eyeLine',
    points: [[a.eyes[0][0], eyeCy], [a.eyes[1][2], eyeCy]],
    color: '#22d3ee',
  });
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 'L' : 'R';
    const roi = a.eyes[i];
    guides.push({
      id: `eyeContour_${side}`,
      kind: 'eyeContour',
      points: [
        [roi[0], roi[1]],
        [roi[2], roi[1]],
        [roi[2], roi[3]],
        [roi[0], roi[3]],
        [roi[0], roi[1]],
      ],
      color: '#22d3ee',
    });
    guides.push({
      id: `pupil_${side}`,
      kind: 'pupil',
      points: [[(roi[0] + roi[2]) / 2, (roi[1] + roi[3]) / 2]],
      color: '#facc15',
    });
  }
  if (a.mouthLine) {
    guides.push({
      id: 'mouthLine',
      kind: 'mouthLine',
      points: [[a.mouthLine.cx - a.mouthLine.halfLen, a.mouthLine.cy], [a.mouthLine.cx + a.mouthLine.halfLen, a.mouthLine.cy]],
      color: '#f472b6',
    });
  }
  guides.push({ id: 'neck', kind: 'neck', points: [[a.head.cx, a.neck_y]], color: '#4ade80' });
  guides.push({ id: 'chin', kind: 'chin', points: [[a.head.cx, a.jaw.chin]], color: '#4ade80' });
  guides.push({ id: 'headTop', kind: 'headTop', points: [[a.head.cx, a.head.cy - a.head.ry]], color: '#4ade80' });
  for (const slot of project.slots || []) {
    guides.push({ id: `slot_${slot.id}`, kind: 'slot', points: [[slot.x, slot.y]], color: '#c084fc' });
  }
  return {
    format: 'sowtemplate',
    version: 1,
    templateId,
    canvas: canvas ? [canvas[0], canvas[1]] : [project.canvasW, project.canvasH],
    folders: templateId === 'body' ? BODY_FOLDERS : FACE_FOLDERS,
    guides,
    slots: (project.slots || []).map((slot) => ({ ...slot })),
    ...(project.skeleton
      ? {
          skeleton: {
            bones: project.skeleton.bones.map((b) => ({
              id: b.id,
              parent: b.parent,
              x: b.x,
              y: b.y,
              angle: b.angle,
              length: b.length,
            })),
            ik: (project.skeleton.ik || []).map((c) => ({ ...c })),
          },
        }
      : {}),
    meta: {
      name: project.name || 'SoW Live template',
      author: project.author || undefined,
      created: new Date().toISOString(),
      generator: 'sow-live-studio',
    },
  };
}

export function serializeSowPsdManifest(manifest: SowPsdManifest): string {
  return JSON.stringify(manifest, null, 2);
}
