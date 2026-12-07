# Emergency Alert and Hospital Assistance System — Web App
## Modern Healthcare SaaS Platform (Light & Dark Theme)

**Project:** B.Tech Community Service Project (CSP)  
**Institution:** Vasireddy Venkatadri Institute of Technology (VVIT), Guntur, AP  
**Department:** Computer Science and Engineering (Batch 8)  
**Prepared by:** VSK (Reg. No: 24BQ1A054O)  
**Project Guide:** Mr. G. Lakshmi Narayana, Assistant Professor  

**Live Production Deployments:**
- **Frontend Web App (Vercel):** [https://frontend-seven-zeta-99.vercel.app](https://frontend-seven-zeta-99.vercel.app)  
- **Backend API (Render):** [https://emergency-alert-and-hospital-assistance.onrender.com](https://emergency-alert-and-hospital-assistance.onrender.com)  
- **Swagger UI:** [https://emergency-alert-and-hospital-assistance.onrender.com/swagger-ui.html](https://emergency-alert-and-hospital-assistance.onrender.com/swagger-ui.html)  

---

## Overview

The Web Platform serves as the central command, triage, and multi-role operations portal for the Emergency Alert and Hospital Assistance System. Deployed on Vercel at `https://frontend-seven-zeta-99.vercel.app`, it is designed with a clinical-grade Healthcare SaaS aesthetic, featuring **Light Mode as default**, full **Dark Mode support** with an instant navbar switch, and four dedicated role dashboards:

1. **System Administrator (`/admin` & `/emergencies`):** Network command overview, active alerts counter, ESP32 sensor telemetry, ICU availability, ambulance fleet status, volunteer response KPIs, interactive OpenStreetMap + local offline vector grid dispatch GIS displaying live `500m`/`140m` Accident Zones, and system audit logs.
2. **Hospital Staff (`/hospital`):** Emergency department triage center, inbound incident queue synced via SSE, 1-click Accept / Decline modals, trauma bay preparation milestones, inbound Accident Zone map, and live bed/ICU capacity management.
3. **First Responder (`/responder`):** Volunteer field command with duty toggle (`AVAILABLE` / `OFF_DUTY`), GPS synchronization, embedded Accident Zone radar map, nearby unclaimed incident feed, and OpenStreetMap routing.
4. **Citizen / Patient (`/citizen`):** Present-GPS SOS dispatch (works online via REST/SSE and locally offline via persistent `localStorage` queue + auto-sync), paired ESP32 triage sensor telemetry, live Accident Zone locator map, read-only hospital directory, and Digital Medical ID.
5. **CSP Prototype Simulation Lab (`/simulation`):** Interactive 4-tier end-to-end walkthrough (20 Hz IMU/MAX30102 FSM -> 10-second `GPIO 25` buzzer window -> `20B`/`19B` BLE packets -> Haversine hospital routing & cost tracker) defaulting to live browser GPS and broadcasting simulated Accident Zones to all web maps.

---

## Design System & Theme Architecture

- **Default Theme:** Light Mode (`#F5F7FA` page canvas, `#FFFFFF` crisp elevated cards, `#1F2937` primary text, `#E2E8F0` borders).
- **Dark Theme:** High-contrast Dark Mode (`#0B132B` / `#0F172A` deep navy, `#1E293B` cards, `#F8FAFC` crisp text).
- **Accent Palette:**
  - Primary Clinical Blue: `#1565C0`
  - Emergency Alert Red: `#D32F2F`
  - Success Indicator Green: `#16865C`
  - Warning Status Amber: `#D97706`
  - Telemetry & Sensor Accent Purple: `#7C3AED`
- **Role Isolation:** Strict role-based navigation and route guards. Citizens cannot access other citizens' medical records or administrative device fleets; Hospital Staff and Responders only access their respective operational workflows.

---

## Technology Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 + Lucide Icons
- **State Management:** Zustand (`authStore`, `emergencyStore` with offline `localStorage` SOS queue & auto-sync, `simulationStore`, `hospitalStore`, `notificationStore`, `themeStore`)
- **Routing & GPS:** React Router v7 (`DashboardRouter`) + `liveGps.ts` browser geolocation persistence
- **Real-Time Communication:** Server-Sent Events (SSE) stream (`/api/v1/emergencies/stream`) with STOMP WebSocket capability
- **GIS & Offline Mapping:** Leaflet + OpenStreetMap (`react-leaflet`) + `leaflet.offline` IndexedDB tile caching + local offline vector grid canvas rendering present-GPS `500m`/`140m` Accident Zones
- **Authentication:** Stateless JWT with Email/Password & Citizen Emergency Profile registration
- **Hosting & Deployment:** Vercel SPA (`https://frontend-seven-zeta-99.vercel.app`) with `/api` reverse-proxy routing to Render backend

---

## Scripts

```bash
npm run dev        # Start Vite dev server on http://localhost:5173
npm test           # Run Node unit tests (tests/cspSimulationEngine.test.ts)
npm run lint       # Run oxlint static checks
npm run build      # TypeScript compile and Vite production build
npm run preview    # Preview production bundle locally
```
