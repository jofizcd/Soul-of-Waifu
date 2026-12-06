export interface EditorImagegenTranslations {
  back: string;
  backTitle: string;
  title: string;
  subtitle: string;
  enabledOn: string;
  enabledOff: string;
  autoGenerateLabel: string;
  autoGenerateHint: string;
  save: string;
  saved: string;
  resetBtn: string;
  resetHint: string;
  connTitle: string;
  providerLabel: string;
  apiUrlLabel: string;
  apiUrlA1111Hint: string;
  apiUrlComfyHint: string;
  checkpointLabel: string;
  checkpointPh: string;
  checkpointA1111Hint: string;
  workflowLabel: string;
  workflowPh: string;
  workflowPick: string;
  workflowPickTitle: string;
  workflowHint: string;
  apiKeyLabel: string;
  apiKeyPh: string;
  vramWarning: string;
  promptsTitle: string;
  prefixLabel: string;
  negativeLabel: string;
  promptInstructionsTitle: string;
  paramsTitle: string;
  widthLabel: string;
  heightLabel: string;
  stepsLabel: string;
  samplerLabel: string;
  samplerPh: string;
  samplerHint: string;
  cfgLabel: string;
  dimsNote: string;
  testTitle: string;
  testPh: string;
  testBtn: string;
  generating: string;
  statusIdle: string;
  statusFailed: string;
  testImageAlt: string;
  testEmpty: string;
  galleryTitle: string;
  galleryEmpty: string;
  galleryRefresh: string;
  galleryDelete: string;
  galleryDeleteConfirm: string;
  galleryCount: string;
  lastImagePromptTitle: string;
  lastLlmRequestTitle: string;
  promptRequestSystemLabel: string;
  promptRequestInputLabel: string;
  toastSection: string;
  toastSaved: string;
  toastReset: string;
  toastNeedPrompt: string;
  toastEnableFirst: string;
  toastGenerated: string;
}
export const ruEditorImagegen: EditorImagegenTranslations = {
  back: 'Назад',
  backTitle: 'Вернуться к списку редакторов',
  title: 'Генерация изображений',
  subtitle: 'Генерация изображений через Automatic1111 и ComfyUI',
  enabledOn: 'Включена',
  enabledOff: 'Выключена',
  autoGenerateLabel: 'Создавать изображение после ответа персонажа',
  autoGenerateHint: 'Выполняет дополнительный запрос к LLM и запускает генератор после каждого нового ответа; может увеличить нагрузку на VRAM.',
  save: 'Сохранить',
  saved: 'Сохранено!',
  resetBtn: 'Сбросить',
  resetHint: 'Вернуть рецепт генерации к значениям по умолчанию (подключение не трогаем)',
  connTitle: 'Подключение и модель',
  providerLabel: 'Провайдер',
  apiUrlLabel: 'API URL (локальные серверы)',
  apiUrlA1111Hint: 'Адрес Automatic1111. Стандартный порт WebUI — 7860.',
  apiUrlComfyHint: 'Адрес ComfyUI. Стандартный порт — 8188.',
  checkpointLabel: 'Модель / Checkpoint',
  checkpointPh: 'Например: pony, animagineXL, flux1-schnell...',
  checkpointA1111Hint: 'Automatic1111 использует checkpoint, выбранный в его WebUI.',
  workflowLabel: 'API workflow (ComfyUI)',
  workflowPh: 'Путь к workflow_api.json или JSON из File → Export Workflow (API)',
  workflowPick: 'Выбрать файл',
  workflowPickTitle: 'Выберите workflow, экспортированный как API (JSON)',
  workflowHint: 'Можно указать путь к файлу или вставить JSON. Нужен формат File → Export Workflow (API); обычный Save (UI-формат) не подходит.',
  apiKeyLabel: 'API-ключ',
  apiKeyPh: 'Введите API-ключ сервиса…',
  vramWarning: 'Automatic1111/ComfyUI и локальная LLM используют одну видеопамять. Автогенерация может замедлить чат или привести к нехватке VRAM; на видеокартах с памятью менее 12 ГБ используйте меньшее разрешение или отключите автогенерацию.',
  promptsTitle: 'Шаблоны промптов',
  prefixLabel: 'Префикс (добавляется всегда)',
  negativeLabel: 'Негативный промпт',
  promptInstructionsTitle: 'Инструкция LLM для промпта изображения',
  paramsTitle: 'Параметры генерации',
  widthLabel: 'Ширина',
  heightLabel: 'Высота',
  stepsLabel: 'Шаги',
  samplerLabel: 'Сэмплер',
  samplerPh: 'Euler a',
  samplerHint: 'Должен совпадать с сэмплером в WebUI. Для Flux/SD3 нужны свои: обычно Euler и CFG ~1.0, иначе выйдет каша.',
  cfgLabel: 'CFG',
  dimsNote: 'Разрешение автоматически округляется до кратных 64 px.',
  testTitle: 'Тестовая генерация',
  testPh: 'Промпт для теста: 1girl, standing in rain...',
  testBtn: 'Тест',
  generating: 'Генерация…',
  statusIdle: 'Готово',
  statusFailed: 'Ошибка генерации',
  testImageAlt: 'Сгенерированное изображение',
  testEmpty: 'Здесь появится результат генерации',
  galleryTitle: 'Галерея сгенерированных изображений',
  galleryEmpty: 'Пока нет сгенерированных изображений для этого персонажа.',
  galleryRefresh: 'Обновить галерею',
  galleryDelete: 'Удалить изображение',
  galleryDeleteConfirm: 'Удалить это изображение из галереи? Файл будет удалён с диска.',
  galleryCount: 'Изображений: {n}',
  lastImagePromptTitle: 'Позитивный промпт, отправленный генератору',
  lastLlmRequestTitle: 'Последний запрос к LLM для составления промпта',
  promptRequestSystemLabel: 'Системная инструкция',
  promptRequestInputLabel: 'Описание персонажа и сцена',
  toastSection: 'Image Generation',
  toastSaved: 'Настройки генерации изображений сохранены',
  toastReset: 'Рецепт генерации сброшен к значениям по умолчанию',
  toastNeedPrompt: 'Введите тестовый промпт',
  toastEnableFirst: 'Включите генерацию чекбоксом выше',
  toastGenerated: 'Изображение сгенерировано'
};
export const enEditorImagegen: EditorImagegenTranslations = {
  back: 'Back',
  backTitle: 'Back to the editors list',
  title: 'Image generation',
  subtitle: 'Image generation via Automatic1111 and ComfyUI',
  enabledOn: 'Enabled',
  enabledOff: 'Disabled',
  autoGenerateLabel: 'Generate an image after character replies',
  autoGenerateHint: 'Makes one extra LLM request and starts image generation after each new character reply; GPU memory use may increase.',
  save: 'Save',
  saved: 'Saved!',
  resetBtn: 'Reset',
  resetHint: 'Restore default generation recipe (connection untouched)',
  connTitle: 'Connection & model',
  providerLabel: 'Provider',
  apiUrlLabel: 'API URL (local servers)',
  apiUrlA1111Hint: 'Automatic1111 address. The standard WebUI port is 7860.',
  apiUrlComfyHint: 'ComfyUI address. The standard port is 8188.',
  checkpointLabel: 'Model / Checkpoint',
  checkpointPh: 'E.g.: pony, animagineXL, flux1-schnell...',
  checkpointA1111Hint: 'Automatic1111 uses the checkpoint selected in its WebUI.',
  workflowLabel: 'API workflow (ComfyUI)',
  workflowPh: 'Path to workflow_api.json or JSON from File → Export Workflow (API)',
  workflowPick: 'Choose file',
  workflowPickTitle: 'Choose a workflow exported in API format (JSON)',
  workflowHint: 'A file path and pasted JSON both work. Use File → Export Workflow (API); a normal Save (UI format) is rejected.',
  apiKeyLabel: 'API key',
  apiKeyPh: 'Enter the service API key…',
  vramWarning: 'Automatic1111/ComfyUI and a local LLM share GPU memory. Automatic generation can slow chat or exhaust VRAM; on GPUs with less than 12 GB, use a lower resolution or turn off automatic generation.',
  promptsTitle: 'Prompt templates',
  prefixLabel: 'Prefix (always prepended)',
  negativeLabel: 'Negative prompt',
  promptInstructionsTitle: 'LLM image-prompt instruction',
  paramsTitle: 'Generation parameters',
  widthLabel: 'Width',
  heightLabel: 'Height',
  stepsLabel: 'Steps',
  samplerLabel: 'Sampler',
  samplerPh: 'Euler a',
  samplerHint: 'Must match a sampler in the WebUI. Flux/SD3 need their own: usually Euler with CFG ~1.0, otherwise the output is mush.',
  cfgLabel: 'CFG',
  dimsNote: 'Resolution is automatically rounded to multiples of 64 px.',
  testTitle: 'Test generation',
  testPh: 'Test prompt: 1girl, standing in rain...',
  testBtn: 'Test',
  generating: 'Generating…',
  statusIdle: 'Ready',
  statusFailed: 'Generation failed',
  testImageAlt: 'Generated image',
  testEmpty: 'The generation result will appear here',
  galleryTitle: 'Generated image gallery',
  galleryEmpty: 'No generated images for this character yet.',
  galleryRefresh: 'Refresh gallery',
  galleryDelete: 'Delete image',
  galleryDeleteConfirm: 'Delete this image from the gallery? The file will be removed from disk.',
  galleryCount: 'Images: {n}',
  lastImagePromptTitle: 'Positive prompt sent to the image backend',
  lastLlmRequestTitle: 'Last LLM request used to compose a prompt',
  promptRequestSystemLabel: 'System instruction',
  promptRequestInputLabel: 'Character description and scene',
  toastSection: 'Image Generation',
  toastSaved: 'Image generation settings saved',
  toastReset: 'Generation recipe reset to defaults',
  toastNeedPrompt: 'Enter a test prompt',
  toastEnableFirst: 'Enable generation with the checkbox above',
  toastGenerated: 'Image generated'
};
