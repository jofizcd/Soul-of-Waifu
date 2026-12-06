#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { inflateRawSync, deflateRawSync } from 'node:zlib';

const EASES = ['linear', 'smooth', 'in', 'out', 'inout', 'step'];
const LAYER_FIELDS = ['x', 'y', 'rot', 'sx', 'sy', 'opacity'];
function validateMotionFile(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return ['root must be an object'];
  if (raw.Type !== 'SoWLive Motion') errors.push('Type must be "SoWLive Motion"');
  if (typeof raw.name !== 'string' || !raw.name || raw.name.length > 64) errors.push('name must be 1..64 chars');
  if (typeof raw.duration !== 'number' || !(raw.duration > 0) || raw.duration > 120) errors.push('duration must be 0..120s');
  if (raw.loop !== undefined && typeof raw.loop !== 'boolean') errors.push('loop must be boolean');
  if (raw.priority !== undefined && (!Number.isInteger(raw.priority) || raw.priority < 0 || raw.priority > 9)) errors.push('priority must be 0..9');
  if (!Array.isArray(raw.tracks) || raw.tracks.length === 0) errors.push('tracks must be a non-empty array');
  else {
    let keys = 0;
    raw.tracks.forEach((t, i) => {
      if (!t || typeof t !== 'object') return errors.push(`tracks[${i}] must be an object`);
      if (!['param', 'layer', 'part', 'effect', 'event'].includes(t.target)) errors.push(`tracks[${i}].target unknown`);
      if (typeof t.id !== 'string' || !t.id) errors.push(`tracks[${i}].id invalid`);
      if (!Array.isArray(t.keys) || t.keys.length === 0) return errors.push(`tracks[${i}].keys must be non-empty`);
      keys += t.keys.length;
      let prev = -1;
      t.keys.forEach((k, ki) => {
        if (!k || typeof k !== 'object') return errors.push(`tracks[${i}].keys[${ki}] must be an object`);
        if (typeof k.t !== 'number' || k.t < 0 || k.t > 120) errors.push(`tracks[${i}].keys[${ki}].t invalid`);
        else if (k.t < prev) errors.push(`tracks[${i}].keys[${ki}].t must be sorted`);
        else prev = k.t;
        if (t.target === 'event') {
          if (typeof k.v !== 'string' && typeof k.v?.value !== 'string') errors.push(`tracks[${i}].keys[${ki}].v must be a string`);
        } else if (t.target === 'layer') {
          if (!k.v || typeof k.v !== 'object') errors.push(`tracks[${i}].keys[${ki}].v must be an SRT object`);
          else for (const [f, n] of Object.entries(k.v)) {
            if (!LAYER_FIELDS.includes(f)) errors.push(`tracks[${i}].keys[${ki}].v.${f} unknown`);
            else if (typeof n !== 'number' || !Number.isFinite(n)) errors.push(`tracks[${i}].keys[${ki}].v.${f} must be a number`);
          }
        } else if (typeof k.v !== 'number' || !Number.isFinite(k.v)) {
          errors.push(`tracks[${i}].keys[${ki}].v must be a number`);
        }
        if (k.ease !== undefined && !EASES.includes(k.ease)) errors.push(`tracks[${i}].keys[${ki}].ease unknown`);
      });
    });
    if (keys > 4096) errors.push('too many keys (max 4096)');
  }
  return errors;
}
const validateMotion = validateMotionFile;

const MAX_ENTRY = 64 * 1024 * 1024;
const MAX_TOTAL = 256 * 1024 * 1024;

function fail(msg) {
  console.error('error: ' + msg);
  process.exit(1);
}

function readZip(buf) {
  const bytes = new Uint8Array(buf);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o) => view.getUint16(o, true);
  const u32 = (o) => view.getUint32(o, true);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (u32(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip archive');
  const count = u16(eocd + 10);
  let offset = u32(eocd + 16);
  const out = new Map();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (u32(offset) !== 0x02014b50) throw new Error('zip central directory is corrupt');
    const method = u16(offset + 10);
    const compSize = u32(offset + 20);
    const uncompSize = u32(offset + 24);
    const nameLen = u16(offset + 28);
    const extraLen = u16(offset + 30);
    const commentLen = u16(offset + 32);
    const local = u32(offset + 42);
    if (uncompSize > MAX_ENTRY) throw new Error('zip entry declares an oversized payload');
    let name = '';
    for (let b = 0; b < nameLen; b++) name += String.fromCharCode(bytes[offset + 46 + b]);
    if (u32(local) !== 0x04034b50) throw new Error('zip local header is corrupt');
    const dataStart = local + 30 + u16(local + 26) + u16(local + 28);
    const data = bytes.slice(dataStart, dataStart + compSize);
    const plain = method === 0 ? data : method === 8 ? new Uint8Array(inflateRawSync(data)) : null;
    if (!plain) throw new Error('unsupported compression method ' + method);
    if (plain.length > MAX_ENTRY) throw new Error('zip entry expands beyond the size limit');
    total += plain.length;
    if (total > MAX_TOTAL) throw new Error('archive expands beyond the size limit');
    out.set(name.replace(/\\/g, '/'), plain);
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function writeZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  for (const [name, raw] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    const deflated = deflateRawSync(data, { level: 6 });
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? new Uint8Array(deflated) : data;
    const method = useDeflate ? 8 : 0;
    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    nameBytes.copy(local, 30);
    chunks.push(local, payload);
    const cd = Buffer.alloc(46 + nameBytes.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(dosTime, 12);
    cd.writeUInt16LE(dosDate, 14);
    cd.writeUInt32LE(0, 16);
    cd.writeUInt32LE(payload.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBytes.length, 28);
    cd.writeUInt32LE(offset, 42);
    nameBytes.copy(cd, 46);
    central.push(cd);
    offset += local.length + payload.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.size, 8);
  eocd.writeUInt16LE(files.size, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, eocd]);
}

const KNOWN_GROUPS = ['head', 'body', 'hair_back', 'hair_side', 'hair_front'];
const KNOWN_ROLES = ['eye_L', 'eye_R', 'lid_L', 'lid_R', 'iris_L', 'iris_R', 'mouth', 'expr', 'blush', 'shadow', 'eyes'];

function validate(model) {
  const errors = [];
  if (!model || typeof model !== 'object') return ['root must be an object'];
  if (model.format !== 'sowlive-model') errors.push('format must be "sowlive-model"');
  if (model.version !== 2) errors.push('version must be 2');
  if (typeof model.name !== 'string' || !model.name) errors.push('name is required');
  const canvas = model.canvas;
  if (!Array.isArray(canvas) || canvas.length !== 2 || !canvas.every((n) => Number.isInteger(n) && n >= 16 && n <= 8192)) {
    errors.push('canvas must be [w,h] integers 16..8192');
  }
  if (!Array.isArray(model.layers) || model.layers.length === 0) {
    errors.push('layers must be a non-empty array');
    return errors;
  }
  const ids = new Set();
  model.layers.forEach((l, i) => {
    if (!l || typeof l !== 'object') return errors.push(`layers[${i}] invalid`);
    if (typeof l.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(l.id)) errors.push(`layers[${i}].id invalid`);
    else if (ids.has(l.id)) errors.push(`layers[${i}].id duplicate`);
    else ids.add(l.id);
    if (typeof l.texture !== 'string' || !/^textures\/.+\.(png|webp)$/.test(l.texture)) errors.push(`layers[${i}].texture invalid`);
    for (const k of ['x', 'y', 'w', 'h']) if (!Number.isInteger(l[k])) errors.push(`layers[${i}].${k} must be an integer`);
    if (!KNOWN_GROUPS.includes(l.group)) errors.push(`layers[${i}].group unknown`);
    if (l.role !== undefined && !KNOWN_ROLES.includes(l.role)) errors.push(`layers[${i}].role unknown`);
    if (Array.isArray(canvas) && canvas.length === 2) {
      if (l.x < 0 || l.y < 0 || l.x + l.w > canvas[0] || l.y + l.h > canvas[1]) errors.push(`layers[${i}] outside canvas bounds`);
    }
    if (l.frames !== undefined) {
      if (!Array.isArray(l.frames) || l.frames.length < 3) errors.push(`layers[${i}].frames must have at least 3 entries`);
      else if (Array.isArray(l.visemes) && l.visemes.length !== l.frames.length) errors.push(`layers[${i}].visemes length must match frames`);
    }
    if (l.mask !== undefined && l.mask === l.id) errors.push(`layers[${i}] cannot mask itself`);
  });
  for (let i = 0; i < model.layers.length; i++) {
    const l = model.layers[i];
    if (l.mask && !ids.has(l.mask)) errors.push(`layers[${i}].mask references unknown layer`);
  }
  if (model.camera !== undefined && !['full', 'bust', 'face'].includes(model.camera)) errors.push('camera invalid');
  return errors;
}

function loadModel(path) {
  const isDir = statSync(path).isDirectory();
  if (isDir) {
    const jsonPath = join(path, 'model.json');
    return { model: JSON.parse(readFileSync(jsonPath, 'utf8')), files: null };
  }
  const buf = readFileSync(path);
  const lower = path.toLowerCase();
  const isZip = lower.endsWith('.sowlive') || lower.endsWith('.zip') || (buf[0] === 0x50 && buf[1] === 0x4b);
  if (isZip) {
    const files = readZip(buf);
    const entry = [...files.keys()].filter((n) => n.endsWith('model.json')).sort((a, b) => a.length - b.length)[0];
    if (!entry) fail('model.json not found in archive');
    return { model: JSON.parse(new TextDecoder().decode(files.get(entry))), files };
  }
  const jsonPath = lower.endsWith('.json') ? path : join(path, 'model.json');
  return { model: JSON.parse(readFileSync(jsonPath, 'utf8')), files: null };
}
function walk(dir, root = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full, root));
    else out.push({ name: relative(root, full).replace(/\\/g, '/'), full });
  }
  return out;
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || cmd === 'help' || cmd === '--help') {
  console.log(`SoW Live CLI
  node scripts/sowlive-cli.mjs validate <model.json | .sowlive | folder>
  node scripts/sowlive-cli.mjs describe <model.json | .sowlive | folder>
  node scripts/sowlive-cli.mjs pack <folder> <out.sowlive>
  node scripts/sowlive-cli.mjs normalize <in> <out.json>
  node scripts/sowlive-cli.mjs sowmotion <in.sowmotion.json>`);
  process.exit(0);
}
if (cmd === 'validate') {
  const target = args[0];
  if (!target) fail('validate needs a path');
  const { model, files } = loadModel(target);
  const errors = validate(model);
  if (files && errors.length === 0) {
    for (const l of model.layers) {
      if (!files.has(l.texture)) errors.push(`missing texture: ${l.texture}`);
      for (const f of l.frames || []) if (!files.has(f)) errors.push(`missing mouth frame: ${f}`);
    }
  }
  if (errors.length > 0) {
    for (const e of errors) console.error('  - ' + e);
    fail(errors.length + ' problem(s) found');
  }
  console.log(`OK: ${model.name} — ${model.layers.length} layer(s), canvas ${model.canvas.join('x')}`);
} else if (cmd === 'describe') {
  const target = args[0];
  if (!target) fail('describe needs a path');
  const { model, files } = loadModel(target);
  const errors = validate(model);
  const portrait = model.portrait === true ? ' portrait' : '';
  const emotions = model.emotionMap && typeof model.emotionMap === 'object' ? Object.keys(model.emotionMap).length : 0;
  const chains = model.physics && Array.isArray(model.physics.chains) ? model.physics.chains.length : 0;
  console.log(`SoW Live v${model.version} "${model.name}" ${model.canvas.join('x')}${portrait}`);
  console.log(`layers ${model.layers.length} | expressions ${(model.expressions || []).length} | motions ${(model.motions || []).length} | physics ${chains} | emotions ${emotions} | files ${files ? files.size : 'n/a'}`);
  if (errors.length > 0) {
    for (const e of errors) console.error('  - ' + e);
    fail(errors.length + ' problem(s) found');
  }
} else if (cmd === 'pack') {
  const [dir, out] = args;
  if (!dir || !out) fail('pack needs <folder> <out.sowlive>');
  const files = new Map();
  let total = 0;
  for (const f of walk(dir)) {
    if (f.name === 'cover.webp' || f.name === 'cover.png' || f.name === 'model.json' || f.name.startsWith('textures/') || f.name.startsWith('expressions/') || f.name.startsWith('motions/') || f.name.startsWith('cache/')) {
      const data = readFileSync(f.full);
      total += data.length;
      if (total > MAX_TOTAL) fail('payload exceeds the size limit');
      files.set(f.name, data);
    }
  }
  if (!files.has('model.json')) fail('model.json not found in the folder');
  const { model } = loadModel(join(dir, 'model.json'));
  const errors = validate(model);
  if (errors.length > 0) {
    for (const e of errors) console.error('  - ' + e);
    fail('refusing to pack an invalid model');
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, writeZip(files));
  console.log(`packed ${files.size} file(s) -> ${out}`);
} else if (cmd === 'normalize') {
  const [input, output] = args;
  if (!input || !output) fail('normalize needs <in> <out.json>');
  const { model } = loadModel(input);
  const errors = validate(model);
  if (errors.length > 0) {
    for (const e of errors) console.error('  - ' + e);
    fail('model is invalid');
  }
  const normalized = {
    ...model,
    camera: model.camera ?? 'full',
    requires: model.requires ?? [],
    rig: { ...(model.rig ?? {}) },
    physics: model.physics ?? null,
  };
  if (!normalized.rig.parts) normalized.rig.parts = [];
  writeFileSync(output, JSON.stringify(normalized, null, 2));
  console.log(`normalized -> ${output}`);
} else if (cmd === 'sowmotion' || cmd === 'motion') {
  const target = args[0];
  if (!target) fail('sowmotion needs <in.sowmotion.json>');
  let raw;
  try {
    raw = JSON.parse(readFileSync(target, 'utf8'));
  } catch {
    fail('not valid JSON: ' + target);
  }
  const errs = validateMotion(raw);
  if (errs.length > 0) {
    for (const e of errs) console.error('  - ' + e);
    fail(errs.length + ' problem(s) found');
  }
  const tracks = raw.tracks.length;
  const keys = raw.tracks.reduce((a, t) => a + t.keys.length, 0);
  console.log(`OK: ${raw.name} — ${tracks} track(s), ${keys} key(s), ${raw.duration}s${raw.loop ? ', loop' : ''}`);
} else {
  fail('unknown command: ' + cmd);
}
