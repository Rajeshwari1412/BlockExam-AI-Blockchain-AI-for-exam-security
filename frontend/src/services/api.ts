import axios from 'axios';
import {
  User,
  ActivityEvent,
  SecurityIncident,
  SecurityAlert,
  BlockchainRecord,
  BlockchainVerificationResult,
  MerkleBatch,
  MerkleProofResponse,
  AgentMetadata,
  AgentRun,
  Examination,
  QuestionPaper,
  ScenarioStep,
  DashboardMetrics,
  ExamQuestionPublic,
  ExamSubmissionOut,
  CertificateVerificationResponse,
  CreateExamInput,
  MlModelStatus,
  MlPredictionResponse
} from '../types';

const API_BASE_URL = (import.meta as any).env?.DEV ? '/api/v1' : 'http://localhost:8000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('examsentinel_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const api = {
  // Auth & TOTP MFA
  login: async (email: string, password: string, totpCode?: string) => {
    const res = await apiClient.post('/auth/login', {
      email,
      password,
      ...(totpCode ? { totp_code: totpCode } : {}),
    });
    return res.data;
  },
  register: async (data: {
    email: string;
    full_name: string;
    role: string;
    department?: string;
    password: string;
  }): Promise<User> => {
    const res = await apiClient.post('/auth/register', data);
    return res.data;
  },
  getMfaStatus: async (): Promise<{ mfa_enabled: boolean; verified_at?: string | null }> => {
    const res = await apiClient.get('/auth/mfa/status');
    return res.data;
  },
  setupMfa: async (): Promise<{ secret: string; otpauth_uri: string; mfa_enabled: boolean }> => {
    const res = await apiClient.post('/auth/mfa/setup');
    return res.data;
  },
  verifyMfa: async (code: string): Promise<{ mfa_enabled: boolean; verified_at?: string | null }> => {
    const res = await apiClient.post('/auth/mfa/verify', { code });
    return res.data;
  },
  disableMfa: async (code: string): Promise<{ mfa_enabled: boolean; verified_at?: string | null }> => {
    const res = await apiClient.post('/auth/mfa/disable', { code });
    return res.data;
  },
  getCurrentUser: async (): Promise<User> => {
    const res = await apiClient.get('/auth/me');
    return res.data;
  },
  getUsers: async (): Promise<User[]> => {
    const res = await apiClient.get('/auth/users');
    return res.data;
  },
  updateUserStatus: async (userId: string, isSuspended: boolean): Promise<User> => {
    const res = await apiClient.patch(`/auth/users/${userId}/status`, {
      is_suspended: isSuspended,
      is_active: !isSuspended,
    });
    return res.data;
  },
  logout: async (refreshToken?: string | null): Promise<{ success: boolean; message: string }> => {
    const res = await apiClient.post('/auth/logout', refreshToken ? { refresh_token: refreshToken } : {});
    return res.data;
  },
  getLoginHistory: async (limit = 30): Promise<Array<{
    id: string;
    user_id?: string | null;
    email: string;
    ip_address?: string | null;
    user_agent?: string | null;
    success: boolean;
    failure_reason?: string | null;
    timestamp: string;
  }>> => {
    const res = await apiClient.get('/auth/login-history', { params: { limit } });
    return res.data;
  },

  // Dashboard Telemetry
  getDashboardMetrics: async (): Promise<DashboardMetrics> => {
    const res = await apiClient.get('/dashboard/metrics');
    return res.data;
  },

  // Activities & Monitoring
  getActivities: async (params?: { user_id?: string; severity?: string; event_type?: string; limit?: number }): Promise<ActivityEvent[]> => {
    const res = await apiClient.get('/activities/', { params });
    return res.data;
  },
  ingestActivity: async (data: any) => {
    const res = await apiClient.post('/activities/ingest', data);
    return res.data;
  },
  getUserProfile: async (userId: string) => {
    const res = await apiClient.get(`/activities/profile/${userId}`);
    return res.data;
  },

  // Incidents & Alerts
  getIncidents: async (params?: { status?: string; severity?: string }): Promise<SecurityIncident[]> => {
    const res = await apiClient.get('/incidents/', { params });
    return res.data;
  },
  getIncidentDetail: async (incidentId: string): Promise<SecurityIncident> => {
    const res = await apiClient.get(`/incidents/${incidentId}`);
    return res.data;
  },
  takeAnalystAction: async (incidentId: string, action: { status?: string; analyst_notes?: string; quarantine_user?: boolean; lock_question_paper?: boolean }) => {
    const res = await apiClient.post(`/incidents/${incidentId}/action`, action);
    return res.data;
  },
  aiAnalyzeIncident: async (incidentId: string) => {
    const res = await apiClient.post(`/incidents/${incidentId}/ai-analyze`);
    return res.data;
  },
  getAlerts: async (): Promise<SecurityAlert[]> => {
    const res = await apiClient.get('/incidents/alerts');
    return res.data;
  },

  // Blockchain Audit Ledger
  getBlockchainRecords: async (): Promise<BlockchainRecord[]> => {
    const res = await apiClient.get('/blockchain/records');
    return res.data;
  },
  verifyEventHash: async (eventUuid: string, claimedHash?: string): Promise<BlockchainVerificationResult> => {
    const res = await apiClient.post('/blockchain/verify', { event_uuid: eventUuid, claimed_hash: claimedHash });
    return res.data;
  },
  simulateDatabaseTamper: async (eventUuid: string) => {
    const res = await apiClient.post(`/blockchain/tamper-demo/${eventUuid}`);
    return res.data;
  },
  anchorMerkleBatch: async (limit: number = 25): Promise<MerkleBatch> => {
    const res = await apiClient.post(`/blockchain/merkle/anchor-batch?limit=${limit}`);
    return res.data;
  },
  getMerkleBatches: async (): Promise<MerkleBatch[]> => {
    const res = await apiClient.get('/blockchain/merkle/batches');
    return res.data;
  },
  getMerkleProof: async (eventUuid: string): Promise<MerkleProofResponse> => {
    const res = await apiClient.get(`/blockchain/merkle/proof/${eventUuid}`);
    return res.data;
  },

  // Agents
  getAgentsStatus: async (): Promise<AgentMetadata[]> => {
    const res = await apiClient.get('/agents/status');
    return res.data;
  },
  getAgentRuns: async (): Promise<AgentRun[]> => {
    const res = await apiClient.get('/agents/runs');
    return res.data;
  },

  // Exams & Question Papers
  getExams: async (): Promise<Examination[]> => {
    const res = await apiClient.get('/exams/');
    return res.data;
  },
  getExamDetail: async (examId: string) => {
    const res = await apiClient.get(`/exams/${examId}`);
    return res.data;
  },
  getPublicExamQuestions: async (examId: string): Promise<ExamQuestionPublic[]> => {
    const res = await apiClient.get(`/exams/${examId}/questions-public`);
    return res.data;
  },
  submitExam: async (examId: string, answers: Record<string, string>, tabSwitches: number = 0): Promise<ExamSubmissionOut> => {
    const res = await apiClient.post(`/exams/${examId}/submit`, {
      exam_id: examId,
      answers,
      tab_switches: tabSwitches
    });
    return res.data;
  },
  createExamWithQuestions: async (data: CreateExamInput) => {
    const res = await apiClient.post('/exams/create-with-questions', data);
    return res.data;
  },
  createExamSchedule: async (data: {
    exam_code: string;
    title: string;
    subject: string;
    start_time: string;
    end_time: string;
    duration_minutes: number;
    total_marks: number;
    passing_marks: number;
    status: string;
  }): Promise<Examination> => {
    const res = await apiClient.post('/exams/', data);
    return res.data;
  },
  unassignCandidateFromExam: async (examId: string, userId: string) => {
    const res = await apiClient.delete(`/exams/${examId}/candidates/${userId}`);
    return res.data;
  },
  getMySubmissions: async (): Promise<ExamSubmissionOut[]> => {
    const res = await apiClient.get('/exams/submissions/my');
    return res.data;
  },
  getAllSubmissions: async (): Promise<ExamSubmissionOut[]> => {
    const res = await apiClient.get('/exams/submissions/all');
    return res.data;
  },
  verifyCertificate: async (certificateUuid: string): Promise<CertificateVerificationResponse> => {
    const res = await apiClient.get(`/exams/submissions/verify/${certificateUuid}`);
    return res.data;
  },
  simulateSubmissionTamper: async (submissionUuid: string) => {
    const res = await apiClient.post(`/exams/submissions/${submissionUuid}/tamper-demo`);
    return res.data;
  },
  getQuestionPaperVault: async (): Promise<QuestionPaper[]> => {
    const res = await apiClient.get('/exams/papers/vault');
    return res.data;
  },
  createQuestionPaper: async (data: {
    exam_id: string;
    paper_code: string;
    watermark_tag: string;
    max_allowed_downloads?: number;
  }): Promise<QuestionPaper> => {
    const res = await apiClient.post('/exams/papers', data);
    return res.data;
  },
  sealQuestionPaper: async (paperId: string) => {
    const res = await apiClient.post(`/exams/papers/${paperId}/seal`);
    return res.data;
  },
  getQuestionPaperAccessHistory: async (paperId: string) => {
    const res = await apiClient.get(`/exams/papers/${paperId}/access-history`);
    return res.data;
  },
  accessQuestionPaper: async (paperId: string, action: 'VIEW' | 'DOWNLOAD') => {
    const res = await apiClient.post(`/exams/papers/access/${paperId}?action=${action}`);
    return res.data;
  },
  deleteDraftQuestionPaper: async (paperId: string) => {
    const res = await apiClient.delete(`/exams/papers/${paperId}`);
    return res.data;
  },
  updatePaperDownloadLimit: async (
    paperId: string,
    data: { max_allowed_downloads?: number; reset_count?: boolean; reason: string }
  ): Promise<QuestionPaper> => {
    const res = await apiClient.patch(`/exams/papers/${paperId}/download-limit`, data);
    return res.data;
  },
  uploadQuestionPaperFile: async (paperId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post(`/exams/papers/${paperId}/upload-file`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  downloadEncryptedPaperFile: async (paperId: string): Promise<{ blob: Blob; filename: string; watermark: string }> => {
    const res = await apiClient.get(`/exams/papers/${paperId}/download-file`, {
      responseType: 'blob',
    });
    const cd = res.headers['content-disposition'] || '';
    const match = cd.match(/filename="([^"]+)"/);
    return {
      blob: res.data,
      filename: match ? match[1] : 'question-paper',
      watermark: res.headers['x-watermark-tag'] || '',
    };
  },
  getManageableQuestions: async (examId: string): Promise<Array<{
    id: string;
    exam_id: string;
    question_text: string;
    question_type: string;
    options: string[];
    correct_answer: string;
    marks: number;
    difficulty: string;
  }>> => {
    const res = await apiClient.get(`/exams/${examId}/questions-manage`);
    return res.data;
  },
  updateQuestion: async (questionId: string, data: {
    question_text?: string;
    options?: string[];
    correct_answer?: string;
    marks?: number;
    difficulty?: string;
  }) => {
    const res = await apiClient.put(`/exams/questions/${questionId}`, data);
    return res.data;
  },
  deleteQuestion: async (questionId: string) => {
    const res = await apiClient.delete(`/exams/questions/${questionId}`);
    return res.data;
  },
  addQuestionToExam: async (examId: string, data: {
    exam_id: string;
    question_text: string;
    question_type?: string;
    options_json?: string;
    correct_answer?: string;
    marks?: number;
    difficulty?: string;
  }) => {
    const res = await apiClient.post(`/exams/${examId}/questions`, data);
    return res.data;
  },
  updateExamSchedule: async (examId: string, data: {
    start_time?: string;
    end_time?: string;
    duration_minutes?: number;
    passing_marks?: number;
    status?: string;
  }) => {
    const res = await apiClient.put(`/exams/${examId}/schedule`, data);
    return res.data;
  },
  assignCandidatesToExam: async (examId: string, userIds: string[]) => {
    const res = await apiClient.post(`/exams/${examId}/assign-candidates`, { user_ids: userIds });
    return res.data;
  },
  getExamCandidates: async (examId: string) => {
    const res = await apiClient.get(`/exams/${examId}/candidates`);
    return res.data;
  },
  deleteExam: async (examId: string) => {
    const res = await apiClient.delete(`/exams/${examId}`);
    return res.data;
  },
  getExamInvigilators: async (examId: string) => {
    const res = await apiClient.get(`/exams/${examId}/invigilators`);
    return res.data;
  },
  assignInvigilatorsToExam: async (examId: string, userIds: string[], roomLabel: string = 'Main Hall') => {
    const res = await apiClient.post(`/exams/${examId}/assign-invigilators`, {
      user_ids: userIds,
      room_label: roomLabel,
    });
    return res.data;
  },
  unassignInvigilatorFromExam: async (examId: string, userId: string) => {
    const res = await apiClient.delete(`/exams/${examId}/invigilators/${userId}`);
    return res.data;
  },
  getLiveExamSessions: async () => {
    const res = await apiClient.get('/exams/sessions/live');
    return res.data;
  },
  takeProctorAction: async (sessionId: string, action: 'WARN' | 'TERMINATE' | 'CLEAR') => {
    const res = await apiClient.post(`/exams/sessions/${sessionId}/proctor-action?action=${action}`);
    return res.data;
  },
  getCandidateSessionStatus: async (examId: string): Promise<{
    session_id: string;
    exam_id: string;
    session_status: string;
    locked: boolean;
    risk_score: number;
    violations: Record<string, number>;
    tab_switches: number;
    decision_source: string;
  }> => {
    const res = await apiClient.get(`/exams/${examId}/session-status`);
    return res.data;
  },
  reportProctorEvent: async (
    examId: string,
    payload: { signal: string; detail?: string; device_fingerprint?: string }
  ): Promise<{
    session_id: string;
    session_status: string;
    auto_action: string;
    locked: boolean;
    risk_score: number;
    violations: Record<string, number>;
    triggered_signals: string[];
    message: string;
  }> => {
    const res = await apiClient.post(`/exams/${examId}/proctor-event`, payload);
    return res.data;
  },
  submitProctorAppeal: async (examId: string, reason: string) => {
    const res = await apiClient.post(`/exams/${examId}/proctor-appeal`, { reason });
    return res.data;
  },

  // ML Threat Intelligence & XAI
  getMlStatus: async (): Promise<MlModelStatus> => {
    const res = await apiClient.get('/ml/status');
    return res.data;
  },
  getMlEvaluation: async () => {
    const res = await apiClient.get('/ml/evaluation');
    return res.data;
  },
  retrainMlModel: async (): Promise<{ success: boolean; message: string }> => {
    const res = await apiClient.post('/ml/retrain');
    return res.data;
  },
  predictMlRisk: async (features: Record<string, number>): Promise<MlPredictionResponse> => {
    const res = await apiClient.post('/ml/predict', features);
    return res.data;
  },

  // Threat Simulator
  getScenarioCatalog: async (): Promise<ScenarioStep[]> => {
    const res = await apiClient.get('/simulation/scenarios');
    return res.data;
  },
  seedDataset: async () => {
    const res = await apiClient.post('/simulation/seed');
    return res.data;
  },
  runScenarioStep: async (stepNumber: number) => {
    const res = await apiClient.post(`/simulation/step/${stepNumber}`);
    return res.data;
  },
  runAllScenarioSteps: async () => {
    const res = await apiClient.post('/simulation/run-all');
    return res.data;
  },
};
