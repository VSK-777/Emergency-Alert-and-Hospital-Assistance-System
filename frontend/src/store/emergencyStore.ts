import { create } from 'zustand';
import type { EmergencyIncident, IncidentSource, IncidentStatus } from '../types';
import { emergencyApi } from '../api/emergencies';
import { useNotificationStore } from './notificationStore';

const OFFLINE_SOS_STORAGE_KEY = 'vvit_offline_sos_queue_v1';

const loadOfflineIncidents = (): EmergencyIncident[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_SOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EmergencyIncident[]) : [];
  } catch {
    return [];
  }
};

const saveOfflineIncidents = (items: EmergencyIncident[]) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_SOS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage write errors
  }
};

const mergeWithOffline = (
  remote: EmergencyIncident[],
  offline: EmergencyIncident[]
): EmergencyIncident[] => {
  const byId = new Map<string, EmergencyIncident>();
  for (const item of offline) {
    if (item.status !== 'RESOLVED' && item.status !== 'CANCELLED') {
      byId.set(item.id, item);
    }
  }
  for (const item of remote) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values());
};

interface OfflineSosInput {
  source?: IncidentSource;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  detectionReason: string;
  patientName?: string;
  bloodGroup?: string;
}

interface EmergencyState {
  activeIncidents: EmergencyIncident[];
  allIncidents: EmergencyIncident[];
  offlineIncidents: EmergencyIncident[];
  selectedIncident: EmergencyIncident | null;
  isLoading: boolean;
  sseStatus: 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED';
  soundEnabled: boolean;
  eventSource: EventSource | null;

  fetchActiveIncidents: () => Promise<void>;
  fetchAllIncidents: () => Promise<void>;
  triggerOfflineSosIncident: (input: OfflineSosInput) => EmergencyIncident;
  syncOfflineIncidents: () => Promise<void>;
  setSelectedIncident: (incident: EmergencyIncident | null) => void;
  selectIncidentById: (id: string) => Promise<void>;
  initSseStream: () => Promise<void>;
  closeSseStream: () => void;
  toggleSound: () => void;
  updateStatus: (id: string, status: IncidentStatus, hospitalId?: number, responderId?: number) => Promise<void>;
  cancelIncident: (id: string) => Promise<void>;
}

// Audio synthesizer for emergency alerts
const playEmergencyTone = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.35);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.7);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.75);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch {
    // Ignore audio autoplay restrictions
  }
};

const initialOfflineIncidents = loadOfflineIncidents();

export const useEmergencyStore = create<EmergencyState>((set, get) => ({
  activeIncidents: initialOfflineIncidents,
  allIncidents: initialOfflineIncidents,
  offlineIncidents: initialOfflineIncidents,
  selectedIncident: null,
  isLoading: false,
  sseStatus: 'DISCONNECTED',
  soundEnabled: true,
  eventSource: null,

  fetchActiveIncidents: async () => {
    try {
      const active = await emergencyApi.getActiveIncidents();
      const offline = get().offlineIncidents;
      set({ activeIncidents: mergeWithOffline(active, offline) });
      if (offline.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
        void get().syncOfflineIncidents();
      }
    } catch (err) {
      const offline = get().offlineIncidents;
      if (offline.length > 0) {
        set({ activeIncidents: mergeWithOffline(get().activeIncidents, offline) });
      }
      console.error('Failed to load active emergencies:', err);
    }
  },

  fetchAllIncidents: async () => {
    set({ isLoading: true });
    try {
      const storedUser = localStorage.getItem('vvit_csp_user');
      let role: string | null = null;
      if (storedUser) {
        try {
          role = JSON.parse(storedUser).role;
        } catch {
          // ignore json parse error
        }
      }
      const isCitizen = role === 'CITIZEN';
      const incidents = isCitizen
        ? await emergencyApi.getMyIncidents()
        : await emergencyApi.getAllIncidents();
      const offline = get().offlineIncidents;
      set({ allIncidents: mergeWithOffline(incidents, offline), isLoading: false });
    } catch (err) {
      const offline = get().offlineIncidents;
      set({
        allIncidents: mergeWithOffline(get().allIncidents, offline),
        isLoading: false,
      });
      console.error('Failed to load incidents:', err);
    }
  },

  triggerOfflineSosIncident: (input: OfflineSosInput) => {
    const offlineIncident: EmergencyIncident = {
      id: `local-sos-${Date.now()}`,
      patientName: input.patientName || 'Local Emergency User',
      bloodGroup: input.bloodGroup,
      source: input.source || 'MANUAL_WEB',
      status: 'PENDING',
      latitude: input.latitude,
      longitude: input.longitude,
      accuracyMeters: input.accuracyMeters || 15,
      detectionReason: `${input.detectionReason} (Offline Local Zone)`,
      detectionScore: 1,
      assignedHospitalName: 'Queued for Online Dispatch (Local Offline Mode)',
      createdAt: new Date().toISOString(),
    };

    const nextOffline = [offlineIncident, ...get().offlineIncidents];
    saveOfflineIncidents(nextOffline);

    set((state) => ({
      offlineIncidents: nextOffline,
      activeIncidents: mergeWithOffline(state.activeIncidents, nextOffline),
      allIncidents: mergeWithOffline(state.allIncidents, nextOffline),
    }));

    if (get().soundEnabled) {
      playEmergencyTone();
    }

    useNotificationStore.getState().addNotification({
      title: 'LOCAL OFFLINE SOS ZONE ACTIVE',
      message: `Accident Zone saved at ${input.latitude.toFixed(4)}, ${input.longitude.toFixed(4)} and queued for cloud sync.`,
      type: 'emergency',
      incidentId: offlineIncident.id,
    });

    return offlineIncident;
  },

  syncOfflineIncidents: async () => {
    const queued = get().offlineIncidents;
    if (queued.length === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const remaining: EmergencyIncident[] = [];
    const syncedRemote: EmergencyIncident[] = [];

    for (const item of queued) {
      try {
        const created = await emergencyApi.createIncident({
          source: item.source,
          latitude: item.latitude,
          longitude: item.longitude,
          accuracyMeters: item.accuracyMeters,
          detectionReason: item.detectionReason,
        });
        syncedRemote.push(created);
      } catch {
        remaining.push(item);
      }
    }

    if (syncedRemote.length > 0) {
      saveOfflineIncidents(remaining);
      set((state) => {
        const filteredActive = state.activeIncidents.filter(
          (i) => !syncedRemote.some((s) => s.detectionReason === i.detectionReason) && !i.id.startsWith('local-sos-')
        );
        const filteredAll = state.allIncidents.filter((i) => !i.id.startsWith('local-sos-'));
        return {
          offlineIncidents: remaining,
          activeIncidents: mergeWithOffline([...syncedRemote, ...filteredActive], remaining),
          allIncidents: mergeWithOffline([...syncedRemote, ...filteredAll], remaining),
        };
      });
    }
  },

  setSelectedIncident: (incident: EmergencyIncident | null) => {
    set({ selectedIncident: incident });
  },

  selectIncidentById: async (id: string) => {
    try {
      const incident = await emergencyApi.getIncidentById(id);
      set({ selectedIncident: incident });
    } catch (err) {
      console.error('Failed to get incident details:', err);
    }
  },

  initSseStream: async () => {
    const current = get().eventSource;
    if (current) {
      current.close();
    }

    set({ sseStatus: 'CONNECTING' });

    try {
      const es = await emergencyApi.createSseSource();

      es.onopen = () => {
        set({ sseStatus: 'CONNECTED' });
      };

      es.addEventListener('EMERGENCY_ALERT', (event: MessageEvent) => {
        try {
          const incident: EmergencyIncident = JSON.parse(event.data);
          
          set((state) => {
            const exists = state.activeIncidents.some((i) => i.id === incident.id);
            const updatedActive = exists
              ? state.activeIncidents.map((i) => (i.id === incident.id ? incident : i))
              : [incident, ...state.activeIncidents];

            const updatedAll = state.allIncidents.some((i) => i.id === incident.id)
              ? state.allIncidents.map((i) => (i.id === incident.id ? incident : i))
              : [incident, ...state.allIncidents];

            return {
              activeIncidents: updatedActive,
              allIncidents: updatedAll,
              selectedIncident: state.selectedIncident?.id === incident.id ? incident : state.selectedIncident,
            };
          });

          // Play alarm if enabled
          if (get().soundEnabled) {
            playEmergencyTone();
          }

          // Push to notification center
          useNotificationStore.getState().addNotification({
            title: `CRITICAL ALERT: ${incident.source}`,
            message: `${incident.patientName || 'Patient'} triggered emergency: ${incident.detectionReason || 'Impact detected'}`,
            type: 'emergency',
            incidentId: incident.id,
          });
        } catch (e) {
          console.error('Error parsing SSE incident message:', e);
        }
      });

      es.onerror = () => {
        // Native EventSource automatically retries with the stale, consumed single-use ticket URL, causing HTTP 401s.
        // Explicitly close the disconnected stream and request a fresh ticket on subsequent reconnect.
        es.close();
        set({ sseStatus: 'DISCONNECTED', eventSource: null });

        if (localStorage.getItem('vvit_csp_token')) {
          setTimeout(() => {
            const currentEs = get().eventSource;
            if (!currentEs && localStorage.getItem('vvit_csp_token')) {
              get().initSseStream();
            }
          }, 6000);
        }
      };

      set({ eventSource: es });
    } catch (err) {
      console.error('Failed to initialize SSE:', err);
      set({ sseStatus: 'DISCONNECTED' });
    }
  },

  closeSseStream: () => {
    const current = get().eventSource;
    if (current) {
      current.close();
      set({ eventSource: null, sseStatus: 'DISCONNECTED' });
    }
  },

  toggleSound: () => {
    set((state) => ({ soundEnabled: !state.soundEnabled }));
  },

  updateStatus: async (id: string, status: IncidentStatus, hospitalId?: number, responderId?: number) => {
    try {
      const updated = await emergencyApi.updateStatus(id, { status, hospitalId, responderId });
      set((state) => ({
        activeIncidents: status === 'RESOLVED' || status === 'CANCELLED'
          ? state.activeIncidents.filter((i) => i.id !== id)
          : state.activeIncidents.map((i) => (i.id === id ? updated : i)),
        allIncidents: state.allIncidents.map((i) => (i.id === id ? updated : i)),
        selectedIncident: state.selectedIncident?.id === id ? updated : state.selectedIncident,
      }));

      useNotificationStore.getState().addNotification({
        title: `Status Updated to ${status}`,
        message: `Incident ${id} updated successfully.`,
        type: 'dispatch',
        incidentId: id,
      });
    } catch (err) {
      console.error('Failed to update incident status:', err);
      throw err;
    }
  },

  cancelIncident: async (id: string) => {
    if (id.startsWith('local-sos-')) {
      const remaining = get().offlineIncidents.filter((i) => i.id !== id);
      saveOfflineIncidents(remaining);
      set((state) => ({
        offlineIncidents: remaining,
        activeIncidents: state.activeIncidents.filter((i) => i.id !== id),
        allIncidents: state.allIncidents.map((i) =>
          i.id === id ? { ...i, status: 'CANCELLED' } : i
        ),
        selectedIncident: state.selectedIncident?.id === id ? null : state.selectedIncident,
      }));
      useNotificationStore.getState().addNotification({
        title: 'Offline Emergency Cancelled',
        message: 'Local offline Accident Zone cleared.',
        type: 'system',
        incidentId: id,
      });
      return;
    }

    try {
      const cancelled = await emergencyApi.cancelIncident(id);
      set((state) => ({
        activeIncidents: state.activeIncidents.filter((i) => i.id !== id),
        allIncidents: state.allIncidents.map((i) => (i.id === id ? cancelled : i)),
        selectedIncident: state.selectedIncident?.id === id ? cancelled : state.selectedIncident,
      }));

      useNotificationStore.getState().addNotification({
        title: 'Emergency Incident Cancelled',
        message: `Incident ${id} was marked as false alarm / cancelled.`,
        type: 'system',
        incidentId: id,
      });
    } catch (err) {
      console.error('Failed to cancel incident:', err);
      throw err;
    }
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void useEmergencyStore.getState().syncOfflineIncidents();
  });
}
