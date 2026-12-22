import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BookOpen,
  FileText,
  LayoutDashboard,
  Loader2,
  Menu,
  MessageSquare,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AuditLogItem,
  CommentItem,
  ProcessingUploadJob,
  ReportItem,
  Series,
  SeriesFormat,
  StaffInvite,
  StaffRoleRecord,
  SuggestionItem,
  SystemHealthSnapshot,
  UserAccount,
} from '../../types';
import { useAuth } from '../../hooks/useAuth';
import { FirestoreCursor, yomiFirestore } from '../../services/yomiFirestore';
import { yomiStorage } from '../../services/storage';
import { SHOWCASE_SERIES, isShowcaseId } from '../../data/showcaseCatalog';
import { toast } from '../ui/toaster';
import { AdminModuleId } from '../admin/AdminShared';
import { HealthPanel, OverviewPanel } from '../admin/OverviewAndHealthPanels';
import { CatalogPanel, UploadsPanel } from '../admin/CatalogAndUploadsPanels';
import { CommunityPanel, ModerationPanel } from '../admin/ModerationAndCommunityPanels';
import { StaffPanel, UsersPanel } from '../admin/UsersAndStaffPanels';
import { AuditPanel, SettingsPanel } from '../admin/SettingsAndAuditPanels';

interface AdminViewProps {
  onSettingsChanged?: (next: AppSettings) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ onSettingsChanged }) => {
  const {
    user,
    role,
    loading: authLoading,
    isVisitor,
    isOwnerClaim,
    isAccountRestricted,
    isStaff,
    hasAdminPanelAccess,
    canManageCatalog,
    canModerate,
    canManageUsers,
    canManageStaff,
    refreshClaims,
  } = useAuth();

  const modules: Array<{
    id: AdminModuleId;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    { id: 'OVERVIEW', label: 'Visão geral', icon: <LayoutDashboard size={15} />, visible: hasAdminPanelAccess },
    { id: 'CATALOG', label: 'Catálogo', icon: <BookOpen size={15} />, visible: canManageCatalog },
    { id: 'UPLOADS', label: 'Capítulos e uploads', icon: <Upload size={15} />, visible: canManageCatalog },
    { id: 'MODERATION', label: 'Moderação', icon: <ShieldAlert size={15} />, visible: canModerate },
    { id: 'USERS', label: 'Usuários', icon: <Users size={15} />, visible: canManageUsers },
    { id: 'STAFF', label: 'Equipe e permissões', icon: <UserCog size={15} />, visible: canManageStaff },
    { id: 'COMMUNITY', label: 'Comunidade', icon: <MessageSquare size={15} />, visible: canModerate },
    { id: 'SETTINGS', label: 'Configurações', icon: <Settings size={15} />, visible: canManageUsers },
    { id: 'AUDIT', label: 'Auditoria', icon: <FileText size={15} />, visible: canManageUsers },
    { id: 'HEALTH', label: 'Saúde do sistema', icon: <Activity size={15} />, visible: hasAdminPanelAccess },
  ];

  const [activeTab, setActiveTab] = useState<AdminModuleId>('OVERVIEW');
  const [catalogFormatFilter, setCatalogFormatFilter] = useState<'ALL' | SeriesFormat>('ALL');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshingClaims, setRefreshingClaims] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Real Firestore Data States (zero mocks written to Firestore)
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [showcaseVisible, setShowcaseVisible] = useState(() => yomiStorage.isShowcaseVisible());

  useEffect(() => {
    const sync = () => setShowcaseVisible(yomiStorage.isShowcaseVisible());
    return yomiStorage.subscribe(sync);
  }, []);

  const displaySeriesList = React.useMemo(() => {
    if (!showcaseVisible) return seriesList;
    const existingIds = new Set(seriesList.map((s) => s.id));
    const extras = SHOWCASE_SERIES.filter((s) => !existingIds.has(s.id) && isShowcaseId(s.id));
    return [...seriesList, ...extras];
  }, [seriesList, showcaseVisible]);
  const [uploadHistory, setUploadHistory] = useState<ProcessingUploadJob[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [staffRoles, setStaffRoles] = useState<StaffRoleRecord[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [seriesCursor, setSeriesCursor] = useState<FirestoreCursor>(null);
  const [seriesHasMore, setSeriesHasMore] = useState(false);
  const [loadingMoreSeries, setLoadingMoreSeries] = useState(false);
  const [accountsCursor, setAccountsCursor] = useState<FirestoreCursor>(null);
  const [accountsHasMore, setAccountsHasMore] = useState(false);
  const [loadingMoreAccounts, setLoadingMoreAccounts] = useState(false);
  const [auditCursor, setAuditCursor] = useState<FirestoreCursor>(null);
  const [auditHasMore, setAuditHasMore] = useState(false);
  const [loadingMoreAudit, setLoadingMoreAudit] = useState(false);
  const [healthSnapshot, setHealthSnapshot] = useState<SystemHealthSnapshot | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [counts, setCounts] = useState<{
    seriesCount: number | null;
    chaptersCount: number | null;
    usersCount: number | null;
    openReportsCount: number | null;
    failedUploadsCount: number | null;
  }>({
    seriesCount: null,
    chaptersCount: null,
    usersCount: null,
    openReportsCount: null,
    failedUploadsCount: null,
  });

  const loadAllAdminData = useCallback(async () => {
    if (!hasAdminPanelAccess) return;
    setRefreshing(true);
    setLoadError(null);
    try {
      // Safe public reads allowed even while owner:true Custom Claim is pending
      const tasks: Promise<unknown>[] = [
        yomiFirestore.getAppSettings().then(setAppSettings),
        yomiFirestore.listSuggestions().then(setSuggestions),
      ];

      if (!isStaff) {
        tasks.push(
          yomiFirestore.listSeries(false).then((pubSeries) => {
            setSeriesList(pubSeries);
            setCounts({
              seriesCount: pubSeries.length,
              chaptersCount: null,
              usersCount: null,
              openReportsCount: null,
              failedUploadsCount: null,
            });
          }),
        );
        await Promise.allSettled(tasks);
        return;
      }

      tasks.push(yomiFirestore.getAdminOverviewCounts().then(setCounts));
      if (canManageCatalog) {
        tasks.push(
          yomiFirestore
            .listSeriesPage(60, null, true)
            .then((page) => {
              setSeriesList(page.items);
              setSeriesCursor(page.lastDoc);
              setSeriesHasMore(page.hasMore);
            }),
          yomiFirestore.listProcessingUploads().then(setUploadHistory),
        );
      }
      if (canModerate) {
        tasks.push(
          yomiFirestore.listReports().then(setReports),
          yomiFirestore.listAllCommentsForAdmin().then(setComments),
        );
      }
      if (canManageUsers) {
        tasks.push(
          yomiFirestore.listAccountsPage(50, null).then((page) => {
            setAccounts(page.items);
            setAccountsCursor(page.lastDoc);
            setAccountsHasMore(page.hasMore);
          }),
          yomiFirestore.listAuditLogsPage(50, null).then((page) => {
            setAuditLogs(page.items);
            setAuditCursor(page.lastDoc);
            setAuditHasMore(page.hasMore);
          }),
        );
      }
      if (canManageStaff) {
        tasks.push(
          yomiFirestore.listStaffRoles().then(setStaffRoles),
          yomiFirestore.listStaffInvites().then(setStaffInvites),
        );
      }
      await Promise.allSettled(tasks);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar dados administrativos.';
      setLoadError(msg);
    } finally {
      setRefreshing(false);
    }
  }, [hasAdminPanelAccess, isStaff, canManageCatalog, canModerate, canManageUsers, canManageStaff]);

  const runHealthDiagnostics = useCallback(async () => {
    if (!hasAdminPanelAccess) return;
    setHealthLoading(true);
    try {
      const snap = await yomiFirestore.runSystemHealthChecks({
        hasOwnerClaim: isOwnerClaim,
        role,
        isStaff,
      });
      setHealthSnapshot(snap);
    } finally {
      setHealthLoading(false);
    }
  }, [hasAdminPanelAccess, isOwnerClaim, isStaff, role]);

  useEffect(() => {
    if (!hasAdminPanelAccess) return;
    void loadAllAdminData();
    void runHealthDiagnostics();
  }, [hasAdminPanelAccess, loadAllAdminData, runHealthDiagnostics]);

  const handleLoadMoreSeries = async () => {
    if (loadingMoreSeries || !seriesHasMore || !seriesCursor) return;
    setLoadingMoreSeries(true);
    try {
      const page = await yomiFirestore.listSeriesPage(60, seriesCursor, true);
      setSeriesList((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        return [...prev, ...page.items.filter((s) => !seen.has(s.id))];
      });
      setSeriesCursor(page.lastDoc);
      setSeriesHasMore(page.hasMore);
    } catch {
      toast.error('Não foi possível carregar mais obras.');
    } finally {
      setLoadingMoreSeries(false);
    }
  };

  const handleLoadMoreAccounts = async () => {
    if (loadingMoreAccounts || !accountsHasMore || !accountsCursor) return;
    setLoadingMoreAccounts(true);
    try {
      const page = await yomiFirestore.listAccountsPage(50, accountsCursor);
      setAccounts((prev) => {
        const seen = new Set(prev.map((a) => a.uid));
        return [...prev, ...page.items.filter((a) => !seen.has(a.uid))];
      });
      setAccountsCursor(page.lastDoc);
      setAccountsHasMore(page.hasMore);
    } catch {
      toast.error('Não foi possível carregar mais contas.');
    } finally {
      setLoadingMoreAccounts(false);
    }
  };

  const handleLoadMoreAudit = async () => {
    if (loadingMoreAudit || !auditHasMore || !auditCursor) return;
    setLoadingMoreAudit(true);
    try {
      const page = await yomiFirestore.listAuditLogsPage(50, auditCursor);
      setAuditLogs((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        return [...prev, ...page.items.filter((l) => !seen.has(l.id))];
      });
      setAuditCursor(page.lastDoc);
      setAuditHasMore(page.hasMore);
    } catch {
      toast.error('Não foi possível carregar mais registros.');
    } finally {
      setLoadingMoreAudit(false);
    }
  };

  const handleRefreshClaims = async () => {
    setRefreshingClaims(true);
    try {
      const hasClaim = await refreshClaims();
      if (hasClaim) toast.success('Custom Claim owner: true confirmada!');
      else toast.info('ID Token revalidado. Claim owner: true não encontrada.');
    } finally {
      setRefreshingClaims(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-3">
        <Loader2 size={28} className="mx-auto animate-spin text-[var(--color-primary)]" />
        <p className="text-xs text-[var(--color-text-muted)]">Verificando sessão e permissões...</p>
      </div>
    );
  }

  // Access is enforced strictly by Firebase Auth Custom Claim (owner: true) and staffRoles/{uid}.
  if (!hasAdminPanelAccess) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4">
        <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-8 text-center space-y-4">
          <ShieldAlert size={40} className="mx-auto text-[var(--color-primary)]" />
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)]">
            Acesso Restrito ao Painel NANQUIM
          </h1>
          {isVisitor ? (
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed">
              Faça login com uma conta Google verificada autorizada para acessar o painel administrativo.
            </p>
          ) : isAccountRestricted ? (
            <p className="text-xs sm:text-sm text-rose-300 leading-relaxed">
              Sua conta está restrita no momento e não pode acessar recursos administrativos.
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed">
              Sua conta ({user?.email || 'sem e-mail'}) possui papel{' '}
              <strong className="font-mono text-[var(--color-text)]">{role}</strong> e não tem permissão para acessar esta área.
            </p>
          )}
        </div>
      </div>
    );
  }

  const visibleModules = modules.filter((m) => m.visible);
  const currentTab = visibleModules.some((m) => m.id === activeTab)
    ? activeTab
    : visibleModules[0]?.id || 'OVERVIEW';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full gap-4">
      <div className="px-3 pt-2 pb-3.5 border-b border-[var(--color-border)] space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-[var(--color-gold)]" />
            <span className="font-display text-lg font-semibold tracking-wide text-[var(--color-text)]">
              NANQUIM Admin
            </span>
          </div>
          <span className="font-jp text-[11px] text-[var(--color-gold)]/70">管</span>
        </div>
        <p className="text-[11px] font-mono text-[var(--color-text-muted)] truncate" title={user?.email || ''}>
          {user?.email}
        </p>
        <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--color-primary)]">
          {role}
          {isOwnerClaim ? ' · CLAIM OK' : ''}
        </p>
      </div>

      <nav className="flex-1 space-y-1 px-1" aria-label="Módulos administrativos">
        {visibleModules.map((mod) => {
          const active = currentTab === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                setActiveTab(mod.id);
                setMobileNavOpen(false);
              }}
              className={`relative w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-white font-semibold'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="admin-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-[var(--color-primary)] to-[#d92161] shadow-[0_6px_20px_-8px_rgba(241,45,112,0.55)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                {mod.icon}
                <span className="truncate">{mod.label}</span>
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="pb-16">
      {/* Mobile Sidebar Header */}
      <div className="lg:hidden mb-4 flex items-center justify-between p-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-[var(--color-gold)]" />
          <span className="font-display text-lg font-semibold text-[var(--color-text)]">
            {visibleModules.find((m) => m.id === currentTab)?.label || 'NANQUIM Admin'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="p-2 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-primary)]/50 cursor-pointer transition-colors"
          aria-label="Alternar menu administrativo"
        >
          {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
        </button>
      </div>

      {mobileNavOpen && (
        <div className="lg:hidden mb-4 p-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-md">
          {renderSidebarContent()}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Persistent Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 sticky top-24 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 backdrop-blur-md p-3">
          {renderSidebarContent()}
        </aside>

        {/* Active Module Content */}
        <div className="lg:col-span-9 xl:col-span-10 min-w-0 space-y-4">
          {loadError && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200">
              {loadError}
            </div>
          )}

          {currentTab === 'OVERVIEW' && (
            <OverviewPanel
              counts={counts}
              seriesList={displaySeriesList}
              reports={reports}
              uploads={uploadHistory}
              auditLogs={auditLogs}
              appSettings={appSettings}
              isOwnerClaim={isOwnerClaim}
              canManageUsers={canManageUsers}
              onNavigate={setActiveTab}
              onOpenCatalogFormat={(fmt) => {
                setCatalogFormatFilter(fmt);
                setActiveTab('CATALOG');
              }}
              onRefresh={() => void loadAllAdminData()}
              refreshing={refreshing}
            />
          )}

          {currentTab === 'CATALOG' && canManageCatalog && (
            <CatalogPanel
              seriesList={displaySeriesList}
              canDelete={canManageUsers}
              initialFormatFilter={catalogFormatFilter}
              onFormatFilterChange={setCatalogFormatFilter}
              onReload={loadAllAdminData}
              hasMore={seriesHasMore}
              loadingMore={loadingMoreSeries}
              onLoadMore={() => void handleLoadMoreSeries()}
            />
          )}

          {currentTab === 'UPLOADS' && canManageCatalog && (
            <UploadsPanel
              seriesList={seriesList}
              uploadHistory={uploadHistory}
              canDelete={canManageUsers}
              onReload={loadAllAdminData}
            />
          )}

          {currentTab === 'MODERATION' && canModerate && (
            <ModerationPanel
              reports={reports}
              suggestions={suggestions}
              onReload={loadAllAdminData}
            />
          )}

          {currentTab === 'USERS' && canManageUsers && (
            <UsersPanel
              accounts={accounts}
              onReload={loadAllAdminData}
              hasMore={accountsHasMore}
              loadingMore={loadingMoreAccounts}
              onLoadMore={() => void handleLoadMoreAccounts()}
            />
          )}

          {currentTab === 'STAFF' && canManageStaff && (
            <StaffPanel
              staffRoles={staffRoles}
              staffInvites={staffInvites}
              onReload={loadAllAdminData}
            />
          )}

          {currentTab === 'COMMUNITY' && canModerate && (
            <CommunityPanel comments={comments} onReload={loadAllAdminData} />
          )}

          {currentTab === 'SETTINGS' && canManageUsers && (
            <SettingsPanel
              appSettings={appSettings}
              isOwner={canManageStaff}
              onUpdated={(next) => {
                setAppSettings(next);
                onSettingsChanged?.(next);
              }}
            />
          )}

          {currentTab === 'AUDIT' && canManageUsers && (
            <AuditPanel
              logs={auditLogs}
              hasMore={auditHasMore}
              loadingMore={loadingMoreAudit}
              onLoadMore={() => void handleLoadMoreAudit()}
            />
          )}

          {currentTab === 'HEALTH' && (
            <HealthPanel
              snapshot={healthSnapshot}
              loading={healthLoading}
              onRunChecks={() => void runHealthDiagnostics()}
              onRefreshClaims={() => void handleRefreshClaims()}
              refreshingClaims={refreshingClaims}
            />
          )}
        </div>
      </div>
    </div>
  );
};
