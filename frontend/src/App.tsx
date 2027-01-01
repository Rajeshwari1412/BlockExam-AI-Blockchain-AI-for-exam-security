import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useWebSocket } from './context/WebSocketContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { LiveAlertBanner } from './components/layout/LiveAlertBanner';
import { DashboardPage } from './pages/DashboardPage';
import { ThreatSimulatorPage } from './pages/ThreatSimulatorPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { IncidentDetailPage } from './pages/IncidentDetailPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { BlockchainAuditPage } from './pages/BlockchainAuditPage';
import { AgentsPage } from './pages/AgentsPage';
import { ExamManagementPage } from './pages/ExamManagementPage';
import { MlIntelligencePage } from './pages/MlIntelligencePage';
import { QuestionPaperVaultPage } from './pages/QuestionPaperVaultPage';
import { LiveProctoringPage } from './pages/LiveProctoringPage';
import { UsersSecurityPage } from './pages/UsersSecurityPage';
import { LoginPage } from './pages/LoginPage';

const PAGE_LABELS: Record<string, string> = {
  dashboard: 'SOC Dashboard',
  agents: 'Seven-Agent Network (React Flow)',
  activities: 'Activity Monitoring',
  'ml-intel': 'ML Threat Intelligence & XAI',
  incidents: 'Incident Management',
  'incident-detail': 'Incident Investigation',
  exams: 'Exam Management',
  vault: 'Question Paper Vault',
  proctoring: 'Live Proctoring',
  blockchain: 'Blockchain Audit Explorer',
  'verify-hash': 'SHA-256 Hash Verification',
  merkle: 'Merkle Proof Verification',
  tamper: 'Interactive Tampering Sandbox',
  simulator: 'Seven-Step Threat Simulator',
  users: 'User Management & Security Settings',
};

export const App: React.FC = () => {
  const { user, isLoading } = useAuth();
  const { recentAlerts } = useWebSocket();
  const [currentPage, setCurrentPage] = useState<string>('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [selectedBlockchainEventUuid, setSelectedBlockchainEventUuid] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#050a18] flex items-center justify-center font-mono text-xs text-blue-400">
        <RefreshCw className="h-5 w-5 animate-spin mr-2.5" />
        <span>Initializing ExamSentinel AI SOC…</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={() => setCurrentPage('dashboard')} />;
  }

  const handleNavigate = (page: string, param?: string) => {
    if ((page === 'blockchain' || page === 'verify-hash' || page === 'merkle' || page === 'tamper') && param) {
      setSelectedBlockchainEventUuid(param);
    }
    if (page === 'incident-detail' && param) {
      setSelectedIncidentId(param);
    }
    setCurrentPage(page);
  };

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNavigate} />;
      case 'agents':
        return <AgentsPage />;
      case 'activities':
        return <ActivitiesPage onVerifyBlockchain={(uuid) => handleNavigate('verify-hash', uuid)} />;
      case 'ml-intel':
        return <MlIntelligencePage />;
      case 'incidents':
        return (
          <IncidentsPage
            onSelectIncident={(id) => {
              setSelectedIncidentId(id);
              setCurrentPage('incident-detail');
            }}
          />
        );
      case 'incident-detail':
        return selectedIncidentId ? (
          <IncidentDetailPage
            incidentId={selectedIncidentId}
            onBack={() => setCurrentPage('incidents')}
            onVerifyBlockchain={(uuid) => handleNavigate('verify-hash', uuid)}
          />
        ) : (
          <IncidentsPage
            onSelectIncident={(id) => {
              setSelectedIncidentId(id);
              setCurrentPage('incident-detail');
            }}
          />
        );
      case 'exams':
        return <ExamManagementPage onVerifyBlockchain={(uuid) => handleNavigate('verify-hash', uuid)} />;
      case 'vault':
        return <QuestionPaperVaultPage />;
      case 'proctoring':
        return <LiveProctoringPage />;
      case 'blockchain':
        return <BlockchainAuditPage initialTab="explorer" initialEventUuid={selectedBlockchainEventUuid} />;
      case 'verify-hash':
        return <BlockchainAuditPage initialTab="verify" initialEventUuid={selectedBlockchainEventUuid} />;
      case 'merkle':
        return <BlockchainAuditPage initialTab="merkle" initialEventUuid={selectedBlockchainEventUuid} />;
      case 'tamper':
        return <BlockchainAuditPage initialTab="tamper" initialEventUuid={selectedBlockchainEventUuid} />;
      case 'simulator':
        return <ThreatSimulatorPage onNavigateToIncidents={() => setCurrentPage('incidents')} />;
      case 'users':
        return <UsersSecurityPage />;
      default:
        return <DashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#050a18] text-slate-100 font-sans">
      <Navbar
        currentPageLabel={PAGE_LABELS[currentPage] || 'SOC Dashboard'}
        onNavigate={(p) => handleNavigate(p)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <LiveAlertBanner
        onInvestigate={(incidentId) => {
          if (incidentId) {
            setSelectedIncidentId(incidentId);
            setCurrentPage('incident-detail');
          } else {
            setCurrentPage('incidents');
          }
        }}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          currentPage={currentPage}
          userRole={user.role}
          onNavigate={(p) => handleNavigate(p)}
          activeAlertsCount={recentAlerts.length}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 min-w-0">
          <div className="max-w-[1440px] mx-auto">{renderCurrentPage()}</div>
        </main>
      </div>
    </div>
  );
};

export default App;
