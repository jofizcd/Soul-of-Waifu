<script lang="ts">
 import SowSwitch from '../ui/SowSwitch.svelte';
 import SowSearch from '../ui/SowSearch.svelte';
 import SowSelect from '../ui/SowSelect.svelte';
 import SettingsRow from './ui/SettingsRow.svelte';
 import {Plus, RefreshCw, Trash2, Check} from 'lucide-svelte';
 import {invoke} from '@tauri-apps/api/core';
 import {settingsStore} from '../../stores/settings.svelte';
 import {mcpStore,endpoint,type Server} from '../../mcp/store.svelte';
 import {i18n} from '../../i18n/translations.svelte';
 import {labels} from '../../i18n/companion-tools';
 const t=$derived(labels[i18n.localeCode]);
 let secrets=$state<Record<string,string>>({}), custom=$state<Record<string,string>>({}), errors=$state<Record<string,string>>({}), search=$state<Record<string,string>>({});
 function save(){settingsStore.saveToolCalling();mcpStore.sync()}
 function add(){
  settingsStore.tools.mcpServers=[...mcpStore.servers,{name:'MCP '+(mcpStore.servers.length+1),id:crypto.randomUUID(),enabled:false,ha:false,url:'',excluded:[]}];
  save()
 }
 async function forget(s:Server){
  await invoke('mcp_headers',{server:s.id,url:'',headers:{}});
  s.enabled=false;secrets[s.id]=custom[s.id]='';save()
 }
 async function connect(s:Server){
  try{
   errors[s.id]='';
   const url=endpoint(s);
   const headers=JSON.parse(custom[s.id]?.trim()||'{}');
   if(!headers||typeof headers!=='object'||Array.isArray(headers)||Object.values(headers).some(v=>typeof v!=='string'))throw Error('MCP_HEADER');
   if(secrets[s.id]?.trim())headers.Authorization='Bearer '+secrets[s.id].trim().replace(/^Bearer\s+/i,'');
   if(Object.keys(headers).length)await invoke('mcp_headers',{server:s.id,url,headers});
   custom[s.id]=secrets[s.id]='';
   s.enabled=true;
   s.revision=(s.revision??0)+1;
   settingsStore.saveToolCalling();
   await mcpStore.connect(s);
  }catch(e){errors[s.id]=e instanceof SyntaxError?'MCP_HEADER_JSON':String(e)}
 }
 const field="w-full min-w-0 h-10 px-3.5 rounded-xl bg-[rgba(10,10,15,0.6)] text-[#E2E8F0] border border-white/15 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]/30 text-xs font-mono placeholder:font-sans placeholder:text-white/25";
 const secondary="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 text-white/60 hover:text-white hover:bg-white/10 transition-all cursor-pointer";
</script>
<div class="flex flex-col gap-4 min-w-0">
  {#each mcpStore.servers as s (s.id)}
    {@const state=mcpStore.states[s.id]}
    {@const tools=state?.tools??[]}
    {@const busy=state?.status==='connecting'}
    <section class="flex flex-col gap-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 min-w-0">
      <div class="flex items-center gap-3">
        <SowSwitch ariaLabel={s.name || t.name} checked={s.enabled} onchange={enabled=>{s.enabled=enabled;save()}} />
        <span class="min-w-0 truncate text-sm font-bold text-white">{s.name || t.name}</span>
        <span class="ml-auto flex items-center gap-2 text-[11px] font-bold {state?.status==='ready'?'text-emerald-300':state?.status==='error'?'text-rose-300':'text-white/50'}">
          <span class="w-2 h-2 rounded-full bg-current shrink-0"></span>
          {state?.status==='ready'?t.ready:busy?t.connecting:state?.status==='error'?t.error:t.idle}
        </span>
        <button type="button" class="{secondary} hover:text-rose-300" title={t.remove} aria-label={t.remove}
          onclick={async()=>{await forget(s);settingsStore.tools.mcpServers=mcpStore.servers.filter(v=>v.id!==s.id);save()}}>
          <Trash2 class="w-4 h-4"/>
        </button>
      </div>
      <SettingsRow forId={'name-'+s.id}>
        {#snippet label()}{t.name}{/snippet}
        {#snippet control()}<input id={'name-'+s.id} class={field} placeholder={t.name} bind:value={s.name} onchange={save}/>{/snippet}
      </SettingsRow>
      <SettingsRow>
        {#snippet label()}{t.kind}{/snippet}
        {#snippet control()}
          <SowSelect value={s.ha?'ha':'mcp'} options={[{value:'mcp',label:t.general},{value:'ha',label:'Home Assistant'}]}
            onchange={kind=>{s.ha=kind==='ha';s.enabled=false;save()}}/>
        {/snippet}
      </SettingsRow>
      <SettingsRow forId={'url-'+s.id}>
        {#snippet label()}{i18n.t.settings.tools.mcpUrlLabel}{/snippet}
        {#snippet control()}
          <input id={'url-'+s.id} class={field} placeholder={s.ha?'http://homeassistant.local:8123':'http://127.0.0.1:8000/mcp'} bind:value={s.url} oninput={()=>{s.enabled=false;mcpStore.sync()}} onchange={save}/>
        {/snippet}
      </SettingsRow>
      <SettingsRow forId={'token-'+s.id}>
        {#snippet label()}{t.token}{/snippet}
        {#snippet control()}<input id={'token-'+s.id} class={field} type="password" autocomplete="off" placeholder="Bearer …" bind:value={secrets[s.id]}/>{/snippet}
      </SettingsRow>
      <SettingsRow forId={'headers-'+s.id}>
        {#snippet label()}{t.headers}{/snippet}
        {#snippet control()}<input id={'headers-'+s.id} class={field} type="password" autocomplete="off" placeholder={'{"X-API-Key":"…"}'} bind:value={custom[s.id]}/>{/snippet}
      </SettingsRow>
      <div class="flex flex-wrap gap-2 items-center justify-end">
        <button type="button" class={secondary} onclick={()=>forget(s)}>{t.clear}</button>
        <button type="button" class="h-10 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 hover:text-white border border-emerald-500/30 hover:border-emerald-500/60 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed" disabled={busy||!s.url.trim()} onclick={()=>connect(s)}>
          <RefreshCw class="w-3.5 h-3.5 {busy?'animate-spin':''}"/>{t.connect}
        </button>
      </div>
      {#if errors[s.id]||state?.error}<p class="text-xs rounded-xl p-3 border border-rose-500/25 bg-rose-500/10 text-rose-300 break-all">{errors[s.id]||state?.error}</p>{/if}
      {#if tools.length}
        <div class="flex flex-wrap gap-2 items-center border-t border-white/[0.06] pt-4">
          <SowSearch class="flex-1 min-w-36" bind:value={search[s.id]} placeholder={t.filter}/>
          <span class="text-[11px] font-mono text-white/40">{tools.filter(v=>!s.excluded.includes(v.name)).length}/{tools.length}</span>
          <button type="button" class={secondary} onclick={()=>{s.excluded=[];save()}}>{t.all}</button>
          <button type="button" class={secondary} onclick={()=>{s.excluded=tools.map(v=>v.name);save()}}>{t.none}</button>
        </div>
        <div class="flex flex-col max-h-60 overflow-y-auto sow-scroll">
          {#each tools.filter(v=>v.name.toLowerCase().includes(search[s.id]?.toLowerCase()||'')) as tool}
            <label class="flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-white/80 hover:bg-white/5 cursor-pointer break-all" title={tool.description}>
              <input class="sr-only peer" type="checkbox" checked={!s.excluded.includes(tool.name)} onchange={()=>{s.excluded=s.excluded.includes(tool.name)?s.excluded.filter(x=>x!==tool.name):[...s.excluded,tool.name];save()}}/>
              <span class="w-5 h-5 rounded-[5px] bg-black/30 border border-white/20 peer-checked:border-white/60 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] flex items-center justify-center shrink-0">
                {#if !s.excluded.includes(tool.name)}<Check class="w-3.5 h-3.5 text-white"/>{/if}
              </span>
              {tool.name}
            </label>
          {/each}
        </div>
      {/if}
    </section>
  {/each}
  <button type="button" class="flex items-center gap-2 self-start rounded-xl h-10 px-4 bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90 text-xs font-bold transition-all cursor-pointer" onclick={add}><Plus class="w-4 h-4"/>{t.add}</button>
  <p class="text-xs leading-relaxed text-[#94A3B8]">{t.hint}</p>
</div>
