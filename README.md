# MedAssist+

AI-powered healthcare navigation and management platform. Streamlines patient triage, appointment booking, queue management, and medical report summarization through an intelligent multi-service architecture.

---

## Architecture

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│    Mobile App     │────▶│     Backend       │────▶│    AI Service     │
│   (Expo/RN)      │◀────│   (Express/TS)    │◀────│   (FastAPI/Py)    │
└──────────────────┘     └────────┬─────────┘     └──────────────────┘
                                  │
                                  ▼
                         ┌──────────────────┐
                         │    MongoDB        │
                         │  (in-memory/Atlas)│
                         └──────────────────┘
```

| Service | Port | Tech |
|---------|------|------|
| `ai-service/` | `5001` | Python 3, FastAPI, Uvicorn, Pydantic |
| `backend/` | `4000` | Node.js 20+, Express 5, TypeScript, Mongoose |
| `mobile/` | Expo | React Native 0.81.5, Expo SDK 54, Expo Router |

---

## Features

- **Symptom Triage Chat** — Multi-turn AI conversation to assess symptoms and determine urgency (voice input + read-aloud supported)
- **AI Pre-Consultation Interview** — Collects patient basics and symptom follow-ups, then writes a structured summary for the doctor
- **AI Patient Summary** — Doctor consultation view with the AI summary, symptoms, urgency, and notes
- **AI Urgency Guidance** — Symptom Check assigns green / yellow / orange / red and applies it to booking
- **Smart Slot Recommendation** — Suggests times from doctor availability and estimated wait
- **Doctor Discovery** — Browse and search doctors by specialization
- **Appointment Management** — Book, view, and cancel appointments
- **Priority Queue** — Explicit "Join queue" after booking, token, live position/ETA via WebSocket, doctor calling, and urgency-based priority
- **Medical Reports** — Doctor-authored visit reports with AI-generated plain-language summaries
- **Report OCR Scan** — Photograph one or more paper reports; tesseract.js extracts the text and MedAssist builds a single point-wise digest (abnormal results, trends, diagnoses, medicines, follow-ups) that doctors can scan in seconds
- **Prescriptions & Follow-ups** — Doctors write structured prescriptions after a consultation; patients get a digital copy
- **Health Timeline** — Every appointment, report, prescription, pre-consultation, and triage in one chronological journal
- **Family & Guardian Mode** — Invite a family account by email; the member must consent before their records can be viewed, and access can be revoked
- **Notifications** — In-app inbox plus optional Expo push (device token registration and tap-to-deep-link). Covers appointment confirmation/reminders/cancellation, queue position, doctor availability, reports, prescriptions, and family invitations
- **Auth** — JWT-based registration, login, refresh, and role-based access (patient/doctor/admin)

---

## Getting Started

### Prerequisites

- **Node.js** >= 20
- **Python** >= 3.10
- **npm** (comes with Node.js)

### 1. AI Service (Terminal 1)

```bash
cd ai-service
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
python run.py
```

Runs on `http://localhost:5001`. Works offline with rule-based triage by default. Set `LLM_API_KEY` in `.env` to enable LLM-powered responses.

### 2. Backend API (Terminal 2)

```bash
cd backend
npm install
copy .env.example .env       # Windows
# cp .env.example .env       # macOS/Linux
npm run dev
```

Runs on `http://localhost:4000`. Uses in-memory MongoDB by default (auto-downloads on first run). Set `MONGODB_URI` in `.env` to use MongoDB Atlas.

### 3. Mobile App (Terminal 3)

```bash
cd mobile
npm install
npm start
```

Opens Expo dev tools. Press `w` for web, scan QR for mobile (Expo Go app).

### Demo accounts

Every seeded specialty has one doctor account. All doctor accounts use the password `Doctor@123`.

| Code | Doctor | Specialty | Login email |
|------|--------|-----------|-------------|
| D001 | Dr. Rajesh Kumar | General Physician | `rajesh.kumar@medassist.app` |
| D002 | Dr. Meera Iyer | Cardiologist | `meera.iyer@medassist.app` |
| D003 | Dr. Suresh Kumar | Orthopedic Specialist | `suresh.kumar@medassist.app` |
| D004 | Dr. Lakshmi Devi | Gynecologist | `lakshmi.devi@medassist.app` |
| D005 | Dr. Anand Venkatesh | Neurologist | `anand.venkatesh@medassist.app` |
| D006 | Dr. Priya Sharma | Dermatologist | `priya.sharma@medassist.app` |
| D007 | Dr. Nandini Rao | Pediatrician | `nandini.rao@medassist.app` |
| D008 | Dr. Kiran Reddy | ENT Specialist | `kiran.reddy@medassist.app` |
| D009 | Dr. Siva Prasad | Pulmonologist | `siva.prasad@medassist.app` |
| D010 | Dr. Deepa Menon | Endocrinologist | `deepa.menon@medassist.app` |
| D011 | Dr. Arvind Nair | Gastroenterologist | `arvind.nair@medassist.app` |
| D012 | Dr. Vikram Shetty | Urologist | `vikram.shetty@medassist.app` |
| D013 | Dr. Sneha Kulkarni | Psychiatrist | `sneha.kulkarni@medassist.app` |
| D014 | Dr. Rohan Gupta | Ophthalmologist | `rohan.gupta@medassist.app` |
| D015 | Dr. Ayesha Khan | Dentist | `ayesha.khan@medassist.app` |

Other demo accounts:

| Role | Email | Password |
|------|-------|----------|
| Patient | `gokul@example.com` | `Patient@123` |
| Admin | `admin@medassist.app` | `Admin@123` |

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4000` | API server port |
| `NODE_ENV` | `development` | Environment mode |
| `JWT_SECRET` | dev fallback | JWT signing secret. **Required in production**; the API refuses to start without it. |
| `JWT_EXPIRES_IN` | `7d` | Token expiry duration |
| `MONGODB_URI` | (empty) | MongoDB Atlas URI (empty = in-memory DB) |
| `DB_NAME` | `medassist` | Database name |
| `AI_SERVICE_URL` | `http://127.0.0.1:5001` | AI service base URL |
| `AI_SERVICE_API_KEY` | (empty) | Shared secret sent as `X-API-Key`; must match the AI service value |
| `EXPO_ACCESS_TOKEN` | (empty) | Expo push notification access token |
| `CORS_ORIGINS` | `*` | Allowed CORS origins |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate-limit window in milliseconds |
| `RATE_LIMIT_MAX` | `100` | Max requests per window |
| `AI_SERVICE_TIMEOUT_MS` | `25000` | Timeout for AI service requests |
| `BCRYPT_ROUNDS` | `10` | Password hashing rounds |

### AI Service (`ai-service/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `AI_SERVICE_HOST` | `0.0.0.0` | Bind address |
| `AI_SERVICE_PORT` | `5001` | Service port |
| `AI_SERVICE_API_KEY` | (empty) | Optional shared secret. When set, all endpoints except `/health` require `X-API-Key`. |
| `LLM_API_URL` | (empty) | OpenAI-compatible API URL |
| `LLM_API_KEY` | (empty) | API key for LLM |
| `LLM_MODEL` | (empty) | Model name (Groq: `openai/gpt-oss-20b`) |
| `LLM_TIMEOUT_SECONDS` | `20` | LLM request timeout in seconds |
| `LOG_LEVEL` | `INFO` | Python log level |
| `LANGUAGE` | `en` | Agent response language |

### Mobile (`mobile/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `EXPO_PUBLIC_API_URL` | (dev localhost) | Backend API base URL. Required for production builds; dev falls back to `localhost:4000` (Android emulator: `10.0.2.2:4000`). |

Sample/demo data is **off by default**. Settings → Test mode must be enabled explicitly; disabling it clears all fake appointments, queue entries, and reports.

Push notifications are optional. Native builds register an Expo push token after login; remote push requires an EAS project ID in `app.json` (`extra.eas.projectId`) and `EXPO_ACCESS_TOKEN` on the backend. Web uses the in-app inbox only. Tapping a push or inbox notification deep-links to the related queue, report, prescription, appointment, doctor, or family screen.

---

## API Endpoints

### Auth
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login, get JWT |
| POST | `/api/auth/logout` | Logout (client discards token) |
| GET | `/api/auth/me` | Current authenticated user |
| POST | `/api/auth/refresh` | Rotate/refresh JWT token |
| PATCH | `/api/auth/password` | Change password |

### AI / Chat
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/ai/chat` | Send message, get AI response |
| POST | `/api/ai/triage` | One-shot symptom triage |

### Doctors
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/doctors` | List doctors (search, specialization filter) |
| GET | `/api/doctors/:id` | Get doctor details + availability |

### Appointments
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/appointments` | List the current patient's appointments |
| POST | `/api/appointments` | Book an appointment (does **not** auto-join the queue) |
| GET | `/api/appointments/doctor/:doctorId` | Doctor's schedule (own schedule for doctors) |
| GET | `/api/appointments/patient/:patientId` | Patient appointments (self, linked guardian, treating doctor, admin) |
| PATCH | `/api/appointments/:id` | Update appointment status |
| DELETE | `/api/appointments/:id` | Cancel appointment (soft cancel) |

### Queue
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/queue/active` | Get current patient's active queue entry |
| POST | `/api/queue/join` | Join triage queue for an appointment (patients only) |
| GET | `/api/queue/doctor/:id` | List doctor's queue (owning doctor/admin only) |
| GET | `/api/queue/patient/:id` | List patient's queue |
| PATCH | `/api/queue/:id` | Update queue status (owning doctor/admin) |
| PATCH | `/api/queue/:id/cancel` | Leave the queue (patient) |
| PATCH | `/api/queue/:id/override` | Override priority score (owning doctor/admin) |

Live updates: connect with the JWT (`auth.token`), then subscribe to Socket.IO room `queue:<queue_id>` (`queue:subscribe`/`queue:unsubscribe` events). The server rejects unauthenticated sockets and checks that the patient, active family guardian, owning doctor, or admin may view that queue entry. Updates arrive as `queue:update` events with position/ETA/status.

### Pre-consultation
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/preconsult/start` | Start or resume the interview for an appointment |
| POST | `/api/preconsult/answer` | Submit the next answer |
| GET | `/api/preconsult/:appointmentId` | Fetch the stored interview / summary |

### Slots
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/slots/recommend` | Rank open slots by wait time and how soon they are |

### Doctor dashboard
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/doctor-dashboard/dashboard` | Upcoming appointments and queue snapshot |
| GET | `/api/doctor-dashboard/patients` | Patients with appointments in the doctor's care |
| GET | `/api/doctor-dashboard/patient-summary/:patientId` | Patient summary (own patients only) |
| GET | `/api/doctor-dashboard/consultation/:appointmentId` | Patient details, AI summary, urgency, notes |
| POST | `/api/doctor-dashboard/consultation/:appointmentId/diagnose` | AI diagnostic assistance |
| POST | `/api/doctor-dashboard/notes` | Add a doctor note |
| GET | `/api/doctor-dashboard/notes?queue_id=…` | Read notes for an owned queue/appointment |

### Notifications
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/notifications` | In-app inbox for the current user |
| PATCH | `/api/notifications/:id/read` | Mark a notification as read |
| POST | `/api/patients/notifications` | Register an Expo push token for the current user |

### Prescriptions
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/prescriptions` | Create prescription (doctor) |
| GET | `/api/prescriptions/me` | List own prescriptions |
| GET | `/api/prescriptions/patient/:patientId` | List a patient's prescriptions |
| GET | `/api/prescriptions/doctor` | List doctor's prescriptions |
| GET | `/api/prescriptions/:id` | Get prescription + doctor info |

### Health Timeline
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/timeline/me` | Own chronological health journal |
| GET | `/api/timeline/patient/:patientId` | Patient timeline (self, treating doctor, active family link, or admin) |

### Family
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/family` | List links created by the current guardian and their consent status |
| GET | `/api/family/invitations` | Pending access requests sent **to** the current patient |
| POST | `/api/family` | Invite a patient account by email (relation: parent/child/spouse/sibling/other) |
| PATCH | `/api/family/invitations/:linkId` | Accept/decline an invitation (`{ "accept": true|false }`) |
| DELETE | `/api/family/:userId` | Revoke a family link |

Record access requires an **active** link. Pending and declined invitations never grant access, and an accepted link is one-directional: the guardian can read the member's records, not the other way around.

### Report OCR Scan
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/scan` | Upload `image_base64`, get extracted text + structured point-wise insight |
| GET | `/api/scan/list` | List own scans |
| GET | `/api/scan/:id` | Get scan details |
| GET | `/api/scan/digest` | Consolidated digest of all scanned reports + clinical notes for the logged-in patient |
| GET | `/api/scan/digest/:patientId` | Same digest for a patient (patient/doctor/admin with access) |

The scan screen accepts up to 10 photos, uploads them sequentially, and then fetches one digest. The same digest is embedded in the doctor consultation and patient-lookup responses as `report_digest`, alongside the `scanned_reports` list.

### Medical Reports
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/reports` | List the current user's reports (patient or doctor view) |
| GET | `/api/reports/doctor` | List reports authored by the current doctor |
| GET | `/api/reports/patient/:patientId` | List a patient's reports (authorized access only) |
| POST | `/api/reports` | Create a report (doctor) |
| GET | `/api/reports/:id` | Get report details + cached summary |
| POST | `/api/reports/:id/summarize` | Generate/fetch the AI summary |

### Patients
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/patients/me` | Get current patient profile |
| PATCH | `/api/patients/me` | Update patient profile |
| GET | `/api/patients/:id` | Get a patient profile (self, active family link, treating doctor, admin) |

---

## Security Model

- **JWT everywhere** — REST routes require `Authorization: Bearer <token>`; Socket.IO connections require the same JWT in `auth.token`. Production startup fails if `JWT_SECRET` is unset. Tokens live in SecureStore on native and AsyncStorage on web (with one-time migration).
- **Role and relationship checks** — Patients see their own records and records shared through an **active** family link. Doctors see only patients with an appointment in their care, and only their own queues/appointments/reports. Admins may access all records.
- **Family consent** — A guardian invitation starts as `pending`; the invited patient must accept before any record is shared. Declining or revoking removes access.
- **Queue authorization** — A patient joins explicitly from Visits after booking. Queue reads, status changes, overrides, notes, and socket subscriptions are scoped to the patient, owning doctor, or admin.
- **CORS** — Bearer-token auth means cookies are not used, so credentialed CORS is disabled even when `CORS_ORIGINS=*`.
- **AI service** — Optional `AI_SERVICE_API_KEY` shared secret; when set, the backend sends `X-API-Key` and the AI service rejects unauthenticated calls except `/health`.
- **Test mode** — Off by default. Fake appointments, queue entries, and reports appear only after enabling Settings → Test mode.

---

## Project Structure

```
mediassist/
├── ai-service/           # Python FastAPI microservice
│   ├── app/
│   │   ├── agents/       # triage, preconsult, slot, report, appointment, queue agents
│   │   ├── config.py     # Environment config
│   │   └── main.py       # FastAPI app + route definitions
│   ├── tests/
│   ├── run.py            # Dev launcher
│   └── requirements.txt
├── backend/              # Node.js Express REST API
│   ├── src/
│   │   ├── config/       # Database, env, app config
│   │   ├── controllers/  # Route handlers
│   │   ├── middleware/    # Auth, validation, error handling
│   │   ├── models/       # Mongoose schemas
│   │   ├── routes/       # Express routers
│   │   ├── services/     # Business logic, AI client, notifications, realtime
│   │   ├── seed/         # Database seeder
│   │   └── utils/        # Helpers (idGen, logger, errors)
│   └── tests/
├── mobile/               # React Native / Expo mobile app
│   ├── app/
│   │   ├── (auth)/       # Login & register screens
│   │   ├── (tabs)/       # Home, AI chat, doctors, appointments, profile
│   │   ├── reports/      # Medical report detail + OCR scan screens
│   │   ├── prescriptions/ # Prescription list, detail, doctor write screen
│   │   ├── preconsult/   # AI pre-consultation interview
│   │   ├── doctor/       # Doctor profile + consultation view
│   │   ├── queue/        # Queue status screen (live WebSocket updates)
│   │   ├── notifications.tsx
│   │   ├── timeline.tsx  # Health timeline journal
│   │   └── family.tsx    # Family & guardian links
│   └── src/
│       ├── api/          # HTTP client, auth interceptors, socket.io client
│       ├── contexts/     # Auth provider
│       ├── services/     # Voice input (speech recognition + TTS)
│       └── types/        # TypeScript type definitions
└── README.md
```

---

## Scripts

### Backend
| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `tsx watch src/server.ts` | Start with hot reload |
| `build` | `tsc` | Compile TypeScript |
| `start` | `node dist/server.js` | Run compiled build |
| `seed` | `tsx src/seed/seed.ts` | Seed database with sample data |
| `test` | `node --import tsx --test --test-concurrency=1 tests/*.test.ts` | Run tests |

### Mobile
| Script | Command | Description |
|--------|---------|-------------|
| `start` | `expo start` | Start Expo dev server |
| `web` | `expo start --web` | Start with web target |
| `android` | `expo start --android` | Start with Android emulator |
| `ios` | `expo start --ios` | Start with iOS simulator |

---

## License

MIT
