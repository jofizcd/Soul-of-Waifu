import { ambientPlay, ambientStop, ambientSetVolume, ambientSetOutput, ambientListTracks, ambientGetStatus } from '../ipc';
import type { AmbientTrackInfo } from '../types/contracts';
class AmbientStore {
  isPlaying = $state<boolean>(false);
  currentTrack = $state<string | null>(null);
  volume = $state<number>(0.75);
  tracks = $state<AmbientTrackInfo[]>([]);
  constructor() {
    this.init();
  }
  async init() {
    try {
      this.tracks = await ambientListTracks();
      const status = await ambientGetStatus();
      if (status) {
        this.isPlaying = status.is_playing;
        this.currentTrack = status.current_track;
        this.volume = status.volume;
      }
    } catch (err) {
      console.warn('[AmbientStore] Init error:', err);
    }
  }
  clampVolume(val: number): number {
    const norm = val > 1.0 ? val / 100.0 : val;
    return Math.max(0.0, Math.min(1.0, norm));
  }
  async play(trackName: string, volume?: number, outputDevice?: string) {
    const vol = volume !== undefined ? this.clampVolume(volume) : this.volume;
    const prevTrack = this.currentTrack;
    const wasPlaying = this.isPlaying;
    this.isPlaying = true;
    this.currentTrack = trackName;
    this.volume = vol;
    try {
      if (outputDevice !== undefined) {
        try {
          await ambientSetOutput(outputDevice);
        } catch (err) {
          console.warn('[AmbientStore] output routing failed, playing on default:', err);
        }
      }
      await ambientPlay(trackName, vol);
    } catch (err) {
      this.isPlaying = wasPlaying;
      this.currentTrack = prevTrack;
      console.warn('[AmbientStore] play failed:', err);
      throw err;
    }
  }
  async stop() {
    this.isPlaying = false;
    await ambientStop();
  }
  async setVolume(volume: number) {
    const clamped = this.clampVolume(volume);
    this.volume = clamped;
    await ambientSetVolume(clamped);
  }
  async refreshTracks() {
    this.tracks = await ambientListTracks();
  }
}
export const ambientStore = new AmbientStore();
