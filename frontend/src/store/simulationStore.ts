import { create } from 'zustand';
import type { EmergencyIncident } from '../types';

interface SimulationMapState {
  activeSimIncident: EmergencyIncident | null;
  setActiveSimIncident: (incident: EmergencyIncident | null) => void;
  clearActiveSimIncident: () => void;
}

/**
 * Publishes an active simulated SOS / crash event from the Simulation Lab so
 * every LiveEmergencyMap view across web portals plots the live SOS pin.
 */
export const useSimulationStore = create<SimulationMapState>((set) => ({
  activeSimIncident: null,
  setActiveSimIncident: (incident) => set({ activeSimIncident: incident }),
  clearActiveSimIncident: () => set({ activeSimIncident: null }),
}));
