<script lang="ts">
  import { readFileBase64 } from '../../ipc';
  import { Image } from '@tauri-apps/api/image';
  import { Copy, Maximize } from 'lucide-svelte';
  import { writeImage } from '@tauri-apps/plugin-clipboard-manager';
  import { isTauri } from '../../ipc';
  import { chatStore } from '../../stores/chat.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { promptText } from '../../i18n/prompt-system';

  const t = $derived(promptText[i18n.localeCode]);
  let menu: HTMLDialogElement;
  let viewer: HTMLDialogElement;
  let image = $state<HTMLImageElement | null>(null);
  let position = $state({x:0,y:0});
  const scope = $derived(JSON.stringify([chatStore.activeCharacterId,chatStore.activeChatId]));
  $effect(() => {
    void scope;
    menu?.close();
    viewer?.close();
    image = null;
  });

  export function context(event:MouseEvent) {
    const target = event.target;
    if (!(target instanceof Element) || target.closest('input,textarea,select,[contenteditable=true]')) return;
    const img = target instanceof HTMLImageElement && target.hasAttribute('data-chat-image') ? target : null;
    if (!img) return;
    event.preventDefault();
    event.stopPropagation();
    image = img;
    position = {x:Math.max(4,Math.min(event.clientX,window.innerWidth-212)),y:Math.max(4,Math.min(event.clientY,window.innerHeight-80))};
    menu.showModal();
  }

  async function imageCanvas(img: HTMLImageElement) {
      let source = img;
      const url = new URL(img.currentSrc || img.src, location.href);
      if (isTauri() && (url.protocol === 'asset:' || url.hostname === 'asset.localhost')) {
        const decoded = decodeURIComponent(url.pathname.slice(1));
        const path = decoded.startsWith('/') || /^[a-z]:/i.test(decoded) ? decoded : '/' + decoded;
        const data = await readFileBase64(path, 64 * 1024 * 1024);
        source = document.createElement('img');
        source.src = 'data:image/' + (path.split('.').pop()?.toLowerCase().replace('jpg','jpeg') || 'png') + ';base64,' + data;
      }
      await source.decode();
      const canvas = document.createElement('canvas');
      canvas.width = source.naturalWidth;
      canvas.height = source.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx || !canvas.width || !canvas.height) throw Error();
      ctx.drawImage(source,0,0);
      return canvas;
  }

  async function copyImage() {
    const img = image;
    menu.close();
    if (!img) return;
    try {
      const canvas = imageCanvas(img);
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        const png = canvas.then(c => new Promise<Blob>((resolve,reject) =>
          c.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png')));
        try {
          await navigator.clipboard.write([new ClipboardItem({'image/png': png})]);
          sow_toast(t.copied,t.copyImage,'success');
          return;
        } catch (error) {
          await png.catch(() => {});
          if (!isTauri()) throw error;
        }
      }
      if (!isTauri()) throw new Error('Clipboard unavailable');
      const c = await canvas;
      const data = c.getContext('2d')!.getImageData(0,0,c.width,c.height);
      const resource = await Image.new(new Uint8Array(data.data.buffer),c.width,c.height);
      try {
        for (const delay of [0, 80, 200]) {
          if (delay) await new Promise(resolve => setTimeout(resolve,delay));
          try {
            await writeImage(resource);
            break;
          } catch (error) {
            if (delay === 200) throw error;
          }
        }
      } finally { await resource.close().catch(() => {}); }
      sow_toast(t.copied,t.copyImage,'success');
    } catch (error) {
      console.warn('Image copy failed',error);
      sow_toast(t.failed,t.copyImage,'error');
    }
  }
  const itemClass = 'w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors';
</script>

<dialog bind:this={menu} class="chat-menu fixed m-0 w-52 rounded-xl bg-[#181820]/95 backdrop-blur-xl border border-white/15 p-1.5 shadow-2xl text-xs text-white/80 font-sans backdrop:bg-transparent"
  style:left={position.x+'px'} style:top={position.y+'px'} onpointerdown={e=>{if(e.target===menu)menu.close()}}>
  <div class="flex flex-col gap-0.5">
      <button type="button" class={itemClass} onclick={()=>{menu.close();viewer.showModal()}}>
        <Maximize class="w-3.5 h-3.5 text-white/60 shrink-0" />{t.fullscreen}
      </button>
      <button type="button" class={itemClass} onclick={copyImage}>
        <Copy class="w-3.5 h-3.5 text-white/60 shrink-0" />{t.copyImage}
      </button>
  </div>
</dialog>
<dialog bind:this={viewer} style="margin:0;padding:0;border:0;width:100vw;height:100dvh;max-height:none;max-width:none" class="fixed inset-0 m-0 bg-black text-white max-w-none max-h-none h-screen w-screen backdrop:bg-black">
  <div class="relative w-full h-full bg-black">
  {#if image}<img class="w-full h-full object-contain" src={image.currentSrc || image.src} alt={image.alt} />{/if}
  <button class="absolute top-4 right-4 bg-black/70" onclick={()=>viewer.close()}>{t.close} ×</button>
  </div>
</dialog>
<style>
  dialog:not(.chat-menu) button { padding: .6rem .8rem; cursor:pointer; text-align:left; border-radius:.6rem }
  dialog:not(.chat-menu) button:hover { background-color:rgb(255 255 255 / .12) }
  button:disabled { opacity:.5; cursor:default }
</style>
