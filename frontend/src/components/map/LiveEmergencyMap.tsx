import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { MapContainer, Marker, Popup, Circle, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  tileLayerOffline,
  downloadTile,
  saveTile,
  hasTile,
  getStorageLength,
  truncate,
  type TileLayerOffline,
  type TileInfo,
} from 'leaflet.offline';
import type { EmergencyIncident, Hospital, Ambulance, Responder } from '../../types';
import { useEmergencyStore } from '../../store/emergencyStore';
import { useSimulationStore } from '../../store/simulationStore';
import { VVIT_CAMPUS } from '../../config/vvitLocation';
import { getInitialPresentGps, resolvePresentGps, saveLiveGps } from '../../utils/liveGps';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Ambulance as AmbulanceIcon,
  UserCheck,
  Layers,
  Navigation,
  Crosshair,
  Download,
  Target,
  Trash2,
  Wifi,
  WifiOff,
  HardDrive,
} from 'lucide-react';

// Primary Anchor Coordinates (VVIT Campus, Nambur, Guntur District)
export const OSM_TEST_LOCATION = VVIT_CAMPUS;

// OpenStreetMap Standard Tile Layer Endpoint
// Validates that any configured URL contains proper OpenStreetMap {z}, {x}, and {y} coordinate placeholders.
// If missing, unconfigured, or accidentally pointing to a non-tile API endpoint, safely defaults to the official OpenStreetMap tile server.
export const getOsmTileEndpoint = (): string => {
  const envUrl = import.meta.env.VITE_MAP_TILE_URL;
  if (
    typeof envUrl === 'string' &&
    envUrl.trim().length > 0 &&
    envUrl.includes('{z}') &&
    envUrl.includes('{x}') &&
    envUrl.includes('{y}')
  ) {
    return envUrl.trim();
  }
  return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
};

export const OSM_TILE_ENDPOINT = getOsmTileEndpoint();

// High-Precision Vector Leaflet Markers (Self-contained SVG, avoids broken bundler asset URLs)
const createVectorIcon = (
  color: string,
  svgInner: string,
  isPulsing = false,
  isRoundedSquare = false
) => {
  const pulseHtml = isPulsing
    ? `<span class="absolute -inset-1 rounded-full opacity-75 animate-ping" style="background-color: ${color};"></span>`
    : '';
  const shapeClass = isRoundedSquare ? 'rounded-xl' : 'rounded-full';

  const html = `
    <div class="relative flex items-center justify-center cursor-pointer">
      ${pulseHtml}
      <div class="relative w-8 h-8 ${shapeClass} flex items-center justify-center text-white shadow-lg border-2 border-white" style="background-color: ${color};">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          ${svgInner}
        </svg>
      </div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'custom-leaflet-marker',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -20],
  });
};

// Distinct Red Marker for Emergency Incident: Dynamic Pulsing Beacon Alert
const emergencyIcon = createVectorIcon(
  '#DC2626',
  `<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/>`,
  true
);

// Hospital Marker: Clinical Cross Facility
const hospitalIcon = createVectorIcon(
  '#2563EB',
  `<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 7v10M7 12h10" stroke-width="2.6"/>`,
  false,
  true
);

// User Current GPS Location Marker: Cyan Radar Locator
const userLocationIcon = createVectorIcon(
  '#0284C7',
  `<circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>`,
  true
);

// Ambulance Fleet: Medical Transit Cruiser
const ambulanceIcon = createVectorIcon(
  '#D97706',
  `<path d="M10 17h4V5H2v12h3"/><path d="M18 17h1a2 2 0 0 0 2-2v-3.5L18.5 7H14v10h1"/><circle cx="7.5" cy="17.5" r="2" fill="currentColor"/><circle cx="16.5" cy="17.5" r="2" fill="currentColor"/><path d="M7 10h4M9 8v4" stroke-width="2.4"/>`,
  false,
  true
);

// First Responder: Guardian Shield Beacon
const responderIcon = createVectorIcon(
  '#059669',
  `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>`,
  false
);

// Helper component to ensure Leaflet recalculates dimensions when container mounts or changes
const MapResizer: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);
    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [map]);
  return null;
};

// Helper component for immediate accurate centering without zooming out to world level across distant GPS fixes
const MapRecenter: React.FC<{ center: [number, number]; zoom?: number }> = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    if (center && typeof center[0] === 'number' && !isNaN(center[0]) && typeof center[1] === 'number' && !isNaN(center[1])) {
      const current = map.getCenter();
      const targetZoom = zoom ?? map.getZoom();
      const delta = Math.abs(current.lat - center[0]) + Math.abs(current.lng - center[1]);
      if (delta > 0.15) {
        map.setView(center, targetZoom, { animate: false });
      } else {
        map.flyTo(center, targetZoom, { duration: 0.7 });
      }
      map.invalidateSize();
    }
  }, [center, zoom, map]);
  return null;
};

// Clean adaptive coordinate grid canvas rendered behind OSM tiles so uncached offline tiles
// display a legible cartographic grid instead of broken image icons.
const createOfflineGridLayer = (): L.GridLayer => {
  const OfflineGrid = L.GridLayer.extend({
    createTile(coords: L.Coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (!ctx) return tile;

      const isDark = document.documentElement.classList.contains('dark');
      ctx.fillStyle = isDark ? '#0f172a' : '#f1f5f9';
      ctx.fillRect(0, 0, size.x, size.y);

      ctx.strokeStyle = isDark ? 'rgba(51, 65, 85, 0.55)' : 'rgba(203, 213, 225, 0.75)';
      ctx.lineWidth = 1;
      for (let i = 64; i < size.x; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size.x, i);
        ctx.stroke();
      }

      ctx.strokeStyle = isDark ? 'rgba(71, 85, 105, 0.9)' : 'rgba(148, 163, 184, 0.85)';
      ctx.strokeRect(0, 0, size.x, size.y);

      ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.65)' : 'rgba(100, 116, 139, 0.72)';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`Z${coords.z} • ${coords.x},${coords.y}`, 10, 18);
      ctx.fillText('LOCAL OFFLINE VECTOR GRID', 10, size.y - 12);

      return tile;
    },
  });

  return new (OfflineGrid as unknown as new (options?: L.GridLayerOptions) => L.GridLayer)({
    zIndex: 1,
    maxZoom: 19,
    minZoom: 2,
  });
};

// Leaflet.offline IndexedDB-backed OSM tile layer + vector fallback grid
const OfflineOsmTileLayer: React.FC<{
  url: string;
  onReady: (map: L.Map, layer: TileLayerOffline) => void;
}> = ({ url, onReady }) => {
  const map = useMap();

  useEffect(() => {
    const gridLayer = createOfflineGridLayer();
    gridLayer.addTo(map);

    const offlineLayer = tileLayerOffline(url, {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      minZoom: 2,
      zIndex: 2,
      crossOrigin: true,
    });

    offlineLayer.on('tileerror', (evt: L.TileErrorEvent) => {
      if (evt.tile) {
        evt.tile.classList.add('leaflet-tile-error');
      }
    });

    offlineLayer.addTo(map);
    onReady(map, offlineLayer);

    return () => {
      map.removeLayer(offlineLayer);
      map.removeLayer(gridLayer);
    };
  }, [map, url, onReady]);

  return null;
};

export interface LiveEmergencyMapProps {
  incidents: EmergencyIncident[];
  hospitals?: Hospital[];
  ambulances?: Ambulance[];
  responders?: Responder[];
  userLocation?: { lat: number; lng: number } | null;
  userLocationAccuracy?: number | null;
  height?: string;
  initialCenter?: [number, number];
  initialZoom?: number;
  onSelectIncident?: (incident: EmergencyIncident) => void;
  showFilters?: boolean;
}

const formatZoneSourceLabel = (source?: string): string => {
  switch (source) {
    case 'SIMULATION_LAB':
      return 'LAB SOS';
    case 'MOBILE_SOS':
    case 'MOBILE_MANUAL_SOS':
      return 'PHONE SOS';
    case 'MANUAL_WEB':
    case 'MANUAL_SOS':
      return 'WEB SOS';
    case 'ESP32_HARDWARE':
    case 'ESP32_TRIAGE':
      return 'ESP32 SOS';
    case 'SMARTWATCH_AUTO':
    case 'SMARTWATCH_SENSOR':
      return 'WATCH SOS';
    default:
      return source ? source.replace(/_/g, ' ') : 'SOS';
  }
};

export const LiveEmergencyMap: React.FC<LiveEmergencyMapProps> = ({
  incidents,
  hospitals = [],
  ambulances = [],
  responders = [],
  userLocation = null,
  userLocationAccuracy = null,
  height = '500px',
  initialCenter,
  initialZoom = OSM_TEST_LOCATION.zoom,
  onSelectIncident,
  showFilters = true,
}) => {
  const [showAccidentZones, setShowAccidentZones] = useState(true);
  const [showHospitals, setShowHospitals] = useState(true);
  const [showAmbulances, setShowAmbulances] = useState(true);
  const [showResponders, setShowResponders] = useState(true);
  const initialStoredGps = useMemo(() => getInitialPresentGps(OSM_TEST_LOCATION), []);
  const [liveUserLocation, setLiveUserLocation] = useState<{ lat: number; lng: number } | null>(
    userLocation ?? { lat: initialStoredGps.lat, lng: initialStoredGps.lng }
  );
  const [isLocating, setIsLocating] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [cachedTileCount, setCachedTileCount] = useState<number>(0);
  const [isCachingTiles, setIsCachingTiles] = useState<boolean>(false);
  const [cacheProgress, setCacheProgress] = useState<{ done: number; total: number } | null>(null);
  const [cacheStatusMessage, setCacheStatusMessage] = useState<string | null>(null);

  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<TileLayerOffline | null>(null);
  const seenIncidentIdsRef = useRef<Set<string>>(new Set());

  const { setSelectedIncident, offlineIncidents } = useEmergencyStore();
  const activeSimIncident = useSimulationStore((s) => s.activeSimIncident);
  const clearActiveSimIncident = useSimulationStore((s) => s.clearActiveSimIncident);

  const visibleIncidents = useMemo(() => {
    const byId = new Map<string, EmergencyIncident>();
    for (const inc of [...incidents, ...offlineIncidents]) {
      if (
        typeof inc.latitude === 'number' &&
        typeof inc.longitude === 'number' &&
        !Number.isNaN(inc.latitude) &&
        !Number.isNaN(inc.longitude) &&
        inc.status !== 'RESOLVED' &&
        inc.status !== 'CANCELLED'
      ) {
        byId.set(inc.id, inc);
      }
    }
    if (
      activeSimIncident &&
      typeof activeSimIncident.latitude === 'number' &&
      typeof activeSimIncident.longitude === 'number' &&
      !Number.isNaN(activeSimIncident.latitude) &&
      !Number.isNaN(activeSimIncident.longitude) &&
      !byId.has(activeSimIncident.id)
    ) {
      byId.set(activeSimIncident.id, activeSimIncident);
    }
    return Array.from(byId.values());
  }, [incidents, offlineIncidents, activeSimIncident]);

  const [mapCenter, setMapCenter] = useState<[number, number]>(() => {
    if (visibleIncidents.length > 0) {
      return [visibleIncidents[0].latitude, visibleIncidents[0].longitude];
    }
    if (initialCenter) return initialCenter;
    if (userLocation) return [userLocation.lat, userLocation.lng];
    return [initialStoredGps.lat, initialStoredGps.lng];
  });
  const [mapZoom, setMapZoom] = useState<number>(
    visibleIncidents.length > 0 ? Math.max(initialZoom, 15) : initialZoom
  );

  const refreshCachedCount = useCallback(async () => {
    try {
      const count = await getStorageLength();
      setCachedTileCount(count);
    } catch {
      // IndexedDB unavailable in restricted environments
    }
  }, []);

  useEffect(() => {
    refreshCachedCount();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshCachedCount]);

  useEffect(() => {
    if (userLocation) return;
    let active = true;
    resolvePresentGps({ timeoutMs: 4500 }).then((gps) => {
      if (!active || !gps.isGpsLive) return;
      setLiveUserLocation({ lat: gps.lat, lng: gps.lng });
      if (seenIncidentIdsRef.current.size === 0 && !initialCenter) {
        setMapCenter([gps.lat, gps.lng]);
      }
    });
    return () => {
      active = false;
    };
  }, [userLocation, initialCenter]);

  const handleTileLayerReady = useCallback(
    (map: L.Map, layer: TileLayerOffline) => {
      mapRef.current = map;
      tileLayerRef.current = layer;
      refreshCachedCount();
    },
    [refreshCachedCount]
  );

  // Cache visible area tiles (+1 / -1 zoom levels around VVIT / current viewport) into IndexedDB
  const handleCacheOfflineMap = async () => {
    const map = mapRef.current;
    const layer = tileLayerRef.current;
    if (!map || !layer || isCachingTiles) return;
    if (!isOnline) {
      setCacheStatusMessage('Connect online first to download map tiles.');
      return;
    }

    setIsCachingTiles(true);
    setCacheStatusMessage(null);

    try {
      const boundsLatLng = map.getBounds();
      const baseZoom = Math.max(12, Math.min(16, Math.round(map.getZoom())));
      const zoomLevels = Array.from(
        new Set([Math.max(12, baseZoom - 1), baseZoom, Math.min(15, baseZoom + 1)])
      );

      const tileMap = new Map<string, TileInfo>();
      for (const z of zoomLevels) {
        const nw = map.project(boundsLatLng.getNorthWest(), z);
        const se = map.project(boundsLatLng.getSouthEast(), z);
        const pixelBounds = L.bounds(nw, se);
        const urls = layer.getTileUrls(pixelBounds, z);
        for (const info of urls) {
          if (!tileMap.has(info.key)) {
            tileMap.set(info.key, info);
          }
          if (tileMap.size >= 90) break;
        }
        if (tileMap.size >= 90) break;
      }

      const tiles = Array.from(tileMap.values());
      setCacheProgress({ done: 0, total: tiles.length });

      let completed = 0;
      const concurrency = 4;
      for (let i = 0; i < tiles.length; i += concurrency) {
        const batch = tiles.slice(i, i + concurrency);
        await Promise.all(
          batch.map(async (tileInfo) => {
            try {
              const alreadySaved = await hasTile(tileInfo.key);
              if (!alreadySaved) {
                const blob = await downloadTile(tileInfo.url);
                await saveTile(tileInfo, blob);
              }
            } catch {
              // Skip transient individual tile failures cleanly
            } finally {
              completed += 1;
              setCacheProgress({ done: completed, total: tiles.length });
            }
          })
        );
      }

      await refreshCachedCount();
      setCacheStatusMessage(`Saved ${tiles.length} area tiles offline`);
    } catch {
      setCacheStatusMessage('Could not cache map tiles');
    } finally {
      setIsCachingTiles(false);
      setTimeout(() => setCacheStatusMessage(null), 3500);
    }
  };

  const handleClearOfflineCache = async () => {
    try {
      await truncate();
      setCachedTileCount(0);
      setCacheProgress(null);
      setCacheStatusMessage('Offline map cache cleared');
      setTimeout(() => setCacheStatusMessage(null), 2500);
    } catch {
      setCacheStatusMessage('Unable to clear cache');
    }
  };

  // Synchronize incoming userLocation prop without stealing camera from active SOS zones
  useEffect(() => {
    if (userLocation) {
      setLiveUserLocation(userLocation);
      if (visibleIncidents.length === 0) {
        setMapCenter([userLocation.lat, userLocation.lng]);
      }
    }
  }, [userLocation, visibleIncidents.length]);

  // Auto-focus map cleanly onto newly triggered Phone / Web / Lab SOS accident zones
  useEffect(() => {
    const currentIds = new Set(visibleIncidents.map((i) => i.id));
    const newlyArrived = visibleIncidents.find((i) => !seenIncidentIdsRef.current.has(i.id));
    seenIncidentIdsRef.current = currentIds;

    if (newlyArrived) {
      setShowAccidentZones(true);
      setMapCenter([newlyArrived.latitude, newlyArrived.longitude]);
      setMapZoom(Math.max(initialZoom, 15));
    }
  }, [visibleIncidents, initialZoom]);

  const handleFocusAccidentZone = useCallback(() => {
    if (visibleIncidents.length === 0) return;
    const target = visibleIncidents[0];
    setShowAccidentZones(true);
    setMapCenter([target.latitude, target.longitude]);
    setMapZoom(Math.max(initialZoom, 15));
  }, [visibleIncidents, initialZoom]);

  // Request live present browser GPS on user demand
  const handleLocateMe = async () => {
    setIsLocating(true);
    const resolved = await resolvePresentGps({ timeoutMs: 6000 });
    setIsLocating(false);
    const coords = { lat: resolved.lat, lng: resolved.lng };
    if (resolved.isGpsLive) saveLiveGps(resolved);
    setLiveUserLocation(coords);
    setMapCenter([coords.lat, coords.lng]);
    setMapZoom(Math.max(initialZoom, 15));
  };

  return (
    <div className="relative isolate rounded-xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-surface)] w-full">
      {/* Integrated Map Control Toolbar (avoids zoom control collisions on mobile) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Online / Offline Tile Status Indicator */}
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold border ${
              isOnline
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
            title={
              isOnline
                ? `Connected (${cachedTileCount} tiles cached offline)`
                : `Offline Mode active — serving ${cachedTileCount} IndexedDB tiles & fallback vector grid`
            }
          >
            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            <span>{isOnline ? 'Online' : 'Offline Map'}</span>
            {cachedTileCount > 0 && (
              <span className="text-[10px] opacity-80 flex items-center gap-0.5 ml-0.5 tabular-nums">
                <HardDrive className="h-2.5 w-2.5" />
                {cachedTileCount}
              </span>
            )}
          </span>

          {/* Download Visible Map Area for Offline Use */}
          <button
            type="button"
            onClick={handleCacheOfflineMap}
            disabled={isCachingTiles || !isOnline}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold bg-[var(--bg-surface)] text-[#2563EB] dark:text-[#38BDF8] border border-[var(--border-color)] hover:border-[#2563EB] disabled:opacity-50 transition-colors"
            title="Download and store visible VVIT / regional map tiles into browser IndexedDB for offline use"
          >
            <Download className={`h-3 w-3 ${isCachingTiles ? 'animate-bounce' : ''}`} />
            <span>
              {isCachingTiles && cacheProgress
                ? `Caching ${cacheProgress.done}/${cacheProgress.total}`
                : 'Cache Offline'}
            </span>
          </button>

          {cachedTileCount > 0 && !isCachingTiles && (
            <button
              type="button"
              onClick={handleClearOfflineCache}
              className="inline-flex items-center justify-center rounded-md p-1.5 font-semibold border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[#DC2626] hover:border-rose-300 dark:hover:border-rose-800 transition-colors"
              title="Clear stored offline map tiles from IndexedDB"
              aria-label="Clear cached offline map tiles"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Locate Me GPS Button */}
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={isLocating}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-color)] hover:border-[var(--border-strong)] transition-colors"
            title="Center on my current GPS location"
          >
            <Crosshair className={`h-3 w-3 text-[#16B8C8] ${isLocating ? 'animate-spin' : ''}`} />
            <span>{isLocating ? 'Locating...' : 'Locate Me'}</span>
          </button>
        </div>

        {showFilters &&
          (visibleIncidents.length > 0 ||
            hospitals.length > 0 ||
            ambulances.length > 0 ||
            responders.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--text-secondary)] hidden sm:inline-flex items-center gap-1 mr-0.5">
              <Layers className="h-3 w-3" />
            </span>
            {visibleIncidents.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowAccidentZones(!showAccidentZones)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold border transition-colors ${
                    showAccidentZones
                      ? 'border-[#DC2626] bg-[#DC2626] text-white'
                      : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span>Accident Zones ({visibleIncidents.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleFocusAccidentZone}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors"
                  title="Pan map directly to the active accident zone"
                >
                  <Target className="h-3 w-3" />
                  <span>Center Zone</span>
                </button>
              </>
            )}
            {hospitals.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHospitals(!showHospitals)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold border transition-colors ${
                  showHospitals
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Building2 className="h-3 w-3" />
                <span>Hospitals ({hospitals.length})</span>
              </button>
            )}
            {ambulances.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAmbulances(!showAmbulances)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold border transition-colors ${
                  showAmbulances
                    ? 'border-[#F59E0B] bg-[#F59E0B] text-white'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <AmbulanceIcon className="h-3 w-3" />
                <span>Ambulances ({ambulances.length})</span>
              </button>
            )}
            {responders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowResponders(!showResponders)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold border transition-colors ${
                  showResponders
                    ? 'border-[#10B981] bg-[#10B981] text-white'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <UserCheck className="h-3 w-3" />
                <span>Responders ({responders.length})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Interactive Map Container */}
      <div style={{ height }} className="relative w-full">
        {visibleIncidents.length > 0 && (
          <div className="absolute top-3 right-3 z-[800] flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-600/95 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-md">
            <AlertTriangle className="h-3.5 w-3.5 animate-pulse shrink-0" />
            <span>
              ACCIDENT ZONE ({visibleIncidents.length}) · {formatZoneSourceLabel(visibleIncidents[0].source)}
            </span>
            <button
              type="button"
              onClick={handleFocusAccidentZone}
              className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-[10px] hover:bg-white/30 transition-colors"
            >
              Focus
            </button>
            {activeSimIncident &&
              visibleIncidents.some((inc) => inc.id === activeSimIncident.id) && (
                <button
                  type="button"
                  onClick={clearActiveSimIncident}
                  className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] hover:bg-black/40 transition-colors"
                  title="Dismiss simulated lab accident zone"
                >
                  Clear Sim
                </button>
              )}
          </div>
        )}

        {/* Offline Cache Notification / Offline Mode Banner */}
        {(cacheStatusMessage || !isOnline) && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-[800] rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)]/95 px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-sm">
            {cacheStatusMessage ||
              `Offline Map Active (${cachedTileCount} cached tiles + vector grid around VVIT Nambur)`}
          </div>
        )}
        <MapContainer
          center={
            mapCenter && !isNaN(mapCenter[0]) && !isNaN(mapCenter[1])
              ? mapCenter
              : [OSM_TEST_LOCATION.lat, OSM_TEST_LOCATION.lng]
          }
          zoom={initialZoom}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          <MapResizer />
          <MapRecenter center={mapCenter} zoom={mapZoom} />

          {/* IndexedDB Offline Tile Layer + Offline Vector Coordinate Grid Fallback */}
          <OfflineOsmTileLayer url={OSM_TILE_ENDPOINT} onReady={handleTileLayerReady} />

          {/* Current User GPS Location Marker */}
          {liveUserLocation && (
            <>
              {/* Optional Accuracy Circle */}
              {userLocationAccuracy && userLocationAccuracy > 0 && (
                <Circle
                  center={[liveUserLocation.lat, liveUserLocation.lng]}
                  radius={Math.min(userLocationAccuracy, 1000)}
                  pathOptions={{
                    color: '#0284C7',
                    fillColor: '#0284C7',
                    fillOpacity: 0.1,
                    weight: 1,
                  }}
                />
              )}
              <Marker
                position={[liveUserLocation.lat, liveUserLocation.lng]}
                icon={userLocationIcon}
              >
                <Popup>
                  <div className="p-1.5 space-y-1 text-xs">
                    <h4 className="font-bold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                      <Navigation className="h-3.5 w-3.5" />
                      Your Current Location
                    </h4>
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      Latitude: {liveUserLocation.lat.toFixed(6)}
                      <br />
                      Longitude: {liveUserLocation.lng.toFixed(6)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {VVIT_CAMPUS.shortName} Regional Anchor
                    </p>
                  </div>
                </Popup>
              </Marker>
            </>
          )}

          {/* Distinct Red 500m Perimeter + 140m Impact Core + Labeled Beacon for Accident Zones */}
          {showAccidentZones &&
            visibleIncidents.map((incident) => (
              <React.Fragment key={incident.id}>
                {/* 500-meter Emergency Perimeter Response Radius */}
                <Circle
                  center={[incident.latitude, incident.longitude]}
                  radius={500}
                  pathOptions={{
                    color: '#DC2626',
                    fillColor: '#DC2626',
                    fillOpacity: 0.18,
                    weight: 2.5,
                    dashArray: '8, 5',
                  }}
                />
                {/* 140-meter High-Priority Impact Core */}
                <Circle
                  center={[incident.latitude, incident.longitude]}
                  radius={140}
                  pathOptions={{
                    color: '#991B1B',
                    fillColor: '#EF4444',
                    fillOpacity: 0.34,
                    weight: 2,
                  }}
                />

                <Marker
                  position={[incident.latitude, incident.longitude]}
                  icon={emergencyIcon}
                  zIndexOffset={1200}
                  eventHandlers={{
                    click: () => {
                      if (onSelectIncident) onSelectIncident(incident);
                      else setSelectedIncident(incident);
                    },
                  }}
                >
                  <Tooltip
                    permanent
                    direction="top"
                    offset={[0, -18]}
                    className="!rounded-full !border !border-white !bg-[#DC2626] !px-2 !py-0.5 !text-[10px] !font-extrabold !tracking-wide !text-white !shadow-md"
                  >
                    ACCIDENT ZONE · {formatZoneSourceLabel(incident.source)}
                  </Tooltip>
                  <Popup>
                    <div className="p-1.5 space-y-2 text-xs min-w-[190px]">
                      <div className="flex items-center justify-between border-b pb-1.5 gap-2">
                        <span className="font-bold text-red-600 uppercase flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5" />
                          {formatZoneSourceLabel(incident.source)}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {new Date(incident.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {incident.detectionReason || 'Accident / SOS Triggered'}
                      </p>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        GPS: {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Status: <strong className="text-red-600 dark:text-red-400">{incident.status}</strong>
                      </div>
                      {incident.assignedHospitalName && (
                        <div className="text-[10px] text-blue-600 dark:text-sky-400">
                          Hospital: {incident.assignedHospitalName}
                        </div>
                      )}
                      {incident.source !== 'SIMULATION_LAB' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectIncident) onSelectIncident(incident);
                            else setSelectedIncident(incident);
                          }}
                          className="w-full mt-2 rounded-lg bg-red-600 py-1 text-center font-bold text-white hover:bg-red-700 transition-colors"
                        >
                          Open Incident Details
                        </button>
                      )}
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            ))}

          {/* Hospital Locations with Appropriate Hospital Markers */}
          {showHospitals &&
            hospitals
              .filter((h) => h.latitude && h.longitude)
              .map((hospital) => (
                <Marker
                  key={hospital.id}
                  position={[hospital.latitude, hospital.longitude]}
                  icon={hospitalIcon}
                >
                  <Popup>
                    <div className="p-1.5 space-y-1.5 text-xs min-w-[200px]">
                      <h4 className="font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5" />
                        {hospital.name}
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {hospital.address}
                      </p>
                      <div className="text-[10px] font-mono text-slate-500">
                        GPS: {hospital.latitude.toFixed(5)}, {hospital.longitude.toFixed(5)}
                      </div>
                      <div className="flex justify-between text-[11px] font-semibold pt-1 border-t border-slate-200 dark:border-slate-700">
                        <span className="text-sky-700 dark:text-sky-400">
                          ICUs: {hospital.availableIcus}
                        </span>
                        <span className="text-amber-700 dark:text-amber-400">
                          Ambulances: {hospital.availableAmbulances}
                        </span>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

          {/* Optional Ambulances */}
          {showAmbulances &&
            ambulances
              .filter((a) => a.latitude && a.longitude)
              .map((ambulance) => (
                <Marker
                  key={ambulance.id}
                  position={[ambulance.latitude!, ambulance.longitude!]}
                  icon={ambulanceIcon}
                >
                  <Popup>
                    <div className="p-1.5 space-y-1 text-xs">
                      <h4 className="font-bold text-amber-700 flex items-center gap-1">
                        <AmbulanceIcon className="h-3.5 w-3.5" />
                        {ambulance.vehicleNumber} ({ambulance.vehicleType})
                      </h4>
                      <p className="text-[11px] text-slate-600">
                        Status: <strong className="text-amber-600">{ambulance.status}</strong>
                      </p>
                      <p className="text-[10px] text-slate-500">Driver: {ambulance.driverName}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}

          {/* Optional Responders */}
          {showResponders &&
            responders
              .filter((r) => r.latitude && r.longitude)
              .map((responder) => (
                <Marker
                  key={responder.id}
                  position={[responder.latitude!, responder.longitude!]}
                  icon={responderIcon}
                >
                  <Popup>
                    <div className="p-1.5 space-y-1 text-xs">
                      <h4 className="font-bold text-emerald-700 flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5" />
                        {responder.name}
                      </h4>
                      <p className="text-[11px] text-slate-600">
                        {responder.specialization || 'Community Volunteer'}
                      </p>
                      <div
                        className={`text-[10px] font-semibold ${
                          responder.isAvailable ? 'text-emerald-600' : 'text-slate-500'
                        }`}
                      >
                        {responder.isAvailable ? 'Available for Dispatch' : 'Occupied'}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}
        </MapContainer>
      </div>
    </div>
  );
};
