export const ttsRuntimeRu = {
  voiceTitle: 'Озвучка',
  backendFailed: (error: string) =>
    `Озвучка движком не удалась (${error}) — звучит системный голос.`,
};

export const ttsRuntimeEn = {
  voiceTitle: 'Voice',
  backendFailed: (error: string) =>
    `Engine voice failed (${error}) — falling back to the system voice.`,
};
