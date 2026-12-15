import { version as appVersion } from '../../package.json';
import type { CharacterShard, TavernCardV2Package, TavernCardV2Data } from './types/contracts';
import { mergeGreetingVariants } from './greeting-variants';
function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}
export function parsePngChunks(input: ArrayBuffer | Uint8Array): any {
  const bytes = input instanceof Uint8Array
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);
  try {
    const text = new TextDecoder().decode(bytes);
    const json = JSON.parse(text);
    if (json.spec || json.data || json.name) {
      return json;
    }
  } catch {}
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== sig[i]) {
      throw new Error('File is not a valid PNG image or JSON card');
    }
  }
  let offset = 8;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const chunkType = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    offset += 8;
    if (offset + length > bytes.length) break;
    const chunkData = bytes.subarray(offset, offset + length);
    offset += length + 4;
    if (chunkType === 'tEXt') {
      const nullIdx = chunkData.indexOf(0);
      if (nullIdx !== -1) {
        const keyword = new TextDecoder().decode(chunkData.subarray(0, nullIdx));
        if (keyword === 'chara' || keyword === 'ccv3') {
          const text = new TextDecoder().decode(chunkData.subarray(nullIdx + 1));
          try {
            return JSON.parse(decodeBase64Utf8(text));
          } catch {
            try {
              const decoded = atob(text);
              return JSON.parse(decodeURIComponent(escape(decoded)));
            } catch {
              return JSON.parse(text);
            }
          }
        }
      }
    } else if (chunkType === 'iTXt') {
      const nullIdx = chunkData.indexOf(0);
      if (nullIdx !== -1) {
        const keyword = new TextDecoder().decode(chunkData.subarray(0, nullIdx));
        if (keyword === 'chara' || keyword === 'ccv3') {
          let cur = nullIdx + 1;
          let nulls = 1;
          while (cur < chunkData.length && nulls < 5) {
            if (chunkData[cur] === 0) nulls++;
            cur++;
          }
          if (cur < chunkData.length) {
            const rawText = new TextDecoder().decode(chunkData.subarray(cur));
            try {
              return JSON.parse(decodeBase64Utf8(rawText));
            } catch {
              try {
                return JSON.parse(atob(rawText));
              } catch {
                return JSON.parse(rawText);
              }
            }
          }
        }
      }
    }
  }
  throw new Error("No character metadata ('chara' or 'ccv3') found in PNG");
}
export function convertCardV2ToShard(cardPkg: any, avatarPath: string = ''): CharacterShard {
  const data: TavernCardV2Data = cardPkg.data || cardPkg;
  const charName = data.name || 'Unnamed Character';
  const initialMsgId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `msg-${Date.now()}`;
  const firstMes = data.first_mes || '';

  const initialContent: Record<string, any> = {};
  const initialHistory: any[] = [];

  if (firstMes) {
    const { variants: greetingVariants } = mergeGreetingVariants(
      [{ variant_id: 'default', text: firstMes }],
      (data as any).alternate_greetings,
    );
    initialContent[initialMsgId] = {
      message_id: initialMsgId,
      sequence_number: 1,
      author_name: charName,
      is_user: false,
      current_variant_id: 'default',
      variants: greetingVariants.map((v) => ({
        variant_id: v.variant_id,
        text: v.text,
        created_at: new Date().toISOString(),
      })),
    };
    initialHistory.push({
      user: '',
      character: firstMes,
    });
  }

  const defaultChat = {
    name: 'default',
    created_at: new Date().toISOString(),
    current_emotion: 'neutral',
    summary_text: '',
    last_summarized_sequence: 0,
    chat_history: initialHistory,
    chat_content: initialContent,
    variables_state: {},
    item_metadata: {},
    variable_history: [],
  };

  const sowExt = (data as any)?.extensions?.sow || (cardPkg as any)?.extensions?.sow || null;
  const sowVars = Array.isArray((sowExt as any)?.variables)
    ? (sowExt as any).variables
    : Array.isArray((data as any).sow_variables)
      ? (data as any).sow_variables
      : [];

  return ({
    character_avatar:
      avatarPath ||
      (cardPkg as any).avatar_data_url ||
      (cardPkg as any).character_avatar ||
      (data as any).character_avatar ||
      (data as any).avatar ||
      (cardPkg as any).avatar ||
      '',
    character_title:
      (data as any).character_title ||
      (data as any).title ||
      (data as any).tagline ||
      '',
    character_description: data.description || '',
    character_personality: data.personality || '',
    first_message: firstMes,
    scenario: data.scenario || '',
    example_messages: data.mes_example || '',
    alternate_greetings: data.alternate_greetings || [],
    creator_notes: (data as any).creator_notes || (data as any).comment || '',
    tags: Array.isArray((data as any).tags) ? (data as any).tags : [],
    creator: (data as any).creator || '',
    character_version: (data as any).character_version || '1.0.0',
    post_history_instructions: (data as any).post_history_instructions || '',
    selected_persona: 'default',
    selected_system_prompt_preset: data.system_prompt || 'By default',
    system_prompt: data.system_prompt || '',
    selected_lorebook: '',
    selected_lorebooks: [],
    current_text_to_speech: 'Nothing',
    current_sow_system_mode: 'Nothing',
    conversation_method: 'Local LLM',
    character_information: `${data.description || ''}\n${data.personality || ''}`,
    sow_variables: sowVars,
    created_at: new Date().toISOString(),
    current_chat: 'default',
    chats: {
      default: defaultChat,
    },
  } as any as CharacterShard);
}

function sanitizeExportEffects(v: any): any {
  if (!Array.isArray(v?.use_effects)) return undefined;
  const out = v.use_effects
    .filter((fx: any) => fx && typeof fx.var === 'string')
    .map((fx: any) => ({
      var: String(fx.var),
      delta: typeof fx.delta === 'number' ? fx.delta : undefined,
      set: fx.set,
      item: typeof fx.item === 'string' ? fx.item : undefined,
    }));
  return out.length ? out : undefined;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}


export function embedCardIntoPng(pngBytes: Uint8Array, cardJson: string): Uint8Array {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (pngBytes.length < 8 || !sig.every((b, i) => pngBytes[i] === b)) {
    throw new Error('Avatar is not a PNG — PNG export is not supported for this format');
  }
  const payload = new TextEncoder().encode(`chara\0${utf8ToBase64(cardJson)}`);
  const type = new TextEncoder().encode('tEXt');
  const chunk = new Uint8Array(12 + payload.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  chunk.set(type, 4);
  chunk.set(payload, 8);
  const crcBytes = new Uint8Array(4 + payload.length);
  crcBytes.set(type, 0);
  crcBytes.set(payload, 4);
  view.setUint32(8 + payload.length, crc32(crcBytes));

  const dv = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let offset = 8;
  const chunksToKeep: { start: number; end: number }[] = [];
  let iendOffset = -1;

  while (offset + 8 <= pngBytes.length) {
    const length = dv.getUint32(offset);
    const chunkType = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7],
    );
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > pngBytes.length) break;

    if (chunkType === 'IEND') {
      iendOffset = offset;
      break;
    }

    let isOldCardChunk = false;
    if (chunkType === 'tEXt' || chunkType === 'iTXt') {
      let nullIdx = -1;
      for (let i = offset + 8; i < offset + 8 + Math.min(length, 100); i++) {
        if (pngBytes[i] === 0) {
          nullIdx = i;
          break;
        }
      }
      if (nullIdx !== -1) {
        const keyword = new TextDecoder().decode(pngBytes.subarray(offset + 8, nullIdx));
        if (keyword === 'chara' || keyword === 'ccv3') {
          isOldCardChunk = true;
        }
      }
    }

    if (!isOldCardChunk) {
      chunksToKeep.push({ start: offset, end: chunkEnd });
    }
    offset = chunkEnd;
  }

  if (iendOffset === -1) {
    throw new Error('PNG missing IEND — file is corrupted');
  }

  let totalKept = 0;
  for (const c of chunksToKeep) totalKept += (c.end - c.start);
  const iendChunk = pngBytes.subarray(iendOffset, iendOffset + 12);

  const out = new Uint8Array(8 + totalKept + chunk.length + iendChunk.length);
  out.set(pngBytes.subarray(0, 8), 0);
  let writeOffset = 8;
  for (const c of chunksToKeep) {
    out.set(pngBytes.subarray(c.start, c.end), writeOffset);
    writeOffset += (c.end - c.start);
  }
  out.set(chunk, writeOffset);
  writeOffset += chunk.length;
  out.set(iendChunk, writeOffset);
  return out;
}


export function convertShardToCardV2(shard: CharacterShard, charName: string): TavernCardV2Package {
  const sowVariables = Array.isArray((shard as any).sow_variables)
    ? (shard as any).sow_variables.map((v: any) => {
        return {
          id: v.id,
          name: v.name,
          type: v.type,
          default: v.default,
          min: v.min,
          max: v.max,
          step: v.step,
          options: v.options,
          maxLen: v.maxLen,
          description: v.description,
          prompt_template: v.prompt_template,
          category: v.category,
          owner: v.owner || 'character',
          hidden_from_prompt: v.hidden_from_prompt,
          hidden_from_hud: v.hidden_from_hud,
          icon: typeof v.icon === 'string' && v.icon.trim() ? v.icon.trim() : undefined,
          use_effects: sanitizeExportEffects(v),
        };
      })
    : [];
  return {
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data: {
      name: charName,
      description: shard.character_description || '',
      personality: shard.character_personality || '',
      scenario: shard.scenario || '',
      first_mes: shard.first_message || '',
      mes_example: shard.example_messages || '',
      creator_notes: `Exported from Soul of Waifu v${appVersion}`,
      ...(shard.character_title?.trim()
        ? { character_title: shard.character_title.trim() }
        : {}),
      system_prompt: shard.selected_system_prompt_preset,
      alternate_greetings: shard.alternate_greetings || [],
      extensions: {
        sow: {
          variables: sowVariables,
          schema_version: 1,
        },
      },
    },
  };
}
