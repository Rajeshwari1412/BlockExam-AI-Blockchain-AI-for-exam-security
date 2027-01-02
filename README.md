# ExamSentinel AI (BlockExam AI)

A full-stack exam security and insider threat detection platform built with **FastAPI**, **React (TypeScript)**, **Scikit-learn**, and **Solidity**. It monitors activity inside an online examination system, flags suspicious behavior with explainable anomaly scoring, notifies analysts over WebSockets, and records SHA-256 event hashes on an Ethereum-compatible smart contract ledger so audit logs cannot be quietly altered.

[![CI](https://github.com/Rajeshwari1412/BlockExam-AI-Blockchain-AI-for-exam-security/actions/workflows/ci.yml/badge.svg)](https://github.com/Rajeshwari1412/BlockExam-AI-Blockchain-AI-for-exam-security/actions/workflows/ci.yml)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/Frontend-React_18_%2B_TypeScript-61DAFB?logo=react&logoColor=black)
![Solidity](https://img.shields.io/badge/Contract-Solidity_0.8.20-363636?logo=solidity&logoColor=white)
![Scikit-Learn](https://img.shields.io/badge/ML-Isolation_Forest-F7931E?logo=scikit-learn&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

---

## Table of Contents

- [Introduction](#introduction)
- [Problem Statement](#problem-statement)
- [Proposed Solution](#proposed-solution)
- [Objectives](#objectives)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture and Workflow](#system-architecture-and-workflow)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Demo Accounts](#demo-accounts)
- [Implementation Details](#implementation-details)
- [Testing and Verification](#testing-and-verification)
- [Screenshots and Demo](#screenshots-and-demo)
- [Challenges and Learnings](#challenges-and-learnings)
- [Future Enhancements](#future-enhancements)
- [Conclusion](#conclusion)
- [Author](#author)

---

## Introduction

**ExamSentinel AI** (repository: **BlockExam AI**) is an academic cybersecurity project I built to explore how machine learning, multi-step analysis agents, and blockchain audit trails can work together to protect online examination systems.

Most exam platforms only focus on authentication and basic database logging. If someone with legitimate internal access — like a compromised staff account or a rogue administrator — downloads question papers late at night or edits logs in the database, ordinary systems either miss it or cannot prove that it happened. I built this project to monitor exam activity as it happens, explain *why* an action looks risky, and verify whether audit records match their original cryptographic hash.

**Who can use or learn from this project:**
- **Universities and exam boards** looking for practical monitoring patterns around question paper vaults and staff accounts.
- **Security analysts and students** who want a hands-on sandbox to see how Isolation Forest anomaly detection, Merkle proofs, TOTP MFA, and Solidity smart contracts fit together in one web app.
- **Recruiters and evaluators** reviewing full-stack, ML, and Web3 integration in a single repository.

---

## Problem Statement

High-stakes exams hold sensitive assets such as encrypted question papers, candidate rosters, and submitted answer sheets. The main real-world risks are:

1. **Insider misuse and compromised credentials:** Staff accounts already have permission to view exam materials, so static login checks alone do not catch abnormal behavior (such as unusual IP addresses, new devices, after-hours vault access, or sudden bulk downloads).
2. **Database log tampering:** When security logs live only in a standard SQL database, someone with elevated database privileges can modify or delete rows to hide evidence.
3. **Hard-to-interpret alerts:** Raw anomaly scores from ML models do not tell an analyst what actually happened or what action to take next.

---

## Proposed Solution

Instead of relying on a single rule check or a black-box ML score, ExamSentinel AI runs every logged activity through a layered pipeline:

1. **Behavioral and rule monitoring:** Checks working hours, known IP addresses, device fingerprints, and event velocity against each user's baseline.
2. **Explainable anomaly detection:** Uses a Scikit-learn `IsolationForest` trained on 10 behavioral features and calculates feature contributions so analysts can see which factors pushed the score up.
3. **Correlated investigation:** Groups related events into an incident timeline with a root-cause hypothesis and suggested next steps. When a Gemini or OpenAI API key is set, the investigation agent can use an LLM for narrative synthesis; otherwise it falls back cleanly to a deterministic rule-based engine.
4. **Tamper-evident blockchain ledger:** Hashes each important security event with SHA-256, anchors it to the `AuditLedger.sol` smart contract (with optional Merkle tree batching for compact inclusion proofs), and includes a tampering sandbox to prove mismatches are flagged immediately.

---

## Objectives

- Monitor exam-system events across six distinct user roles using JWT authentication and optional RFC 6238 TOTP multi-factor authentication.
- Detect unusual insider behavior using a 10-feature `IsolationForest` model and translate scores into a 0–100 risk level.
- Organize analysis logic into seven focused agents coordinated by a single orchestrator.
- Record canonical SHA-256 hashes of security events and exam submissions in `AuditLedger.sol` and support Merkle proof verification.
- Push high-risk alerts to the dashboard in real time over WebSockets.
- Provide an interactive 7-step threat simulator so anyone reviewing the project can watch the full detection, alert, investigation, and tamper-check lifecycle without manual setup.

---

## Features

| Feature | What It Does |
|---|---|
| **Role-Based Access Control (RBAC)** | Server-side (`require_roles` in FastAPI) and UI-level permissions across 6 roles (`Super Admin`, `Security Analyst`, `Exam Admin`, `Question Paper Manager`, `Invigilator`, and `Candidate`) with JWT auth, bcrypt/argon2 password hashing, public-signup restriction to `Candidate`, and Super Admin status toggle with self-suspension protection. |
| **Refresh Tokens, Rate Limiting & Login History** | Issues rotated refresh tokens with reuse detection (`POST /api/v1/auth/refresh`), explicit revocation on sign-out (`POST /api/v1/auth/logout`), sliding-window failed-login rate limiting (`429`), and a persisted `LoginHistory` audit table shown in the Users & Security page. |
| **TOTP Multi-Factor Authentication** | Generates RFC 6238 Base32 secrets, `otpauth://` URIs for Google Authenticator/Authy, and verifies 6-digit codes with constant-time comparison (`hmac.compare_digest`). |
| **7-Agent Network (React Flow)** | Interactive `@xyflow/react` node graph showing all 7 cooperative agents, animated pipeline edges, live status, average latency, and clickable run-inspection panel. |
| **ML Threat Intelligence, XAI & Evaluation** | Dedicated page connected to `/api/v1/ml/status`, `/retrain`, `/predict`, and independent synthetic evaluation metrics (`evaluate_model.py` + `model_registry.py`), with 10-feature interactive sliders, presets, and a Recharts feature-contribution breakdown. |
| **Real-Time WebSocket Alerts** | Streams live alerts (`ws://localhost:8000/api/v1/ws`) to the SOC dashboard banner when risk exceeds the configured threshold (`AUTO_ALERT_THRESHOLD=65`). |
| **Blockchain Audit Ledger & Merkle Proofs** | Dedicated Explorer, SHA-256 Verifier (distinct `NOT_ANCHORED` vs `TAMPER_DETECTED` feedback), Merkle Proof panel, and clearly labeled Tamper Sandbox (`EVT-*` activity records with inline error feedback) backed by `AuditLedger.sol` (with local mock fallback and live RPC health reporting). |
| **Role-Separated Exam & Proctoring Workflow** | Question Paper Managers create/edit/delete questions & drafts, upload Fernet AES encrypted `.pdf`/`.docx`/`.txt` files, download watermarked `.txt` or decrypted originals, seal hashes, and audit access history; **Exam Admins** schedule metadata-only exams with start/end date-time pickers, edit schedules, delete empty unsealed exams, inspect enrolled rosters (`enrollment_no`, `seat_number`), assign/unassign candidates and invigilators (with room labels), see paper-readiness badges (`PAPER SEALED` / `DRAFT PAPER` / `NO PAPER YET`), and view Vault **metadata only** (question contents strictly restricted to QP Manager & Super Admin). |
| **Multi-Signal Autonomous AI Proctoring** | Detects **13 real signals** (browser focus/tab/clipboard/fullscreen/DevTools, server-side `IP_CHANGE`/`DEVICE_CHANGE`/`ABNORMAL_PACE`, and 5 WebRTC CV/audio signals: camera obstructed, face missing, multiple faces, movement anomaly, audio spike). Enforces a **camera/microphone gate**, repeating **dynamic diagonal watermark**, and **auto-blur shield** on focus loss. Auto-flags (`≥40`) or terminates/locks (`≥85`) sessions with WebSocket alerts, while terminated candidates can submit a logged `PROCTOR_APPEAL` for human-in-the-loop review. |
| **Guided 7-Step Threat Simulator** | Interactive demonstration with Start, Pause, Resume, Next Step, and Reset controls replaying a realistic insider threat sequence against the live backend pipeline. |
| **Optional LLM Forensic Copilot** | Supports Gemini (`gemini-2.5-flash` by default) or any OpenAI-compatible endpoint in `InvestigationAgent`, with automatic fallback to deterministic logic if no API key is configured. |

---

## Technology Stack

| Layer | Technologies Used |
|---|---|
| **Backend** | Python 3.10+ (CI runs on 3.11), FastAPI, Uvicorn, Pydantic v2 (`ConfigDict` / `SettingsConfigDict`), SQLAlchemy, Alembic |
| **Authentication & Security** | `python-jose` (JWT HS256), `passlib` / `bcrypt`, `argon2-cffi`, custom RFC 6238 TOTP module (`hmac`, `hashlib`, `base64`) |
| **Machine Learning & Data** | Scikit-learn (`IsolationForest`), NumPy, Pandas, Joblib |
| **Blockchain** | Solidity `^0.8.20`, Hardhat `2.22.2` (`@nomicfoundation/hardhat-toolbox`), Web3.py `>=6.15.0`, SHA-256 Merkle Tree |
| **Frontend** | React 18, TypeScript, Vite 5, Tailwind CSS 3, React Flow (`@xyflow/react`), Recharts, Axios, Lucide React |
| **Database** | SQLite (default local fallback), PostgreSQL 16 (via Docker Compose / `DATABASE_URL`) |
| **Real-Time & HTTP** | WebSockets, `httpx` |
| **Testing & CI/CD** | Pytest, `pytest-asyncio`, Docker & Docker Compose, GitHub Actions (`ci.yml`) |

---

## System Architecture and Workflow

```text
                    +-------------------------------------------+
                    |        React + TypeScript Frontend        |
                    |  SOC Dashboard | Exams | Ledger | Sim     |
                    +---------------------^---------------------+
                                          |
                                 REST API & WebSockets
                                          |
                    +---------------------v---------------------+
                    |          FastAPI Application Core         |
                    |   JWT + TOTP MFA + RBAC + Seeded Data     |
                    +---------------------+---------------------+
                                          |
               +--------------------------+--------------------------+
               |                                                     |
+--------------v--------------+                       +--------------v--------------+
|    7-Agent AI Pipeline      |                       |   Blockchain Audit Layer    |
|-----------------------------|                       |-----------------------------|
| 1. Activity Monitoring      |                       | AuditLedger.sol (Solidity)  |
| 2. Behavioral Analysis      |                       | SHA-256 Canonical Hashing   |
| 3. Anomaly Detection (ML)   |                       | Merkle Tree Batch Proofs    |
| 4. Threat Assessment        |                       | Mock Fallback (dev mode)    |
| 5. Investigation (LLM/Rule) |                       +-----------------------------+
| 6. Alert & Response (WS)    |
| 7. Blockchain Audit         |
+--------------+--------------+
               |
+--------------v--------------+
| Scikit-learn IsolationForest|
| 10-feature vector space     |
| 0-100 risk score + factors  |
+-----------------------------+
```

### Step-by-Step Request Workflow

1. **Event occurs:** A user logs in, accesses a question paper, submits an exam, or triggers a step in the 7-step Threat Simulator.
2. **Monitoring & Baseline Check:** `ActivityMonitoringAgent` validates the event (after-hours access, device/IP novelty) and `BehavioralAnalysisAgent` compares it against the user's historical profile.
3. **ML Outlier Scoring:** `FeatureExtractor` builds a 10-number vector and passes it to `IsolationForestDetector`, which returns an anomaly score and per-feature contribution percentages.
4. **Threat Assessment:** `ThreatAssessmentAgent` combines rule flags and ML output into a 0–100 risk score and assigns a threat category and MITRE-style tactic labels.
5. **Investigation & Incident Creation:** `InvestigationAgent` formats a readable evidence summary, root-cause hypothesis, and suggested containment steps.
6. **Real-Time Alerting:** If the risk score crosses the threshold (`> 65` by default), `AlertResponseAgent` raises an incident and broadcasts a live alert over WebSockets.
7. **Cryptographic Anchoring:** `BlockchainAuditAgent` computes the canonical SHA-256 hash and anchors it on `AuditLedger.sol` (or stores a verifiable mock record if no local Hardhat node is running). Records can also be grouped into a Merkle batch for compact inclusion proofs.

### 7-Step Progressive Threat Simulation

```text
Step 1: Normal login (office hours, known device)         -> LOW
Step 2: Unrecognized device fingerprint                   -> MEDIUM
Step 3: External/proxy IP switch                          -> MEDIUM
Step 4: After-hours exam vault access                     -> HIGH
Step 5: Restricted question paper access                  -> HIGH
Step 6: Bulk question paper download                      -> CRITICAL
Step 7: Privileged role modification attempt              -> CRITICAL
```

---

## Project Structure

```text
BlockExam-AI-Blockchain-AI-for-exam-security/
├── .github/workflows/ci.yml        # GitHub Actions CI: pytest, Vite build, Hardhat compile/test
├── .env.example                    # Template for local environment variables
├── docker-compose.yml              # Runs PostgreSQL 16, Hardhat node, FastAPI backend, and frontend
├── start.bat / start.sh            # Convenience startup scripts (Windows / Linux & macOS)
├── backend/
│   ├── Dockerfile
│   ├── alembic.ini                 # Alembic database migration configuration
│   ├── alembic/                    # Database migrations (0001_baseline_schema.py, 0002_exam_invigilators.py)
│   ├── requirements.txt            # FastAPI, SQLAlchemy, Alembic, Scikit-learn, Web3, Pytest, etc.
│   ├── app/
│   │   ├── main.py                 # FastAPI app entrypoint, CORS config, lifespan seeding, ML warm-up
│   │   ├── agents/                 # 7 agents + AgentOrchestrator
│   │   ├── api/
│   │   │   ├── router.py           # Combines all v1 routers
│   │   │   └── v1/                 # auth, exams, activities, ml_threats, agents, incidents,
│   │   │                           # blockchain, simulation, dashboard, ws
│   │   ├── blockchain/             # web3_client.py, merkle_tree.py, AuditLedgerABI.json
│   │   ├── core/                   # config.py, database.py, rate_limiter.py, security.py, totp.py, vault_crypto.py, websocket_manager.py
│   │   ├── ml/                     # feature_extractor.py, isolation_forest_detector.py,
│   │   │                           # risk_scorer.py, model_registry.py, evaluate_model.py
│   │   ├── models/                 # SQLAlchemy ORM models (including RefreshToken, LoginHistory, ExamSession)
│   │   ├── schemas/                # Pydantic v2 request/response schemas
│   │   └── services/               # activity, blockchain, incident, and simulator services
│   └── tests/                      # 32 pytest tests (agents, auth, exams, exam-admin, vault, auto-proctoring, ML, Merkle/MFA/AI, RBAC, security, Phase C)
├── blockchain/
│   ├── hardhat.config.js
│   ├── package.json
│   ├── contracts/AuditLedger.sol   # Solidity smart contract for immutable audit hashes
│   ├── scripts/deploy.js           # Deployment script for local Hardhat node
│   └── test/AuditLedger.test.js    # Smart contract unit tests
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx                 # Route layout and navigation
        ├── context/                # AuthContext, ThemeContext, WebSocketContext
        ├── services/api.ts         # Axios client pointing to backend API
        ├── types/index.ts          # Shared TypeScript interfaces
        ├── components/
        │   ├── blockchain/         # BlockExplorerTable, BlockchainVerifier, MerkleProofPanel, TamperDemoCard
        │   ├── dashboard/          # MetricCards, NetworkTopologyMap, AgentNetworkGraph, charts, XAI modal
        │   ├── exams/              # ExamList, CreateExamModal, CandidateExamTerminal, QuestionPaperVault, proctoring
        │   ├── incidents/          # AnalystActionModal, EvidenceViewer, ForensicReportModal, IncidentTimeline
        │   ├── layout/             # Navbar, Sidebar, LiveAlertBanner, MFASetupModal, GuideModal
        │   └── simulator/          # ScenarioRunner, ThreatStepTimeline
        └── pages/                  # Login, Dashboard, Activities, Agents (React Flow), ML & XAI, Exams,
                                    # QuestionPaperVault, LiveProctoring, Incidents, BlockchainAudit,
                                    # ThreatSimulator, UsersSecurity
```

---

## Installation and Setup

### Prerequisites
- **Python 3.10+** (tested locally on Python 3.12; CI uses Python 3.11)
- **Node.js 18+** and **npm** (CI uses Node.js 20)
- **Docker** *(optional, for running PostgreSQL + Hardhat + backend + frontend together)*

### 1. Clone the Repository

```bash
git clone https://github.com/Rajeshwari1412/BlockExam-AI-Blockchain-AI-for-exam-security.git
cd BlockExam-AI-Blockchain-AI-for-exam-security
```

### 2. Configure Environment Variables (Optional for Local Dev)

Copy `.env.example` to `.env` if you want to customize settings:

```bash
cp .env.example .env
```

Key variables:
- `DATABASE_URL` — defaults to `sqlite:///./examsentinel.db`; set a PostgreSQL URL if running Postgres.
- `SECRET_KEY` — replace the dev default before any shared/public deployment.
- `BLOCKCHAIN_RPC_URL` / `BLOCKCHAIN_CONTRACT_ADDRESS` / `BLOCKCHAIN_PRIVATE_KEY` — local Hardhat node values. *(The private key in `.env.example` is Hardhat's well-known public local test account #0 — never use it on a real network.)*
- `ENABLE_MOCK_BLOCKCHAIN_FALLBACK` — `True` lets you run and test the entire app without a running Hardhat node.
- `GEMINI_API_KEY` or `OPENAI_API_KEY` — optional; if left empty, `InvestigationAgent` automatically uses its deterministic investigation engine.

> `.env` is listed in `.gitignore` so secrets are not committed to Git.

### 3. Quick Start (1-Click Scripts)

- **Windows:**
  ```cmd
  start.bat
  ```
- **Linux / macOS:**
  ```bash
  chmod +x start.sh
  ./start.sh
  ```

### 4. Manual Start

**Backend:**
```bash
cd backend
python -m pip install -r requirements.txt
# Optional: run Alembic migrations against a fresh DB
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

On first startup, `main.py` automatically creates the database tables, seeds demo accounts/exams, and loads (or trains) the baseline `IsolationForest` model.

**Frontend (new terminal):**
```bash
cd frontend
npm install
npm run dev
```

**Local Blockchain Node (optional, new terminal):**
```bash
cd blockchain
npm install
npx hardhat node
# In another terminal:
npx hardhat run scripts/deploy.js --network localhost
```

### 5. Docker Compose

```bash
docker compose up --build
```

Access points:
- **SOC Frontend (Vite dev):** `http://localhost:5173` *(or `http://localhost:3000` under Docker)*
- **FastAPI Swagger Docs:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **WebSocket Feed:** `ws://localhost:8000/api/v1/ws`

---

## Demo Accounts

The backend seeds sample accounts for all six roles (with quick switching in the UI). Permissions are enforced on both FastAPI endpoints (`require_roles`) and React tabs/actions:

| Role | Demo Email | Password | Enforced Permissions |
|---|---|---|---|
| **Super Admin** | `superadmin@examsentinel.edu` | `Sentinel@2026` | Full system access across all exams, papers, users, proctoring, and security modules |
| **Security Analyst** | `analyst@examsentinel.edu` | `Sentinel@2026` | SOC dashboard, incidents, ML/XAI, live proctoring, read-only paper vault & access history |
| **Exam Admin** | `examadmin@examsentinel.edu` | `Sentinel@2026` | Schedule metadata-only exams (start/end time), edit schedules, delete empty unsealed exams, view enrolled roster, assign/unassign candidates & invigilators, view paper-readiness badges, review candidate appeals, oversee live sessions & certificates, Vault **metadata only** |
| **Question Paper Manager** | `qp.manager@examsentinel.edu` | `Sentinel@2026` | Create/delete `DRAFT` papers, add/edit/delete questions, upload/download Fernet AES encrypted files, seal SHA-256 hashes on-chain, view access history (cannot raise own download limit or tamper logs) |
| **Invigilator** | `invigilator.alpha@examsentinel.edu` | `Sentinel@2026` | Monitor live exam sessions, issue warnings/terminations, view submissions (no paper vault) |
| **Candidate** | `candidate.01@examsentinel.edu` | `Sentinel@2026` | Assigned exams only (`CS401`, `CY502`), take exam, view own certificates (403 on vault/proctoring) |

---

## Implementation Details

- **7-Agent Orchestrator (`backend/app/agents/`):** Each agent extends `BaseAgent` and focuses on one task — monitoring, behavioral comparison, ML outlier scoring, risk assessment, investigation, alert dispatch, and blockchain auditing. Separating them made it much easier to test each step and swap the investigation narrative between deterministic rules and an optional LLM.
- **ML Baseline, Registry & Evaluation (`backend/app/ml/`):** Because real confidential exam intrusion logs are unavailable for student projects, the detector trains a singleton `IsolationForest` on 5,000 synthetic normal activity rows across 10 features (and saves it with `joblib` via `model_registry.py`). `evaluate_model.py` runs an independent synthetic labelled evaluation set (separate seed, precision/recall/F1/ROC-AUC/confusion matrix).
- **Auth Lifecycle & Migrations (`auth.py`, `rate_limiter.py`, `alembic/`):** Uses short-lived JWT access tokens paired with hashed refresh tokens that rotate on each use and revoke all active sessions if reuse is detected. Failed logins are tracked in `LoginHistory` and throttled by a thread-safe sliding-window rate limiter (`429`). Alembic (`0001_baseline_schema.py`) manages baseline schema creation for fresh databases.
- **Dashboard & Proctor Persistence (`dashboard.py`, `exams.py`):** Risk radar dimensions are aggregated directly from SQL (`func.avg(RiskScore.*)`), blockchain status reflects real `blockchain_client.is_connected` checks (`CONNECTED_RPC` / `MOCK_LEDGER_FALLBACK`), and proctor actions (`WARN`, `CLEAR`, `TERMINATE`) mutate persisted `ExamSession` rows and emit audited activity events.
- **Multi-Signal Autonomous Proctoring (`exams.py`, `CandidateExamTerminal.tsx`, `LiveProctorMonitor.tsx`, `LiveProctoringGrid.tsx`):** Tracks **13 weighted signals** — browser (`TAB_SWITCH`, `WINDOW_BLUR`, `COPY_PASTE_ATTEMPT`, `FULLSCREEN_EXIT`, `DEVTOOLS_SHORTCUT`), server (`IP_CHANGE`, `DEVICE_CHANGE`, `ABNORMAL_PACE`), and WebRTC CV/audio (`PROCTOR_CAMERA_OBSTRUCTED`, `PROCTOR_FACE_MISSING`, `PROCTOR_MULTIPLE_FACES`, `PROCTOR_MOVEMENT_ANOMALY`, `PROCTOR_AUDIO_SPIKE`) — via `POST /api/v1/exams/{exam_id}/proctor-event`. Questions stay locked until camera/mic permission is granted, render with a faint repeating **dynamic diagonal watermark**, and blur out whenever focus leaves the window. Pre-seeded `TERMINAL-LAB-*` sessions bind the candidate's real browser IP/device on first live event. Crossed thresholds trigger `AUTO_PROCTOR_WARN` (`≥40`) or `AUTO_PROCTOR_TERMINATE` (`≥85`, locks submission with `403`). Candidates can submit a `PROCTOR_APPEAL` reviewed right on the proctoring card. *(Known browser limit: web apps cannot physically detect silent OS-level background capture tools or an external phone camera outside the webcam frame — watermarking is the real-world deterrence layer.)*
- **Explainable Risk Scoring (`backend/app/ml/risk_scorer.py`):** Computes a weighted `0–100` triage priority from **ML Anomaly (30%)**, **Exfiltration (25%)**, **Privilege (20%)**, **Behavioral Deviation (15%)**, and **Temporal (10%)**. Weights and thresholds (`AUTO_ALERT_THRESHOLD=65`, `CRITICAL≥85`) are configurable prototype defaults in `config.py` — treated as human-in-the-loop triage boundaries, not absolute verdicts of guilt.
- **Encrypted Question Paper Vault (`vault_crypto.py`, `exams.py`):** Uploaded `.pdf`, `.docx`, or `.txt` files (max 10 MB) are validated, encrypted at rest using Fernet (AES-128-CBC + HMAC-SHA256) under gitignored `backend/uploads/papers/`, hashed with SHA-256, and anchored on the ledger as `QUESTION_PAPER_FILE_UPLOADED`. Downloads enforce `COMPROMISED_LOCK` and `max_allowed_downloads` (`403` + `BULK_DOWNLOAD` log), stream with `X-Content-Type-Options: nosniff` and `X-Watermark-Tag`, and can only be overridden by `Super Admin` via `PATCH /api/v1/exams/papers/{id}/download-limit` (logged as `PERMISSION_MODIFICATION`).
- **Behavioral Cold-Start Dampening (`behavioral_analysis_agent.py`):** Accounts with limited historical activity are dampened instead of triggering false spikes from a single unusual action.
- **Smart Contract (`blockchain/contracts/AuditLedger.sol`):**
  - `recordAuditEvent(eventId, eventType, userId, recordHash, metadataUri)` — owner/authorized anchorer only; prevents duplicate `eventId` entries.
  - `verifyEventHash(eventId, claimedHash)` — compares `keccak256` digests of stored vs. claimed hashes and returns validity, timestamp, block number, and anchorer address.
  - `getAuditEvent`, `getEventCount`, `getEventIdByIndex`, `setAuthorizedAnchorer`, and `transferOwnership`.
- **Merkle Tree (`backend/app/blockchain/merkle_tree.py`):** Builds a deterministic SHA-256 binary tree (duplicating the trailing node on odd layers) to generate and verify compact sibling inclusion proofs for batched audit records.
- **TOTP MFA (`backend/app/core/totp.py`):** Implements RFC 6238 6-digit HMAC-SHA1 codes with a `±1` time-step window and constant-time comparison without adding heavy external MFA dependencies.
- **API Routers (`backend/app/api/v1/`):** Organizes REST and WebSocket routes cleanly into `auth`, `exams`, `activities`, `ml_threats`, `agents`, `incidents`, `blockchain`, `simulation`, `dashboard`, and `ws`.

---

## Testing and Verification

### Backend (`pytest`)
```bash
cd backend
python -m pytest tests -v
```
Current test suite covers **32 tests** across:
- `test_agents.py` — orchestrator pipeline, blockchain hashing & tamper detection
- `test_auth.py` — password hashing, JWT generation, register/login flow
- `test_auto_proctoring.py` — 8-signal weighted scoring, `AUTO_PROCTOR_WARN` → `DEVICE_CHANGE` + `DEVTOOLS_SHORTCUT` → `AUTO_PROCTOR_TERMINATE`, `403` submission lock, live violation chips, honest `NOT_CONNECTED` webcam status, and `CLEAR` reset
- `test_exam_admin_complete.py` — `paper_status` readiness transitions (`NO_PAPER` → `DRAFT` → `ENCRYPTED`), enrolled roster (`enrollment_no`, `seat_number`), invigilator assignment/scoping, `latest_appeal` display on live proctoring cards, and empty vs sealed exam deletion guards
- `test_exams_blockchain.py` — seeded exams/questions, submission anchoring & verification
- `test_ml_anomaly.py` — feature extraction, Isolation Forest prediction, risk scorer & MITRE mapping
- `test_new_technologies.py` — Merkle tree proofs & tamper rejection, batch anchoring, RFC 6238 TOTP, MFA lifecycle API, investigation agent endpoint
- `test_rbac_exams.py` — server-side 6-role RBAC enforcement (strict Exam Admin schedule-only separation, metadata-only Vault for Exam Admin & Analyst, Candidate blocked from vault/proctoring/unassigned exams, QP Manager sealing & history)
- `test_security_phase_ab.py` — unauthenticated request rejection across routers, privilege escalation & forged-event blocking, Super Admin self-suspension guard, `/auth/token` MFA handling, ML independent evaluation & dashboard SQL metrics, behavioral cold-start dampening
- `test_phase_c.py` — refresh token rotation, reuse detection & logout revocation, `LoginHistory` scoping & `429` rate limiting, persisted `ExamSession` proctor actions (`WARN` / `CLEAR`)
- `test_vault_complete.py` — full Question Paper Vault lifecycle (edit/delete questions, delete `DRAFT` vs protect sealed papers, Fernet encryption at rest check, invalid extension rejection, hard `max_allowed_downloads` `403` enforcement, and `Super Admin` quota override vs `QP Manager` `403`)

*(Verified locally: `32 passed in 35.07s`, 0 warnings. Also verified `python -m alembic upgrade head` through `0002_exam_invigilators` against a fresh SQLite database.)*

### Frontend Production Build
```bash
cd frontend
npm run build
```
*(Verified locally: `tsc && vite build` succeeds cleanly — 2,414 modules transformed.)*

### Smart Contracts (Hardhat)
```bash
cd blockchain
npm install
npx hardhat compile
npx hardhat test
```

### Continuous Integration
GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs all three checks automatically on every push and pull request to `main`.

---

## Screenshots and Demo

Add screenshots and links from your local run or deployment here:

- **Live Demo:** *(Add deployed URL here, if hosted)*
- **Demo Video:** *(Add YouTube / Loom walkthrough link here)*

| Screen | Placeholder |
|---|---|
| Login & Role Switcher / MFA Modal | `docs/screenshots/01-login.png` |
| SOC Security Dashboard & Topology Map | `docs/screenshots/02-dashboard.png` |
| 7-Step Threat Simulator | `docs/screenshots/03-simulator.png` |
| Incident Detail & Forensic Explanation | `docs/screenshots/04-incident.png` |
| Blockchain Ledger, Tamper Demo & Merkle Proof | `docs/screenshots/05-blockchain.png` |
| Candidate Exam Terminal & Proctoring Grid | `docs/screenshots/06-exams.png` |

---

## Challenges and Learnings

- **Making anomaly scores understandable:** A raw `IsolationForest` output is not useful on its own during an exam incident. Building per-feature attribution and combining it with clear rule flags made alerts far easier to explain.
- **Handling offline vs. live blockchain execution:** Requiring every reviewer to run a local Ethereum node first makes demos fragile. Designing a clean mock fallback alongside `Web3.py` and `AuditLedger.sol` kept the verification workflow easy to test while preserving real Solidity contract support.
- **Edge cases in Merkle trees:** Odd numbers of event hashes at any tree level required deterministic padding (duplicating the trailing node) so proof generation and verification always produce the exact same root.
- **Keeping config and CI accurate:** Replacing an outdated, mismatched Django CI workflow with a real 3-job workflow (`pytest`, `tsc && vite build`, Hardhat) and migrating all Pydantic schemas from `class Config` to `ConfigDict` / `SettingsConfigDict` removed deprecation warnings and duplicate schema definitions.
- **SQLite write-lock deadlock across agent sessions:** `ActivityService.log_and_process_activity` originally called `db.flush()` before invoking the 7-agent pipeline, while `BaseAgent`, `AlertResponseAgent`, and `BlockchainAuditAgent` opened separate `SessionLocal()` connections and committed. Committing the initial `ActivityEvent` before starting the pipeline and adding `rollback()`/`close()` cleanup in `BaseAgent._log_run` eliminated the deadlock cleanly.
- **Protecting secrets in Git:** Adding `.env` and `.env.*` rules (while keeping `.env.example`) prevents accidental commits of real LLM or JWT keys.

---

## Future Enhancements

- Train and evaluate the anomaly detector on anonymized, real-world exam telemetry rather than synthetic baseline distributions.
- Deploy `AuditLedger.sol` to a public Ethereum testnet (such as Sepolia) with automated contract verification and gas-cost tracking.
- Replace the local WebSocket in-memory manager with Redis Pub/Sub so multiple backend workers can broadcast alerts reliably.
- Store encrypted question papers in object storage (S3/MinIO) or IPFS rather than only metadata URIs.
- Add automated end-to-end UI tests (e.g., Playwright) and continue expanding Alembic migrations as the schema evolves.
- Split the frontend bundle with dynamic imports to clear Vite's >500 kB chunk-size notice.

---

## Conclusion

Building ExamSentinel AI brought together backend API design, unsupervised machine learning, cryptographic hashing, smart contracts, real-time messaging, and React TypeScript UI work inside a single cohesive project. More importantly, it gave me practical experience with why security tools need both **explainability** (so humans can trust and act on alerts) and **integrity guarantees** (so audit trails stay verifiable after the fact).

---

## Author

- **Rajeshwari** — GitHub: [@Rajeshwari1412](https://github.com/Rajeshwari1412)
- **Repository:** [BlockExam-AI-Blockchain-AI-for-exam-security](https://github.com/Rajeshwari1412/BlockExam-AI-Blockchain-AI-for-exam-security)
- **Contributions:** Issues and pull requests are welcome for learning improvements, bug fixes, or documentation updates.
