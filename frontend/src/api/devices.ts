import api from './client';
import type { HardwareDevice, DetectionEvent, HardwareTelemetry } from '../types';

export interface DevicePairingChallenge {
  challengeCode: string;
  claimSecret: string;
  deviceType: string;
  expiresInSeconds: number;
  qrPayload: string;
  expiresAt: string;
}

export interface DeviceClaimResponse {
  id: number;
  deviceIdentifier: string;
  deviceType: string;
  rawDeviceToken: string;
  pairingStatus: string;
  userId: number;
  userEmail: string;
  message: string;
  pairedAt: string;
}

export const deviceApi = {
  getDevices: async (): Promise<HardwareDevice[]> => {
    const response = await api.get<HardwareDevice[]>('/devices');
    return response.data;
  },

  requestPairingChallenge: async (
    deviceType = 'ESP32_TRIAGE'
  ): Promise<DevicePairingChallenge> => {
    const response = await api.post<DevicePairingChallenge>(
      '/devices/pairing-challenge',
      {},
      { params: { deviceType } }
    );
    return response.data;
  },

  claimDevice: async (
    deviceIdentifier: string,
    challengeCode: string,
    claimSecret: string,
    deviceType = 'ESP32_TRIAGE'
  ): Promise<DeviceClaimResponse> => {
    const response = await api.post<DeviceClaimResponse>('/devices/claim', {
      deviceIdentifier,
      challengeCode,
      claimSecret,
      deviceType,
    });
    return response.data;
  },

  unpairDevice: async (deviceIdentifier: string): Promise<{ message: string }> => {
    const response = await api.delete<{ message: string }>(`/devices/${deviceIdentifier}`);
    return response.data;
  },

  getLatestTelemetry: async (deviceIdentifier: string): Promise<HardwareTelemetry | null> => {
    const response = await api.get<HardwareTelemetry>(`/devices/${deviceIdentifier}/telemetry/latest`);
    return response.status === 204 ? null : response.data;
  },

  getTelemetryHistory: async (deviceIdentifier: string, limit = 50): Promise<HardwareTelemetry[]> => {
    const response = await api.get<HardwareTelemetry[]>(`/devices/${deviceIdentifier}/telemetry/history`, {
      params: { limit },
    });
    return response.data;
  },

  getDetectionEvents: async (incidentId?: string): Promise<DetectionEvent[]> => {
    const params = incidentId ? { incidentId } : {};
    const response = await api.get<DetectionEvent[]>('/devices/events', { params });
    return response.data;
  },

  pingDevice: async (
    id: number
  ): Promise<{
    status: string;
    bridgeConnected: boolean;
    message: string;
    lastTelemetryAt?: string;
    timestamp: string;
  }> => {
    const response = await api.post(`/devices/${id}/ping`);
    return response.data;
  },
};
