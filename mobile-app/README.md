# Emergency Alert and Hospital Assistance System — Flutter Mobile App

### Cross-Platform Emergency Assistance & Citizen Companion Application

**Official Project Name:** Emergency Alert and Hospital Assistance System  
**Project Type:** Community Service Project (CSP)  
**Academic Programme:** Bachelor of Technology (B.Tech)  
**Institution:** Vasireddy Venkatadri Institute of Technology (VVIT), Guntur, Andhra Pradesh  
**Department:** Computer Science and Engineering  
**Batch:** Batch 8  
**Prepared by:** VSK (Reg. No: 24BQ1A054O)  
**Project Guide:** Mr. G. Lakshmi Narayana (Assistant Professor)  

**Live Production Deployments:**
- **Web App (Vercel):** [https://frontend-seven-zeta-99.vercel.app](https://frontend-seven-zeta-99.vercel.app)
- **Backend API (Render):** [https://emergency-alert-and-hospital-assistance.onrender.com](https://emergency-alert-and-hospital-assistance.onrender.com)
- **Swagger UI:** [https://emergency-alert-and-hospital-assistance.onrender.com/swagger-ui.html](https://emergency-alert-and-hospital-assistance.onrender.com/swagger-ui.html)

---

## 1. Overview & Architecture

The **Emergency Alert and Hospital Assistance System Mobile App** serves as the citizen's primary field companion. Engineered in Flutter (Dart), it provides an offline-first emergency response pipeline, an interactive first-aid reference guide, and automatic synchronization with the Spring Boot backend on Render.

```text
ESP32 Firmware (IMU & BLE GATT) ──Bluetooth LE──> Mobile App (Flutter) ──HTTPS──> Spring Boot API
                                                         │
                                                         └──Local Persistence (Offline Buffer)
```

- **Framework:** Flutter 3.x (Dart 3.x)
- **Authentication & Pre-Seeded Access:** Citizen / Patient and Volunteer Responder accounts are **not pre-seeded**; create an account via **Register Profile**. Non-self-registrable staff accounts (`hospitalstaff@email.com` for Hospital Staff and `admin@email.com` for Admin, password `Password@123`) can also sign in directly.
- **State Management:** Riverpod 2.6
- **Routing:** `go_router` 14.8
- **Networking:** Dio 5.11 with automatic JWT interceptors and connectivity detection
- **Local Persistence & GPS:**
  - `flutter_secure_storage` for encrypted JWT credentials
  - `shared_preferences` for last known live GPS fix persistence, offline pending SOS incident queue (`offline_pending_sos_v1`), cached contacts, and medical profiles
- **Mapping & Live SOS Markers:** OpenStreetMap (`flutter_map` 7.0 + `latlong2`) with `OfflineVectorGridLayer` local backdrop and live GPS SOS beacons across `LiveMapScreen`, `SosScreen`, and `SimulationScreen` (zero hardcoded red circle overlays or hardcoded default coordinates)
- **Offline First Aid:** Authoritative emergency first-aid knowledge base (`assets/first_aid.json`) complying with Red Cross and WHO guidelines
- **ESP32 Hardware Integration:** Real-time `20B` (`0xAA`) telemetry & `19B` (`0xEE`) emergency parser over BLE GATT with a 10-second BLE hardware countdown window

---

## 2. Core Capabilities

### 1. Offline-First Emergency SOS (Dynamic Present GPS)
- Always-enabled emergency SOS trigger using present device GPS (`LocationNotifier` with `Geolocator.getLastKnownPosition()` and `SharedPreferences` last-fix recovery).
- 5-second manual phone safety countdown (or **10-second** countdown when synced with ESP32 BLE GPIO 25 buzzer alarm).
- Local offline SOS creation immediately plots the present-GPS SOS beacon on `SosScreen` and `LiveMapScreen` (requiring real or cached live GPS without hardcoded fallback coordinates), persists locally when offline, and auto-syncs to Spring Boot once network connectivity returns.

### 2. Durable Local Storage & Sync Engine
- Every offline SOS incident is persisted to local device storage (`SharedPreferences`) prior to server confirmation.
- `EmergencyNotifier.syncOfflineIncidents()` detects restored connectivity and dispatches queued incidents using unique `idempotencyKey` values to prevent duplicate records.

### 3. Curated Emergency First-Aid Directory
- Instant offline access to life-saving step-by-step instructions for 10 critical trauma scenarios:
  1. CPR / Cardiac Arrest
  2. Severe Bleeding & Hemorrhage
  3. Road Traffic Accidents
  4. Burns & Scalds
  5. Choking & Airway Obstruction
  6. Seizures & Epilepsy
  7. Fractures & Spinal Trauma
  8. Electric Shock
  9. Heat Stroke & Hypothermia
  10. Poisoning & Chemical Exposure

### 4. Real-Time Hospital Discovery
- Haversine-based proximity listing of nearby participating emergency centers.
- Real-time visibility into available ICU beds, trauma facilities, and ambulance fleets.

### 5. Hardware Sensor Hub & CSP Simulation Lab
- Active connection health indicator with paired ESP32 accident detection hardware over BLE GATT.
- **CSP Prototype Simulation (`SimulationScreen`):** Interactive 20 Hz IMU/MAX30102 simulation defaulting to present device GPS (`LIVE_GPS`), 10-second `GPIO 25` buzzer countdown, `20B`/`19B` BLE packet inspection, 10-slot FIFO dead-zone buffer, and embedded SOS map preview.

---

## 3. Directory Structure

```
mobile-app/
|-- android/                        # Android platform project & Gradle build
|-- ios/                            # iOS platform project & Xcode workspace
|-- assets/                         # Curated emergency first-aid guides & icon assets
|-- lib/
|   |-- core/
|   |   |-- constants/              # ApiEndpoints configuration (Render production URL)
|   |   |-- network/                # Dio client with JWT interceptor & retry policies
|   |   |-- storage/                # LocalStore persistent caching engine
|   |   |-- sync/                   # Background idempotency sync engine
|   |   `-- theme/                  # High-contrast clinical and emergency styling
|   |-- models/                     # Incident, triage, hospital, user, and expense data models
|   |-- providers/                  # Riverpod state notifiers & view models
|   |-- router/                     # Navigation route definitions (GoRouter)
|   |-- services/                   # BLE GATT binary parser & external launcher services
|   |-- views/                      # Screens (Home, SOS, Map, Simulation, Hardware, Triage, Profile)
|   |-- widgets/                    # Reusable SaaS cards & shared AccidentZoneMap overlays
|   `-- main.dart                   # Application entry point
|-- test/                           # Flutter unit and widget test suites
|-- pubspec.yaml                    # Package dependencies and asset declarations
`-- README.md                       # Mobile client documentation
```

---

## 4. Running & Testing the Mobile Application

### Step 1: Install & Verify
```bash
cd mobile-app
flutter pub get
flutter analyze --no-fatal-infos
flutter test --no-pub
```

### Step 2: Build Single Release APK & Launch on Target Device
```bash
# Run on connected Android device or emulator:
flutter run

# Build a single universal release APK (output at build/app/outputs/apk/release/app-release.apk):
flutter build apk --release --no-pub
```
