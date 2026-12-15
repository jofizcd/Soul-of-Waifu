import { version as appVersion } from '../../../package.json';
export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, any>;
}
export interface McpConnectResult {
  tools: McpTool[];
}
export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_CLIENT_INFO = { name: 'soul-of-waifu', version: appVersion } as const;
const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const META_CLIENT_INFO = 'io.modelcontextprotocol/clientInfo';
const META_CLIENT_CAPS = 'io.modelcontextprotocol/clientCapabilities';
function encodeMcpName(name: string): string {
  if (/^[\x20-\x7E]*$/.test(name)) return name;
  try {
    const bytes = new TextEncoder().encode(name);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return `base64:${btoa(bin)}`;
  } catch {
    return 'base64:';
  }
}

function withMeta(params: Record<string, any>, version: string): Record<string, any> {
  const prev = params._meta && typeof params._meta === 'object' ? params._meta : {};
  return {
    ...params,
    _meta: {
      ...prev,
      [META_VERSION]: version,
      [META_CLIENT_INFO]: { ...MCP_CLIENT_INFO },
      [META_CLIENT_CAPS]: {},
    },
  };
}

interface JsonRpcOk {
  jsonrpc: '2.0';
  id: number | string;
  result: any;
}

interface JsonRpcErr {
  jsonrpc: '2.0';
  id?: number | string | null;
  error: { code: number; message: string; data?: any };
}


export function parseRpcBody(text: string): JsonRpcOk | JsonRpcErr {
  const trimmed = (text || '').trim();
  if (!trimmed) throw new Error('MCP_BAD_RESPONSE: empty response body');
  if (trimmed.startsWith('data:') || trimmed.startsWith('event:') || trimmed.includes('\ndata:')) {
    const chunks: string[] = [];
    for (const line of trimmed.split('\n')) {
      const t = line.trim();
      if (t.startsWith('data:')) {
        const payload = t.slice('data:'.length).trim();
        if (payload && payload !== '[DONE]') chunks.push(payload);
      }
    }
    if (chunks.length === 0) throw new Error('MCP_BAD_RESPONSE: SSE stream carried no data');
    try {
      return JSON.parse(chunks.join('\n')) as JsonRpcOk | JsonRpcErr;
    } catch {
      throw new Error('MCP_BAD_RESPONSE: SSE data is not valid JSON');
    }
  }
  try {
    return JSON.parse(trimmed) as JsonRpcOk | JsonRpcErr;
  } catch {
    throw new Error('MCP_BAD_RESPONSE: body is not valid JSON');
  }
}

export class McpClient {
  private readonly url: string;
  private requestId = 0;
  private sessionId: string | null = null;
  private initialized = false;


  private negotiatedVersion = MCP_PROTOCOL_VERSION;

  constructor(url: string) {
    this.url = (url || '').trim().replace(/\/+$/, '');
  }

  private baseHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': this.negotiatedVersion,
      ...(this.sessionId ? { 'Mcp-Session-Id': this.sessionId } : {}),
    };
  }

  private async postRpc(method: string, params: Record<string, any>): Promise<any> {
    if (!this.url) throw new Error('MCP_UNREACHABLE: empty server URL');
    const id = ++this.requestId;
    const name = typeof params?.name === 'string' && params.name ? params.name : undefined;
    const headers: Record<string, string> = {
      ...this.baseHeaders(),
      'Mcp-Method': method,
      ...(name !== undefined ? { 'Mcp-Name': encodeMcpName(name) } : {}),
    };
    const body = JSON.stringify({ jsonrpc: '2.0', id, method, params: withMeta(params, this.negotiatedVersion) });
    let res: Response;
    try {
      res = await fetch(this.url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(8000),
      });
    } catch (err: any) {
      throw new Error(`MCP_UNREACHABLE: ${err?.name === 'TimeoutError' ? 'timeout' : String(err?.message || err)}`);
    }
    try {
      const sid = res.headers?.get('mcp-session-id');
      if (sid) this.sessionId = sid;
    } catch {}
    if (!res.ok) {
      throw new Error(`MCP_UNREACHABLE: HTTP ${res.status}`);
    }
    let text = '';
    try {
      text = await res.text();
    } catch {
      throw new Error('MCP_BAD_RESPONSE: unreadable response body');
    }
    if (!text.trim()) return null;
    const payload = parseRpcBody(text);
    if (!payload || (payload as any).jsonrpc !== '2.0') {
      throw new Error('MCP_BAD_RESPONSE: not a JSON-RPC 2.0 envelope');
    }
    return { payload, id };
  }

  private async postNotification(method: string, params: Record<string, any>): Promise<void> {
    if (!this.url) return;
    try {
      await fetch(this.url, {
        method: 'POST',
        headers: this.baseHeaders(),
        body: JSON.stringify({ jsonrpc: '2.0', method, params }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {}
  }


  async connect(): Promise<McpConnectResult> {
    const init = await this.postRpc('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { ...MCP_CLIENT_INFO },
    });
    const initPayload = init.payload as JsonRpcOk | JsonRpcErr;
    if ((initPayload as JsonRpcErr).error) {
      const e = (initPayload as JsonRpcErr).error;
      throw new Error(`MCP_BAD_RESPONSE: initialize rejected (${e.code}: ${e.message})`);
    }
    const negotiated = (initPayload as JsonRpcOk).result?.protocolVersion;
    if (typeof negotiated === 'string' && negotiated) this.negotiatedVersion = negotiated;
    this.initialized = true;
    await this.postNotification('notifications/initialized', {});

    const tools: McpTool[] = [];
    let cursor: string | undefined;
    do {
      const list = await this.postRpc('tools/list', cursor ? { cursor } : {});
      const listPayload = list.payload as JsonRpcOk | JsonRpcErr;
      if ((listPayload as JsonRpcErr).error) {
        const e = (listPayload as JsonRpcErr).error;
        throw new Error(`MCP_BAD_RESPONSE: tools/list rejected (${e.code}: ${e.message})`);
      }
      const result = (listPayload as JsonRpcOk).result;
      if (!result || !Array.isArray(result.tools)) {
        throw new Error('MCP_BAD_RESPONSE: tools/list result.tools is not an array');
      }
      for (const t of result.tools) {
        tools.push({
          name: String(t?.name || ''),
          description: typeof t?.description === 'string' ? t.description : undefined,
          inputSchema:
            t?.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : undefined,
        });
      }
      cursor =
        typeof result.nextCursor === 'string' && result.nextCursor ? result.nextCursor : undefined;
    } while (cursor);
    return { tools };
  }


  async callTool(name: string, args: Record<string, any> = {}): Promise<any> {
    if (!this.initialized) throw new Error('MCP_UNREACHABLE: client is not connected');
    const { payload } = await this.postRpc('tools/call', { name, arguments: args || {} });
    const msg = payload as JsonRpcOk | JsonRpcErr;
    if ((msg as JsonRpcErr).error) {
      const e = (msg as JsonRpcErr).error;
      throw new Error(`MCP_TOOL_ERROR: ${name} rejected (${e.code}: ${e.message})`);
    }
    const result = (msg as JsonRpcOk).result;
    if (result && result.isError) {
      const detail = Array.isArray(result.content)
        ? result.content
            .map((c: any) => c?.text || '')
            .filter(Boolean)
            .join('\n')
        : '';
      throw new Error(`MCP_TOOL_ERROR: ${name} failed${detail ? ` — ${detail.slice(0, 300)}` : ''}`);
    }
    return result;
  }

  disconnect(): void {
    this.initialized = false;
    this.sessionId = null;
    this.negotiatedVersion = MCP_PROTOCOL_VERSION;
  }

  get isConnected(): boolean {
    return this.initialized;
  }
}
