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

The Web Platform serves as the central command, triage, and multi-portal operations suite for the Emergency Alert and Hospital Assistance System. Deployed on Vercel at `https://frontend-seven-zeta-99.vercel.app`, it is designed with a clinical-grade Healthcare SaaS aesthetic, featuring **Light Mode as default**, full **Dark Mode support**, Login-Type portal selection, and **three segregated portal architectures**:

1. **Citizen / Patient Portal (`src/portals/citizen/`, `/citizen` — Unified Role, Dev Port `5173`, `dist-citizen/`):** Treats Citizen and Patient as one unified identity. Features present-GPS SOS dispatch (works online via REST/SSE and locally offline via persistent `localStorage` queue + auto-sync with no hardcoded coordinate fallbacks), live SOS map pins, paired ESP32 telemetry, Digital Medical ID & emergency contacts (`/patients` for own dossier), read-only hospital directory, AI First-Aid Guide, Prototype Simulation Lab, and an integrated **Field Responder Mode** tab (`/responder` route) for verified `RESPONDER` volunteers. Public self-registration is exclusive to this portal.
2. **Hospital Staff Portal (`src/portals/hospital/`, `/hospital` — Dev Port `5174`, `dist-hospital/`):** Dedicated Emergency Department triage workspace (`HOSPITAL_STAFF` only) with inbound SSE casualty queue, 1-click Accept/Decline triage modals, trauma bay preparation milestones, inbound Hospital Emergency Map, assigned bed/ICU capacity management, Ambulance Fleet & Responder coordination, and inbound patient intake records. Cannot access Citizen SOS vaults or Admin governance.
3. **System Administrator Portal (`src/portals/admin/`, `/admin` & `/admin/governance` — Dev Port `5175`, `dist-admin/`):** Central command & governance console (`ADMIN` only) with network KPIs, global live SOS dispatch GIS, **RBAC & Partner Governance** console (toggle user active status, assign user roles, certify responders, verify hospitals), full fleet & emergency moderation, and immutable System Audit Logs (`/audit-logs`).

---

## Role-Based Access Control (RBAC) Matrix

| Capability / Module | Citizen / Patient (`CITIZEN`) | Responder (`RESPONDER`, in Citizen Portal) | Hospital Staff (`HOSPITAL_STAFF`) | System Admin (`ADMIN`) |
| :--- | :---: | :---: | :---: | :---: |
| **Dedicated Website / Portal** | Citizen / Patient Portal (`/citizen`) | Citizen / Patient Portal (`Field Responder Mode`) | Hospital Staff Portal (`/hospital`) | Admin Command Portal (`/admin`) |
| **Public Self-Registration** | Yes | Yes (Volunteer review) | No (Admin provisioned) | No (Admin provisioned) |
| **Present-GPS & Offline SOS** | Yes (Full + Zone Map) | Yes (Shared Portal) | View Inbound Alerts | Network Oversight |
| **Field Responder Mission Dispatch** | Mode Info / Upgrade | Yes (Duty Toggle & Claim) | View Responder Network | Manage & Certify |
| **Digital Medical ID / Contacts** | Own Profile Only (`/patients`) | Blocked from Global Directory | Inbound Intake Records | Full Registry (`/patients`) |
| **Hospital Triage Accept / Capacity** | Read-Only Directory | Read-Only Directory | Yes (Assigned Hospital) | Verify & Manage All |
| **Ambulance Fleet Controls** | Blocked | Blocked | View & Status Dispatch | Full Fleet Management |
| **ESP32 & Smartwatch Telemetry** | Own Paired Devices | Blocked | Inbound Casualty Feeds | Global Fleet & Telemetry |
| **RBAC Governance & Audit Logs** | Blocked | Blocked | Blocked | Yes (`/admin/governance`, `/audit-logs`) |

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
- **Role Isolation:** Strict role-based navigation, Login Type gating (`canAccessPortal`), frontend route guards (`RoleProtectedRoute`), Spring Security `@PreAuthorize` checks, and optional standalone portal builds (`VITE_PORTAL=citizen|hospital|admin`). Patients and Citizens always share the unified `CITIZEN` portal, with First Responder workflows integrated via Field Responder Mode.
- **Seeded Non-Registrable Access:** Citizen / Patient (`CITIZEN`) and Responder (`RESPONDER`) accounts are not pre-seeded and self-register via **Register Emergency Profile**. Pre-seeded portal accounts for Hospital Staff and System Admin are `hospitalstaff@email.com` (`HOSPITAL_STAFF`) and `admin@email.com` (`ADMIN`) with password `Password@123`.

---

## Technology Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 + Lucide Icons
- **State Management:** Zustand (`authStore`, `emergencyStore` with offline `localStorage` SOS queue & auto-sync, `simulationStore`, `hospitalStore`, `notificationStore`, `themeStore`)
- **Routing & GPS:** React Router v7 (`DashboardRouter`) + `liveGps.ts` browser geolocation persistence
- **Real-Time Communication:** Server-Sent Events (SSE) stream (`/api/v1/emergencies/stream`) with STOMP WebSocket capability
- **GIS & Offline Mapping:** Leaflet + OpenStreetMap (`react-leaflet`) + `leaflet.offline` IndexedDB tile caching + local offline vector grid canvas rendering live present-GPS SOS beacons (with zero hardcoded red hazard rings or hardcoded coordinate defaults)
- **Authentication:** Stateless JWT with Email/Password & Citizen Emergency Profile registration
- **Hosting & Deployment:** Vercel SPA (`https://frontend-seven-zeta-99.vercel.app`) with `/api` reverse-proxy routing to Render backend

---

## Scripts

```bash
npm run dev           # Unified multi-portal dev server on http://localhost:5173
npm run dev:citizen   # Standalone Citizen / Patient portal dev server (:5173)
npm run dev:hospital  # Standalone Hospital Staff portal dev server (:5174)
npm run dev:admin     # Standalone System Admin portal dev server (:5175)
npm test              # Run Node unit tests (simulation engine & RBAC policy suites)
npm run lint          # Run oxlint static checks
npm run build         # Unified TypeScript compile + Vite production bundle (dist/)
npm run build:portals # Build all 3 segregated websites (dist-citizen/, dist-hospital/, dist-admin/)
npm run preview       # Preview production bundle locally
```
