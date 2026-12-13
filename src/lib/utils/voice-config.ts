export const defaultVoiceConfig = {
  tts:'auto', stt:'auto', rvc:'auto', threads:2, silence:800, native:true, interrupt:true
};
export type VoiceConfig = typeof defaultVoiceConfig;
export function voiceConfig(raw?: Partial<VoiceConfig>): VoiceConfig {
  const provider = (s?:string) => s && ['auto','cpu','cuda','directml','coreml'].includes(s) ? s : 'auto';
  return {
    tts:provider(raw?.tts), stt:provider(raw?.stt), rvc:provider(raw?.rvc),
    threads:[1,2,4,8].includes(Number(raw?.threads)) ? Number(raw?.threads) : 2,
    silence:[450,800,1200].includes(Number(raw?.silence)) ? Number(raw?.silence) : 800,
    native:raw?.native !== false, interrupt:raw?.interrupt !== false
  };
}
