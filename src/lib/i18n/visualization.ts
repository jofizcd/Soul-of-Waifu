export interface VisualizationTranslations {
  sowliveComingSoon: string;
  sowliveLoading: string;
  sowliveControls: string;
  sowliveReadFileFailed: string;
  sowliveEmptyModel: string;
  sowliveReadFolderFailed: string;
  sowliveNoModelJson: string;
  sowliveContextLost: string;
  sowliveCanvasAria: string;
  sowliveResizeLayer: string;
  sowliveRotateLayer: string;
  sowliveLoadTimeout: string;
  sowliveRetry: string;
  vrmLoading: string;
  vrmControls: string;
}
export const ruVisualization: VisualizationTranslations = {
  sowliveComingSoon: 'У персонажа ещё нет SoW Live аватара. Выберите его в профиле персонажа.',
  sowliveLoading: 'Загрузка аватара…',
  sowliveControls: 'Перетаскивание — двигать · колесо — масштаб · двойной клик — сброс',
  sowliveReadFileFailed: 'SoW Live: не смог прочитать файл ({err})',
  sowliveEmptyModel: 'SoW Live: пустой файл модели',
  sowliveReadFolderFailed: 'SoW Live: не смог прочитать папку модели ({err})',
  sowliveNoModelJson: 'SoW Live: в папке нет model.json',
  sowliveContextLost: 'SoW Live: контекст WebGL потерян — обновите страницу',
  sowliveCanvasAria: 'Интерактивный аватар SoW Live',
  sowliveResizeLayer: 'Изменить размер слоя',
  sowliveRotateLayer: 'Повернуть слой',
  sowliveLoadTimeout: 'Превью не загрузилось за 8 секунд. Попробуйте ещё раз.',
  sowliveRetry: 'Повторить',
  vrmLoading: 'Загрузка 3D модели…',
  vrmControls: 'ЛКМ — двигать • колесо — масштаб • ПКМ — вращать • 2×клик — сброс',
};
export const enVisualization: VisualizationTranslations = {
  sowliveComingSoon: 'This character has no SoW Live avatar yet. Pick one in the character profile.',
  sowliveLoading: 'Loading avatar…',
  sowliveControls: 'Drag to move · Wheel to zoom · Double-click to reset',
  sowliveReadFileFailed: 'SoW Live: could not read the file ({err})',
  sowliveEmptyModel: 'SoW Live: empty model file',
  sowliveReadFolderFailed: 'SoW Live: could not read the model folder ({err})',
  sowliveNoModelJson: 'SoW Live: no model.json in the folder',
  sowliveContextLost: 'SoW Live: WebGL context lost — reload the page',
  sowliveCanvasAria: 'Interactive SoW Live avatar',
  sowliveResizeLayer: 'Resize layer',
  sowliveRotateLayer: 'Rotate layer',
  sowliveLoadTimeout: 'The preview did not load within 8 seconds. Try again.',
  sowliveRetry: 'Retry',
  vrmLoading: 'Loading 3D model…',
  vrmControls: 'LMB — move • Wheel — zoom • RMB — rotate • Double-click — reset',
};
