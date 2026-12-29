import { invoke } from '@tauri-apps/api/core';
import { settingsStore, type ToolPermissionLevel } from '../stores/settings.svelte';
import { i18n } from '../i18n/translations.svelte';
import { osFamily } from '../utils/platform';
import { isPlatformUnsupported, platformUnsupportedMessage } from '../utils/platform-errors';
import { appLogger } from '../utils/logger';
const TOOL_OS_EXAMPLES = (() => {
  const os = osFamily();
  if (os === 'macos') return { terminate: 'Safari', open: 'Finder', target: 'an image name like Safari' };
  if (os === 'linux') return { terminate: 'firefox', open: 'the file manager', target: 'an image name like firefox' };
  return { terminate: 'notepad.exe', open: 'Explorer', target: 'an image name ending in .exe' };
})();
export type ToolCategory = 'web' | 'os' | 'system';
export interface ToolSpec {
  id: string;
  title: string;
  description: string;
  category: ToolCategory;
  input_schema: Record<string, unknown>;
  requiresApproval: boolean;
}
export interface OpenAIFunction {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}
export interface AnthropicTool {
  name: string;
  description: string;
  input_schema: unknown;
}
export const activities = ['read','tea','phone','laptop','draw','music','stretch','wave','shrug','cross_arms','stop'];
export const TOOL_SPECS: ToolSpec[] = [
  {
    id:'point_at_screen',title:'Point at screen',category:'os',requiresApproval:false,
    description:'Show a target with the desktop VRM hand and a marker, without clicking. Use absolute desktop pixels.',
    input_schema:{type:'object',properties:{x:{type:'integer'},y:{type:'integer'}},required:['x','y']}
  },
  {
    id:'avatar_action',title:'Avatar action',category:'os',requiresApproval:false,
    description:'Perform a gesture or use a prop on the active desktop VRM. Music is a headphones animation only.',
    input_schema:{type:'object',properties:{action:{type:'string',enum:activities},seconds:{type:'integer',minimum:2,maximum:60}},required:['action']}
  },
  {
    id:'document_reader',title:'Read document',category:'os',requiresApproval:true,
    description:'Read text from a local PDF (first 60 pages), DOCX, TXT, MD, JSON or CSV by absolute path. Offset in characters.',
    input_schema:{type:'object',properties:{path:{type:'string'},offset:{type:'integer',minimum:0}},required:['path']}
  },
  {
    id:'notes_manager',title:'Notes',category:'os',requiresApproval:true,
    description:'Manage local Companion notes. Create with title and text. Read or update by id. Update replaces supplied fields.',
    input_schema:{type:'object',properties:{action:{type:'string',enum:['list','read','create','update']},id:{type:'string'},title:{type:'string'},text:{type:'string'}},required:['action']}
  },
  {
    id: 'web_search',
    title: 'WebSearchTool',
    description:
      'Search the web for real-time facts, news, or pages. Returns up to 8 ranked links with titles and snippets, plus an instant answer when the question has one. Fields: results[], answer, provider, no_results (nothing matched), errors (unreachable providers).',
    category: 'web',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'browse_web',
    title: 'BrowserAgentTool [HTTP]',
    description:
      'Multi-step browsing through an HTTP agent (cookies persist between steps of one session; no JavaScript). ' +
      'Run one step per call: open a page, then follow links or submit forms by index until you have the answer. ' +
      'Result: text (clean page text), links[].index/href/text, forms[].index/action/method/inputs/hidden, final_url, status, step, session_id. ' +
      'Send the same session_id on every step of one task so the cookies follow you; a new id starts a clean session. ' +
      'action=download stores the file in the app sandbox and returns downloaded_path.',
    category: 'web',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to visit: absolute, or a href relative to the current page (action=open/download; with follow, an alternative to link_index)' },
        action: {
          type: 'string',
          enum: ['open', 'follow', 'submit', 'download'],
          description: 'Step kind (default open): follow GETs links[].index, submit POSTs forms[].index with fields, download saves the file',
        },
        link_index: { type: 'number', description: 'links[].index from the previous step (action=follow)' },
        form_index: { type: 'number', description: 'forms[].index from the previous step (action=submit)' },
        fields: {
          type: 'object',
          description: 'Form values to send, e.g. {"q":"rust"}; overrides the page defaults, hidden fields are sent automatically',
          additionalProperties: { type: 'string' },
        },
        method: { type: 'string', enum: ['GET', 'POST'], description: 'Override the form method (action=submit)' },
        session_id: {
          type: 'string',
          description:
            'Which browsing session this step belongs to. Omit it for a single-threaded task; reuse the id you got back for the next step of the same task. At most 8 sessions, 40 steps each.',
        },
        task: { type: 'string', description: 'What you are doing on this step (shown to the user)' },
      },
      additionalProperties: false,
    },
    requiresApproval: true,
  },
  {
    id: 'gui_action',
    title: 'GUIActionTool [Computer Use]',
    description:
      'Direct OS interaction: mouse clicks, cursor movement, scrolling, typing, hotkeys. Coordinates are absolute pixels with the origin at the top-left of the primary monitor. If you were given a downscaled screenshot, multiply its pixel coordinates by the reported scale before using them here.',
    category: 'os',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['click', 'right_click', 'double_click', 'move', 'scroll', 'type', 'press'], description: 'GUI action kind' },
        x: { type: 'number', description: 'Cursor X coordinate in absolute desktop pixels (actions: click, right_click, double_click, move). For scroll, a non-zero x scrolls horizontally' },
        y: { type: 'number', description: 'Cursor Y coordinate in absolute desktop pixels (actions: click, right_click, double_click, move). For scroll, y is the number of notches: negative scrolls down, positive up (default -3)' },
        text: { type: 'string', description: 'Text to type (action=type)' },
        key: { type: 'string', description: 'Hotkey combo (action=press, e.g. Ctrl+S; join keys with +)' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    requiresApproval: true,
  },
  {
    id: 'file_organizer',
    title: 'FileOrganizerTool',
    description: 'Inspect folder contents, search files, organize loose files into categories.',
    category: 'os',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'search', 'organize','undo'], description: 'Filesystem action' },
        path: { type: 'string', description: 'Folder path (action=list/organize)' },
        query: { type: 'string', description: 'Search pattern (action=search)' },
        apply: {
          type: 'boolean',
          description:
            'action=organize only. False (default) returns the move plan without touching anything; true actually moves the files.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'app_control',
    title: 'AppControlTool',
    description:
      'Discover and control programs and games on the user PC. ' +
      'FIRST, if you do not know whether something is installed, call action="list_apps" (optionally with target as a filter) - it returns what is installed, including games. ' +
      'Then launch by name: target="steam", target="cyberpunk 2077", target="chrome". You do NOT need a full path. ' +
      'Other actions: "list_windows" (open window titles), "focus" (bring a window to front), "terminate" (close a program by image name, e.g. ' + TOOL_OS_EXAMPLES.terminate + '), "open" (show a folder in ' + TOOL_OS_EXAMPLES.open + ').',
    category: 'os',
    input_schema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list_apps', 'launch', 'list_windows', 'focus', 'terminate', 'open'],
          description:
            'list_apps (discover installed programs and games; target is an optional filter), launch (start an app or game by name), list_windows (list open window titles), focus (bring a window to front by title), terminate (close a program by image name like ' + TOOL_OS_EXAMPLES.terminate + '), open (show a folder in ' + TOOL_OS_EXAMPLES.open + ')',
        },
        target: {
          type: 'string',
          description:
            'App or game name to launch (no path needed, e.g. "steam", "cyberpunk 2077", "discord"), a window title for focus, ' + TOOL_OS_EXAMPLES.target + ' for terminate, a folder path for open, or a filter for list_apps. Omit it when action is list_windows.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'get_environment_snapshot',
    title: 'SystemVitalsMonitorTool',
    description: 'Live system vitals: CPU/RAM/Disk load, battery level, and any temperature sensors the OS exposes.',
    category: 'system',
    input_schema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'get_hardware_specs',
    title: 'GetHardwareSpecsTool',
    description: 'Detailed PC hardware specs (CPU, RAM, GPU, storage). Includes detected VRAM when available.',
    category: 'system',
    input_schema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'read_clipboard',
    title: 'ClipboardReaderTool',
    description: "Read the current text content of the user's clipboard.",
    category: 'os',
    input_schema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'open_url',
    title: 'OpenURLTool',
    description: 'Open a link or website in the default web browser. The URL leaves the app and opens externally — always confirm.',
    category: 'web',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to open (http(s) only)' },
      },
      required: ['url'],
      additionalProperties: false,
    },
    requiresApproval: true,
  },
  {
    id: 'get_system_info',
    title: 'GetSystemInfoTool',
    description: 'Exact system time, date, and day of week from the PC clock.',
    category: 'system',
    input_schema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'media_control',
    title: 'MediaControlTool',
    description: 'Control media playback (play/pause/stop/toggle/next/prev). play and pause check the OS media session when available and skip the key press if playback is already in the requested state; unknown playback state returns an error. toggle always flips.',
    category: 'os',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['play', 'pause', 'stop', 'toggle', 'next', 'prev'], description: 'Media key action (play/pause are state-aware, toggle flips)' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    requiresApproval: false,
  },
  {
    id: 'take_screenshot',
    title: 'TakeScreenshotTool [Vision]',
    description:
      'Capture one monitor so a vision model can look at it. The frame is attached to the next model call, ' +
      'which means the image leaves this machine and is sent to the configured provider. Approval follows the ' +
      'configured tool permission (ask by default; auto skips the prompt). The result reports the original resolution and a scale factor: coordinates you read off the ' +
      'image must be multiplied by that scale before being passed to GUIActionTool.',
    category: 'system',
    input_schema: {
      type: 'object',
      properties: {
        monitor: { type: 'number', description: 'Monitor index (0 = primary)' },
        max_edge: { type: 'number', description: 'Long-edge cap 256..1568 (default 1568 full detail; smaller = cheaper captures in chains)' },
      },
      additionalProperties: false,
    },
    requiresApproval: true,
  },
  {
    id: 'capture_screen_region',
    title: 'CaptureScreenRegionTool [Vision]',
    description:
      'Capture a desktop-space rectangle (x/y/w/h in absolute desktop pixels) so a vision model can inspect part of the screen. ' +
      'Prefer this over a full screenshot when you only need one window or control. The frame is attached to the next model call, ' +
      'which means the image leaves this machine and is sent to the configured provider. Approval follows the configured tool ' +
      'permission (ask by default; auto skips the prompt). The result reports a scale factor: coordinates you read off the image must be multiplied by that scale and offset by ' +
      'monitor_x/monitor_y before being passed to GUIActionTool (see mapScreenshotToScreen).',
    category: 'system',
    input_schema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Left edge in absolute desktop pixels' },
        y: { type: 'number', description: 'Top edge in absolute desktop pixels' },
        max_edge: {type:'integer', minimum:256, maximum:1568},
        w: { type: 'number', description: 'Region width, 1..=8192' },
        h: { type: 'number', description: 'Region height, 1..=8192' },
        monitor: { type: 'number', description: 'Monitor index (0 = primary)' },
      },
      required: ['x', 'y', 'w', 'h'],
      additionalProperties: false,
    },
    requiresApproval: true,
  },
];
export const TOOL_SPEC_BY_ID: Record<string, ToolSpec> = Object.fromEntries(
  TOOL_SPECS.map((s) => [s.id, s]),
);
function ownSpec(id: string): ToolSpec | undefined {
  if (!id || !Object.prototype.hasOwnProperty.call(TOOL_SPEC_BY_ID, id)) return undefined;
  return TOOL_SPEC_BY_ID[id];
}
export function requiresApprovalFor(id: string): boolean {
  return ownSpec(id)?.requiresApproval === true;
}
export function toolPermissionLevel(id: string): ToolPermissionLevel {
  let stored: unknown;
  try {
    stored = settingsStore.tools.toolPermissions?.[id];
  } catch {
    stored = undefined;
  }
  if (stored === 'auto' || stored === 'ask' || stored === 'deny') return stored;
  const spec = ownSpec(id);
  if (!spec) return 'auto';
  return spec.requiresApproval ? 'ask' : 'auto';
}
export function isToolDenied(id: string): boolean {
  return toolPermissionLevel(id) === 'deny';
}
function actionNeedsApproval(key: string): boolean {
  try {
    const v = settingsStore.tools.actionPermissions?.[key];
    if (typeof v === 'boolean') return v;
  } catch {}
  return true;
}
export function isToolAdvertised(name: string, enabledIds: string[]): boolean {
  if (!name) return false;
  return enabledIds.includes(name) && (!!ownSpec(name) || (externalToolsEnabled() && isExternalTool(name)));
}
const APP_CONTROL_ACTIONS = ['launch', 'open', 'focus', 'terminate', 'list_apps', 'list_windows'] as const;
export function appControlAction(args?: Record<string, unknown>): string {
  const raw = String(args?.action ?? '').trim().toLowerCase();
  return (APP_CONTROL_ACTIONS as readonly string[]).includes(raw) ? raw : 'launch';
}
export function isExternalTool(id: string): boolean {
  return externalTools.some((t) => t.name === id);
}

function externalToolsEnabled(): boolean {
  try {
    return !!settingsStore.tools.enableToolCalling && !!settingsStore.tools.enableMcp;
  } catch {
    return false;
  }
}

export function hasEnabledExternalTools(): boolean {
  return externalToolsEnabled() && externalTools.length > 0;
}

export function callNeedsApproval(id: string, args?: Record<string, unknown>): boolean {
  if (id==='browse_web'&&(String(args?.action).toLowerCase().trim()==='submit'||args?.form_index!==undefined||String(args?.method).toUpperCase()==='POST'))return true;
  if (id === 'document_reader' || (id==='file_organizer' && String(args?.action).trim().toLowerCase()==='undo')) return true;
  if (isExternalTool(id)) return true;
  const level = toolPermissionLevel(id);
  if (level === 'ask' || level === 'deny') return true;
  if (id === 'file_organizer' && args && isTruthyFlag(args.apply)) {
    return actionNeedsApproval('file_organizer.apply');
  }
  if (id === 'app_control') {
    const act = appControlAction(args);
    if (act === 'list_apps' || act === 'list_windows') return false;
    if (act === 'terminate') return actionNeedsApproval('app_control.terminate');
    if (act === 'launch') return actionNeedsApproval('app_control.launch');
  }
  return false;
}
export function isTruthyFlag(v: unknown): boolean {
  if (v === undefined || v === null || v === false) return false;
  if (v === true) return true;
  const s = String(v).trim().toLowerCase();
  return s !== '' && s !== 'false' && s !== '0' && s !== 'no' && s !== 'off';
}
function coerceBoolFlag(v: unknown): boolean | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  return isTruthyFlag(v);
}
const browsePages=new Map<string,{url:string;forms:Record<number,string>}>();
export function describeToolCall(id: string, args?: Record<string, unknown>): string {
  const spec = ownSpec(id);
  const name = spec?.title || externalTools.find(t=>t.name===id)?.displayName || id;
  if (!args || typeof args !== 'object') return name;
  if(id==='document_reader')return name+' · '+String(args.path??'');
  if(id==='browse_web' && args.action==='submit'){
    let origin=String(args.session_id??'');
    const page=browsePages.get(origin);
    try{origin=new URL(String(page?.forms[Number(args.form_index)]??args.url??page?.url),page?.url).origin}catch{}
    return name+' · '+origin+' · '+Object.keys(args.fields??{}).join(', ');
  }
  const parts: string[] = [];
  if(id==='file_organizer'&&args.action==='undo')return name+' · undo';
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null || v === '') continue;
    const text = /authorization|token|password|secret|cookie|credential/i.test(k)?'•••':typeof v === 'string' ? v : JSON.stringify(v);
    parts.push(`${k}=${text.length > 80 ? `${text.slice(0, 77)}…` : text}`);
  }
  return parts.length ? `${name}: ${parts.join(', ')}` : name;
}


export function isSafeTool(id: string): boolean {
  const spec = ownSpec(id);
  return !!spec && spec.requiresApproval !== true;
}


export function toOpenAIFunctions(enabledIds: string[]): OpenAIFunction[] {
  const out: OpenAIFunction[] = [];
  for (const id of enabledIds) {
    const spec = ownSpec(id);
    if (!spec) continue;
    out.push({ name: spec.id, description: spec.description, parameters: spec.input_schema });
  }
  return out;
}


export function toAnthropicTools(enabledIds: string[]): AnthropicTool[] {
  const out: AnthropicTool[] = [];
  for (const id of enabledIds) {
    const spec = ownSpec(id);
    if (!spec) continue;
    out.push({ name: spec.id, description: spec.description, input_schema: spec.input_schema });
  }
  return out;
}


export function toAnthropicToolsWithExternal(enabledIds: string[]): AnthropicTool[] {
  const out = toAnthropicTools(enabledIds);
  if (!externalToolsEnabled()) return out;
  const names = new Set(out.map((t) => t.name));
  for (const t of externalTools) {
    if (!enabledIds.includes(t.name)) continue;
    if (names.has(t.name) || ownSpec(t.name)) continue;
    names.add(t.name);
    out.push({
      name: t.name,
      description: t.description || `MCP tool ${t.name}`,
      input_schema: t.input_schema || t.inputSchema || { type: 'object', properties: {} },
    });
  }
  return out;
}

export interface EnabledToolsOverride {
  enabledTools?: Record<string, boolean>;

  master?: boolean;
}


export function resolveEnabledTools(overrides?: EnabledToolsOverride): string[] {
  const master = overrides?.master ?? settingsStore.tools.enableToolCalling;
  if (!master) return [];
  const flags = overrides?.enabledTools ?? settingsStore.tools.enabledTools;
  if (!flags) return [];
  return TOOL_SPECS.filter((s) => !!flags[s.id] && !isToolDenied(s.id)).map((s) => s.id);
}

export interface ExecuteToolOptions {

  manualWindowList?: boolean;
  approved?: boolean;
}


function showTool(id:string){
  if(id==='avatar_action'||id==='point_at_screen'||!settingsStore.tools.enabledTools.avatar_action||
    isToolDenied('avatar_action')||callNeedsApproval('avatar_action')||typeof BroadcastChannel==='undefined')return;
  try{
    const channel=new BroadcastChannel('sow-desktop-actions');
    const toolToken=crypto.randomUUID();
    channel.postMessage({toolToken,toolName:id});
    return (outcome:boolean)=>{
      try{channel.postMessage({toolToken,toolName:id,outcome})}catch{}finally{channel.close()}
    };
  }catch{return}
}

export async function executeTool(
  id: string,
  args: Record<string, unknown> = {},
  opts?: ExecuteToolOptions,
): Promise<Record<string, unknown>> {
  const spec = ownSpec(id);
  if (!spec) {
    const external = externalTools.find((t) => t.name === id);
    if (!external) return { error: `UNKNOWN_TOOL: ${id}` };
    if (!externalToolsEnabled()) {
      return { error: `PERMISSION_DENIED: tool calling is disabled in Settings`, tool: id };
    }
    if (!externalExecutor) return { error: 'MCP_UNREACHABLE: MCP client is not connected', tool: id };
    if (!opts?.approved) return { error: 'APPROVAL_REQUIRED', tool: id };
    const finish=showTool(id);
    let ok=false;
    try {
      const result = await externalExecutor(id, args);
      if(!externalToolsEnabled()||!isExternalTool(id))return {error:'MCP_DISABLED',tool:id};
      const response=result as any;
      ok=!response?.error&&!response?.isError&&response?.ok!==false;
      return { ok: true, tool: id, result };
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err);
      return { error: 'MCP_TOOL_ERROR', tool: id, detail: detail.slice(0, 300) };
    }finally{finish?.(ok)}
  }
  const manual=opts?.manualWindowList && id==='app_control' && args.action==='list_windows';
  if ((!manual && (!settingsStore.tools.enableToolCalling || !settingsStore.tools.enabledTools?.[id])) || isToolDenied(id)) {
    return { error: `PERMISSION_DENIED: ${id} is turned off in Settings › Tools`, tool: id };
  }



  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args || {})) {
    if (k.startsWith('_')) continue;
    sanitized[k] = v;
  }
  const invalid = validateToolArgs(id, sanitized);
  if (invalid) return { error: 'INVALID_ARGS', tool: id, detail: invalid.slice(0, 300) };
  if (callNeedsApproval(id, sanitized) && !opts?.approved) return { error: 'APPROVAL_REQUIRED', tool: id };
  const command = BACKEND_COMMAND_ALIASES[id] ?? id;
  const invokeArgs = normalizeInvokeArgs(id, sanitized);
  const finish=manual?undefined:showTool(id);
  let ok=false;
  try {
    const data = ['avatar_action','point_at_screen','notes_manager','document_reader'].includes(id)
      ? await (await import('./companion-actions')).perform(id,sanitized)
      : await invoke<any>(command, invokeArgs);
    if(id==='browse_web'&&data?.final_url){
      const session=String(invokeArgs.sessionId??'default');
      data.session_id=session;
      if(browsePages.size>=8)browsePages.delete(browsePages.keys().next().value!);
      browsePages.set(session,{url:data.final_url,forms:Object.fromEntries((data.forms??[]).map((f:any)=>[f.index,f.action]))});
    }
    if (opts?.approved && ['read_clipboard','take_screenshot','capture_screen_region'].includes(id) && typeof window!=='undefined' && '__TAURI_INTERNALS__' in window) {
      const {labels}=await import('../i18n/companion-tools');
      const detail=id==='read_clipboard'?String(data).slice(0,320)+(String(data).length>320?'…':''):String(data.width)+' × '+data.height+' px';
      const summary=labels[i18n.localeCode].send+'\n'+detail;
      const approved=location.hash==='#companion'
        ? await (await import('../stores/companion.svelte')).companionStore.requestToolApproval(id,{},summary)
        : await (await import('../stores/dialog.svelte')).dialogStore.confirm(summary,i18n.t.chat.toolApprovalTitle);
      if(!approved||!isCompanionToolAllowed(id))return {error:'USER_DENIED',tool:id};
    }
    if (id==='file_organizer' && Array.isArray(data?.moves)) {
      const failed=data.moves.filter((m:any)=>m.error).length;
      if(failed)return {error:'FILE_PARTIAL_FAILURE',tool:id,failed,moved:data.moves.filter((m:any)=>m.moved).length,result:data};
    }
    ok=!data?.error&&data?.ok!==false&&data?.success!==false;
    return { ok: true, tool: id, result: data };
  } catch (err: unknown) {
    const detail = (err instanceof Error ? err.message : String(err)) || '';
    if (isPlatformUnsupported(detail)) {
      const msg = platformUnsupportedMessage(detail);
      if (msg) appLogger.warn('platform', msg);
    }




    const code = detail.match(/^\s*([A-Z][A-Z0-9_]{2,})/)?.[1];
    return { error: code ?? `TOOL_FAILED: ${id}`, tool: id, detail: detail.slice(0, 300) };
  }finally{finish?.(ok)}
}


export const BACKEND_COMMAND_ALIASES: Record<string, string> = {
  read_clipboard: 'sys_clipboard_read',
  take_screenshot: 'sys_screenshot',
  capture_screen_region: 'sys_screenshot_region',
  media_control: 'sys_media_control',
  get_system_info: 'sys_time',
  get_hardware_specs: 'sys_hardware',
  get_environment_snapshot: 'sys_vitals',
  open_url: 'sys_open_url',
};


export function normalizeInvokeArgs(id: string, args: Record<string, unknown>): Record<string, unknown> {
  const a = { ...(args || {}) };
  if (id === 'web_search') {

    for(const k of ['searxngUrl','searxngPublic','searxng_url','searxng_public'])delete a[k];
    const rawQ = a.query ?? (a as any).q ?? (a as any).text;
    if (rawQ !== undefined && rawQ !== null) {
      const s = String(rawQ).trim();
      if (s) a.query = s;
      else delete (a as any).query;
    }
    if (typeof a.query === 'string') a.query = (a.query as string).trim();
    if ((a as any).q !== undefined) delete (a as any).q;
    if ((a as any).text !== undefined && id === 'web_search') {

      delete (a as any).text;
    }
  }
  if (id === 'web_search') {
    try {
      const tools = (settingsStore as any)?.tools;
      if (tools && a.searxngUrl === undefined) {
        const url = typeof tools.searxng_url === 'string' ? tools.searxng_url.trim() : '';
        if (url) a.searxngUrl = url;
      }
      if (tools && a.searxngPublic === undefined) {
        a.searxngPublic = tools.searxng_public !== false;
      }
    } catch {}
  }
  if (id === 'take_screenshot') {
    if (typeof a.monitor === 'string') {
      const s = (a.monitor as string).trim();
      const n = s === '' ? NaN : Number(s);
      if (Number.isFinite(n)) a.monitor = Math.trunc(n);
      else delete a.monitor;
    } else if (typeof a.monitor === 'number') {
      a.monitor = Math.trunc(a.monitor);
    }
    if (a.monitor === null || (a as any).monitor === '' || (typeof a.monitor === 'number' && ((a.monitor as number) < 0 || !Number.isInteger(a.monitor as number)))) delete a.monitor;
    if (typeof a.max_edge === 'string') {
      const n = Number((a.max_edge as string).trim());
      if (Number.isFinite(n)) a.max_edge = Math.trunc(n);
      else delete a.max_edge;
    } else if (typeof a.max_edge === 'number' && Number.isFinite(a.max_edge as number)) {
      a.max_edge = Math.trunc(a.max_edge as number);
    }
    if (a.max_edge === null || (a as any).max_edge === '' || (typeof a.max_edge === 'number' && (!Number.isInteger(a.max_edge as number) || (a.max_edge as number) < 256 || (a.max_edge as number) > 1568))) delete a.max_edge;
  }
  if (id === 'capture_screen_region') {
    for (const k of ['x', 'y', 'w', 'h', 'monitor', 'max_edge']) {
      if (typeof a[k] === 'string') {
        const s = (a[k] as string).trim();
        const n = s === '' ? NaN : Number(s);
        if (Number.isFinite(n)) a[k] = Math.trunc(n);
        else delete a[k];
      } else if (typeof a[k] === 'number' && Number.isFinite(a[k] as number)) {
        a[k] = Math.trunc(a[k] as number);
      }
      if (a[k] === null || a[k] === '') delete a[k];
    }
    if (typeof a.monitor === 'number' && ((a.monitor as number) < 0 || !Number.isInteger(a.monitor as number))) delete a.monitor;
  }
  if (id === 'gui_action') {
    for (const k of ['x', 'y']) {
      if (typeof a[k] === 'string') {
        const s = (a[k] as string).trim();
        const n = s === '' ? NaN : Number(s);
        if (Number.isFinite(n)) a[k] = n;
        else delete a[k];
      }
      if (a[k] === null || a[k] === '') delete a[k];
    }
    for (const k of ['text', 'key']) {
      if (a[k] === null || a[k] === '') delete a[k];
    }
    if (typeof a.action === 'string') a.action = (a.action as string).trim().toLowerCase();
    if (typeof a.text === 'string' && (a.action === 'type' || !a.action)) {}
  }
  if (id === 'file_organizer') {
    for (const k of ['path', 'query']) {
      if (typeof a[k] === 'string') a[k] = (a[k] as string).trim();
      if (a[k] === null || a[k] === '') delete a[k];
    }
    if (typeof a.action === 'string') a.action = (a.action as string).trim().toLowerCase();
    if (a.apply !== undefined) {
      const b = coerceBoolFlag(a.apply);
      if (b === undefined) delete a.apply;
      else a.apply = b;
    }
  }
  if (id === 'media_control') {
    if (typeof a.action === 'string') {
      let act = (a.action as string).trim().toLowerCase();
      if (act === 'previous') act = 'prev';
      if (act === 'play_pause') act = 'toggle';
      a.action = act;
    }
  }
  if (id === 'open_url') {
    if (typeof a.url === 'string') {
      let u = (a.url as string).trim();

      if (u.startsWith('<') && u.endsWith('>')) u = u.slice(1, -1).trim();

      a.url = u;
      if (!u) delete a.url;
    }
  }
  if (id === 'browse_web') {
    for (const k of ['task', 'action', 'method', 'fields', 'session_id']) {
      if (a[k] === null || a[k] === undefined || a[k] === '' || a[k] === false) delete a[k];
    }

    for (const k of ['link_index', 'form_index']) {
      if (a[k] === undefined || a[k] === null || a[k] === '' || a[k] === false) {
        delete a[k];
      }
    }
    if (typeof a.url === 'string') a.url = (a.url as string).trim();
    if (a.url === null || a.url === '') delete a.url;
    if (typeof a.action === 'string') a.action = (a.action as string).trim().toLowerCase();
    if (typeof a.method === 'string') {
      const m = (a.method as string).trim().toUpperCase();
      if (m === 'GET' || m === 'POST') a.method = m;

      else a.method = (a.method as string).trim();
    }
    if (a.session_id !== undefined) {
      if (typeof a.session_id === 'number' && Number.isFinite(a.session_id)) {
        a.session_id = String(Math.trunc(a.session_id));
      }
      if (typeof a.session_id === 'string') {

        const s = (a.session_id as string).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
        if (s) a.session_id = s;
        else delete a.session_id;
      } else if (typeof a.session_id !== 'string') {
        delete a.session_id;
      }
    }
    for (const k of ['link_index', 'form_index']) {
      if (a[k] === undefined) continue;
      const n = Number(a[k]);
      if (Number.isFinite(n) && Number.isInteger(n) && n >= 0) a[k] = n;
      else if (Number.isFinite(n) && n >= 0) a[k] = Math.trunc(n);
      else delete a[k];
    }
    if (a.fields !== undefined) {
      if (typeof a.fields === 'string') {
        try {
          a.fields = JSON.parse(a.fields);
        } catch {
          delete a.fields;
        }
      }
      if (a.fields !== undefined && (typeof a.fields !== 'object' || Array.isArray(a.fields) || a.fields === null)) {
        delete a.fields;
      }
      if (a.fields !== undefined) {
        const cleaned: Record<string, string> = {};
        for (const [k, v] of Object.entries(a.fields as Record<string, unknown>)) {
          if (typeof v === 'string') cleaned[k] = v;
          else if (typeof v === 'number' || typeof v === 'boolean') cleaned[k] = String(v);
        }
        a.fields = cleaned;
      }
    }
  }
  if (id === 'app_control') {
    const rawAction = String((a as any)?.action ?? '').trim().toLowerCase();
    const known = (APP_CONTROL_ACTIONS as readonly string[]).includes(rawAction as any);


    const action = known ? rawAction : rawAction;
    let target = String(a.target || '').trim();
    if (!target && typeof a.program === 'string') target = a.program.trim();
    if (!target && typeof a.name === 'string') target = a.name.trim();
    if (!target && typeof a.app === 'string') target = a.app.trim();
    a.action = action || 'launch';

    a.target = action === 'launch' ? resolveUserAppAlias(target) : target;
    if ((a as any).program !== undefined) delete (a as any).program;
    if ((a as any).name !== undefined && typeof a.target === 'string') delete (a as any).name;
    if ((a as any).app !== undefined) delete (a as any).app;
  }
  if(id==='browse_web'&&!a.session_id&&a.url)a.session_id=crypto.randomUUID();
  for(const [key,dest] of Object.entries({link_index:'linkIndex',form_index:'formIndex',session_id:'sessionId',max_edge:'maxEdge'})){
    delete a[dest];
    if(a[key]!==undefined){a[dest]=a[key];delete a[key]}
  }
  return a;
}










export function validateToolArgs(id: string, rawArgs?: Record<string, unknown>): string | null {
  const a = (rawArgs ?? {}) as Record<string, unknown>;
  const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  const num = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  switch (id) {
    case 'point_at_screen': return Number.isInteger(a.x)&&Number.isInteger(a.y)?null:'Expected x,y in desktop pixels';
    case 'avatar_action': return activities.includes(String(a.action)) && (a.seconds===undefined || Number.isInteger(a.seconds)&&Number(a.seconds)>=2&&Number(a.seconds)<=60)?null:'Invalid avatar action or duration';
    case 'document_reader': return text(a.path)&&(a.offset===undefined||Number.isSafeInteger(a.offset)&&Number(a.offset)>=0)?null:'Invalid path or offset';
    case 'notes_manager': return ['list','read','create','update'].includes(text(a.action))?null:'Invalid notes action';
    case 'web_search':
      if (!text(a.query ?? a.q ?? (a as any).text)) return 'needs "query" — what to search for';
      return null;
    case 'browse_web': {
      const action = text(a.action).toLowerCase();
      const hasUrl = !!text(a.url);
      const hasSession = !!text(a.session_id);
      const hasLink = a.link_index !== undefined && a.link_index !== null && String(a.link_index).trim() !== '';
      const hasForm = a.form_index !== undefined && a.form_index !== null && String(a.form_index).trim() !== '';
      const method = text(a.method);
      if (method && method.toUpperCase() !== 'GET' && method.toUpperCase() !== 'POST') {
        return 'browse_web "method" must be GET or POST';
      }
      if (action && !['open', 'follow', 'submit', 'download'].includes(action)) {
        return 'browse_web: unknown action (expected open|follow|submit|download)';
      }
      if ((hasLink && hasForm) || (action==='submit'&&hasLink) || (action==='follow'&&hasForm) || (hasUrl&&(hasLink||hasForm))) return 'Invalid link/form index for action';
      if((hasLink||hasForm) && (action==='open'||action==='download'))return 'Unexpected index';
      if (hasUrl) return null;

      if ((action === 'follow' || action === 'submit' || action === '' || !action)) {
        if (hasSession && (hasLink || hasForm)) {
          const li = hasLink ? num(a.link_index) : null;
          const fi = hasForm ? num(a.form_index) : null;
          if (hasLink && (li === null || !Number.isInteger(li) || (li as number) < 0)) return 'browse_web "link_index" must be an integer >= 0 from the previous step of this session';
          if (hasForm && (fi === null || !Number.isInteger(fi) || (fi as number) < 0)) return 'browse_web "form_index" must be an integer >= 0 from the previous step of this session';
          return null;
        }
        if (hasSession && !hasLink && !hasForm) {
          return 'browse_web continuation needs "link_index" or "form_index" from the previous step of this session';
        }
      }
      return 'needs "url" to open a page (or "session_id" plus link/form index to continue browsing)';
    }
    case 'gui_action': {
      const action = text(a.action).toLowerCase();
      const known = ['click', 'right_click', 'double_click', 'move', 'scroll', 'type', 'press'];
      if (!action) return 'needs "action" (move|click|right_click|double_click|type|press|scroll|…)';
      if (!known.includes(action)) return `gui_action: unknown action "${action}" (expected ${known.join('|')})`;
      if (['click', 'right_click', 'double_click', 'move'].includes(action)) {
        if (num(a.x) === null || num(a.y) === null) {
          return `gui_action "${action}" needs absolute screen pixels "x" and "y"`;
        }
      }
      if (action === 'scroll') {

        const xn = num(a.x);
        const yn = num(a.y);
        if (xn === null && yn === null) return 'gui_action "scroll" needs "y" (notches, negative=down) or "x" for horizontal scroll';
      }
      if (action === 'type' && !text(a.text)) return 'gui_action "type" needs "text" to type';
      if (action === 'press' && !text(a.key)) return 'gui_action "press" needs "key" (e.g. Enter, Ctrl+S)';
      if (action === 'press' && text(a.key).length > 60) return 'gui_action "press" key is too long (max 60 chars)';
      return null;
    }
    case 'app_control': {
      const rawAction = text(a.action).toLowerCase();
      const validActions = ['list_apps', 'list_windows', 'launch', 'focus', 'terminate', 'open'];
      if (!rawAction) return 'needs "action" (list_apps|list_windows|launch|focus|terminate|open)';
      if (!validActions.includes(rawAction)) return `app_control: unknown action "${rawAction}" (expected ${validActions.join('|')})`;
      if (rawAction === 'list_apps' || rawAction === 'list_windows') return null;
      const target = text(a.target ?? a.program ?? a.name ?? a.app);
      if (!target) return 'needs "target" — app, game, folder or shortcut name';
      return null;
    }
    case 'file_organizer': {
      const action = text(a.action).toLowerCase();
      if(action==='undo')return null;
      const valid = ['list', 'search', 'organize'];
      if (!action) return 'needs "action" (list|search|organize)';
      if (!valid.includes(action)) return `file_organizer: unknown action "${action}" (expected list|search|organize)`;
      if (action === 'search') {
        if (!text(a.path) || !text(a.query)) return 'file_organizer "search" needs "path" and "query" — folder to search in and what to search for';
        return null;
      }
      if (!text(a.path)) {
        return `file_organizer "${action}" needs "path" — which folder to work in`;
      }
      return null;
    }
    case 'capture_screen_region': {
      if(a.max_edge!==undefined && (!Number.isInteger(num(a.max_edge))||Number(a.max_edge)<256||Number(a.max_edge)>1568))return 'Invalid max_edge';
      const x = num(a.x);
      const y = num(a.y);
      const w = num(a.w);
      const h = num(a.h);
      const m = a.monitor === undefined ? null : num(a.monitor);
      if (x === null || y === null || w === null || h === null || !Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) {
        return 'needs "x", "y", "w", "h" in absolute desktop pixels (integers, w/h 1..8192)';
      }
      if (w > 8192 || h > 8192) return 'region "w"/"h" must be <= 8192';
      if (!Number.isInteger(x) || !Number.isInteger(y)) return '"x"/"y" must be integers (absolute desktop pixels, may be negative on multi-monitor)';
      if (a.monitor !== undefined && (m === null || !Number.isInteger(m) || (m as number) < 0)) return '"monitor" must be an integer >= 0';
      return null;
    }
    case 'take_screenshot': {
      if (a.monitor !== undefined) {
        const m = num(a.monitor);
        if (m === null || !Number.isInteger(m) || (m as number) < 0) return '"monitor" must be an integer >= 0';
      }
      if (a.max_edge !== undefined) {
        const e = num(a.max_edge);
        if (e === null || !Number.isInteger(e) || (e as number) < 256 || (e as number) > 1568) return '"max_edge" must be an integer 256..1568';
      }
      return null;
    }
    case 'media_control': {
      const act = text(a.action).toLowerCase();
      const valid = ['play', 'pause', 'stop', 'toggle', 'next', 'prev'];
      if (!act) return 'media_control needs "action" (play|pause|stop|toggle|next|prev)';
      const norm = act === 'previous' ? 'prev' : act === 'play_pause' ? 'toggle' : act;
      if (!valid.includes(norm)) return `media_control: unknown action "${act}" (expected ${valid.join('|')})`;
      return null;
    }
    case 'open_url': {
      const u = text(a.url);
      if (!u) return 'needs "url" to open';
      if (u.length > 2048) return '"url" is too long (max 2048 chars)';
      if (/\s/.test(u)) return '"url" must not contain spaces';

      const lower = u.toLowerCase();
      if (!(lower.startsWith('http://') || lower.startsWith('https://'))) {
        return '"url" must start with http:// or https://';
      }
      try {

        const parsed = new URL(u);
        if (!parsed.host) return '"url" needs a host (e.g. https://example.com)';
      } catch {
        return '"url" is not a valid URL';
      }
      return null;
    }
    default:
      return null;
  }
}


export interface ToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ExternalTool {
  displayName?:string;
  name: string;
  description?: string;
  input_schema?: Record<string, unknown>;
  inputSchema?: Record<string, unknown>;
}

let externalTools: ExternalTool[] = [];
let externalExecutor: ((name: string, args: Record<string, unknown>) => Promise<unknown>) | null = null;


export function registerExternalTools(tools: ExternalTool[]): void {
  externalTools = (tools || []).filter((t) => {
    if (!t || typeof t.name !== 'string' || t.name.length === 0) return false;
    return !ownSpec(t.name);
  });
}


export function registerExternalExecutor(
  fn: ((name: string, args: Record<string, unknown>) => Promise<unknown>) | null,
): void {
  externalExecutor = fn;
}

export function getExternalTools(): ExternalTool[] {
  return [...externalTools];
}

function externalToOpenAI(t: ExternalTool): OpenAIFunction {
  return {
    name: t.name,
    description: t.description || `MCP tool ${t.name}`,
    parameters: t.input_schema || t.inputSchema || { type: 'object', properties: {} },
  };
}


export function toOpenAIFunctionsWithExternal(enabledIds: string[]): OpenAIFunction[] {
  const native = toOpenAIFunctions(enabledIds);
  if (!externalToolsEnabled()) return native;
  for (const t of externalTools) {
    if (!enabledIds.includes(t.name)) continue;
    if (ownSpec(t.name)) continue;
    if (!native.some((f) => f.name === t.name)) native.push(externalToOpenAI(t));
  }
  return native;
}


export function isOsCategoryTool(id: string): boolean {
  return ownSpec(id)?.category === 'os';
}

function extractBalancedObject(text: string, openIndex: number): { raw: string; end: number } | null {
  if (text[openIndex] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return { raw: text.slice(openIndex, i + 1), end: i };
      }
    }
  }
  return null;
}

const TOOL_TAG_HEAD_RE = /\[TOOL:\s*([A-Za-z0-9_.-]+)\s*/g;

export interface ParsedToolCall extends ToolCall {

  parseError?: string;

  hasArgs?: boolean;
}


export function parseToolCalls(text: string): ParsedToolCall[] {
  const out: ParsedToolCall[] = [];
  if (!text) return out;


  const xmlRe = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
  let xmlMatch: RegExpExecArray | null;
  while ((xmlMatch = xmlRe.exec(text)) !== null) {
    const raw = xmlMatch[1].trim();
    try {
      const obj = JSON.parse(raw);
      const name = obj.name || obj.tool || obj.tool_name || obj.function?.name;
      const args = obj.arguments || obj.args || obj.parameters || obj.function?.arguments || {};
      const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args;
      if (typeof name === 'string' && name) {
        out.push({
          name,
          args: parsedArgs && typeof parsedArgs === 'object' && !Array.isArray(parsedArgs) ? parsedArgs : {},
          hasArgs: true,
        });
      }
    } catch (err: any) {
      out.push({ name: 'unknown', args: {}, parseError: `XML_BAD_JSON: ${err?.message || err}`, hasArgs: true });
    }
  }


  const codeBlockRe = /```(?:tool_call|json)?\s*([\s\S]*?)\s*```/gi;
  let cbMatch: RegExpExecArray | null;
  while ((cbMatch = codeBlockRe.exec(text)) !== null) {
    const raw = cbMatch[1].trim();
    if (!raw.startsWith('{') || !raw.endsWith('}')) continue;
    try {
      const obj = JSON.parse(raw);
      const name = obj.name || obj.tool || obj.tool_name || obj.function?.name;
      if (typeof name === 'string' && (ownSpec(name) || externalTools.some((t) => t.name === name))) {
        const args = obj.arguments || obj.args || obj.parameters || obj.function?.arguments || {};
        const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args;
        out.push({
          name,
          args: parsedArgs && typeof parsedArgs === 'object' && !Array.isArray(parsedArgs) ? parsedArgs : {},
          hasArgs: true,
        });
      }
    } catch {}
  }


  TOOL_TAG_HEAD_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOOL_TAG_HEAD_RE.exec(text)) !== null) {
    const name = m[1];
    const afterName = m.index + m[0].length;
    let i = afterName;
    while (i < text.length && /\s/.test(text[i])) i += 1;

    if (text[i] === '{') {
      const balanced = extractBalancedObject(text, i);
      if (!balanced) {
        out.push({ name, args: {}, parseError: 'UNTERMINATED_ARGS', hasArgs: true });
        if (out.length >= 8) break;
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(balanced.raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          out.push({ name, args: {}, parseError: 'ARGS_NOT_AN_OBJECT', hasArgs: true });
        } else {
          out.push({ name, args: parsed as Record<string, unknown>, hasArgs: true });
        }
      } catch (err) {
        out.push({
          name,
          args: {},
          parseError: `ARGS_BAD_JSON: ${String((err as Error)?.message || err).slice(0, 120)}`,
          hasArgs: true,
        });
      }
      let j = balanced.end + 1;
      while (j < text.length && /\s/.test(text[j])) j += 1;
      if (text[j] === ']') j += 1;
      TOOL_TAG_HEAD_RE.lastIndex = j;
    } else if (text[i] === ']') {
      out.push({ name, args: {}, hasArgs: false });
      TOOL_TAG_HEAD_RE.lastIndex = i + 1;
    } else {
      out.push({ name, args: {}, parseError: 'MALFORMED_TAG', hasArgs: false });
      TOOL_TAG_HEAD_RE.lastIndex = i;
    }
    if (out.length >= 8) break;
  }
  return out;
}


export function stripToolCalls(text: string): string {
  if (!text) return text;
  let clean = text
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, '')
    .replace(/```(?:tool_call)\s*[\s\S]*?```/gi, '');

  let out = '';
  let i = 0;
  while (i < clean.length) {
    const head = clean.indexOf('[TOOL:', i);
    if (head < 0) {
      out += clean.slice(i);
      break;
    }
    out += clean.slice(i, head);
    const headMatch = /^\[TOOL:\s*([A-Za-z0-9_.-]+)\s*/.exec(clean.slice(head));
    if (!headMatch) {
      out += '[TOOL:';
      i = head + 6;
      continue;
    }
    let j = head + headMatch[0].length;
    while (j < clean.length && /\s/.test(clean[j])) j += 1;
    if (clean[j] === '{') {
      const balanced = extractBalancedObject(clean, j);
      if (balanced) {
        j = balanced.end + 1;
        while (j < clean.length && /\s/.test(clean[j])) j += 1;
        if (clean[j] === ']') j += 1;
        out += ' ';
        i = j;
        continue;
      }
      out += ' ';
      i = head + headMatch[0].length;
      continue;
    }
    if (clean[j] === ']') {
      out += ' ';
      i = j + 1;
      continue;
    }
    out += ' ';
    i = head + headMatch[0].length;
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}


export function voiceCallableTools(enabledMap: Record<string, boolean>): string[] {
  return TOOL_SPECS.filter(
    (s) =>
      !isOsCategoryTool(s.id) &&
      enabledMap[s.id] !== false &&
      !isToolDenied(s.id) &&
      !callNeedsApproval(s.id, {}),
  ).map((s) => s.id);
}


export function isVoiceCallable(name: string, args: Record<string, unknown>, enabledMap: Record<string, boolean>): boolean {
  if (externalTools.some((t) => t.name === name)) return false;
  const spec = ownSpec(name);
  if (!spec) return false;
  if (isToolDenied(name)) return false;
  if (isOsCategoryTool(name)) return false;
  if (enabledMap[name] === false) return false;
  if (callNeedsApproval(name, args)) return false;
  return true;
}


export function isCompanionToolAllowed(name: string): boolean {
  if (!name) return false;
  if (isToolDenied(name)) return false;
  try {
    if (settingsStore.tools.enableToolCalling === false) return false;
  } catch {
    return false;
  }


  if (isExternalTool(name)) return externalToolsEnabled();
  const spec = ownSpec(name);
  if (!spec) return false;
  try {
    if (settingsStore.tools.enabledTools && settingsStore.tools.enabledTools[name] === false) {
      return false;
    }
  } catch {
    return false;
  }
  return true;
}


export function formatSafeToolsLine(enabledMap: Record<string, boolean>): string {
  const names = voiceCallableTools(enabledMap);
  if (names.length === 0) return '';
  return i18n.currentLanguage === 'ru'
    ? `Можешь вызывать инструменты тегом [TOOL: имя {"аргументы"}]. Доступны: ${names.join(', ')}. Отвечай вслух без тегов после получения результата.`
    : `You may invoke tools using the tag [TOOL: name {"args"}]. Available: ${names.join(', ')}. Reply verbally without tags after receiving results.`;
}









export function resolveUserAppAlias(target: string): string {
  const phrase = target.trim().toLowerCase();
  if (!phrase) return target;
  const aliases = settingsStore.tools?.appAliases;
  if (!aliases || typeof aliases !== 'object') return target;
  const id = (aliases as Record<string, string>)[phrase];
  return typeof id === 'string' && id ? id : target;
}










export function describeUserApps(): string {
  const pinnedIds = safeList(settingsStore.tools?.appPinned);
  const blockedIds = safeList(settingsStore.tools?.appBlocked);
  const aliases = settingsStore.tools?.appAliases ?? {};


  const names: Record<string, string> = (() => {
    try {
      const m = (settingsStore.tools as any)?.appPinnedNames;
      return m && typeof m === 'object' ? (m as Record<string, string>) : {};
    } catch {
      return {};
    }
  })();
  const pinned = pinnedIds.map((id) => names[id] || id);
  const blocked = blockedIds.map((id) => names[id] || id);
  if (pinnedIds.length === 0 && blockedIds.length === 0 && Object.keys(aliases).length === 0) {
    return '';
  }
  const parts: string[] = [];
  if (pinned.length > 0) {
    parts.push(
      `  These are installed on the user's PC and you may start them by name with app_control launch (no path needed): ${pinned.join(', ')}.`
    );
  }
  const phrases = Object.keys(aliases);
  if (phrases.length > 0) {
    parts.push(
      `  Custom names the user gave you: ${phrases
        .map((p) => `"${p}"`)
        .join(', ')} — pass the phrase as the app_control target and it resolves to the right app.`
    );
  }
  if (blocked.length > 0) {
    parts.push(`  You must NEVER start these, whatever the user says: ${blocked.join(', ')}.`);
  }
  return ['- user apps:', ...parts].join('\n');
}

function safeList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : [];
}

export function buildToolCapabilitiesPrompt(enabledIds: string[]): string {
  if (settingsStore.tools?.enableToolCalling === false) return '';
  const tools = enabledIds.filter((id) => !isToolDenied(id));
  const ext = getExternalTools();
  if (tools.length === 0 && ext.length === 0) return '';

  const descriptions: string[] = [];

  if (tools.includes('get_system_info')) {
    descriptions.push(
      '- get_system_info: Exact current PC clock time, date, and day of week (weekday_en + weekday_ru; translate weekday to reply language). Speak time as HH:MM without seconds. Invoke IMMEDIATELY whenever user asks about time, date, day of week, or says "сколько времени", "который час", "какое число", "какой день недели", etc.'
    );
  }
  if (tools.includes('get_environment_snapshot')) {
    descriptions.push(
      '- get_environment_snapshot: Live PC system vitals (CPU load %, RAM used/total in BYTES, disk space usage % per volume, battery level or null when no battery, temperature sensors array may be empty). Units are BYTES — divide by 1073741824 for GB. battery null = desktop/no battery, never report 0%. Temperatures may be empty on Windows — say sensors unavailable, never invent. Invoke IMMEDIATELY whenever user asks about system load, performance, hardware stress, "какая нагрузка на процессор/память", "сколько памяти свободно", "как поживает система", etc.'
    );
  }
  if (tools.includes('get_hardware_specs')) {
    descriptions.push(
      '- get_hardware_specs: PC hardware specifications (CPU model, GPU model, total RAM, disks). Invoke IMMEDIATELY whenever user asks about PC specs, hardware, "какое у меня железо", "какая видеокарта/процессор", "характеристики ПК", etc.'
    );
  }
  if (tools.includes('app_control')) {
    descriptions.push(
      '- app_control: Start programs and GAMES on the user\'s PC, focus windows, close programs, open folders. ' +
      'Invoke IMMEDIATELY whenever the user asks to open/launch/close something, e.g. "запусти блокнот", "открой калькулятор", "включи стиму", "запусти киберпанк", "закрой блокнот".\n' +
      '  Args: action ("list_apps"|"launch"|"list_windows"|"focus"|"terminate"|"open"), target.\n' +
      '  IMPORTANT: you do NOT need a file path and you cannot invent one. If you are unsure whether something is installed, call list_apps first (optionally with target as a filter) to see what exists. Then launch by plain name, e.g. target="steam". Games work the same way: target="cyberpunk 2077".\n' +
      '  LAUNCH CONTRACT (never break it): 1) unknown name → list_apps with a filter first, never guess; ' +
      '2) NEVER say "открыла/запустила" until the launch tool result arrives with verified:true — report pending_confirmation ("подтверди в системном окне") and APP_AMBIGUOUS/APP_GAME_NOT_INSTALLED/APP_BLOCKED honestly; ' +
      '3) APP_AMBIGUOUS → ask the user which one; 4) nothing found → say so and offer "Указать путь" (manual program pick), never pretend; ' +
      '5) a forbidden app (user said never) → refuse.'
    );
  }



  const appLines = describeUserApps();
  if (appLines) descriptions.push(appLines);
  if (tools.includes('web_search')) {
    descriptions.push(
      '- web_search: Search the internet for up-to-date facts, news, weather, documentation, live web information. Invoke IMMEDIATELY whenever user asks to find/search something, asks about recent events, or asks questions needing live web information.'
    );
  }
  if (tools.includes('read_clipboard')) {
    descriptions.push(
      '- read_clipboard: Read the text currently stored in the user\'s clipboard. Invoke IMMEDIATELY whenever user asks to read or look at clipboard, "что в буфере", "посмотри буфер обмена", "что я скопировал", etc.'
    );
  }
  if (tools.includes('take_screenshot')) {
    descriptions.push(
      '- take_screenshot: Capture the user\'s screen so you can inspect what is open on their monitor. The result includes scale + monitor_x/monitor_y + original size: compute absolute pixels as x_abs = monitor_x + img_x * scale, y_abs = monitor_y + img_y * scale before calling gui_action. Coordinates may be negative on multi-monitor setups. Invoke IMMEDIATELY whenever user asks you to look at their screen or check what they are doing.'
    );
  }
  if (tools.includes('capture_screen_region')) {
    descriptions.push(
      '- capture_screen_region: Capture a desktop-space rectangle {x,y,w,h} (absolute desktop pixels, integers, w/h 1..8192, x/y may be negative on multi-monitor) when you only need part of the screen. Map image-space points back as x_abs = monitor_x + img_x * scale, y_abs = monitor_y + img_y * scale before calling gui_action. Prefer this over full screenshot for one window.'
    );
  }
  if (tools.includes('browse_web')) {
    descriptions.push(
      '- browse_web: Multi-step HTTP browsing (no JavaScript). One step per call: open by url, then follow links[].index or submit forms[].index with the SAME session_id to keep cookies. At most 8 sessions, 40 steps each, 15 min TTL. Indexes come only from the previous step of the same session. Args: action=open|follow|submit|download, url, link_index/form_index, fields, method GET|POST, session_id, task. Use open first, never guess indexes.'
    );
  }
  if (tools.includes('gui_action')) {
    descriptions.push(
      '- gui_action: Direct OS control (click/right_click/double_click/move/scroll/type/press). Coordinates are VIRTUAL DESKTOP pixels (may be negative); always compute x_abs = monitor_x + img_x * scale from the last screenshot/region before clicking. scroll: y=-3 down / +3 up, x for horizontal. Requires fresh screenshot before click/move.'
    );
  }
  if (tools.includes('open_url')) {
    descriptions.push(
      '- open_url: Open a URL in the user\'s default web browser. Invoke IMMEDIATELY whenever user asks to open a website or link (e.g. "открой сайт..."). Args: url.'
    );
  }
  if (tools.includes('media_control')) {
    descriptions.push(
      '- media_control: Control media playback on the PC (play, pause, toggle, next, prev). Invoke IMMEDIATELY whenever user asks to pause/play/skip music or media.'
    );
  }
  if (tools.includes('file_organizer')) {
    descriptions.push(
      '- file_organizer: Inspect folder contents, search files, or organize files. Invoke when user asks to check files in a directory.'
    );
  }
  for (const t of ext) {
    descriptions.push(`- ${t.name}: ${t.description || 'External MCP tool'}`);
  }

  return [
    '[AUTONOMOUS TOOL CAPABILITIES & REAL-TIME SYSTEM ACCESS]',
    'You are living directly on the user\'s desktop/PC and have REAL autonomous access to system tools.',
    'CRITICAL EXECUTION RULES:',
    '1. ZERO ROLEPLAYING FOR ACTIONS: NEVER simulate, hallucinate, or pretend to perform an action (NEVER write "*смотрит на часы*", "*запустила блокнот*", "*ищет в интернете*"). You MUST invoke the real tool call instead!',
    '2. NO WAITING FOR TOOL NAMES: The user will NOT say technical tool names. When the user asks in natural language (Russian or English), detect their intent and invoke the corresponding tool automatically.',
    '3. MULTI-STEP TOOL CHAINING: You are fully capable of executing multi-step tool chains. If fulfilling a request requires multiple steps (e.g. checking system info and then searching, or multiple queries), execute each tool step sequentially until you have all information needed to answer.',
    '4. FIRST-PERSON IN-CHARACTER RESPONSE: When presenting the tool results to the user, stay in character, speak naturally in first person as yourself, and deliver the answer in your own voice and emotion.',
    '5. OBLIGATION: when the user explicitly asks for something a listed tool can do, calling it is MANDATORY. Text without a call is a failure. If a tool is missing from this list, say exactly which setting disables it instead of "не вижу".',
    'CURRENTLY AVAILABLE TOOLS:',
    ...descriptions,
  ].join('\n');
}

export function isCreationModeEnabled(): boolean {
  try {
    return (settingsStore as any)?.tools?.enabledTools?.__creation_mode === true;
  } catch { return false; }
}

export interface CollectedToolCall {
  id: string;
  name: string;
  args_json: string;
  args: Record<string, unknown>;
}

export function createToolCallCollector() {
  const map = new Map<number, { id: string; name: string; args_json: string }>();

  return {
    feed(deltas: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>) {
      if (!Array.isArray(deltas)) return;
      for (const d of deltas) {
        const idx = typeof d.index === 'number' ? d.index : 0;
        let entry = map.get(idx);
        if (!entry) {
          entry = { id: d.id || '', name: d.function?.name || '', args_json: '' };
          map.set(idx, entry);
        }
        if (d.id) entry.id = d.id;
        if (d.function?.name) entry.name = d.function.name;
        if (d.function?.arguments) entry.args_json += d.function.arguments;
      }
    },
    finish(): CollectedToolCall[] {
      const results: CollectedToolCall[] = [];
      const indices = Array.from(map.keys()).sort((a, b) => a - b);
      for (const idx of indices) {
        const item = map.get(idx)!;
        if (!item.name) continue;
        let args: Record<string, unknown> = {};
        if (item.args_json) {
          try {
            const parsed = JSON.parse(item.args_json);
            if (parsed && typeof parsed === 'object') args = parsed as Record<string, unknown>;
          } catch {}
        }
        results.push({
          id: item.id || `call_${idx}`,
          name: item.name,
          args_json: item.args_json,
          args,
        });
      }
      return results;
    },
  };
}

export function extractToolCallsFromMessage(message: any): CollectedToolCall[] {
  if (!message || typeof message !== 'object' || !Array.isArray(message.tool_calls)) return [];
  const results: CollectedToolCall[] = [];
  for (const tc of message.tool_calls) {
    if (!tc || !tc.function || !tc.function.name) continue;
    let args: Record<string, unknown> = {};
    const args_json = tc.function.arguments || '';
    if (args_json) {
      try {
        const parsed = JSON.parse(args_json);
        if (parsed && typeof parsed === 'object') args = parsed as Record<string, unknown>;
      } catch {}
    }
    results.push({
      id: tc.id || '',
      name: tc.function.name,
      args_json,
      args,
    });
  }
  return results;
}
