# Emergency Alert and Hospital Assistance System

### Full-Stack Healthcare SaaS Monorepo: Java Spring Boot Backend + React TypeScript Frontend + Mobile Clients + ESP32 Firmware

**Official Project Name:** Emergency Alert and Hospital Assistance System  
**Project Type:** Community Service Project (CSP)  
**Academic Programme:** Bachelor of Technology (B.Tech)  
**Institution:** Vasireddy Venkatadri Institute of Technology (VVIT), Guntur, Andhra Pradesh  
**Department:** Computer Science and Engineering  
**Batch:** Batch 8  
**Prepared by:** VSK (Reg. No: 24BQ1A054O)  
**Project Guide:** Mr. G. Lakshmi Narayana (Assistant Professor)  

**Live Production Deployments:**
- **Frontend Web App (Vercel):** [https://frontend-seven-zeta-99.vercel.app](https://frontend-seven-zeta-99.vercel.app)
- **Backend REST API (Render):** [https://emergency-alert-and-hospital-assistance.onrender.com](https://emergency-alert-and-hospital-assistance.onrender.com)
- **Interactive API Documentation (Swagger UI):** [https://emergency-alert-and-hospital-assistance.onrender.com/swagger-ui.html](https://emergency-alert-and-hospital-assistance.onrender.com/swagger-ui.html)

---

## 1. Executive Summary & Project Purpose

During acute medical crises and vehicular accidents, victims frequently suffer from critical communication latency when attempting to notify emergency transport teams and receiving hospitals. Trauma centers often receive casualties with zero advance notice, preventing emergency departments from pre-allocating surgical suites, intensive care beds, and cross-matched blood supplies.

The **Emergency Alert and Hospital Assistance System** establishes a real-time, synchronized emergency response network bridging four vital healthcare stakeholders:

```mermaid
flowchart LR
    A["Citizen / Patient<br/>(Mobile & Web Portal)"] <--> B["First Responders<br/>(Volunteer Field Grid)"]
    B <--> C["Hospital Staff<br/>(Trauma & ER Triage)"]
    C <--> D["System Administrator<br/>(Central Command)"]
    A <--> C
```

$$\text{Citizen / Patient} \longleftrightarrow \text{First Responders} \longleftrightarrow \text{Hospital Staff} \longleftrightarrow \text{System Administrator}$$

---

## 2. Technical Architecture & Tech Stack

The platform is designed around a decoupled, secure client-server architecture with strict role-based access control (RBAC):

```text
ESP32 Firmware (IMU & BLE GATT) ──> Mobile App (Flutter / Android) ──> Spring Boot REST API ──> Cloud PostgreSQL (Port 5432)
                                                                               ▲
React Web App (Vite SaaS Portal) ──────────────────────────────────────────────┘
```

| Layer | Technologies & Frameworks | Description & Versioning |
| :--- | :--- | :--- |
| **Frontend Web App** | React 19, TypeScript, Tailwind CSS v4, Vite 8, Zustand, Lucide React, Leaflet, Recharts | Clinical-grade healthcare SaaS deployed on Vercel (`https://frontend-seven-zeta-99.vercel.app`) with Light/Dark themes and 4 role dashboards |
| **Backend REST API** | Java 21 LTS, Spring Boot 3.3.4, Spring Security, Spring Data JPA, JJWT 0.12.5, SpringDoc OpenAPI 2.6.0 | Stateless microservices, Haversine geospatial proximity engine, SSE streams deployed on Render |
| **Production Database** | Cloud PostgreSQL (Supabase IPv4 Session Pooler / Neon PostgreSQL via JDBC on port 5432 with SSL) | Relational persistence with normalized tables, Flyway migrations V1–V11 |
| **Development Database** | In-Memory H2 Database (`SPRING_PROFILES_ACTIVE=dev`) | Zero-config local development and integration testing |
| **Mobile Client** | Flutter 3 (Dart), Android Jetpack Compose (Kotlin), BLE GATT | Citizen emergency companion, offline emergency guide, and hardware telemetry bridge |
| **Hardware Firmware** | ESP32 DevKit v1 C++/Arduino, MPU6050 6-axis IMU, MAX30102 PPG, BLE GATT Server | Real-time accident detection, NPN BJT buzzer driver, vitals telemetry, and emergency beacon |

---

## 3. Production Monorepo Directory Layout

The repository is structured as a clean, standardized monorepo exposing all core application modules directly at the root:

```text
Emergency-Alert-and-Hospital-Assistance-System/
│
├── backend/                        # Java 21 LTS, Spring Boot REST API & WebSocket server
│   ├── src/main/java/              # Controllers, Services, Repositories, Security, AI Triage
│   ├── src/main/resources/         # Flyway database migrations, application properties
│   ├── Dockerfile                  # Authoritative multi-stage Docker build for Render
│   ├── pom.xml                     # Authoritative Maven project build configuration
│   └── README.md                   # Backend architecture and API documentation
│
├── frontend/                       # React 19, TypeScript, Tailwind CSS, Vite SaaS web application
│   ├── src/                        # API clients, Zustand stores, Leaflet Maps, role dashboards
│   ├── public/                     # Static assets, branding, and icons
│   ├── package.json                # Dependencies and build scripts
│   ├── vite.config.ts              # Vite 8 build and tooling configuration
│   ├── vercel.json                 # Vercel deployment configuration & reverse-proxy
│   └── README.md                   # Frontend SaaS platform documentation
│
├── mobile-app/                     # Cross-platform Flutter + Android mobile application
│   ├── lib/                        # Flutter Dart source code (screens, controllers, models, BLE)
│   ├── android/                    # Android host project with BLE GATT & background telemetry bridge
│   ├── assets/                     # App branding, icons, and medical emergency illustrations
│   ├── pubspec.yaml                # Flutter dependencies and asset registrations
│   └── README.md                   # Mobile application architecture and build guide
│
├── esp32-firmware/                 # Embedded systems & hardware sensor firmware
│   ├── ESP32_Triage_Firmware/      # ESP32 C++/Arduino firmware (ESP32_Triage_Firmware.ino)
│   ├── Protocol/                   # Binary struct layouts, GATT UUIDs, state enums (PROJECT_GUIDE.h)
│   ├── Circuit/                    # Breadboard wiring guide, component BOM, and GPIO pinout table
│   ├── deploy_firmware.py          # Automated firmware flasher & verifier
│   └── flash_esp32.bat             # Windows one-click flashing script
│
├── docs/                           # Centralized documentation and database assets
│   ├── database/                   # PostgreSQL schema definitions, migrations, and seed data
│   ├── DEPLOYMENT_GUIDE.md         # Production deployment instructions
│   └── RENDER_ENV_SETUP.md         # Render environment variable configuration
│
├── render.yaml                     # Render Infrastructure as Code configuration
├── .gitignore                      # Monorepo git ignore rules
├── .env.example                    # Environment variables template
└── README.md                       # Master documentation
```

---

## 4. Implemented Features & Core Capabilities

### 1. React Web Application (Segregated Multi-Portal Healthcare SaaS)
- **Three Segregated Portals Enforced by Login Type & Build Target:**
  - **Citizen / Patient Portal (`/citizen`, `src/portals/citizen/`, `build:citizen` -> `dist-citizen/`):** Treats Citizen and Patient as **one unified role (`CITIZEN`)** with personal present-GPS SOS dispatch (online REST/SSE and local offline `localStorage` queue + auto-sync with zero hardcoded coordinates), live SOS locator map, Digital Medical ID & contacts, personal ESP32/wearable monitoring, read-only hospital directory, AI First-Aid Guide, Simulation Lab, and an integrated **Field Responder Mode** tab (`/responder`) for `RESPONDER` volunteers.
  - **Hospital Staff Portal (`/hospital`, `src/portals/hospital/`, `build:hospital` -> `dist-hospital/`):** Dedicated Emergency Department triage workspace (`HOSPITAL_STAFF` only) with inbound casualty queue synced via SSE, 1-click Accept/Decline triage modals, inbound Hospital Emergency Map, trauma bay preparation checkpoints, bed/ICU capacity management, and Fleet/Responder/Intake records.
  - **System Administrator Portal (`/admin` & `/admin/governance`, `src/portals/admin/`, `build:admin` -> `dist-admin/`):** Central network command (`ADMIN` only) with real-time KPIs, **RBAC & Partner Governance** console (toggle user active status, assign user roles, verify hospitals, certify responders), global Fleet/Hospital/Hardware oversight, and System Audit Logs (`/audit-logs`).
- **Role-Based Access Control Matrix & Seeded Accounts:** See [frontend/README.md](frontend/README.md) and [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for the complete portal/route/API permission table across `CITIZEN`, `RESPONDER`, `HOSPITAL_STAFF`, and `ADMIN`. Citizen / Patient and Responder profiles are **not pre-seeded** (self-register cleanly via UI); pre-seeded non-registrable accounts are `admin@email.com` (`ADMIN`) and `hospitalstaff@email.com` (`HOSPITAL_STAFF`) with password `Password@123`.
- **Design System & Offline Continuity:** Light Mode default with Dark Mode switch, IndexedDB map tile caching (`leaflet.offline`) + crisp local offline vector grid canvas, and offline SOS queueing.

### 2. Spring Boot REST API & Geospatial Services
- **Stateless JWT Authentication:** Secure role-based authorization with dual-mode authentication.
- **Flyway Database Versioning:** Schema migrations managed with `validate` DDL policy against PostgreSQL.
- **Geospatial Proximity Engine:** Haversine formula calculation computing distance and estimated travel times between casualty coordinates, available ambulances, and accredited hospitals.
- **Server-Sent Events (SSE) Broadcast:** Instant zero-polling emergency notifications pushed to active web and mobile clients via `/api/v1/emergencies/stream`.
- **Hardware Telemetry Ingestion:** Accepts real-time sensor packets from ESP32 hardware modules with automatic incident generation upon high-G impact or abnormal vitals detection.

### 3. Mobile Companion (Flutter & Android Jetpack Compose)
- **Offline-First One-Touch SOS (Present Live GPS):** Always-enabled SOS dispatch using present live or cached device GPS (`LocationNotifier` with `SharedPreferences` last-fix caching and zero hardcoded default coordinates), 5-second manual cancellation countdown (10-second window for ESP32 BLE emergencies), and offline pending SOS queueing with automatic backend sync.
- **Live Map & Offline Continuity:** `LiveMapScreen` and `EmbeddedAccidentZoneMap` render clean pulsing SOS pin markers across Phone SOS, Web SOS, ESP32 triggers, and Lab Simulation without hardcoded red circular zone overlays or hardcoded coordinate defaults, backed by an `OfflineVectorGridLayer` for offline operation.
- **CSP Prototype Simulation & BLE Hardware Bridge:** 20 Hz IMU/MAX30102 simulation (`SimulationScreen`) defaulting to live device GPS + live BLE GATT parser for binary `0xAA` telemetry and `0xEE` emergency alerts.
- **Offline First-Aid Directory:** Searchable emergency care procedures (`assets/first_aid.json`) available without cellular connectivity.

### 4. ESP32 Hardware Triage Firmware
- **Sensors & Actuators:** ESP32 DevKit v1 (powered via 5V USB), DFRobot MPU6050 6-axis IMU (`0x68`), MAX30102 optical heart/SpO2 sensor (`0x57`), Same Sky active buzzer on `GPIO 25` via NPN BJT low-side driver with flyback diode & base/pull-down resistors, and manual cancel push button on `GPIO 33`.
- **Algorithm:** Multi-stage impact detection (`|A| >= 3.20g`, 400 ms peak capture, 3.0 s immobility check, **10-second** accelerating countdown buzzer on `GPIO 25`) with a 10-slot offline FIFO emergency ring buffer.
- **Protocol:** Custom binary GATT characteristics (`20B` `0xAA` telemetry and `19B` `0xEE` emergency with XOR checksums).

---

## 5. Local Development Workflow

### Prerequisites
- **Java:** OpenJDK 21 LTS or Eclipse Temurin 21
- **Maven:** Version 3.9+ (or use root wrapper)
- **Node.js:** Node 20+ and npm 10+
- **Flutter SDK:** Version 3.20+ (for mobile app)

### 1. Backend Setup & Startup
You can launch the backend either from the repository root or from the `backend/` directory (it reads `SPRING_PROFILES_ACTIVE` from `backend/.env`; quote `-D...` flags in Windows PowerShell):

```bash
# Option A: From repository root (defaults to active profile in backend/.env)
mvn -f backend/pom.xml spring-boot:run

# Override profile explicitly (quoted for Windows PowerShell 5.1 compatibility)
mvn -f backend/pom.xml spring-boot:run "-Dspring-boot.run.profiles=dev"

# Option B: Directly from backend directory
cd backend
mvn spring-boot:run
```
The backend starts on `http://localhost:8080`. Access Swagger UI at `http://localhost:8080/swagger-ui.html`.

### 2. Frontend Setup & Startup
Navigate to the `frontend/` directory:

```bash
cd frontend

# Install dependencies
npm install

# Start local Vite development server (unified login-gated portals or dedicated portal servers)
npm run dev           # Unified portal on http://localhost:5173
npm run dev:citizen   # Standalone Citizen / Patient portal (:5173)
npm run dev:hospital  # Standalone Hospital Staff portal (:5174)
npm run dev:admin     # Standalone System Admin portal (:5175)

# Run production build validation (unified dist/ and 3 segregated dist-<portal>/ websites)
npm run build
npm run build:portals
```
The frontend dev server runs at `http://localhost:5173` with hot module replacement (HMR).

### 3. Mobile Client Setup
Navigate to `mobile-app/`:

```bash
cd mobile-app
flutter pub get
flutter test --no-pub
flutter run
```

---

## 6. Cloud Deployment Guide

### Backend on Render
The backend is deployed as a Docker container on Render.

- **Authoritative Configuration:** `render.yaml` at repository root
- **Render Root Directory:** Blank (repository root)
- **Dockerfile Path:** `./backend/Dockerfile`
- **Docker Build Context:** `./backend`
- **Plan / Region:** Free / Singapore (`singapore`)
- **Active Profile:** `postgres` or `prod` (connects to Supabase / Neon PostgreSQL via environment variables)

### Frontend on Vercel
The frontend is deployed on Vercel as a single-page application (SPA).

- **Production URL:** [https://frontend-seven-zeta-99.vercel.app](https://frontend-seven-zeta-99.vercel.app)
- **Vercel Root Directory:** `frontend`
- **Build Command:** `npm run build` (`tsc -b && vite build`)
- **Output Directory:** `dist`
- **Configuration:** `frontend/vercel.json` provides SPA fallback rewrites and security headers

---

## 7. Verification & Build Status

| Module | Test Target | Verification Command | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Backend** | Java 21 Compilation | `mvn clean compile` | **PASSED** | 105 classes compiled cleanly with zero warnings or errors |
| **Backend** | Spring Boot Tests | `mvn test -f backend/pom.xml` | **PASSED** | Maven Surefire executed successfully |
| **Frontend** | Engine & RBAC Unit Tests | `npm test --prefix frontend` | **PASSED** | Node unit tests (`tests/cspSimulationEngine.test.ts` & `tests/rbac.test.ts`) |
| **Frontend** | TypeScript & Segregated Portal Builds | `npm run build && npm run build:portals` (in `frontend/`) | **PASSED** | TypeScript (`tsc -b`), unified `dist/`, plus `dist-citizen/`, `dist-hospital/`, `dist-admin/` |
| **Mobile** | Flutter Analyze & Tests | `flutter analyze --no-fatal-infos && flutter test --no-pub` | **PASSED** | Static analysis clean and Flutter unit/widget suites passing |
| **Symlink Audit** | Repository Integrity | `git ls-files -s \| grep 120000` | **PASSED** | Zero symbolic links tracked in Git |

---

## 8. Academic Citation & Contributors

- **Institution:** Vasireddy Venkatadri Institute of Technology (VVIT)
- **Department:** Computer Science and Engineering
- **Student Investigator:** VSK (Reg. No: 24BQ1A054O)
- **Faculty Supervisor:** Mr. G. Lakshmi Narayana (Assistant Professor, Dept. of CSE)
- **Academic Year:** 2024–2026
