import { VVIT_CAMPUS } from '../config/vvitLocation';

const LIVE_GPS_STORAGE_KEY = 'vvit_live_gps_v1';

export interface LiveGpsCoords {
  lat: number;
  lng: number;
  accuracy?: number | null;
  isGpsLive: boolean;
}

export function getStoredLiveGps(): LiveGpsCoords | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIVE_GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveGpsCoords>;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      !Number.isNaN(parsed.lat) &&
      !Number.isNaN(parsed.lng)
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        accuracy: typeof parsed.accuracy === 'number' ? parsed.accuracy : null,
        isGpsLive: Boolean(parsed.isGpsLive),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveLiveGps(coords: LiveGpsCoords): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIVE_GPS_STORAGE_KEY, JSON.stringify(coords));
  } catch {
    // Ignore storage write errors
  }
}

export function getInitialPresentGps(fallback = VVIT_CAMPUS): LiveGpsCoords {
  return (
    getStoredLiveGps() ?? {
      lat: fallback.lat,
      lng: fallback.lng,
      accuracy: null,
      isGpsLive: false,
    }
  );
}

/**
 * Resolves the browser's live present GPS coordinates first, falling back to the
 * last verified GPS fix in localStorage (so offline reloads preserve real position),
 * and only using the regional anchor if GPS has never locked.
 */
export function resolvePresentGps(options?: {
  timeoutMs?: number;
  fallback?: { lat: number; lng: number };
}): Promise<LiveGpsCoords> {
  const timeoutMs = options?.timeoutMs ?? 4500;
  const cachedOrFallback =
    getStoredLiveGps() ??
    (options?.fallback
      ? { lat: options.fallback.lat, lng: options.fallback.lng, accuracy: null, isGpsLive: false }
      : { lat: VVIT_CAMPUS.lat, lng: VVIT_CAMPUS.lng, accuracy: null, isGpsLive: false });

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(cachedOrFallback);
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const live: LiveGpsCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          isGpsLive: true,
        };
        saveLiveGps(live);
        resolve(live);
      },
      () => {
        resolve(cachedOrFallback);
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10000 }
    );
  });
}
