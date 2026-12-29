export interface MainSettings {
  conversation_method?: string;
  stt_method?: string;
  sow_system_status?: boolean | string;
  emotions_method?: string;
  program_language?: number | string;
  input_device?: string | number;
  output_device?: string | number;
  translator?: string | number;
  target_language?: string | number;
  auto_translate?: boolean;
  context_size?: number;
  max_tokens?: number;
  temperature?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop_strings?: string;
  reasoning_mode?: boolean;
  reasoning_effort?: 'none' | 'low' | 'medium' | 'high' | string;
  soul_memory_reasoning_effort?: string;
  soul_stage_reasoning_effort?: string;
  ambient?: boolean;
  ambient_sound?: string;
  ambient_volume?: number;
  soul_memory?: boolean;
  local_llm?: string;
  gpu_layers?: number;
  server_endpoint?: string;
  compute_device?: string;
  gpu_backend?: string;
  kv_cache_type?: string;
  mlock_status?: boolean;
  flash_attention_status?: boolean;
  cpu_moe_layers?: number;
  llm_batch_size?: number;
  cpu_threads?: number;
  custom_args?: string;
  chat_template?: string;
  adv_sampling?: boolean;
  adaptive_p_enabled?: boolean;
  adaptive_target?: number;
  adaptive_decay?: number;
  top_n_sigma_enabled?: boolean;
  top_n_sigma?: number;
  min_p_enabled?: boolean;
  dyn_temp_enabled?: boolean;
  xtc_enabled?: boolean;
  top_k_enabled?: boolean;
  top_k?: number;
  repeat_enabled?: boolean;
  repeat_penalty?: number;
  repeat_last_n?: number;
  dry_penalty_last_n?: number;
  dry_enabled?: boolean;
  min_p?: number;
  dyn_temp_min?: number;
  dyn_temp_max?: number;
  xtc_probability?: number;
  xtc_threshold?: number;
  dry_multiplier?: number;
  dry_base?: number;
  dry_allowed_length?: number;
  llm_preset?: string;
  image_gen_enabled?: boolean;
  image_provider?: string;
  image_a1111_api_url?: string;
  image_comfyui_api_url?: string;
  image_auto_generate_after_reply?: boolean;
  image_api_url?: string;
  image_checkpoint?: string;
  comfyui_custom_workflow_path?: string;
  image_api_key?: string;
  image_prefix_prompt?: string;
  image_negative_prompt?: string;
  image_width?: number;
  image_height?: number;
  image_steps?: number;
  image_sampler?: string;
  image_cfg_scale?: number;
  chat_appearance?: {
    max_width?: number;
    font_size?: number;
  };
}
export interface UserPersona {
  id?: string;
  name?: string;
  user_name?: string;
  avatar?: string;
  user_avatar?: string;
  description?: string;
  user_description?: string;
  created_at?: string;
}
export interface SystemPromptPreset {
  styleSource?: 'examples' | 'auto' | 'custom' | 'off' | 'greeting';
  styleSample?: string;
  blockDescriptions?: Record<string, string>;
  previousPrompt?: string;
  templateVersion?: number;
  id?: string;
  name?: string;
  prompt?: string;
  content?: string;
  order?: string[];
}
export interface LorebookEntry {
  id?: string;
  uid?: number;
  name?: string;
  title?: string;
  keys?: string[];
  key?: string[];
  exclude_key?: string[];
  content?: string;
  enabled?: boolean;
  depth?: number;
  n_depth?: number;
  trigger_type?: 'keyword' | 'always_on' | 'random' | 'chain' | 'range' | string;
  semantic_trigger?: string;
  injection_behavior?: 'passive' | 'active' | string;
  sticky?: number;
  cooldown?: number;
  delay?: number;
  chain_delay?: number;
  chain_repeat?: boolean;
  probability?: number;
  min_msg?: number;
  max_msg?: number;
  depends_on?: number | string;
  keysecondary?: string[];
  selective?: boolean;
  selective_logic?: number;
  order?: number;
  match_whole_words?: boolean;
  case_sensitive?: boolean;
  use_regex?: boolean;
  constant?: boolean;
}
export interface SettingsData {
  main_settings: MainSettings;
  user_data: {
    default_persona: string;
    default_preset?: string;
    personas: Record<string, UserPersona>;
    presets: Record<string, SystemPromptPreset>;
    current_character_image?: string;
    lorebooks?: Record<string, LorebookEntry>;
    author_notes?: string;
    prompt_summary?: string;
    prompt_lounge?: string;
  };
}
export type ApiKeysData = Record<string, string>;
export interface CharacterIndexEntry {
  __shard__: string;
  character_avatar?: string;
}
export interface CharactersIndex {
  version: number;
  character_list: Record<string, CharacterIndexEntry>;
}
export interface MessageVariant {
  variant_id: string;
  text: string;
  thought?: string;
  created_at?: string;
}
export interface ShardMessageAttachment {
  name: string;
  kind: 'image' | 'file';
  mime?: string;
  ext?: string;
  size?: number;
  text?: string;
  truncated?: boolean;
  imageRef?: string;
  width?: number;
  height?: number;
  dataUrl?: string;
}
export interface ShardToolUse {
  args?: string;
  status?: string;
  name: string;
  ok: boolean;
}
export interface ShardChatMessage {
  message_id: string;
  sequence_number: number;
  author_name: string;
  is_user: boolean;
  current_variant_id: string;
  variants: MessageVariant[];
  thought?: string;
  emotion?: string;
  timestamp?: number;
  variables_state_before?: Record<string, any>;
  variables_state_snapshot?: Record<string, any>;
  attachments?: ShardMessageAttachment[];
  toolUses?: ShardToolUse[];
  extra?: Record<string, any>;
  translation?: {
    text: string;
    lang: string;
    engine: string;
  } | null;
  image?: string;
  image_prompt?: string;
  image_status?: 'generating' | 'failed';
  image_error?: string;
}
export interface ChatHistoryTurn {
  user: string;
  character: string;
}
export interface ChatAuthorNote {
  content: string;
  depth: number;
}
export type SowVariableOwner = 'character' | 'player' | 'shared';
export type SowVariableType =
  | 'int'
  | 'float'
  | 'bool'
  | 'list'
  | 'str'
  | 'string'
  | 'enum'
  | 'memo'
  | 'counter'
  | 'date';
export interface SowVariableSchema {
  id: string;
  name: string;
  type: SowVariableType;
  default: any;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  maxLen?: number;
  description?: string;
  prompt_template?: string;
  category?: string;
  owner?: SowVariableOwner;
  hidden_from_prompt?: boolean;
  hidden_from_hud?: boolean;
  use_effects?: Array<{ var: string; delta?: number; set?: any; item?: string }>;
  icon?: string;
}
export interface VariableHistoryEntry {
  msg_id: string;
  before: Record<string, any>;
  after: Record<string, any>;
  source: 'agent' | 'manual' | 'reset' | 'import';
  at: number;
}
export interface ShardChatSession {
  name: string;
  created_at: string;
  current_emotion: string;
  summary_text: string;
  last_summarized_sequence: number;
  chat_history: ChatHistoryTurn[];
  chat_content: Record<string, ShardChatMessage>;
  variables_state: Record<string, any>;
  item_metadata?: Record<string, any>;
  variable_history?: VariableHistoryEntry[];
  author_notes?: ChatAuthorNote | null;
  is_branch?: boolean;
  parent_chat_id?: string;
  fork_message_id?: string | null;
}
export interface CharacterShard {
  character_name?: string;
  character_avatar: string;
  character_title: string;
  character_description: string;
  character_personality: string;
  first_message: string;
  scenario: string;
  example_messages: string;
  alternate_greetings: string[];
  selected_persona: string;
  selected_system_prompt_preset: string;
  selected_lorebook: string;
  selected_lorebooks: string[];
  current_text_to_speech: string;
  voice_type?: string;
  custom_base_url?: string;
  custom_api_key?: string;
  custom_model?: string;
  custom_voice?: string;
  custom_response_format?: string;
  custom_speed?: number;
  custom_instructions?: string;
  alltalk_server_url?: string;
  alltalk_voice?: string;
  alltalk_lang?: string;
  supertonic_lang?: string;
  supertonic_sid?: number;
  supertonic_speed?: number;
  fish_model?: string;
  fish_speed?: number;
  tts_volume?: number;
  rvc_enabled?: boolean;
  rvc_strict?: boolean;
  rvc_file?: string;
  rvc_f0up_key?: number;
  rvc_index_rate?: number;
  rvc_protect?: number;
  current_sow_system_mode: string;
  expression_images_folder?: string;
  sowlive_model?: string;
  vrm_model_file?: string;
  vrm_motion_style?: string;
  conversation_method: string;
  character_information: string;
  sow_variables: SowVariableSchema[];
  created_at: string;
  current_chat: string;
  chats: Record<string, ShardChatSession>;
  last_opened?: string;
  tags?: string[];
  extensions?: Record<string, any>;
}
export interface TavernCardV2Data {
  name: string;
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;
  creator_notes?: string;
  character_version?: string;
  character_title?: string;
  tagline?: string;
  title?: string;
  system_prompt?: string;
  post_history_instructions?: string;
  tags?: string[];
  alternate_greetings?: string[];
  character_book?: {
    name?: string;
    description?: string;
    entries: Array<{
      keys: string[];
      content: string;
      enabled?: boolean;
      insertion_order?: number;
    }>;
  };
  extensions?: Record<string, any>;
}
export interface TavernCardV2Package {
  spec: 'chara_card_v2' | string;
  spec_version: '2.0' | string;
  data: TavernCardV2Data;
}
export interface ChubSearchResultItem {
  id?: string;
  full_path: string;
  name: string;
  avatar_url?: string;
  star_count: number;
  download_count: number;
  description: string;
  n_favorites?: number;
  n_tokens?: number;
  topics?: string[];
}
export interface ChubSearchResult {
  nodes: ChubSearchResultItem[];
  has_more: boolean;
  total_count: number;
}
export interface TagSuggestion {
  name: string;
  project_count: number;
  category?: string;
}
export interface BotbooruAccount {
  id?: number | null;
  username: string;
  show_nsfw: boolean;
  show_nsfl: boolean;
  use_tag_weights: boolean;
}
export interface BotbooruAuthResult {
  token: string;
  account: BotbooruAccount;
}
export interface SoulRegistryEntry {
  name: string;
  author: string;
  description: string;
  download_url: string;
}
export interface SoulRegistryResult {
  characters: SoulRegistryEntry[];
  from_cache: boolean;
}
export interface SharedLorebookEntry {
  name: string;
  author: string;
  description: string;
  entry_count: number;
  download_url: string;
}
export interface SharedLorebooksResult {
  lorebooks: SharedLorebookEntry[];
  from_cache: boolean;
}
export interface SharedSceneEntry {
  title: string;
  author: string;
  description: string;
  starting_location: string;
  download_url: string;
}
export interface SharedScenesResult {
  scenes: SharedSceneEntry[];
  from_cache: boolean;
}
export type {
  DangerClock,
  QuestStatus,
  QuestItem,
  StagePartyMember,
  SoulStageScene,
  InventoryItem,
  Beat,
  BeatStatus,
  Arc,
  LocationMapEntry,
  StageStartState,
  StageSessionState,
  StageActorState,
  StageNpc,
  StageRelation,
  StageLedgerEntry,
  StageSnapshot,
  StageChoice,
  PendingCheck,
  RollRecord,
  StageViewMode,
  TurnMode,
  StageDifficulty,
  ItemCategory,
} from '../stage/schema/contracts';
export interface AmbientTrackInfo {
  id: string;
  title: string;
  file_name: string;
  path: string;
  size_bytes: number;
}
export interface AmbientStatus {
  is_playing: boolean;
  current_track: string | null;
  volume: number;
}
export interface VrmServerStatus {
  is_running: boolean;
  host: string;
  port: number;
  url: string;
}
export type BackupGroupKey =
  | 'characters'
  | 'user_data'
  | 'api_keys'
  | 'soul_memory'
  | 'soul_stage'
  | 'avatars_cache'
  | 'media_assets'
  | 'chat_media'
  | 'character_assets'
  | 'tts_voices';
export interface SowPackManifest {
  schema_version: number;
  app_version: string;
  format: 'sowpack' | 'zip';
  created_at: string;
  contents: Partial<Record<BackupGroupKey, boolean>> & Record<string, boolean | undefined>;
  counts: Partial<Record<string, number>>;
}
export interface RestoreResult {
  applied: number;
  safety_snapshot: string;
  schema_version: number;
  app_version: string;
  restart_recommended: boolean;
  relocated?: number;
  migrated_steps?: string[];
  migration_notes?: string[];
}
export interface SafetySnapshotItem {
  id: string;
  filename: string;
  path: string;
  created_at: string;
  size_bytes: number;
  files_count: number;
}
export interface ImageGenRequest {
  provider?: string;
  prompt: string;
  prefix_prompt?: string;
  negative_prompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg_scale?: number;
  seed?: number;
  sampler_name?: string;
  api_url?: string;
  api_key?: string;
  checkpoint?: string;
  workflow_json?: string;
  override_params?: boolean;
  character_name: string;
  message_id?: string;
}
export interface ImageGenResponse {
  relative_path: string;
  full_path: string;
  byte_size: number;
  prompt_sent: string;
  provider: string;
  seed: number;
}
export interface VisualModelEntry {
  name: string;
  path: string;
  hasModel: boolean;
}
export interface GgufModelMetadata {
  modelName?: string;
  architecture?: string;
  quantization?: string;
  contextLength?: number;
  blockCount?: number;
  embeddingLength?: number;
  headCount?: number;
  headCountKv?: number;
  tokenizerType?: string;
  hasChatTemplate?: boolean;
  fileSize?: number;
  ggufVersion?: number;
}
export interface LocalGgufModelItem {
  id: string;
  fileName: string;
  fullPath: string;
  sizeBytes: number;
  sizeFormatted: string;
  quantization: string;
  isLoaded: boolean;
  gguf?: GgufModelMetadata;
}
export interface LocalServerLaunchConfig {
  modelPath: string;
  computeDevice: string;
  gpuBackend: string;
  gpuLayers: number;
  contextSize: number;
  enableFlashAttention: boolean;
  enableMlock: boolean;
  kvCacheType: string;
  microBatchSize: number;
  valueCacheType: string;
  promptBatchSize: number;
  cpuThreads: number;
  cpuMoeLayers: number; moeCacheMib?:number; moeCacheCpuShare?:number;
  chatTemplate: string;
  enableReasoningMode: boolean;
  reasoningEffort: string;
  draftModel: string;
  draftMax: number;
  mmprojPath: string;
  customArgs: string;
  port?: number;
  mainGpu?: number;
  tensorSplit?: string;
  isolateBackgroundSlots?: boolean;
}
export interface LocalServerStatus {
  launchArgs?: string[];
  status: 'stopped' | 'starting' | 'running' | 'error';
  pid?: number;
  port: number;
  activeModelPath?: string;
  gpuLayers: number;
  contextSize: number;
  errorMessage?: string;
  loadingStage?: string;
  reachable?: boolean;
  offloadedLayers?: number;
  totalLayers?: number;
  warningMessage?: string;
  promptProgress?: number;
  processedTokens?: number;
  stderrTail?: string;
  slotIsolationActive?: boolean;
  slotCount?: number;
}
export interface SseChatChunk {
  id: string;
  choices: Array<{
    delta: {
      content?: string;
      role?: string;
    };
    finish_reason: string | null;
  }>;
}
export interface WebServerStatus {
  is_running: boolean;
  host: string;
  port: number;
  token: string;
  local_ip: string;
  url: string;
  lan_ips?: string[];
}
export interface DiscordBotConfig {
  token: string;
  autoStart: boolean;
  allowedUserIds: string[];
  allowedGuildIds: string[];
  allowedChannelIds: string[];
  cooldownSeconds: number;
  defaultCharacter: string;
  channelBindings: Record<string, string>;
}
export interface DiscordBotStatus {
  state: 'stopped' | 'starting' | 'running' | 'error';
  botName?: string;
  botId?: string;
  guildCount: number;
  error?: string;
}
export interface DiscordIncomingEvent {
  channelId: string;
  guildId?: string;
  authorId: string;
  authorName: string;
  content: string;
  messageId: string;
  isDm: boolean;
  isInteraction: boolean;
  interactionId?: string;
  interactionToken?: string;
  characterName: string;
  attachments: string[];
}
export interface DiscordGuildInfo {
  id: string;
  name: string;
  icon?: string;
  owner: boolean;
  memberCount?: number;
  permissions?: string;
}
export interface DiscordChannelInfo {
  id: string;
  name: string;
  guildId?: string;
  kind: number;
  parentId?: string;
  topic?: string;
  position?: number;
}
export interface DiscordMemberInfo {
  id: string;
  username: string;
  globalName?: string;
  nickname?: string;
  avatar?: string;
  bot: boolean;
  roles: string[];
}
export interface DiscordMessageRecord {
  id: string;
  channelId: string;
  guildId?: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  content: string;
  isBot: boolean;
  characterName?: string;
  timestamp: number;
}
