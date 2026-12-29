import { McpClient,type McpTool } from './client';
import { registerExternalExecutor,registerExternalTools } from '../tools/registry';
import { settingsStore } from '../stores/settings.svelte';

export type Server={revision?:number;id:string;name:string;url:string;ha:boolean;enabled:boolean;excluded:string[]};
const connectionKey=(s:Server)=>JSON.stringify([s.url,s.ha,s.revision??0]);
type State={tools:McpTool[];status:string;error?:string};
export function endpoint(s:Server){
  const u=new URL(s.url.trim());
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hash)throw Error('MCP_URL');
  if(s.ha && u.pathname==='/')u.pathname='/api/mcp/assist';
  return u.href;
}
class McpStore {
  states=$state<Record<string,State>>({});
  private clients=new Map<string,{url:string;client:McpClient}>();
  private routes=new Map<string,{id:string;name:string}>();
  get servers():Server[]{return settingsStore.tools.mcpServers??[]}
  sync(){
    if(typeof location!=='undefined'&&location.hash.startsWith('#companion-menu'))return;
    const active=settingsStore.tools.enableMcp?this.servers.filter(s=>s.enabled&&s.url):[];
    for(const [id,item] of this.clients){
      if(!active.some(s=>s.id===id&&connectionKey(s)===item.url)){
        item.client.disconnect();
        this.clients.delete(id);
        delete this.states[id];
      }
    }
    for(const id of Object.keys(this.states))if(!active.some(s=>s.id===id))delete this.states[id];
    for(const s of active)if(!this.clients.has(s.id))void this.connect(s);
    this.publish();
  }
  async connect(s:Server){
    this.clients.get(s.id)?.client.disconnect();
    this.clients.delete(s.id);
    this.states[s.id]={tools:[],status:'connecting'};
    this.publish();
    let client:McpClient|undefined;
    try{
      client=new McpClient(endpoint(s),s.id);
      this.clients.set(s.id,{url:connectionKey(s),client});
      const {tools}=await client.connect();
      if(this.clients.get(s.id)?.client!==client)return;
      this.states[s.id]={status:'ready',tools:tools.filter(t=>t.name)};
    }catch(e){
      if(this.clients.get(s.id)?.client!==client)return;
      this.clients.delete(s.id);
      this.states[s.id]={status:'error',tools:[],error:String(e).slice(0,160)};
    }
    this.publish();
  }
  private publish(){
    this.routes.clear();
    const list:(McpTool & {displayName:string})[]=[];
    for(const s of this.servers){
      if(!s.enabled||!settingsStore.tools.enableMcp)continue;
      for(const tool of this.states[s.id]?.tools??[]){
        if(s.excluded.includes(tool.name))continue;
        let hash=2166136261;
        for(const c of tool.name)hash=Math.imul(hash^c.charCodeAt(0),16777619);
        const name='m'+s.id.slice(0,8)+'_'+tool.name.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,44)+'_'+(hash>>>0).toString(36);
        if(this.routes.has(name))continue;
        this.routes.set(name,{id:s.id,name:tool.name});
        list.push({...tool,name,displayName:s.name+' · '+tool.name,description:s.name+' · '+tool.name+' '+(tool.description||'')});
      }
    }
    registerExternalTools(list);
    registerExternalExecutor(async(name,args)=>{
      const route=this.routes.get(name);
      const s=this.servers.find(s=>s.id===route?.id);
      const entry=s&&this.clients.get(s.id);
      if(!settingsStore.tools.enableMcp||!route||!s?.enabled||!entry||s.excluded.includes(route.name)||entry.url!==connectionKey(s))throw Error('MCP_DISABLED');
      return entry.client.callTool(route.name,args);
    });
  }
}
export const mcpStore=new McpStore();
