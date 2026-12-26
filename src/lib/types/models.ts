import type { GgufModelMetadata } from './contracts';
export interface LocalGgufModel {
  id: string;
  name: string;
  fileName: string;
  fullPath?: string;
  sizeBytes: number;
  sizeFormatted: string;
  quantization: string;
  isLoaded: boolean;
  isActive: boolean;
  estimatedVramGb: number;
  recommendedFor?: string;
  gguf?: GgufModelMetadata;
}
export interface RecommendedModel {
  hf_id: string;
  name: string;
  author: string;
  downloads: number;
  likes?: number;
  min_ram_gb: number;
  recommended_ram_gb: number;
  min_vram_gb: number;
  recommended_vram_gb: number;
  optimal_quant: string;
  description_ru: string;
  description_en: string;
  author_notes?: string;
  author_notes_en?: string;
  author_notes_ru?: string;
}
export interface HuggingFaceModelItem {
  id: string;
  author?: string;
  downloads?: number;
  likes?: number;
  lastModified?: string;
  pipeline_tag?: string;
  tags?: string[];
  description?: string;
}
export interface GgufFileInfo {
  fileName: string;
  sizeBytes: number;
  sizeFormatted: string;
  quantName: string;
  isRecommended: boolean;
  isHighQuality: boolean;
}
export interface StoredBenchmark {
  modelPath: string;
  fileName: string;
  quantization: string;
  ppS: number;
  ppStd: number;
  ppTest: string;
  tgS: number;
  tgStd: number;
  tgTest: string;
  backend: string;
  timestamp: number;
  gpuLayers: number;
}
export interface FavoriteRemoteModel {
  hf_id: string;
  name: string;
  author: string;
  downloads: number;
  likes?: number;
  optimal_quant?: string;
  description_ru?: string;
  description_en?: string;
  savedAt: number;
}
export interface ActiveDownload {
  modelId: string;
  fileName: string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  etaSeconds: number;
  statusText: string;
  isCancelled: boolean;
}
