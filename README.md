# ExamSentinel AI 🛡️⛓️🤖

**A Decentralized Blockchain and Agentic AI Framework for Proactive Insider Threat Detection in Examination Systems**

[![CI](https://github.com/Rajeshwari1412/BlockExam-AI-Blockchain-AI-for-exam-security/actions/workflows/ci.yml/badge.svg)](https://github.com/Rajeshwari1412/BlockExam-AI-Blockchain-AI-for-exam-security/actions/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/Frontend-React_18_TypeScript-61DAFB.svg?logo=react&logoColor=black)](https://react.dev)
[![Solidity](https://img.shields.io/badge/Blockchain-Solidity_0.8.20-363636.svg?logo=solidity&logoColor=white)](https://soliditylang.org)
[![Scikit-Learn](https://img.shields.io/badge/ML-Isolation_Forest-F7931E.svg?logo=scikit-learn&logoColor=white)](https://scikit-learn.org)
[![WebSocket](https://img.shields.io/badge/Real--Time-WebSockets-010101.svg?logo=websocket&logoColor=white)](https://websockets.readthedocs.io)

---

## 📌 Executive Summary

**ExamSentinel AI** is a production-grade cybersecurity and examination integrity platform designed to proactively monitor user activities, detect anomalous insider behaviors, quantify risk through explainable machine learning, alert security analysts in real time, and anchor critical security events onto an immutable blockchain audit ledger.

Unlike basic CRUD portals, **ExamSentinel AI** implements a **7-agent cooperative AI ensemble** paired with **Scikit-learn Isolation Forest unsupervised anomaly detection** and **Solidity EVM smart contracts** to create a tamper-evident defense ecosystem.

---

## 🏛️ System Architecture

```
                               ┌────────────────────────────────────────┐
                               │       ExamSentinel AI SOC Frontend     │
                               │ React + TypeScript + Vite + Tailwind  │
                               └───────────────────▲────────────────────┘
                                                   │
                                      (REST API & WebSockets)
                                                   │
                               ┌───────────────────▼────────────────────┐
                               │        FastAPI Application Core        │
                               │  JWT Auth + RBAC + Event Ingestion Hub │
                               └───────────────────┬────────────────────┘
                                                   │
                ┌──────────────────────────────────┴─────────────────────────────────┐
                │                                                                    │
┌───────────────▼───────────────┐                                    ┌───────────────▼───────────────┐
│     7-Agent AI Ensemble       │                                    │   EVM Smart Contract Ledger   │
├───────────────────────────────┤                                    ├───────────────────────────────┤
│ 1. Activity Monitoring Agent  │                                    │  Contract: AuditLedger.sol    │
│ 2. Behavioral Analysis Agent  │                                    │  Hashing: Canonical SHA-256   │
│ 3. Anomaly Detection Agent    │                                    │  Verification: Hash Match &   │
│ 4. Threat Assessment Agent    │                                    │  Tamper-Detection Engine      │
│ 5. Investigation Agent        │                                    └───────────────────────────────┘
│ 6. Alert & Response Agent     │
│ 7. Blockchain Audit Agent     │
└───────────────┬───────────────┘
                │
┌───────────────▼───────────────┐
│   ML Outlier Inference Core   │
├───────────────────────────────┤
│ • Scikit-Learn IsolationForest│
│ • 10-Dimensional Vector Space │
│ • Explainable Feature Impact  │
│ • Dynamic 0-100 Risk Scorer   │
└───────────────────────────────┘
```

---

## 🤖 7 Multi-Agent Cooperative Matrix

| # | Agent Name | Primary Responsibility | Technical Implementation |
|---|---|---|---|
| **01** | **Activity Monitoring Agent** | Stream ingestion, telemetry validation & rule checks | Boundary evaluation, working hours verification, IP/device novelty check |
| **02** | **Behavioral Analysis Agent** | Historical baseline comparison & habit deviation | Statistical profile comparator against 30-day baseline metrics |
| **03** | **Anomaly Detection Agent** | Unsupervised multi-dimensional outlier detection | Scikit-learn `IsolationForest` (150 trees) + SHAP-inspired feature attribution |
| **04** | **Threat Assessment Agent** | Composite 0–100 threat scoring & MITRE ATT&CK tagging | Multi-factor weighted risk engine categorizing exfiltration/privilege threats |
| **05** | **Investigation Agent** | Human-explainable narrative & root-cause hypotheses | Chronological timeline synthesis + actionable containment suggestions |
| **06** | **Alert & Response Agent** | Real-time WebSocket dispatch & incident grouping | Incident deduplication, threshold triggers (`>65`), live SOC alerts |
| **07** | **Blockchain Audit Agent** | Cryptographic payload hashing & smart contract anchoring | Deterministic SHA-256 event canonicalization & on-chain verification |

---

## ⛓️ Blockchain Cryptographic Audit Ledger

ExamSentinel AI guarantees that security audit logs cannot be modified—even by rogue database administrators.

1. **Event Ingestion**: When an exam asset (question paper) is accessed, an event payload is generated in the database.
2. **Canonical SHA-256 Hashing**:
   $$\text{Hash} = \text{SHA-256}(\text{UUID} \parallel \text{Type} \parallel \text{UserID} \parallel \text{ResourceID} \parallel \text{Timestamp} \parallel \text{IP} \parallel \text{Payload})$$
3. **Smart Contract Storage**: The hash is anchored to `AuditLedger.sol` via `recordAuditEvent()`.
4. **Interactive Tampering Sandbox**: The built-in SOC UI allows injecting database mutations to prove that the ledger immediately flags tampering.

---

## 🎯 Progressive Threat Demonstration Scenario

The platform includes a 7-step threat simulation engine that demonstrates the complete end-to-end detection and response lifecycle:

```
Step 1: Normal Login (Office hours, registered campus device) ─────────► Risk: LOW (10-25)
   │
Step 2: New Device Fingerprint (Unrecognized hardware / Kali user-agent) ─► Risk: MEDIUM (35-50)
   │
Step 3: Anomalous Geo-IP Switch (External Tor / Proxy exit IP) ────────► Risk: MEDIUM (45-60)
   │
Step 4: After-Hours Exam Vault Access (02:45 AM request) ─────────────► Risk: HIGH (65-75)
   │
Step 5: Restricted Question Paper Decryption Stream (Unapproved view) ──► Risk: HIGH (70-80)
   │
Step 6: Bulk Question Paper Download (18x baseline volume exfiltration) ─► Risk: CRITICAL (85-95)
   │
Step 7: Privileged Role Modification (Role elevation attempt) ─────────► Risk: CRITICAL (90-98)
   │
   ├──► Multi-Agent Pipeline Correlates Chronological Events
   ├──► Real-Time WebSocket Alerts Broadcasted to SOC
   ├──► Security Incident Dossier Compiled with Root Cause Hypothesis
   ├──► Human-in-the-Loop Analyst Triage (Quarantine User / Lock Vault)
   └──► Blockchain Integrity Verified & Database Tamper Detected
```

---

## 👥 Role-Based Access Control (RBAC)

The system includes pre-seeded demo accounts for all 6 roles with 1-click switching in the UI:

| Role | Demo Email | Password | Primary Permissions |
|---|---|---|---|
| **Super Admin** | `superadmin@examsentinel.edu` | `Sentinel@2026` | Full system control, role permissions, emergency lockdown |
| **Security Analyst** | `analyst@examsentinel.edu` | `Sentinel@2026` | SOC dashboard, incident investigation, quarantine actions |
| **Exam Admin** | `examadmin@examsentinel.edu` | `Sentinel@2026` | Exam scheduling, question banks, candidate rosters |
| **Question Paper Manager** | `qp.manager@examsentinel.edu` | `Sentinel@2026` | Question paper vault, encryption, watermark generation |
| **Invigilator** | `invigilator.alpha@examsentinel.edu` | `Sentinel@2026` | Exam session monitoring, candidate seating |
| **Candidate** | `candidate.01@examsentinel.edu` | `Sentinel@2026` | Examination taking, response submissions |

---

## 🚀 Quick Start Guide

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & **npm**

### Option 1: 1-Click Launch (Windows / Linux)
On Windows:
```cmd
start.bat
```

On Linux / macOS:
```bash
chmod +x start.sh
./start.sh
```

### Option 2: Manual Start
#### 1. Backend Setup
```bash
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

#### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

#### 3. Access Points
- **SOC Dashboard UI**: [http://localhost:5173](http://localhost:5173)
- **FastAPI Interactive Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **WebSocket Feed**: `ws://localhost:8000/api/v1/ws`

---

## 🧪 Testing & Verification

### Run Pytest Backend Test Suite
```bash
cd backend
python -m pytest tests -v
```
*Outputs: 100% passing tests for Authentication, JWT, ML Isolation Forest, Multi-Agent Orchestrator, and Blockchain Tamper Verification.*

### Run Frontend Production Build Validation
```bash
cd frontend
npm run build
```

### Run Smart Contract Tests (Hardhat)
```bash
cd blockchain
npm install
npx hardhat compile
npx hardhat test
```

### Option 3: Docker Compose
```bash
docker compose up --build
```

---

## 📁 Project Structure

```text
BlockExam-AI-Blockchain-AI-for-exam-security/
├── .github/workflows/ci.yml   # GitHub Actions CI (pytest + Vite build + Hardhat)
├── backend/                   # FastAPI core, 7-agent AI orchestrator, Isolation Forest ML, Merkle tree, TOTP MFA
│   ├── app/agents/            # 7 cooperative agents + orchestrator
│   ├── app/api/v1/            # REST & WebSocket endpoints
│   ├── app/blockchain/        # Merkle tree, Web3 client, ABI
│   ├── app/core/              # Config, database, JWT security, TOTP, WebSocket manager
│   ├── app/ml/                # Feature extractor, Isolation Forest detector, risk scorer
│   ├── app/models/ & schemas/ # SQLAlchemy models & Pydantic schemas
│   ├── app/services/          # Activity, blockchain, incident & threat simulator services
│   └── tests/                 # Pytest test suite (auth, agents, ML, blockchain, new tech)
├── blockchain/                # Hardhat workspace & Solidity AuditLedger.sol
│   ├── contracts/AuditLedger.sol
│   ├── scripts/deploy.js
│   └── test/AuditLedger.test.js
├── frontend/                  # React 18 + TypeScript + Vite + Tailwind SOC UI
│   └── src/
│       ├── components/        # blockchain, dashboard, exams, incidents, layout, simulator
│       ├── context/           # AuthContext, ThemeContext, WebSocketContext
│       ├── pages/             # Login, Dashboard, Exams, Incidents, Blockchain Audit, Simulator
│       └── services/api.ts
├── docker-compose.yml
├── start.bat / start.sh
└── .env.example
```

---

## 📜 Smart Contract Specification (`AuditLedger.sol`)

```solidity
function recordAuditEvent(
    string calldata eventId,
    string calldata eventType,
    string calldata userId,
    string calldata recordHash,
    string calldata metadataUri
) external onlyAuthorized returns (bool);

function verifyEventHash(
    string calldata eventId,
    string calldata claimedHash
) external view returns (
    bool isValid,
    string memory storedHash,
    uint256 timestamp,
    uint256 blockNumber,
    address anchoredBy
);
```

---

## 🎓 Academic / Capstone Project Notes
* **Topic**: Decentralized Security & Agentic AI Framework for Insider Threat Mitigation in High-Stakes Exam Systems.
* **Key Innovations**:
  1. Multi-Agent cooperative reasoning eliminating single-point failure in threat scoring.
  2. Explainable Isolation Forest ML with factor attribution (avoiding "black-box" decisions).
  3. Smart contract immutable verification ensuring audit integrity against internal database manipulation.
  4. Human-in-the-loop analyst triage adhering to ethical cybersecurity standards.
