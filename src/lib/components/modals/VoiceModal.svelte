<script lang="ts">
  import { onDestroy } from 'svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalVoice, enModalVoice } from '../../i18n/modal_voice';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import {
    Volume2,
    VolumeX,
    Zap,
    Globe,
    Heart,
    Mic,
    AudioWaveform,
    PlugZap,
    Server,
    Download,
    Trash2,
    RefreshCw,
    Check,
    X,
    Eye,
    EyeOff,
    Play,
    Square
  } from 'lucide-svelte';
  import { ttsStore } from '../../stores/tts.svelte';
  import {
    normalizeTtsEngine, KOKORO_RU_VOICES, packForVoice,
    PIPER_RU_VOICES,
    PIPER_EN_VOICES,
    buildSpeakParams,
    getDefaultCustomUrl,
    setDefaultCustomUrl,
    type TtsEngineId,
  } from '../../utils/tts-model-registry';
  import FishVoiceSearch from './FishVoiceSearch.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SttModelManager from '../voice/SttModelManager.svelte';
  import {
    ttsListRvcModels,
    ttsListLocalModels,
    ttsDownloadPack,
    ttsCancelPackDownload,
    ttsDeletePack,
    ttsEspeakStatus,
    ttsDownloadEspeakData,
    ttsDeleteCharacterAudio,
    getCharacterShard,
    saveCharacterShard,
    isTauri,
    type TtsLocalPack,
  } from '../../ipc';
  const t = $derived(i18n.pick(ruModalVoice, enModalVoice));
  const isOpen = $derived(dialogStore.activeModal.type === 'voice');
  const charData = $derived(dialogStore.activeModal.data?.character);
  let pillAvatarSrc = $state('');
  $effect(() => {
    const src = (isOpen && charData?.avatar) || '';
    pillAvatarSrc = resolveAvatarUrl(src);
    if (!src) return;
    let cancelled = false;
    void getAvatarUrlAsync(src).then((u) => {
      if (!cancelled && u) pillAvatarSrc = u;
    });
    return () => {
      cancelled = true;
    };
  });
  type TtsEngine = TtsEngineId;
  let activeEngine = $state<TtsEngine>('Edge-TTS');
  let showModels = $state(false);
  let edgeLanguage = $state(i18n.localeCode === 'ru' ? 'Russian' : 'English');
  let edgeVoice = $state(i18n.localeCode === 'ru' ? 'ru-RU-SvetlanaNeural' : 'en-US-JennyNeural');
  let superLang = $state('en');
  let superSid = $state(0);
  let superSpeed = $state(1.0);
  let pocketId = $state('');
  import { settingsStore } from '../../stores/settings.svelte';
  import { invoke as voiceInvoke } from '@tauri-apps/api/core';
  let fishKey = $state('');
  let fishId = $state('');
  let fishModel = $state('s3-pro');
  let fishSpeed = $state(1);
  let providers = $state(['cpu']);
  const devices = $derived(['auto',...providers].map(value=>({value,label:value==='auto'?'Auto (CPU)':value==='cpu'?'CPU': 'GPU · '+value.toUpperCase()})));
  async function setDevice(kind:'tts'|'rvc', value:string){
    const config=settingsStore.system.voiceConfig;
    try {
      await voiceInvoke('voice_configure',{options:{...config,[kind]:value}});
      Object.assign(config,{[kind]:value});
      settingsStore.saveSystem();
    } catch(e){sow_toast(String(e),t.toasts.ttsSettingsTitle,'error');}
  }
  let pocketError = $state('');
  let pocketBusy = $state(false);
  let recorder = $state<MediaRecorder | null>(null);
  let clipUrl = $state('');
  let recordTimeout: ReturnType<typeof setTimeout> | undefined;
  function clearClip() {
    clearTimeout(recordTimeout);
    if (recorder) {
      recorder.onstop = null;
      if (recorder.state === 'recording') recorder.stop();
      recorder.stream.getTracks().forEach(track => track.stop());
      recorder = null;
    }
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = '';
  }
  onDestroy(clearClip);
  async function importClip(blob:Blob) {
    if (pocketBusy) return;
    pocketBusy = true;
    pocketError = '';
    const ctx = new AudioContext({sampleRate:24000});
    try {
      if (blob.size > 12*1024*1024) throw Error('12 MB');
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      if (buf.duration < 1 || buf.duration > 15) throw Error('1–15 s');
      const mono = new Float32Array(buf.length);
      for (let c=0;c<buf.numberOfChannels;c++) {
        const channel=buf.getChannelData(c);
        for (let i=0;i<mono.length;i++) mono[i]+=channel[i]/buf.numberOfChannels;
      }
      const { invoke } = await import('@tauri-apps/api/core');
      pocketId = await invoke<string>('voice_import', new Uint8Array(mono.buffer));
      clearClip();
      clipUrl = URL.createObjectURL(blob);
    } catch (e) { pocketError = String(e); }
    finally { await ctx.close(); pocketBusy = false; }
  }
  async function recordClip() {
    if (recorder) { recorder.stop(); return; }
    let input:MediaStream | undefined;
    try {
      input = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if (!isOpen) {input.getTracks().forEach(track=>track.stop());return;}
      const mic = new MediaRecorder(input);
      const data: Blob[] = [];
      mic.ondataavailable = e => data.push(e.data);
      mic.onstop = () => {
        mic.stream.getTracks().forEach(track=>track.stop());
        clearTimeout(recordTimeout);
        recorder = null;
        void importClip(new Blob(data,{type:mic.mimeType}));
      };
      mic.start();
      recorder = mic;
      recordTimeout = setTimeout(()=>{if(mic.state==='recording')mic.stop();},12000);
    } catch(e) {input?.getTracks().forEach(track=>track.stop());pocketError=String(e);}
  }
  async function removeClip() {
    try {
      const {invoke}=await import('@tauri-apps/api/core');
      await invoke('voice_remove_profile',{id:pocketId});
      pocketId=''; clearClip();
    } catch(e){pocketError=String(e);}
  }
  let kokoroVoice = $state('af_heart');
  let originalVoice = $state('af_heart');
  let russianVoice = $state('ru_sveta');
  const kokoroPack = $derived(packForVoice('Kokoro', kokoroVoice)!);
  const russianKokoro = $derived(kokoroPack === 'kokoro-ru');
  function switchKokoro(pack: string) {
    if (russianKokoro) russianVoice = kokoroVoice;
    else originalVoice = kokoroVoice;
    kokoroVoice = pack === 'kokoro-ru' ? russianVoice : originalVoice;
  }
  let piperVoice = $state('irina');
  let customBaseUrl = $state('');
  let customApiKey = $state('');
  let sharedUrl = $state(getDefaultCustomUrl());
  let usingShared = $state(false);

  function changeDefaultUrl(value: string) {
    const previous = sharedUrl;
    const inherited = usingShared;
    try {
      setDefaultCustomUrl(value);
      sharedUrl = getDefaultCustomUrl();
      if (!sharedUrl && inherited) customBaseUrl = previous;
      usingShared = Boolean(sharedUrl && !customApiKey);
      if (usingShared) customBaseUrl = '';
    } catch {
      sow_toast(t.engines.custom.invalidShared, t.toasts.ttsSettingsTitle, 'error');
    }
  }
  let customModel = $state('tts-1');
  let customVoice = $state('alloy');
  let customFormat = $state('wav');
  let customSpeed = $state(1.0);
  let customInstructions = $state('');
  let showCustomKey = $state(false);
  let alltalkUrl = $state('http://127.0.0.1:7851');
  let alltalkVoice = $state('female_01.wav');
  let alltalkLang = $state('ru');
  let rvcModels = $state<{name: string; id: string; index_path?: string}[]>([]);
  let rvcStrict = $state(false);
  let rvcFile = $state('');
  let pitch = $state(0);
  let indexRate = $state(0.75);
  let protect = $state(0.33);
  let ttsVolume = $state(100);
  let packs = $state<TtsLocalPack[]>([]);
  let packsLoading = $state(false);
  let downloadingId = $state('');
  let packProgress = $state<Record<string, number>>({});
  let packBytes = $state<Record<string, { downloaded: number; total: number; stage: string; speedBps: number; at: number }>>({});
  let espeakFound = $state(false);
  let espeakPath = $state('');
  let unlistenDl: (() => void) | null = null;
  const packById = $derived.by(() => {
    const m = new Map<string, TtsLocalPack>();
    for (const p of packs) m.set(p.id, p);
    return m;
  });
  const kokoroReady = $derived(packById.get(kokoroPack)?.ready === true && (russianKokoro || espeakFound));
  let packsLoaded = $state(false);
  const isPackReady = (id: string | null) => {
    if (!id) return true;
    const p = packById.get(id);
    if (!p) return !packsLoaded;
    return p.ready === true;
  };
  async function refreshPacks() {
    if (!isTauri()) return;
    packsLoading = true;
    try {
      packs = await ttsListLocalModels();
      packsLoaded = true;
      const es = await ttsEspeakStatus();
      espeakFound = es.found;
      espeakPath = es.path;
    } catch (err) {
      console.warn('[VoiceModal] pack list failed:', err);
    } finally {
      packsLoading = false;
    }
  }
  function subscribeProgress() {
    if (!isTauri() || unlistenDl) return;
    void import('@tauri-apps/api/event').then(({ listen }) => {
      void listen<{
        packId: string;
        fileName: string;
        stage: string;
        downloaded: number;
        total: number;
        percent: number;
        message: string;
      }>('tts-download://progress', (e) => {
        const p = e.payload;
        if (!p?.packId) return;
        if (p.stage === 'downloading' || p.stage === 'extracting') {
          downloadingId = p.packId;
          packProgress[p.packId] = p.percent;
          const prev = packBytes[p.packId];
          const now = Date.now();
          let speedBps = 0;
          if (prev && now > prev.at && p.downloaded >= prev.downloaded) {
            speedBps = ((p.downloaded - prev.downloaded) / (now - prev.at)) * 1000;
          }
          packBytes[p.packId] = {
            downloaded: p.downloaded,
            total: p.total,
            stage: p.stage,
            speedBps,
            at: now,
          };
        } else if (p.stage === 'done' || p.stage === 'error' || p.stage === 'cancelled') {
          if (downloadingId === p.packId) downloadingId = '';
          delete packProgress[p.packId];
          delete packBytes[p.packId];
          void refreshPacks();
        }
      }).then((u) => { unlistenDl = u; });
    });
  }
  onDestroy(() => {
    try {
      const r = (unlistenDl as any)?.();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch {}
    unlistenDl = null;
  });
  let syncedVoiceFor: string | null = null;
  $effect(() => {
    if (!isOpen || !charData) {
      syncedVoiceFor = null;
      return;
    }
    const key = `${charData.id || ''}|${charData.name || ''}`;
    if (syncedVoiceFor === key) return;
    syncedVoiceFor = key;
    {
      activeEngine = normalizeTtsEngine(charData.current_text_to_speech || 'Edge-TTS');
      if (charData.voice_type && charData.voice_type.includes('Neural')) {
        edgeVoice = charData.voice_type;
        if (edgeVoice.startsWith('en-')) edgeLanguage = 'English';
        else if (edgeVoice.startsWith('ja-')) edgeLanguage = 'Japanese';
        else edgeLanguage = 'Russian';
      } else {
        edgeLanguage = i18n.localeCode === 'ru' ? 'Russian' : 'English';
        edgeVoice = i18n.localeCode === 'ru' ? 'ru-RU-SvetlanaNeural' : 'en-US-JennyNeural';
      }
      superLang = charData.supertonic_lang || 'en';
      superSid = Number(charData.supertonic_sid ?? 0);
      superSpeed = Number(charData.supertonic_speed ?? 1.0);
      const saved = activeEngine === 'Kokoro' ? charData.voice_type || '' : '';
      const ru = KOKORO_RU_VOICES.includes(saved);
      russianVoice = ru ? saved : 'ru_sveta';
      originalVoice = !ru && /^[a-z]{2}_[a-z]+$/i.test(saved) ? saved : 'af_heart';
      kokoroVoice = ru ? russianVoice : originalVoice;
      if (charData.voice_type && PIPER_RU_VOICES.concat(PIPER_EN_VOICES).some((o) => o.id === charData.voice_type.toLowerCase())) {
        piperVoice = charData.voice_type.toLowerCase();
      }
      sharedUrl = getDefaultCustomUrl();
      customBaseUrl = charData.custom_base_url || '';
      customApiKey = charData.custom_api_key || '';
      usingShared = Boolean(sharedUrl && !customBaseUrl.trim() && !customApiKey);
      customModel = charData.custom_model || 'tts-1';
      customVoice = charData.custom_voice || 'alloy';
      customFormat = charData.custom_response_format || 'wav';
      customSpeed = Number(charData.custom_speed ?? 1.0);
      if (!Number.isFinite(customSpeed)) customSpeed = 1.0;
      customInstructions = charData.custom_instructions || '';
      alltalkUrl = charData.alltalk_server_url || 'http://127.0.0.1:7851';
      alltalkVoice = charData.alltalk_voice || 'female_01.wav';
      alltalkLang = charData.alltalk_lang || 'ru';
      pocketId = (activeEngine === 'Pocket TTS') ? charData.voice_type || '' : '';
      fishKey = localStorage.getItem('fish.key') || '';
      fishId = activeEngine === 'Fish Audio' ? charData.voice_type || '' : '';
      fishModel = charData.fish_model || 's3-pro';
      fishSpeed = charData.fish_speed ?? 1;
      void voiceInvoke<{providers:string[]}>('voice_devices').then(d=>providers=d.providers).catch(()=>providers=['cpu']);
      pocketError = '';
      rvcStrict = charData.rvc_strict === true;
      rvcFile = charData.rvc_enabled ? charData.rvc_file || '' : '';
      pitch = Number(charData.rvc_f0up_key ?? 0);
      indexRate = Number(charData.rvc_index_rate ?? 0.75);
      protect = Number(charData.rvc_protect ?? 0.33);
      void ttsListRvcModels().then(models => { rvcModels = models; }).catch(() => { rvcModels = []; });
      const vol = Number(charData.tts_volume ?? 100);
      ttsVolume = Number.isFinite(vol) ? Math.min(100, Math.max(0, vol)) : 100;
      subscribeProgress();
      void refreshPacks();
    }
  });
  const engines = $derived([
    { id: 'Nothing' as TtsEngine, label: t.engines.nothing.label, icon: VolumeX },
    { id: 'Edge-TTS' as TtsEngine, label: t.engines.edge.label, icon: Globe },
    { id: 'Supertonic' as TtsEngine, label: t.engines.supertonic.label, icon: AudioWaveform },
    { id: 'Fish Audio' as TtsEngine, label: 'Fish Audio', icon: AudioWaveform },
    { id: 'Pocket TTS' as TtsEngine, label: 'Pocket TTS', icon: AudioWaveform },
    { id: 'Kokoro' as TtsEngine, label: t.engines.kokoro.label, icon: Heart },
    { id: 'Piper' as TtsEngine, label: t.engines.piper.label, icon: Mic },
    { id: 'Custom' as TtsEngine, label: t.engines.custom.label, icon: PlugZap },
    { id: 'AllTalk-Server' as TtsEngine, label: t.engines.alltalk.label, icon: Server },
  ]);
  const kokoroSpeakers = [
    { id: 'af_heart', name: 'Heart (Warm & Intimate Female)' },
    { id: 'af_bella', name: 'Bella (Anime Sweet Tone)' },
    { id: 'af_nicole', name: 'Nicole (Soft Whispering)' },
    { id: 'af_aoede', name: 'Aoede (Melodic Expression)' },
    { id: 'af_kore', name: 'Kore (Playful & Gentle)' },
    { id: 'af_sarah', name: 'Sarah (Professional English)' },
    { id: 'af_nova', name: 'Nova (Crisp & Clear Female)' },
    { id: 'am_fenrir', name: 'Fenrir (Deep Nordic Male)' },
    { id: 'am_michael', name: 'Michael (Natural Conversational)' },
    { id: 'am_puck', name: 'Puck (Youthful Male)' },
    { id: 'bf_emma', name: 'Emma (British Sophisticated)' },
    { id: 'bf_isabella', name: 'Isabella (British Warm)' },
    { id: 'bm_fable', name: 'Fable (British Narrative)' },
    { id: 'bm_george', name: 'George (British Calm Male)' },
    { id: 'jf_alpha', name: 'Alpha (Japanese Female)' },
    { id: 'jf_gongitsune', name: 'Gongitsune (Japanese Soft)' },
    { id: 'jm_kumo', name: 'Kumo (Japanese Male)' },
    { id: 'zf_xiaobei', name: 'Xiaobei (Mandarin Female)' },
    { id: 'zf_xiaoni', name: 'Xiaoni (Mandarin Sweet)' },
    { id: 'zm_yunjian', name: 'Yunjian (Mandarin Male)' },
    { id: 'zm_yunxi', name: 'Yunxi (Mandarin Expressive)' }
  ];
  const piperRuSpeakers = $derived([
    { id: 'irina', name: t.engines.piper.speakers.irina, packId: 'piper-ru-irina' },
    { id: 'denis', name: t.engines.piper.speakers.denis, packId: 'piper-ru-denis' },
    { id: 'dmitri', name: t.engines.piper.speakers.dmitri, packId: 'piper-ru-dmitri' },
    { id: 'ruslan', name: t.engines.piper.speakers.ruslan, packId: 'piper-ru-ruslan' },
  ]);
  const piperEnSpeakers = $derived([
    { id: 'lessac', name: t.engines.piper.speakers.lessac, packId: 'piper-en-lessac' },
    { id: 'amy', name: t.engines.piper.speakers.amy, packId: 'piper-en-amy' },
    { id: 'ryan', name: t.engines.piper.speakers.ryan, packId: 'piper-en-ryan' },
    { id: 'kristin', name: t.engines.piper.speakers.kristin, packId: 'piper-en-kristin' },
    { id: 'bryce', name: t.engines.piper.speakers.bryce, packId: 'piper-en-bryce' },
    { id: 'hfc_female', name: t.engines.piper.speakers.hfc_female, packId: 'piper-en-hfc_female' },
    { id: 'glados', name: t.engines.piper.speakers.glados, packId: 'piper-en-glados' },
  ]);
  const edgeVoicesMap = $derived<Record<string, { id: string; name: string }[]>>({
    Russian: [
      { id: 'ru-RU-SvetlanaNeural', name: t.engines.edge.voices.svetlana },
      { id: 'ru-RU-DmitryNeural', name: t.engines.edge.voices.dmitry }
    ],
    English: [
      { id: 'en-US-JennyNeural', name: 'Jenny (Expressive & Friendly)' },
      { id: 'en-US-GuyNeural', name: 'Guy (Natural Conversational)' },
      { id: 'en-US-AvaMultilingualNeural', name: 'Ava (Multilingual Neural Female)' },
      { id: 'en-US-AndrewMultilingualNeural', name: 'Andrew (Multilingual Neural Male)' },
      { id: 'en-GB-SoniaNeural', name: 'Sonia (British Female)' }
    ],
    Japanese: [
      { id: 'ja-JP-NanamiNeural', name: '七海 / Nanami (Anime & Soft Tone)' },
      { id: 'ja-JP-KeitaNeural', name: '圭太 / Keita (Male Natural)' }
    ]
  });
  const currentEdgeVoices = $derived(
    edgeVoicesMap[edgeLanguage] || edgeVoicesMap['English']
  );
  const edgeLangOptions = $derived([
    { value: 'English', label: t.engines.edge.languages.english },
    { value: 'Russian', label: t.engines.edge.languages.russian },
    { value: 'Japanese', label: t.engines.edge.languages.japanese },
  ]);
  const edgeVoiceOptions = $derived(
    currentEdgeVoices.map((v) => ({ value: v.id, label: v.name }))
  );
  const superLangOptions = $derived(
    (['en', 'ar', 'bg', 'cs', 'da', 'de', 'el', 'es', 'et', 'fi', 'fr', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'ko', 'lt', 'lv', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'tr', 'uk', 'vi'] as const).map((code) => ({
      value: code,
      label: t.engines.supertonic.languages[code],
    })),
  );
  const superSidOptions = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((sid) => ({
    value: sid,
    label: String(sid),
  }));
  const kokoroOptions = $derived(
    russianKokoro ? [
      { value: 'ru_sveta', label: t.engines.kokoro.sveta },
      { value: 'ru_masha', label: t.engines.kokoro.masha },
      { value: 'ru_dima', label: t.engines.kokoro.dima },
    ] : kokoroSpeakers.map((v) => ({ value: v.id, label: v.name }))
  );
  const piperOptions = $derived([
    ...piperEnSpeakers.map((v) => ({
      value: v.id,
      label: isPackReady(v.packId) ? v.name : `${v.name} — ${t.models.missing}`,
      sublabel: 'EN',
      disabled: !isPackReady(v.packId),
    })),
    ...piperRuSpeakers.map((v) => ({
      value: v.id,
      label: isPackReady(v.packId) ? v.name : `${v.name} — ${t.models.missing}`,
      sublabel: 'RU',
      disabled: !isPackReady(v.packId),
    })),
  ]);
  const customFormatOptions = ['wav', 'mp3', 'opus', 'flac', 'aac', 'pcm'].map((f) => ({
    value: f,
    label: f,
  }));
  const alltalkLangOptions = $derived([
    { value: 'en', label: t.engines.alltalk.languages.english },
    { value: 'ru', label: t.engines.alltalk.languages.russian },
  ]);
  function handleEdgeLanguageChange(lang: string) {
    const voices =
      edgeVoicesMap[lang] || edgeVoicesMap['English'] || [];
    if (voices.length > 0 && !voices.some((v) => v.id === edgeVoice)) {
      edgeVoice = voices[0].id;
    }
  }
  async function downloadPack(id: string) {
    if (!isTauri() || downloadingId) return;
    downloadingId = id;
    packProgress[id] = 0;
    try {
      await ttsDownloadPack(id);
      const p = packs.find((x) => x.id === id);
      sow_toast(
        t.toasts.downloadDone.replace('{name}', p?.label || id),
        t.toasts.ttsSettingsTitle,
        'success',
      );
    } catch (err) {
      const msg = String(err instanceof Error ? err.message : err);
      if (!msg.includes('TTS_CANCELLED')) {
        sow_toast(t.toasts.downloadFail.replace('{error}', msg.slice(0, 160)), t.toasts.ttsSettingsTitle, 'error');
      }
    } finally {
      if (downloadingId === id) downloadingId = '';
      delete packProgress[id];
      delete packBytes[id];
      await refreshPacks();
    }
  }
  async function cancelDownload() {
    try { await ttsCancelPackDownload(); } catch {}
  }
  async function downloadEspeak() {
    if (!isTauri() || downloadingId) return;
    downloadingId = 'espeak-ng-data';
    packProgress['espeak-ng-data'] = 0;
    try {
      await ttsDownloadEspeakData();
      sow_toast(
        t.toasts.downloadDone.replace('{name}', 'espeak-ng-data'),
        t.toasts.ttsSettingsTitle,
        'success',
      );
    } catch (err) {
      const msg = String(err instanceof Error ? err.message : err);
      if (!msg.includes('TTS_CANCELLED') && !msg.includes('TTS_ESPEAK_EXISTS')) {
        sow_toast(t.toasts.downloadFail.replace('{error}', msg.slice(0, 160)), t.toasts.ttsSettingsTitle, 'error');
      }
    } finally {
      if (downloadingId === 'espeak-ng-data') downloadingId = '';
      delete packProgress['espeak-ng-data'];
      delete packBytes['espeak-ng-data'];
      await refreshPacks();
    }
  }
  async function deletePack(id: string) {
    if (!isTauri()) return;
    try {
      await ttsDeletePack(id);
      const p = packs.find((x) => x.id === id);
      sow_toast(
        t.toasts.deleted.replace('{name}', p?.label || id),
        t.toasts.ttsSettingsTitle,
        'info',
      );
    } catch (err) {
      sow_toast(t.toasts.downloadFail.replace('{error}', String(err).slice(0, 160)), t.toasts.ttsSettingsTitle, 'error');
    } finally {
      await refreshPacks();
    }
  }
  function selectPack(id: string) {
    if (id === 'pocket-en') activeEngine='Pocket TTS';
    else if (id === 'supertonic-3') activeEngine = 'Supertonic';
    else if (id === 'kokoro-en' || id === 'kokoro-ru') { activeEngine = 'Kokoro'; switchKokoro(id); }
    else if (id.startsWith('piper-')) {
      activeEngine = 'Piper';
      piperVoice = id.replace(/^piper-(ru|en)-/, '');
    } else return;
    showModels = false;
  }
  async function persistVoiceFields(name: string, charId: string, fields: Record<string, unknown>, invalidateCache = false) {
    try {
      if (charactersStore.activeShard) {
        const activeName = (charactersStore.activeShard as any)?.character_name || charactersStore.activeCharacterId;
        if (!activeName || activeName === name || charactersStore.activeCharacterId === charId || charactersStore.activeCharacterId === name) {
          Object.assign(charactersStore.activeShard, fields);
          await charactersStore.saveActiveShard();
        }
      }
      if (isTauri()) {
        const shard = await getCharacterShard(name || charId);
        if (shard) {
          Object.assign(shard, fields);
          await saveCharacterShard(name || charId, shard);
        }
      }
      if (charId) {
        chatStore.updateCharacter(charId, fields);
      }
      if (invalidateCache) {
        for (const m of chatStore.messages) {
          if (m.tts_audio) m.tts_audio = [];
        }
      }
      const targetName = name || charId;
      if (targetName && invalidateCache) {
        void ttsDeleteCharacterAudio(targetName).catch((err) =>
          console.warn('[VoiceModal] TTS cache cleanup failed:', err),
        );
      }
      if (targetName && charactersStore.activeShard) {
        (charactersStore as any).refreshMeta?.(targetName, charactersStore.activeShard);
      }
    } catch (err) {
      console.warn('[VoiceModal] voice persist failed:', err);
    }
  }
  let isPreviewing = $state(false);
  async function handlePreviewVoice() {
    if (isPreviewing) {
      void ttsStore.stop();
      isPreviewing = false;
      return;
    }
    const sampleChar = collectFields();
    const sampleText = activeEngine === 'Kokoro' ? (russianKokoro ? t.engines.kokoro.ruSample : t.engines.kokoro.enSample)
      : activeEngine === 'Pocket TTS' ? 'Hello! It is good to hear your voice today.' : t.previewSample;
    isPreviewing = true;
    try {
      await ttsStore.speakMessage(charData?.name || 'preview', `preview_${Date.now()}`, sampleText, {
        volume: sampleChar.tts_volume,
        speak: buildSpeakParams(sampleChar),
        persist: false,
      });
    } catch (e) {
      console.warn('[VoiceModal] preview failed:', e);
    } finally {
      isPreviewing = false;
    }
  }
  function collectFields() {
    let voiceTypeVal = '';
    if (activeEngine === 'Edge-TTS') voiceTypeVal = edgeVoice;
    else if (activeEngine === 'Pocket TTS') voiceTypeVal = pocketId;
    else if (activeEngine === 'Kokoro') voiceTypeVal = kokoroVoice;
    else if (activeEngine === 'Piper') voiceTypeVal = piperVoice;
    else if (activeEngine === 'Custom') voiceTypeVal = customVoice.trim();
    else if (activeEngine === 'AllTalk-Server') voiceTypeVal = alltalkVoice.trim();
    return {
      current_text_to_speech: activeEngine,
      voice_type: activeEngine==='Fish Audio'?fishId.trim():voiceTypeVal,
      fish_model: fishModel, fish_speed: fishSpeed,
      supertonic_lang: superLang,
      supertonic_sid: Number(superSid) || 0,
      supertonic_speed: Number(superSpeed) || 1.0,
      custom_base_url: customBaseUrl.trim(),
      custom_api_key: customApiKey,
      custom_model: customModel,
      custom_voice: customVoice,
      custom_response_format: customFormat,
      custom_speed: Number(customSpeed) || 1.0,
      custom_instructions: customInstructions,
      alltalk_server_url: alltalkUrl,
      alltalk_voice: alltalkVoice,
      alltalk_lang: alltalkLang,
      rvc_enabled: !!rvcFile,
      rvc_strict: rvcStrict,
      rvc_file: rvcFile,
      rvc_f0up_key: pitch,
      rvc_index_rate: indexRate,
      rvc_protect: protect,
      tts_volume: Math.min(100, Math.max(0, Number(ttsVolume) || 0)),
    };
  }
  function writeMirrors(fields: Record<string, unknown>) {
    if (!charData) return;
    const voiceKeys = [
      'rvc_enabled', 'rvc_strict', 'rvc_file', 'rvc_f0up_key', 'rvc_index_rate', 'rvc_protect',
      'current_text_to_speech', 'voice_type', 'fish_model', 'fish_speed', 'supertonic_lang', 'supertonic_sid', 'supertonic_speed',
      'custom_base_url', 'custom_api_key', 'custom_model', 'custom_voice', 'custom_response_format',
      'custom_speed', 'custom_instructions', 'alltalk_server_url', 'alltalk_voice', 'alltalk_lang',
    ];
    const voiceChanged = voiceKeys.some(
      (key) => String((charData as any)?.[key] ?? '') !== String((fields as any)?.[key] ?? ''),
    );
    chatStore.updateCharacter(charData.id, fields);
    try {
      Object.assign(charData, fields);
    } catch {}
    try {
      const lib = charactersStore.characters.find(
        (c) => c.id === charData.id || c.name === charData.name,
      );
      if (lib && lib !== charData) Object.assign(lib, fields);
    } catch {}
    void persistVoiceFields(charData.name, charData.id, fields, voiceChanged);
  }
  function saveSettings() {
    if (!charData?.id || showModels) return;
    const fields = collectFields();
    writeMirrors(fields);
    sow_toast(
      t.toasts.voiceSaved.replace('{name}', charData.name),
      t.toasts.ttsSettingsTitle,
      'success'
    );
    dialogStore.closeModal();
  }
  function close() {
    clearClip();
    if (charData?.id && !showModels) {
      try {
        writeMirrors(collectFields());
      } catch (err) {
        console.warn('[VoiceModal] silent persist on close failed:', err);
      }
    }
    dialogStore.closeModal();
  }
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
</script>
<svelte:window onkeydown={handleKeydown} />
{#if isOpen}
  <div
    transition:fade={{ duration: 200, easing: cubicOut }}
    class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    onkeydown={(e) => { if (e.key === 'Escape') close(); }}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div
      transition:scale={{ start: 0.95, duration: 220, easing: cubicOut }}
      class="w-[840px] max-w-[95vw] h-[640px] max-h-[92vh] rounded-2xl overflow-hidden bg-[#0c0c10]/95 border border-white/10 shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col md:flex-row select-none"
    >
      <div class="w-full md:w-[220px] shrink-0 bg-black/40 border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between p-3.5">
        <div class="flex flex-col gap-2">
          <div class="px-2.5 pt-2 pb-1 text-[10.5px] font-extrabold tracking-widest text-white/40 uppercase">
            {t.sidebarTitle}
          </div>
          <div class="flex flex-col gap-1">
            {#each engines as eng}
              {@const active = !showModels && activeEngine === eng.id}
              {@const Icon = eng.icon}
              <button
                type="button"
                onclick={() => { activeEngine = eng.id; showModels = false; }}
                class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                       {active
                         ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm'
                         : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
              >
                <Icon class="w-4 h-4 {active ? 'text-[var(--accent)]' : 'text-white/40'}" />
                <span class="truncate">{eng.label}</span>
              </button>
            {/each}
            <div class="h-px bg-white/10 my-1.5 mx-2"></div>
            <button
              type="button"
              onclick={() => { showModels = true; void refreshPacks(); }}
              class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                     {showModels
                       ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm'
                       : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
            >
              <Download class="w-4 h-4 {showModels ? 'text-[var(--accent)]' : 'text-white/40'}" />
              <span class="truncate">{t.modelsTabLabel}</span>
            </button>
          </div>
        </div>
        <div class="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center gap-2.5 text-xs">
          {#if pillAvatarSrc}
            <img src={pillAvatarSrc} alt={charData.name} class="w-7 h-7 rounded-lg object-cover" />
          {/if}
          <div class="flex flex-col min-w-0">
            <span class="text-[9.5px] text-white/40 font-bold uppercase tracking-wider">{t.characterLabel}</span>
            <span class="text-xs font-bold text-white truncate">{charData?.name || t.characterDefault}</span>
          </div>
        </div>
      </div>
      <div class="flex-1 flex flex-col min-w-0 bg-[#121218]/90 overflow-hidden">
        <div class="h-14 px-6 border-b border-white/10 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-2.5">
            <Volume2 class="w-5 h-5 text-[var(--accent)]" />
            <h2 class="text-sm font-bold text-white">
              {showModels ? t.models.title : activeEngine === 'Nothing' ? t.noVoiceHeader : `${activeEngine} ${t.configHeaderSuffix}`}
            </h2>
          </div>
          <button
            onclick={close}
            aria-label={t.closeAria}
            class="p-1.5 rounded-xl text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <div class="flex-1 p-6 overflow-y-auto flex flex-col gap-4 text-xs sow-scroll">
          {#if showModels}
            <p class="text-white/50 text-[11px] leading-relaxed">{t.models.subtitle}</p>
            {#if packsLoading && packs.length === 0}
              <div class="flex items-center gap-2 text-white/40 text-xs">
                <RefreshCw class="w-4 h-4 animate-spin" />
              </div>
            {/if}
            {#each packs as pack}
              {@const busy = downloadingId === pack.id}
              {@const pct = packProgress[pack.id] ?? 0}
              {@const bytes = packBytes[pack.id]}
              {@const dlMb = bytes ? (bytes.downloaded / 1048576).toFixed(1) : '0.0'}
              {@const totalMb = bytes && bytes.total > 0 ? (bytes.total / 1048576).toFixed(1) : null}
              {@const speedMb = bytes && bytes.speedBps > 0 ? `${(bytes.speedBps / 1048576).toFixed(1)} MB/s` : null}
              {@const stageLabel = bytes?.stage === 'extracting' ? t.models.extracting : t.models.downloading}
              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-2.5">
                <div class="flex items-center justify-between gap-2 min-w-0">
                  <span class="font-bold text-white text-xs truncate">{pack.label}</span>
                  <span class="text-[11px] font-bold shrink-0 flex items-center gap-1.5 {pack.ready ? 'text-emerald-300' : 'text-white/50'}">
                    <span class="w-2 h-2 rounded-full shrink-0 {pack.ready ? 'bg-emerald-400' : 'bg-white/25'}"></span>
                    {pack.ready ? t.models.ready : t.models.missing}
                  </span>
                </div>
                <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/50">
                  {#if pack.kind==='component'}
                    <span>{i18n.t.voiceTools.optional} · {pack.lang}</span>
                  {:else}
                    <span>{t.models.langLabel}: {pack.lang}</span>
                  {/if}
                  <span>{t.models.sizeLabel}: ~{pack.sizeApproxMb} MB</span>
                  {#if pack.ready}
                    <span class="text-emerald-300/80">{pack.haveFiles}/{pack.totalFiles}</span>
                  {/if}
                </div>
                {#if pack.id==='kokoro-ru'}
                  <p class="text-white/60 text-[11px] leading-relaxed">{t.engines.kokoro.ruNote}</p>
                {:else if pack.id==='voice-cuda'}
                  <p class="text-white/50 text-[11px] leading-relaxed">{i18n.t.voiceTools.cudaHelp}</p>
                {:else if pack.kind==='component'}
                  <p class="text-white/50 text-[11px] leading-relaxed">{i18n.t.voiceTools.rvcHelp}</p>
                {/if}
                {#if busy}
                  <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    {#if totalMb}
                      <div class="h-full bg-[var(--accent)] transition-all" style="width: {pct}%"></div>
                    {:else}
                      <div class="h-full w-1/3 bg-[var(--accent)] animate-pulse"></div>
                    {/if}
                  </div>
                  <div class="text-[10px] font-mono text-white/40">
                    {stageLabel} · {dlMb}{totalMb ? ` / ${totalMb}` : ''} MB{#if speedMb} · {speedMb}{/if}{totalMb ? ` · ${pct}%` : ''}
                  </div>
                {/if}
                <div class="flex items-center gap-2">
                  {#if pack.ready}
                    {#if pack.kind!=='component'}
                    <button
                      type="button"
                      onclick={() => selectPack(pack.id)}
                      class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-bold flex items-center gap-1.5 cursor-pointer text-xs"
                    >
                      <Check class="w-3.5 h-3.5 text-emerald-400" />
                      <span>{t.models.select}</span>
                    </button>
                    {/if}
                    {#if pack.id!=='voice-cuda'}
                    <button
                      type="button"
                      onclick={() => void deletePack(pack.id)}
                      class="h-8 px-3 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/15 font-bold flex items-center gap-1.5 cursor-pointer text-xs text-white/70"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                      <span>{t.models.delete}</span>
                    </button>
                    {/if}
                  {:else if busy}
                    <button
                      type="button"
                      onclick={() => void cancelDownload()}
                      class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-bold cursor-pointer text-xs"
                    >
                      <span>{t.cancel} ({pct}%)</span>
                    </button>
                  {:else}
                    <button
                      type="button"
                      onclick={() => void downloadPack(pack.id)}
                      disabled={!!downloadingId}
                      class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-bold flex items-center gap-1.5 cursor-pointer text-xs disabled:opacity-40"
                    >
                      <Download class="w-3.5 h-3.5 text-sky-400" />
                      <span>{t.models.download}</span>
                    </button>
                  {/if}
                </div>
              </div>
            {/each}
            {#if activeEngine === 'Piper'}
              <p class="text-[11px] leading-relaxed {espeakFound ? 'text-emerald-300/70' : 'text-amber-300/80'}">
                {t.engines.piper.espeakNotice}{espeakFound ? `: ${espeakPath}` : ''}
              </p>
            {/if}

            <div class="mt-2 pt-5 border-t border-white/10 flex flex-col gap-3">
              <div class="flex flex-col gap-1">
                <h3 class="text-xs font-bold text-white/90">{t.models.sttHeading}</h3>
                <p class="text-[11px] leading-relaxed text-white/50">{t.models.sttSubtitle}</p>
              </div>
              <SttModelManager />
            </div>
          {:else if activeEngine === 'Nothing'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3">
              <div class="flex items-center gap-2 text-sky-400 font-bold text-xs">
                <span>💡</span>
                <span>{t.engines.nothing.title}</span>
              </div>
              <p class="text-white/70 leading-relaxed text-[11.5px]">
                {t.engines.nothing.notice1}
              </p>
              <p class="text-white/50 text-[11px] leading-relaxed">
                {t.engines.nothing.notice2}
              </p>
            </div>

          {:else if activeEngine === 'Edge-TTS'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label for="edge-lang-select" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                  {t.engines.edge.languageLabel}
                </label>
                <SowSelect
                  id="edge-lang-select"
                  bind:value={edgeLanguage}
                  options={edgeLangOptions}
                  onchange={handleEdgeLanguageChange}
                />
              </div>
              <div>
                <label for="edge-voice-select" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                  {t.engines.edge.speakerLabel}
                </label>
                <SowSelect
                  id="edge-voice-select"
                  bind:value={edgeVoice}
                  options={edgeVoiceOptions}
                />
              </div>
            </div>
          {:else if activeEngine === 'Supertonic'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label for="super-lang-select" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                  {t.engines.supertonic.languageLabel}
                </label>
                <SowSelect id="super-lang-select" bind:value={superLang} options={superLangOptions} />
              </div>
              <div>
                <label for="super-sid-select" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                  {t.engines.supertonic.speakerLabel}
                </label>
                <SowSelect id="super-sid-select" bind:value={superSid} options={superSidOptions} />
              </div>
              <div>
                <label for="super-speed" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                  {t.engines.supertonic.speedLabel}: {superSpeed.toFixed(2)}
                </label>
                <input id="super-speed" type="range" min="0.5" max="2" step="0.05" bind:value={superSpeed} class="w-full accent-[var(--accent)] cursor-pointer" />
              </div>
            </div>
            {#if !isPackReady('supertonic-3')}
              <p class="text-amber-300/80 text-[11px] leading-relaxed">{t.engines.supertonic.weightsHint}</p>
            {/if}
            <p class="text-white/40 text-[11px] leading-relaxed">{t.engines.supertonic.consentNote}</p>
          {:else if activeEngine === 'Fish Audio'}
            <section class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3.5">
              <p class="text-white/40 text-[11px] leading-relaxed">{i18n.t.voiceTools.fishPrivacy}</p>
              <div><label for="fish-key" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">API key</label><input id="fish-key" class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]" type="password" autocomplete="off" value={fishKey} oninput={e=>{fishKey=e.currentTarget.value; if(fishKey.trim())localStorage.setItem('fish.key',fishKey.trim());else localStorage.removeItem('fish.key')}} /></div>
              <FishVoiceSearch apiKey={fishKey} bind:voice={fishId} />
              <div><label for="fish-id" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">Voice ID</label><input id="fish-id" class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]" bind:value={fishId} placeholder={i18n.t.voiceTools.defaultVoice} /></div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div><label for="fish-model" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.model}</label>
                <SowSelect id="fish-model" bind:value={fishModel} options={['s3-pro','s3-pro-free','s2.1-pro','s2-pro','drama-3','s1'].map(value=>({value,label:value==='s3-pro-free'?value+(i18n.t.voiceTools.testing):value}))}/></div>
                <div><label for="fish-speed" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.speed} · {fishSpeed.toFixed(2)}×</label>
                <input id="fish-speed" class="w-full accent-[var(--accent)] cursor-pointer" type="range" min="0.5" max="2" step="0.05" bind:value={fishSpeed}/></div>
              </div>
            </section>
          {:else if activeEngine === 'Pocket TTS'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3">
              <strong class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.cloning} · EN</strong>
              <p class="text-white/60">{i18n.t.voiceTools.sampleHint}</p>
              {#if !isPackReady('pocket-en')}
                <button class="text-left text-[var(--accent)]" onclick={()=>showModels=true}>{i18n.t.voiceTools.download}</button>
              {/if}
              <div class="flex gap-2 flex-wrap">
                <label class="px-3 py-2 bg-white/10 rounded-xl cursor-pointer hover:bg-white/15">
                  {i18n.t.voiceTools.chooseFile}
                  <input class="hidden" type="file" accept="audio/*" disabled={pocketBusy || !!recorder} onchange={e=>{const file=e.currentTarget.files?.[0];if(file)void importClip(file);e.currentTarget.value='';}} />
                </label>
                <button class="px-3 py-2 bg-white/10 rounded-xl disabled:opacity-40 hover:bg-white/15" disabled={pocketBusy} onclick={recordClip}>{recorder ? (i18n.t.voiceTools.stop) : (i18n.t.voiceTools.record)}</button>
                {#if pocketId}
                  <button class="px-3 py-2 rounded-xl text-red-300 bg-red-400/10" onclick={removeClip}>{i18n.t.voiceTools.deleteSample}</button>
                {/if}
              </div>
              {#if clipUrl}<audio controls src={clipUrl} class="w-full"></audio>{/if}
              {#if pocketId}<p class="text-emerald-300">{i18n.t.voiceTools.sampleReady} · {pocketId.slice(0,8)}</p>{/if}
              {#if pocketError}<p class="text-amber-300">{pocketError}</p>{/if}
            </div>
          {:else if activeEngine === 'Kokoro'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-2">
              <label for="kokoro-version" class="font-bold text-white/60 uppercase tracking-wider text-[10px]">{t.engines.kokoro.version}</label>
              <SowSelect id="kokoro-version" value={kokoroPack} onchange={switchKokoro} options={[
                {value:'kokoro-en', label:t.engines.kokoro.original},
                {value:'kokoro-ru', label:t.engines.kokoro.russian}
              ]}/>
              <label for="kokoro-speaker-select" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                {t.engines.kokoro.speakerLabel}
              </label>
              <SowSelect
                id="kokoro-speaker-select"
                bind:value={kokoroVoice}
                options={kokoroOptions}
              />
            </div>
            <div class="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.025] p-3">
              <span class="text-[11px] font-semibold {isPackReady(kokoroPack) ? 'text-emerald-300' : 'text-amber-300'}">
                {kokoroPack} · {packsLoading ? '…' : isPackReady(kokoroPack) ? t.models.ready : t.models.missing}
              </span>
              {#if downloadingId === kokoroPack}
                <button type="button" class="text-[var(--accent)]" onclick={cancelDownload}>{t.cancel} · {packProgress[kokoroPack] ?? 0}%</button>
              {:else if !isPackReady(kokoroPack)}
                <button type="button" class="text-[var(--accent)] disabled:opacity-40" disabled={!!downloadingId} onclick={() => downloadPack(kokoroPack)}>
                  {t.models.download} · {packById.get(kokoroPack)?.sizeApproxMb} MB
                </button>
              {/if}
            </div>
            <p class="text-white/60 text-[11px] leading-relaxed">{russianKokoro ? t.engines.kokoro.ruNote : t.engines.kokoro.englishNote}</p>
            {#if !russianKokoro && !espeakFound}
              <button type="button" class="text-left text-[var(--accent)]" disabled={!!downloadingId} onclick={downloadEspeak}>{t.engines.piper.espeakDownload}</button>
            {/if}
          {:else if activeEngine === 'Piper'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-2">
              <label for="piper-speaker-select" class="block font-bold text-white/60 uppercase tracking-wider mb-1 text-[10px]">
                {t.engines.piper.speakerLabel}
              </label>
              <SowSelect
                id="piper-speaker-select"
                bind:value={piperVoice}
                options={piperOptions}
              />
            </div>
            <p class="text-amber-300/80 text-[11px] leading-relaxed">{t.engines.piper.weightsHint}</p>
            <p class="text-[11px] leading-relaxed {espeakFound ? 'text-emerald-300/70' : 'text-white/40'}">
              {t.engines.piper.espeakNotice}{espeakFound ? `: ${espeakPath}` : ''}
            </p>
            {#if !espeakFound}
              {@const espeakBusy = downloadingId === 'espeak-ng-data'}
              {@const espeakPct = packProgress['espeak-ng-data'] ?? 0}
              <div class="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-2.5">
                <p class="text-white/40 text-[11px] leading-relaxed">{t.engines.piper.espeakGplNote}</p>
                {#if espeakBusy}
                  <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div class="h-full bg-[var(--accent)] transition-all" style="width: {espeakPct}%"></div>
                  </div>
                {/if}
                <div class="flex items-center gap-2">
                  {#if espeakBusy}
                    <button
                      type="button"
                      onclick={() => void cancelDownload()}
                      class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-bold cursor-pointer text-xs"
                    >
                      <span>{t.cancel} ({espeakPct}%)</span>
                    </button>
                  {:else}
                    <button
                      type="button"
                      onclick={() => void downloadEspeak()}
                      disabled={!!downloadingId}
                      class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-bold flex items-center gap-1.5 cursor-pointer text-xs disabled:opacity-40"
                    >
                      <Download class="w-3.5 h-3.5 text-sky-400" />
                      <span>{t.engines.piper.espeakDownload}</span>
                    </button>
                  {/if}
                </div>
              </div>
            {/if}
          {:else if activeEngine === 'Custom'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3.5">
              <div>
                <label for="custom-base-url" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                  {t.engines.custom.baseUrlLabel}
                </label>
                <input
                  id="custom-base-url"
                  type="text"
                  value={usingShared ? sharedUrl : customBaseUrl}
                  readonly={usingShared}
                  oninput={(e) => customBaseUrl = e.currentTarget.value}
                  placeholder={t.engines.custom.baseUrlPlaceholder}
                  class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                />
                <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  {#if sharedUrl}
                    <label class="flex items-center gap-2 text-white/85">
                      <input type="checkbox" checked={usingShared} disabled={!!customApiKey}
                        onchange={(e) => {
                          usingShared = e.currentTarget.checked;
                          customBaseUrl = usingShared ? '' : sharedUrl;
                        }} />
                      {t.engines.custom.useDefault}
                    </label>
                  {/if}
                  {#if customBaseUrl.trim() && customBaseUrl.trim() !== sharedUrl}
                    <button type="button" class="font-bold text-[var(--accent)] hover:underline"
                      onclick={() => changeDefaultUrl(customBaseUrl)}>
                      {sharedUrl ? t.engines.custom.replaceDefault : t.engines.custom.makeDefault}
                    </button>
                  {/if}
                  {#if sharedUrl}
                    <button type="button" class="ml-auto text-white/60 hover:text-red-300"
                      onclick={() => changeDefaultUrl('')}>{t.engines.custom.removeDefault}</button>
                  {/if}
                </div>
                {#if sharedUrl && !usingShared}
                  <div class="mt-2 break-all text-xs text-[var(--accent)]">{sharedUrl}</div>
                {/if}
                <p class="mt-1.5 text-xs leading-relaxed text-white/55">{t.engines.custom.sharedHint}</p>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label for="custom-model" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                    {t.engines.custom.modelLabel}
                  </label>
                  <input
                    id="custom-model"
                    type="text"
                    bind:value={customModel}
                    placeholder={t.engines.custom.modelPlaceholder}
                    class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label for="custom-voice" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                    {t.engines.custom.voiceLabel}
                  </label>
                  <input
                    id="custom-voice"
                    type="text"
                    bind:value={customVoice}
                    placeholder={t.engines.custom.voicePlaceholder}
                    class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              <div>
                <label for="custom-key" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                  {t.engines.custom.apiKeyLabel}
                </label>
                <div class="relative">
                  <input
                    id="custom-key"
                    type={showCustomKey ? 'text' : 'password'}
                    value={customApiKey}
                    oninput={(e) => {
                      if (usingShared && e.currentTarget.value) {
                        customBaseUrl = sharedUrl;
                        usingShared = false;
                      }
                      customApiKey = e.currentTarget.value;
                    }}
                    class="w-full h-10 px-3 pr-10 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onclick={() => showCustomKey = !showCustomKey}
                    class="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                  >
                    {#if showCustomKey}<EyeOff class="w-4 h-4" />{:else}<Eye class="w-4 h-4" />{/if}
                  </button>
                </div>
                <p class="mt-1.5 text-xs text-white/55">{t.engines.custom.keyHint}</p>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label for="custom-format" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                    {t.engines.custom.formatLabel}
                  </label>
                  <SowSelect id="custom-format" bind:value={customFormat} options={customFormatOptions} />
                </div>
                <div>
                  <label for="custom-speed" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                    {t.engines.custom.speedLabel}: {Number(customSpeed).toFixed(2)}
                  </label>
                  <input id="custom-speed" type="range" min="0.25" max="4" step="0.05" bind:value={customSpeed} class="w-full accent-[var(--accent)] cursor-pointer" />
                </div>
              </div>
              <div>
                <label for="custom-instructions" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                  {t.engines.custom.instructionsLabel}
                </label>
                <input
                  id="custom-instructions"
                  type="text"
                  bind:value={customInstructions}
                  placeholder={t.engines.custom.instructionsPlaceholder}
                  class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                />
              </div>
              <p class="text-white/40 text-[11px] leading-relaxed">{t.engines.custom.hint}</p>
            </div>
          {:else if activeEngine === 'AllTalk-Server'}
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3.5">
              <div>
                <label for="alltalk-url" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                  {t.engines.alltalk.serverUrlLabel}
                </label>
                <input
                  id="alltalk-url"
                  type="text"
                  bind:value={alltalkUrl}
                  placeholder="http://127.0.0.1:7851"
                  class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label for="alltalk-voice" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                  {t.engines.alltalk.voiceLabel}
                </label>
                <input
                  id="alltalk-voice"
                  type="text"
                  bind:value={alltalkVoice}
                  placeholder={t.engines.alltalk.voicePlaceholder}
                  class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-white outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label for="alltalk-lang" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">
                  {t.engines.alltalk.langLabel}
                </label>
                <SowSelect id="alltalk-lang" bind:value={alltalkLang} options={alltalkLangOptions} />
              </div>
              <p class="text-white/40 text-[11px] leading-relaxed">{t.engines.alltalk.hint}</p>
            </div>
          {/if}
          {#if !showModels && activeEngine !== 'Nothing'}
            <section class="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3.5">
              {#if ['Piper','Supertonic','Kokoro','Pocket TTS'].includes(activeEngine)}
                <div><label for="tts-device" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.ttsDevice}</label>
                <SowSelect id="tts-device" value={settingsStore.system.voiceConfig.tts} options={devices} onchange={v=>setDevice('tts',v)}/></div>
              {/if}
              {#if rvcFile}
                <div><label for="rvc-device" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.rvcDevice}</label>
                <SowSelect id="rvc-device" value={settingsStore.system.voiceConfig.rvc} options={devices} onchange={v=>setDevice('rvc',v)}/></div>
              {/if}
              <div><label for="rvc-voice" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">RVC · {i18n.t.voiceTools.conversion}</label>
              <SowSelect id="rvc-voice" bind:value={rvcFile} options={[
                {value: '', label: i18n.t.voiceTools.off},
                ...rvcModels.map(m => ({value: m.id, label: m.name + (m.index_path ? ' + index' : '')}))
              ]} /></div>
              {#if rvcFile}
                {#if !isPackReady('rvc-contentvec') || !isPackReady('rvc-rmvpe')}
                  <button type="button" class="text-left text-[var(--accent)] text-[11px]" onclick={()=>showModels=true}>{i18n.t.voiceTools.downloadRvc}</button>
                {/if}
                {#if !rvcModels.some(m=>m.id===rvcFile)}
                  <p class="text-amber-300">{i18n.t.voiceTools.unavailable} · {rvcFile}</p>
                {/if}
                <label class="flex items-center gap-2"><input type="checkbox" bind:checked={rvcStrict} />{i18n.t.voiceTools.strict}</label>
                <div><label for="rvc-pitch" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.pitch} · {pitch}</label>
                  <input id="rvc-pitch" class="w-full accent-[var(--accent)] cursor-pointer disabled:opacity-40" type="range" min="-12" max="12" step="1" bind:value={pitch} /></div>
                <div><label for="rvc-indexRate" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.indexRate} · {indexRate}</label>
                  <input id="rvc-indexRate" class="w-full accent-[var(--accent)] cursor-pointer disabled:opacity-40" type="range" min="0" max="1" step="0.05" disabled={!rvcModels.find(m=>m.id===rvcFile)?.index_path} bind:value={indexRate} /></div>
                <div><label for="rvc-protect" class="block font-bold text-white/60 uppercase tracking-wider mb-1.5 text-[10px]">{i18n.t.voiceTools.protect} · {protect}</label>
                  <input id="rvc-protect" class="w-full accent-[var(--accent)] cursor-pointer disabled:opacity-40" type="range" min="0" max="0.5" step="0.01" bind:value={protect} /></div>
              {/if}
              <p class="text-white/40 text-[11px] leading-relaxed">{i18n.t.voiceTools.folderHint}</p>
            </section>
          {/if}
        </div>
        <div class="h-16 px-6 border-t border-white/10 flex items-center justify-between shrink-0 bg-black/20">
          {#if !showModels && activeEngine !== 'Nothing'}
            <div class="flex items-center gap-4 min-w-0">
              <div class="flex items-center gap-2 min-w-0" aria-label={t.volumeLabel} use:tooltip={{ text: t.volumeLabel, position: 'top' }}>
                <Volume2 class="w-4 h-4 text-[var(--accent)] shrink-0" />
                <input
                  id="tts-volume"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  bind:value={ttsVolume}
                  class="w-24 md:w-32 accent-[var(--accent)] cursor-pointer"
                />
                <span class="text-[11px] font-mono text-white/60 shrink-0 w-8 text-right">
                  {Math.round(Number(ttsVolume) || 0)}%
                </span>
              </div>
              <button
                type="button"
                class:opacity-40={!isPreviewing && activeEngine === 'Kokoro' && !kokoroReady}
                disabled={!isPreviewing && activeEngine === 'Kokoro' && !kokoroReady}
                onclick={handlePreviewVoice}
                class="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 font-bold flex items-center gap-1.5 cursor-pointer text-xs text-white transition-colors"
                use:tooltip={{ text: t.previewTitle, position: 'top' }}
              >
                {#if isPreviewing}
                  <Square class="w-3.5 h-3.5 text-rose-400 fill-current" />
                  <span>{t.previewStop}</span>
                {:else}
                  <Play class="w-3.5 h-3.5 text-[var(--accent)] fill-current" />
                  <span>{t.previewPlay}</span>
                {/if}
              </button>
            </div>
          {:else}
            <div></div>
          {/if}
          <div class="flex items-center gap-3">
            <button
              type="button"
              onclick={() => dialogStore.closeModal()}
              class="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 transition-colors cursor-pointer text-xs"
            >
              {t.cancel}
            </button>
            {#if !showModels}
              <button
                type="button"
                onclick={saveSettings}
                class="h-10 px-6 rounded-xl glass-button-primary font-bold flex items-center gap-2 cursor-pointer text-xs shadow-lg"
              >
                <Check class="w-4 h-4" />
                <span>{t.saveSelection}</span>
              </button>
            {/if}
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}
