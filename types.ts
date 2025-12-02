export interface Scene {
  id: string;
  narration: string;
  visualPrompt: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDuration?: number;
  manualDuration?: number; // User defined duration in seconds
  isGeneratingImage?: boolean;
  isGeneratingAudio?: boolean;
  error?: string;
}

export interface VideoMetadata {
  title: string;
  description: string;
  hashtags: string[];
}

export enum AppView {
  SCRIPT = 'SCRIPT',
  SCENES = 'SCENES',
  METADATA = 'METADATA',
  MUSIC = 'MUSIC',
  MEDIA = 'MEDIA'
}

export enum ImageStyle {
  CINEMATIC = 'Cinematic',
  ANIME = 'Anime',
  DIGITAL_ART = 'Digital Art',
  PHOTOREALISTIC = 'Photorealistic',
  WATERCOLOR = 'Watercolor',
  CYBERPUNK = 'Cyberpunk',
  COMIC_BOOK = 'Comic Book',
  DOCUMENTARY_MILITARY_BR = 'Documental Militar BR',
  VINTAGE_BW = 'Vintage B&W'
}

export type ImageModelType = 'standard' | 'pro';

export enum SubtitleStyle {
  MODERN = 'Modern',
  KARAOKE = 'Karaoke',
  CLASSIC = 'Classic',
  MINIMAL = 'Minimal'
}

export enum NarrativeTone {
  NEUTRAL = 'Neutro',
  PROFESSIONAL = 'Profissional',
  HUMOROUS = 'Engraçado',
  ENTHUSIASTIC = 'Entusiasmado',
  DRAMATIC = 'Dramático',
  EDUCATIONAL = 'Educativo'
}

export type Pace = 'normal' | 'dynamic' | 'frenetic' | 'auto';

export interface VoiceOption {
  name: string;
  gender: 'Male' | 'Female';
  description: string;
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  { name: 'Puck', gender: 'Male', description: 'Suave e Natural (Narrativa Geral)' },
  { name: 'Charon', gender: 'Male', description: 'Grave e Profundo (Documentários)' },
  { name: 'Fenrir', gender: 'Male', description: 'Intenso e Energético (Promo)' },
  { name: 'Kore', gender: 'Female', description: 'Calma e Relaxante (Meditação/Explicação)' },
  { name: 'Aoede', gender: 'Female', description: 'Elegante e Formal (Corporativo)' },
  { name: 'Zephyr', gender: 'Female', description: 'Amigável e Empática (Histórias)' },
];

export const STOCK_MUSIC = [
  { id: 'chill', name: 'Chill Lo-Fi', url: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3' },
  { id: 'upbeat', name: 'Upbeat Pop', url: 'https://cdn.pixabay.com/download/audio/2022/01/18/audio_d63f0a1d77.mp3' },
  { id: 'cinematic', name: 'Cinematic Ambient', url: 'https://cdn.pixabay.com/download/audio/2022/03/24/audio_07017d65a4.mp3' }
];