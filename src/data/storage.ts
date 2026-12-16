import type { ClubStoreData, Modality } from '../types/club';
import { createEmptyYearLedger } from '../utils/calculations';

const LOGO_STORAGE_KEY = 'club_voleibol_logo_v1';

export const DEFAULT_LOGO_PATH =
  '/src/assets/images/club_volleyball_crest_1797421504934.jpg';
export const DEFAULT_YEAR = 2027;
export const DEFAULT_MODALITY: Modality = 'ACADEMIA';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyStoreData(): ClubStoreData {
  return {
    clubName: 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO',
    logoDataUrl: loadLocalLogo(),
    selectedYear: DEFAULT_YEAR,
    selectedModality: DEFAULT_MODALITY,
    modalities: {
      ACADEMIA: {
        [DEFAULT_YEAR]: createEmptyYearLedger(),
      },
      VACACIONES: {
        [DEFAULT_YEAR]: createEmptyYearLedger(),
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalLogo(): string | null {
  try {
    return window.localStorage.getItem(LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveLocalLogo(dataUrl: string | null): void {
  try {
    if (!dataUrl) {
      window.localStorage.removeItem(LOGO_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LOGO_STORAGE_KEY, dataUrl);
    }
  } catch {
    // Ignore storage quota errors
  }
}
