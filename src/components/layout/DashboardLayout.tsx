import React, { useState } from 'react';
import { Recycle, ShieldCheck } from 'lucide-react';
import { useMockData } from '../../hooks/useMockData';
import { useServerNotifications } from '../../hooks/useServerNotifications';
import { useTheme } from '../../hooks/useTheme';
import { resolveBrandIdentity } from '../../utils/brandIdentity';
import { ROLE_LABELS } from '../../utils/userDisplay';
import { NotificationBell } from '../common/NotificationBell';
import type { BellNotification, NotificationSeverity } from '../common/NotificationBell';
import { AccessibilityMenu } from '../common/AccessibilityMenu';
import type { NotificationType } from '../../types';
import { AppShell, ShellNavFooter, ShellNavList } from './AppShell';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileNavSheet } from './MobileNavSheet';
import { LogoutConfirmDialog } from '../common/LogoutConfirmDialog';
import { InstallAppButton } from '../pwa/InstallAppButton';
import { InstallAppMenuItem } from '../pwa/InstallAppMenuItem';
import {
  ADMIN_NAV_GROUPS,
  MOBILE_PRIMARY_ITEMS,
  MRF_NAV_GROUPS,
  resolvePageTitle,
} from './dashboardNav';

// Re-exported for callers that consumed these from the layout module.
export { ADMIN_SECTIONS, SETTINGS_SUBITEMS } from './dashboardNav';

// ── Props ─────────────────────────────────────────────────────────────────────

interface DashboardLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

/**
 * Severity model (master handoff Part 4 §3) mapped onto SORT's own notification
 * types: dismissal/overdue conditions are critical, submissions need attention,
 * and the remaining lifecycle events are informational.
 */
const SEVERITY_BY_TYPE: Record<NotificationType, NotificationSeverity> = {
  REPORT_DISMISSED: 'critical',
  REPORT_SUBMITTED: 'warning',
  REPORT_VERIFIED: 'info',
  REPORT_DISPATCHED: 'info',
  REPORT_COMPLETED: 'info',
  CAMPUS_NEWS: 'info',
  ACCOUNT_WARNING: 'warning',
  REWARD_UNLOCKED: 'info',
  REWARD_RELEASED: 'info',
  MARKET_APPROVAL_REQUIRED: 'warning',
  MARKET_READY_FOR_SALE: 'warning',
  MARKET_SOLD: 'info',
};

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Shell for the Admin console and the MRF terminal. Navigation is tab state
 * (no router); the desktop rail collapses 280px ↔ 70px, and below `lg` the
 * same destinations are served by the mobile bottom bar + "More" sheet.
 */
export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  activeTab,
  setActiveTab,
}) => {
  const { currentUser, logout } = useMockData();
  const { logoUrl, schoolName, schoolAcronym, brandingSource, currentSchoolYear, currentTerm } = useTheme();
  const brandIdentity = resolveBrandIdentity({ schoolName, schoolAcronym, logoUrl, brandingSource });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { notifications, markRead, markAllRead } = useServerNotifications(currentUser?.id);

  const isMRF = currentUser?.role === 'MRF';

  if (!currentUser) return null;

  const navGroups = isMRF ? MRF_NAV_GROUPS : ADMIN_NAV_GROUPS;
  const bellNotifications: BellNotification[] = notifications.map((notification) => ({
    id: notification.id,
    severity: SEVERITY_BY_TYPE[notification.type] ?? 'info',
    title: notification.title,
    description: notification.message,
  }));
  const mobilePrimaryItems = isMRF ? MOBILE_PRIMARY_ITEMS.MRF : MOBILE_PRIMARY_ITEMS.ADMIN;
  const shellUser = {
    userId: currentUser.id,
    name: currentUser.name,
    roleLabel: ROLE_LABELS[currentUser.role],
    roleTone: isMRF ? ('primary' as const) : ('emerald' as const),
  };

  const handleDismissNotification = (id: string) => {
    void markRead(id);
  };

  const handleDismissAllNotifications = () => {
    void markAllRead();
  };

  const handleSelectNotification = (id: string) => {
    const notification = notifications.find((item) => item.id === id);
    const isMarketNotification = notification?.type.startsWith('MARKET_') === true;
    handleDismissNotification(id);
    if (isMarketNotification) {
      setActiveTab(isMRF ? 'mrf-market' : 'admin-collections');
      return;
    }
    setActiveTab(isMRF ? 'dispatches' : 'admin-reports');
  };

  const handleNavSelect = (id: string, options?: { keepOpen?: boolean }) => {
    setActiveTab(id);
    if (!options?.keepOpen) setMobileNavOpen(false);
  };

  const notificationsButton = (
    <>
      <AccessibilityMenu userId={currentUser.id} />
      <NotificationBell
        notifications={bellNotifications}
        onDismiss={handleDismissNotification}
        onDismissAll={handleDismissAllNotifications}
        onSelect={handleSelectNotification}
      />
    </>
  );

  return (
    <>
      <AppShell
        brand={{
          name: brandIdentity.displayName,
          logoUrl: brandIdentity.logoSrc,
          fallbackIcon: isMRF ? Recycle : ShieldCheck,
        }}
        navGroups={navGroups}
        portalLabel={isMRF ? 'MRF Terminal' : 'Admin Console'}
        pageTitle={resolvePageTitle(activeTab, isMRF)}
        user={shellUser}
        schoolYear={currentSchoolYear}
        currentTerm={currentTerm}
        activeTab={activeTab}
        onNavigate={handleNavSelect}
        onLogout={() => setLogoutConfirmOpen(true)}
        headerActions={notificationsButton}
        sidebarFooterActions={({ collapsed }) => <InstallAppButton collapsed={collapsed} />}
      >
        {children}
      </AppShell>

      {/* ── Mobile Navigation (bottom bar + grouped sheet) ── */}
      <MobileBottomNav
        items={mobilePrimaryItems}
        activeTab={activeTab}
        onSelect={handleNavSelect}
        onMore={() => setMobileNavOpen(true)}
      />
      <MobileNavSheet
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title={isMRF ? 'MRF Operations' : 'Admin Control'}
        footer={
          <>
            <InstallAppMenuItem onAfterClick={() => setMobileNavOpen(false)} />
            <ShellNavFooter user={shellUser} onLogout={() => setLogoutConfirmOpen(true)} />
          </>
        }
      >
        <ShellNavList groups={navGroups} activeTab={activeTab} onNavigate={handleNavSelect} />
      </MobileNavSheet>

      <LogoutConfirmDialog
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        onConfirm={logout}
      />
    </>
  );
};
