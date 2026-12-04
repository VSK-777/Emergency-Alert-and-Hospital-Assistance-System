import type { Hospital } from '../types';

/**
 * Authoritative VVIT campus location anchor.
 * Used solely when browser geolocation is unavailable or denied.
 */
export const VVIT_CAMPUS = {
  name: 'Vasireddy Venkatadri Institute of Technology (VVIT)',
  shortName: 'VVIT Nambur',
  address: 'Nambur (V), Pedakakani (M), Guntur District, Andhra Pradesh 522508',
  lat: 16.3435,
  lng: 80.5243,
  zoom: 14,
} as const;

/**
 * Verified regional partner hospitals near VVIT Nambur / Guntur–Mangalagiri corridor.
 * Used only as an emergency fallback directory when the backend API is unreachable.
 */
export const VVIT_NEARBY_HOSPITALS: Hospital[] = [
  {
    id: 1,
    name: 'NRI General Hospital & Medical College',
    address: 'Mangalagiri Main Road, Chinakakani, AP 522503',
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
    address: 'Station Road, Sambasiva Pet / Arundelpet, Guntur, AP 522001',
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
    address: 'All India Institute Of Medical Sciences (AIIMS) Road, Mangalagiri, Guntur District, AP 522503',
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
    address: 'Service Road, Near Varadhi, Tadepalle, Guntur District, AP 522501',
    latitude: 16.484436,
    longitude: 80.616980,
    phoneNumber: '+918662499999',
    emergencyCapacity: 35,
    availableIcus: 8,
    availableAmbulances: 4,
    isActive: true,
  },
];
