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
        isGpsLive: false,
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

/**
 * Returns the last verified real GPS fix from localStorage when available, or null.
 * Never returns hardcoded default coordinates.
 */
export function getInitialPresentGps(): LiveGpsCoords | null {
  return getStoredLiveGps();
}

/**
 * Resolves live browser GPS coordinates first, falling back only to the last verified
 * real GPS fix in localStorage (for offline reloads), or null if no GPS fix exists.
 */
export function resolvePresentGps(options?: {
  timeoutMs?: number;
}): Promise<LiveGpsCoords | null> {
  const timeoutMs = options?.timeoutMs ?? 4500;
  const cached = getStoredLiveGps();

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(cached);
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
        resolve(cached);
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10000 }
    );
  });
}
