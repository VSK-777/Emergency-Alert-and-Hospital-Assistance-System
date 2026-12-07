import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CSP_SIM_CONSTANTS,
  CSP_SURVEY_SITES,
  buildEmergencyPacket19B,
  buildTelemetryPacket20B,
  computeXorChecksum,
  getBuzzerCadenceMs,
  getPlainEnglishStatus,
  rankHospitalsForSite,
  runDeterministicBenchSuite,
} from '../src/simulation/cspSimulationEngine.ts';

test('CSP simulation constants match Group Documentation.pdf Table 3.7', () => {
  assert.equal(CSP_SIM_CONSTANTS.DEVICE_NAME, 'CSP-Triage-V1');
  assert.equal(CSP_SIM_CONSTANTS.IMPACT_THRESHOLD_G, 3.2);
  assert.equal(CSP_SIM_CONSTANTS.IMMOBILITY_DURATION_MS, 3000);
  assert.equal(CSP_SIM_CONSTANTS.COUNTDOWN_DURATION_MS, 10000);
  assert.equal(CSP_SIM_CONSTANTS.OFFLINE_BUFFER_CAPACITY, 10);
});

test('20-byte TelemetryPacket (0xAA) and 19-byte EmergencyPacket (0xEE) encode valid XOR checksums', () => {
  const telem = buildTelemetryPacket20B({
    state: 'COUNTDOWN',
    fingerDetected: true,
    heartRate: 124,
    spo2: 94,
    signalQuality: 91,
    accelX: 0.05,
    accelY: -0.02,
    accelZ: 0.99,
    accelMagnitude: 1.0,
    countdownSec: 8,
    seqNum: 42,
  });
  assert.equal(telem.bytes.length, 20);
  assert.equal(telem.bytes[0], 0xaa);
  assert.equal(telem.bytes[1], 0x01);
  assert.equal(telem.bytes[2], 3);
  assert.equal(telem.bytes[19], computeXorChecksum(telem.bytes, 19));
  assert.equal(telem.preview.checksumValid, true);

  const emerg = buildEmergencyPacket19B({
    eventId: 1005,
    eventState: 'EMERGENCY_ALERT',
    peakAccelG: 3.85,
    stillnessSec: 10.0,
    hrAtEvent: 124,
    spo2AtEvent: 94,
    uptimeSec: 120,
  });
  assert.equal(emerg.bytes.length, 19);
  assert.equal(emerg.bytes[0], 0xee);
  assert.equal(emerg.bytes[1], 0x02);
  assert.equal(emerg.bytes[6], 5);
  assert.equal(emerg.bytes[18], computeXorChecksum(emerg.bytes, 18));
  assert.equal(emerg.preview.checksumValid, true);
});

test('Buzzer cadence accelerates from 800ms to 250ms in final 5 seconds and 1500ms in alert', () => {
  assert.equal(getBuzzerCadenceMs('NORMAL_MONITORING', 0), null);
  assert.equal(getBuzzerCadenceMs('COUNTDOWN', 8), 800);
  assert.equal(getBuzzerCadenceMs('COUNTDOWN', 5), 250);
  assert.equal(getBuzzerCadenceMs('EMERGENCY_ALERT', 0), 1500);
});

test('Haversine ranking selects closest hospital for documented survey villages', () => {
  const testHospitals = [
    {
      id: 1,
      name: 'NRI General Hospital & Medical College',
      address: 'Chinakakani',
      latitude: 16.415035,
      longitude: 80.557396,
      phoneNumber: '+918645230101',
      emergencyCapacity: 40,
      availableIcus: 10,
      availableAmbulances: 5,
      isActive: true,
    },
    {
      id: 2,
      name: 'Government General Hospital (GGH) Guntur',
      address: 'Guntur',
      latitude: 16.299558,
      longitude: 80.443772,
      phoneNumber: '+918632220000',
      emergencyCapacity: 60,
      availableIcus: 20,
      availableAmbulances: 8,
      isActive: true,
    },
    {
      id: 3,
      name: 'AIIMS Mangalagiri',
      address: 'Mangalagiri',
      latitude: 16.446245,
      longitude: 80.580132,
      phoneNumber: '+918645280000',
      emergencyCapacity: 50,
      availableIcus: 15,
      availableAmbulances: 6,
      isActive: true,
    },
    {
      id: 4,
      name: 'Manipal Hospital Vijayawada',
      address: 'Tadepalle',
      latitude: 16.484436,
      longitude: 80.61698,
      phoneNumber: '+918662499999',
      emergencyCapacity: 35,
      availableIcus: 8,
      availableAmbulances: 4,
      isActive: true,
    },
  ];
  const atmakur = CSP_SURVEY_SITES.find((s) => s.id === 'ATMAKUR')!;
  const atmakurRanked = rankHospitalsForSite(atmakur, testHospitals);
  assert.equal(atmakurRanked.length, 4);
  assert.ok(atmakurRanked[0].hospital.name.includes('AIIMS') || atmakurRanked[0].hospital.name.includes('NRI'));
  assert.ok(atmakurRanked[0].distanceKm <= atmakurRanked[1].distanceKm);

  const vejendla = CSP_SURVEY_SITES.find((s) => s.id === 'VEJENDLA')!;
  const vejendlaRanked = rankHospitalsForSite(vejendla, testHospitals);
  assert.ok(vejendlaRanked[0].distanceKm <= vejendlaRanked[1].distanceKm);
});

test('Section 4.4 deterministic bench suite passes 30 drop tests and 20 bump trials with 0 false alarms', () => {
  const report = runDeterministicBenchSuite();
  assert.equal(report.dropTrialsRun, 30);
  assert.equal(report.dropTrialsDetected, 30);
  assert.equal(report.bumpTrialsRun, 20);
  assert.equal(report.bumpFalseAlarms, 0);
  assert.ok(report.avgCloudSyncMs < 1200);
});

test('Plain-English simulation status descriptions cover offline and dispatch states clearly', () => {
  const offline = getPlainEnglishStatus('EMERGENCY_ALERT', {
    peakAccelG: 3.85,
    countdownSec: 0,
    progressPct: 100,
    isOffline: true,
    hospitalName: 'AIIMS Mangalagiri',
  });
  assert.ok(offline.headline.includes('Offline Ring Buffer'));

  const online = getPlainEnglishStatus('EMERGENCY_ALERT', {
    peakAccelG: 3.85,
    countdownSec: 0,
    progressPct: 100,
    isOffline: false,
    hospitalName: 'AIIMS Mangalagiri',
  });
  assert.ok(online.headline.includes('AIIMS Mangalagiri'));
});
