import { McpClient } from './client';
import type { McpTool } from './client';
import type { ExternalTool } from '../tools/registry';
export type McpStatus = 'idle' | 'connecting' | 'ready' | 'error';
class McpStore {
  mcpTools = $state<McpTool[]>([]);
  status = $state<McpStatus>('idle');
  error = $state<string | null>(null);
  private client: McpClient | null = null;
  async connect(url: string): Promise<number> {
    const clean = (url || '').trim();
    if (!clean) throw new Error('MCP_UNREACHABLE: empty server URL');
    this.status = 'connecting';
    this.error = null;
    try {
      this.client = new McpClient(clean);
      const { tools } = await this.client.connect();
      this.mcpTools = tools;
      const { registerExternalTools, registerExternalExecutor } = await import('../tools/registry');
      registerExternalTools(tools as ExternalTool[]);
      registerExternalExecutor(async (name, args) => this.callTool(name, args));
      this.status = 'ready';
      return tools.length;
    } catch (err: any) {
      this.status = 'error';
      this.error = String(err?.message || err);
      this.mcpTools = [];
      this.client = null;
      try {
        const { registerExternalTools, registerExternalExecutor } = await import('../tools/registry');
        registerExternalTools([]);
        registerExternalExecutor(null);
      } catch {}
      throw err;
    }
  }
  disconnect(): void {
    try {
      this.client?.disconnect();
    } catch {}
    this.client = null;
    this.mcpTools = [];
    this.error = null;
    this.status = 'idle';
    import('../tools/registry').then(({ registerExternalTools, registerExternalExecutor }) => {
      registerExternalTools([]);
      registerExternalExecutor(null);
    }).catch(() => {});
  }
  async callTool(name: string, args: Record<string, any> = {}): Promise<any> {
    if (!this.client || this.status !== 'ready') {
      throw new Error('MCP_UNREACHABLE: MCP client is not connected');
    }
    return await this.client.callTool(name, args || {});
  }
}
export const mcpStore = new McpStore();
