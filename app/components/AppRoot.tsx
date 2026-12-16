'use client';
import { workspaceFetch } from '../lib/workspace-api';
import { trackGrowth,trackWorkspaceVisit,captureAcquisition } from '../lib/growth';
import Payments from './Payments';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { T } from '../lib/theme';
import Auth from './Auth';
import Dashboard from './Dashboard';
import Portfolio from './Portfolio';
import Tenants from './Tenants';
import Operations from './Operations';
import Profile from './Profile';
import Onboarding from './Onboarding';
import TenantDashboard from './TenantDashboard';
import Landing from './Landing';
import TrialBanner from './TrialBanner';
import CheckoutIntent, { checkoutPlanFromSearch, type CheckoutPlan } from './CheckoutIntent';
import ErrorBoundary from './ErrorBoundary';
import WizardOnboardUnit from './WizardOnboardUnit';
import WizardRenewal from './WizardRenewal';
import WizardMarketAnalysis from './WizardMarketAnalysis';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '⊞' },
  { id: 'portfolio', label: 'Portfolio', icon: '⌂' },
  { id: 'payments', label: 'Rent', icon: '▤' },
  { id: 'tenants', label: 'Tenants', icon: '◈' },
  { id: 'compliance', label: 'Compliance', icon: '⚖️' },
  { id: 'operations', label: 'Operations', icon: '⚙' },
  { id: 'settings', label: 'Settings', icon: '○' },
];

const PAGE_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  portfolio: 'Portfolio',
  tenants: 'Tenants',
  payments: 'Rent',
  compliance: 'Compliance',
  operations: 'Operations',
  settings: 'Settings',
};

function CompliancePlaceholder() {
  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '40px 0' }}>
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontWeight: 700, fontSize: 22, color: T.navy, marginBottom: 8 }}>Compliance Tools</div>
        <div style={{ fontSize: 14, color: T.inkMuted }}>California-specific tools to keep your landlord practice legally sound.</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <a href="/tools/ca/ab1482-calculator" target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
          <div style={{ background: '#fff', border: `1px solid ${T.border}`, borderRadius: 14, padding: 24, cursor: 'pointer', boxShadow: T.shadow }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div style={{ fontSize: 32 }}>📊</div>
              <span style={{ background: T.tealLight, color: T.tealDark, fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, textTransform: 'uppercase', letterSpacing: '0.4px' }}>Active</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 15, color: T.navy, marginBottom: 6 }}>AB 1482 Rent Cap Calculator</div>
            <div style={{ fontSize: 13, color: T.inkMuted, lineHeight: 1.6 }}>Calculate the maximum legal rent increase for any CA property.</div>
          </div>
        </a>
        <a href="/compliance/rent-calculations" target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
          <div style={{ background: '#fff', border: `1px solid ${T.border}`, borderRadius: 14, padding: 24, cursor: 'pointer', boxShadow: T.shadow }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div style={{ fontSize: 32 }}>📋</div>
              <span style={{ background: T.tealLight, color: T.tealDark, fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, textTransform: 'uppercase', letterSpacing: '0.4px' }}>Active</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 15, color: T.navy, marginBottom: 6 }}>Rent Calculation History</div>
            <div style={{ fontSize: 13, color: T.inkMuted, lineHeight: 1.6 }}>All your saved AB 1482 calculations, organized by property.</div>
          </div>
        </a>
        {[
          { icon: '⚖️', title: 'Just-Cause Eviction Notice Builder' },
          { icon: '🔍', title: 'AB 2801 Move-Out Inspections' },
        ].map(t => (
          <div key={t.title} style={{ background: '#fff', border: `1px solid ${T.border}`, borderRadius: 14, padding: 24, opacity: 0.55, boxShadow: T.shadow }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div style={{ fontSize: 32 }}>{t.icon}</div>
              <span style={{ background: T.bg, color: T.inkMuted, fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, textTransform: 'uppercase', letterSpacing: '0.4px' }}>Coming Soon</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 15, color: T.navy }}>{t.title}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function KeywiseLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="8" fill={T.navy} />
      <circle cx="13" cy="16" r="5.5" fill="none" stroke={T.teal} strokeWidth="2.5" />
      <circle cx="13" cy="16" r="2" fill={T.teal} />
      <rect x="17.5" y="14.75" width="8" height="2.5" rx="1.25" fill={T.teal} />
      <rect x="22" y="17.25" width="4" height="2" rx="1" fill={T.teal} />
      <rect x="19" y="17.25" width="2.5" height="2" rx="1" fill={T.teal} />
    </svg>
  );
}

export default function AppRoot() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState('dashboard');
  const [routeKey, setRouteKey] = useState('');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(() => typeof window === 'undefined' ? null : checkoutPlanFromSearch(window.location.search));
  const [stripeSuccess, setStripeSuccess] = useState(false);
  const [userRole, setUserRoleRaw] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try { return localStorage.getItem('kw_role') as string | null; } catch { return null; }
  });
  const setUserRole = (role: string | null) => {
    setUserRoleRaw(role);
    try {
      if (role) localStorage.setItem('kw_role', role);
      else localStorage.removeItem('kw_role');
    } catch { /* Role cache is optional; the authenticated profile remains authoritative. */ }
  };
  const observedVisit = useRef('');
  useEffect(() => {
    if (!session?.access_token || !userRole || userRole==='tenant') return;
    const recordVisit = () => {
      if (document.visibilityState !== 'visible') return;
      const key = `${session.user.id}:${new Date().toISOString().slice(0,10)}`;
      if (observedVisit.current === key) return;
      void trackWorkspaceVisit(session.access_token).then(ok => { if(ok) observedVisit.current=key; });
    };
    recordVisit();
    window.addEventListener('focus',recordVisit);
    document.addEventListener('visibilitychange',recordVisit);
    return () => { window.removeEventListener('focus',recordVisit); document.removeEventListener('visibilitychange',recordVisit); };
  },[session?.access_token,userRole]);
  const [previewLeaseId, setPreviewLeaseId] = useState<string | null>(null);
  const [activeWizard, setActiveWizard] = useState<'onboard' | 'renewal' | 'fmv' | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ category: string; icon: string; items: { label: string; sub: string; page: string }[] }[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [loadingTimeout, setLoadingTimeout] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<string | null>(null);
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null);
  const [showUpgradedBanner, setShowUpgradedBanner] = useState(false);
  const [showPaymentBanner, setShowPaymentBanner] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'bug' | 'feature' | 'general'>('general');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);

  // ── Notifications bell ──
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string; icon: string; type: string; msg: string; page: string }[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const notifRef = useRef<HTMLDivElement>(null);

  // ── Quick Actions FAB ──
  const [fabOpen, setFabOpen] = useState(false);
  const [openWizardOnTenants, setOpenWizardOnTenants] = useState(false);
  const fabRef = useRef<HTMLDivElement>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Loading timeout — show recovery options if stuck
  useEffect(() => {
    if (!loading) { setLoadingTimeout(false); return; }
    const timer = setTimeout(() => { if (loading) setLoadingTimeout(true); }, 20000);
    return () => clearTimeout(timer);
  }, [loading]);

  // Navigate with history integration — use this instead of bare setPage()
  const navigateTo = useCallback((target: string) => {
    setRouteKey(target);
    setPage(target.split('&')[0]);
    window.history.pushState({ page: target }, '', target === 'dashboard' ? '/' : `/?page=${target}`);
  }, []);

  // Allow child components to navigate via custom event
  useEffect(() => {
    const handler = (e: Event) => navigateTo((e as CustomEvent).detail);
    window.addEventListener('kw:navigate', handler);
    return () => window.removeEventListener('kw:navigate', handler);
  }, [navigateTo]);

  // Browser Back / Forward button support
  useEffect(() => {
    const handler = (e: PopStateEvent) => {
      const target = e.state?.page ?? new URLSearchParams(window.location.search).get('page') ?? 'dashboard';
      setRouteKey(window.location.search);
      setPage(target.split('&')[0]);
    };
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);

  // Load read IDs from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('kw_notif_read');
    if (stored) { try { setReadIds(new Set(JSON.parse(stored))); } catch { /* ignore */ } }
  }, []);

  const fetchNotifications = useCallback(async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const in3Days = new Date(now.getTime() + 3 * 86400000).toISOString().slice(0, 10);
    const in60Days = new Date(now.getTime() + 60 * 86400000).toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);

    const [payRes, leaseRes, maintRes] = await Promise.all([
      supabase.from('payments').select('id,tenant_name,amount,due_date,status')
        .or(`status.eq.overdue,and(status.eq.pending,due_date.lte.${in3Days},due_date.gte.${today})`).limit(15),
      supabase.from('leases').select('id,tenant_name,end_date')
        .lte('end_date', in60Days).gte('end_date', today).limit(10),
      supabase.from('maintenance').select('id,issue,created_at')
        .neq('status', 'resolved').lte('created_at', sevenDaysAgo + 'T23:59:59').limit(10),
    ]);

    const notifs: { id: string; icon: string; type: string; msg: string; page: string }[] = [];
    payRes.data?.forEach(p => {
      const daysUntil = Math.ceil((new Date(p.due_date).getTime() - now.getTime()) / 86400000);
      notifs.push({ id: `pay_${p.id}`, icon: p.status === 'overdue' ? '⚠' : '💳', type: p.status === 'overdue' ? 'danger' : 'warning', msg: p.status === 'overdue' ? `${p.tenant_name} — $${(p.amount||0).toLocaleString()} overdue` : `${p.tenant_name} — $${(p.amount||0).toLocaleString()} due in ${daysUntil}d`, page: 'tenants' });
    });
    leaseRes.data?.forEach(l => {
      const days = Math.ceil((new Date(l.end_date).getTime() - now.getTime()) / 86400000);
      notifs.push({ id: `lease_${l.id}`, icon: '📅', type: 'warning', msg: `${l.tenant_name}'s lease expires in ${days} days`, page: 'tenants' });
    });
    maintRes.data?.forEach(m => {
      const daysOpen = Math.floor((now.getTime() - new Date(m.created_at).getTime()) / 86400000);
      notifs.push({ id: `maint_${m.id}`, icon: '🔧', type: 'info', msg: `${m.issue || 'Maintenance issue'} — open ${daysOpen}d`, page: 'operations' });
    });

    const order: Record<string, number> = { danger: 0, warning: 1, info: 2 };
    notifs.sort((a, b) => (order[a.type] ?? 3) - (order[b.type] ?? 3));
    setNotifications(notifs);
  }, []);

  useEffect(() => {
    fetchNotifications();
    const iv = setInterval(fetchNotifications, 5 * 60 * 1000);
    return () => clearInterval(iv);
  }, [fetchNotifications]);

  // Close notification panel on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => { if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false); };
    if (notifOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [notifOpen]);

  // Close FAB on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => { if (fabRef.current && !fabRef.current.contains(e.target as Node)) setFabOpen(false); };
    if (fabOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [fabOpen]);

  const unreadCount = useMemo(() => notifications.filter(n => !readIds.has(n.id)).length, [notifications, readIds]);

  const markAllRead = () => {
    const all = new Set(notifications.map(n => n.id));
    setReadIds(all);
    localStorage.setItem('kw_notif_read', JSON.stringify([...all]));
  };

  const notifTypeColor = (type: string) => type === 'danger' ? { color: '#C2410C', bg: '#FFF4EE' } : type === 'warning' ? { color: '#9A6500', bg: '#FFF8E0' } : { color: '#4A5068', bg: '#F0F4FF' };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); openSearch(); }
      if (e.key === 'Escape') closeSearch();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (['dashboard','portfolio','tenants','operations','payments','settings','compliance'].includes(params.get('page') || '')) setPage(params.get('page')!);
    if (params.get('stripe') === 'connected') {
      setStripeSuccess(true);
      setTimeout(() => setStripeSuccess(false), 5000);
      // The authenticated server owns Stripe account linkage; return URLs carry no authority.
    }
    if (params.get('tenant_preview') === 'true' && params.get('lease_id')) {
      setPreviewLeaseId(params.get('lease_id'));
    }
    if (params.get('signup') === 'complete') {
      window.history.replaceState({}, '', '/');
    }
    if (params.get('upgraded') === 'true') {
      setShowUpgradedBanner(true);
      setTimeout(() => setShowUpgradedBanner(false), 5000);
      // Subscription state is loaded from the authenticated profile; URL flags never grant access.
      // Confirmed subscription outcomes are measured on the server, not from URL flags.
    }
    if (params.get('setup_success') === 'true') {
      const setupSessionId = params.get('session_id');
      // Save payment method via server-side API (gets PM from Stripe, saves to profile)
      supabase.auth.getUser().then(async ({ data: { user } }) => {
        if (user && setupSessionId) {
          await workspaceFetch('/api/tenant/save-payment-method', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: setupSessionId }),
          });
        }
      });
    }
    if (params.get('payment_success') === 'true') {
      // A redirect is not a payment receipt. The webhook confirms settlement.
      setShowPaymentBanner(false);
      setPage('tenants');
      setTimeout(() => setShowPaymentBanner(false), 5000);
    }
    if (params.has('page') || params.has('stripe') || params.has('tenant_preview') || params.has('upgraded') || params.has('payment_success') || params.has('setup_success')) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  useEffect(() => {
    // Capture URL params BEFORE any cleanup — these get lost after hash processing
    const initialSearch = window.location.search;
    const initialHash = window.location.hash;
    const initialParams = new URLSearchParams(initialSearch);
    const isTenantFlow = initialParams.get('tenant') === 'true' || initialHash.includes('tenant=true');
    const isWelcome = initialParams.get('welcome') === 'true';
    const isRecovery = initialHash.includes('type=recovery') || initialHash.includes('type=signup');

    console.log('[auth] Init — search:', initialSearch, 'tenant:', isTenantFlow, 'recovery:', isRecovery);

    // Clean auth hash fragments from URL (left by Supabase redirects)
    // Do NOT clean yet if we need to wait for session from the hash
    if (initialHash && initialHash.includes('access_token') && !isTenantFlow) {
      window.history.replaceState({}, '', window.location.pathname + initialSearch);
    }

    let authResolved = false;
    const resolveAuth = async (session: any) => {
      if (authResolved) return;
      authResolved = true;
      try {
      setSession(session);
      if (!session) { setLoading(false); return; }
      captureAcquisition();
      trackGrowth('workspace_opened', 'workspace');


      console.log('[auth] Session for:', session.user.email, 'tenant flow:', isTenantFlow);

      // Clean URL now that session is established
      if (isTenantFlow || isWelcome) window.history.replaceState({}, '', '/');

      // Password recovery — skip tenant detection
      if (isRecovery) {
        setUserRole('landlord');
        setLoading(false);
        return;
      }

      const linkLeaseByEmail = async () => {
        const res = await fetch('/api/tenant-lease', { headers: { Authorization: `Bearer ${session.access_token}` } });
        const { lease } = await res.json();
        console.error('[tenant] Lease from API:', lease?.id, lease?.tenant_name || 'NOT FOUND');
      };

      // Fetch profile — role is the source of truth
      let { data: profile } = await supabase
        .from('profiles').select('full_name, role, subscription_status, trial_ends_at').eq('id', session.user.id).maybeSingle();

      // Safety net: create profile if trigger missed (handles orphaned auth.users)
      if (!profile) {
        console.log('[auth] No profile found for', session.user.email, '— creating one');
        try {
          const { data: created } = await supabase.from('profiles').upsert(
            { id: session.user.id, email: session.user.email, role: 'landlord' },
            { onConflict: 'id' }
          ).select('full_name, role, subscription_status, trial_ends_at').maybeSingle();
          if (created) profile = created;
        } catch (err) {
          console.error('[auth] Profile creation failed:', err);
        }
      }

      if (profile?.subscription_status) setSubscriptionStatus(profile.subscription_status);
      if (profile?.trial_ends_at) setTrialEndsAt(profile.trial_ends_at);

      if (isTenantFlow && profile?.role !== 'landlord') {
        // First-time tenant login via magic link — set role permanently
        console.log('[auth] Setting role to tenant for:', session.user.email);
        await supabase.from('profiles').upsert(
          { id: session.user.id, email: session.user.email, role: 'tenant' },
          { onConflict: 'id' }
        );
        await linkLeaseByEmail();
        setUserRole('tenant');
      } else if (profile?.role === 'tenant') {
        // Returning tenant — ALWAYS show tenant portal
        console.log('[auth] Returning tenant:', session.user.email);
        await linkLeaseByEmail();
        setUserRole('tenant');
      } else {
        // Landlord, null role, or recovery flow
        setUserRole('landlord');
        if (!profile?.full_name && localStorage.getItem(`kw_onboarding_seen:${session.user.id}`) !== '1') setShowOnboarding(true);
      }
      } catch (err) {
        console.error('[auth] resolveAuth error:', err);
      } finally {
        setLoading(false);
      }
    };

    // Fast path: if we have a cached role AND a stored session, render immediately
    // without waiting for getSession() (which may do a slow token refresh)
    const cachedRole = localStorage.getItem('kw_role');
    const storedSession = (() => {
      try {
        const key = Object.keys(localStorage).find(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
        if (!key) return null;
        const parsed = JSON.parse(localStorage.getItem(key) || '');
        return parsed?.access_token ? parsed : null;
      } catch { return null; }
    })();

    if (cachedRole && storedSession && !isTenantFlow && !isRecovery) {
      // Instant render — we have enough to show the dashboard now
      setSession({ user: { id: storedSession.user?.id, email: storedSession.user?.email }, access_token: storedSession.access_token });
      setLoading(false);
      authResolved = true;
      // Let getSession() refresh the token in the background
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          setSession(session);
          supabase.from('profiles').select('role, subscription_status, trial_ends_at')
            .eq('id', session.user.id).maybeSingle().then(({ data: profile }) => {
              if (profile?.subscription_status) setSubscriptionStatus(profile.subscription_status);
              if (profile?.trial_ends_at) setTrialEndsAt(profile.trial_ends_at);
              if (profile?.role && profile.role !== cachedRole) setUserRole(profile.role);
            });
        }
      });
    } else {
      // Slow path: no cached role, wait for getSession() to resolve
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (session) {
          await resolveAuth(session);
        } else if (initialHash && initialHash.includes('access_token')) {
          console.log('[auth] Waiting for session from hash token...');
          setTimeout(() => {
            if (!authResolved) { console.log('[auth] Hash token timeout'); setLoading(false); }
          }, 8000);
        } else {
          setLoading(false);
        }
      }).catch(err => {
        console.error('[auth] getSession error:', err);
        setLoading(false);
      });
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      console.log('[auth] Auth state change:', _event, session?.user?.email || 'none');
      if ((_event === 'SIGNED_IN' || _event === 'TOKEN_REFRESHED' || _event === 'INITIAL_SESSION') && session) {
        if (!authResolved) await resolveAuth(session);
        else setSession(session); // Update session with refreshed token
      } else if (_event === 'SIGNED_OUT') {
        setSession(null);
        setUserRole(null);
      } else {
        setSession(session);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const openSearch = () => {
    setSearchOpen(true);
    setFabOpen(false);
    setNotifOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    setTimeout(() => searchInputRef.current?.focus(), 40);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  const runSearch = useCallback(async (q: string) => {
    if (q.trim().length < 2) { setSearchResults([]); setSearchLoading(false); return; }
    setSearchLoading(true);
    const like = `%${q}%`;
    const [lRes, pRes, mRes, dRes] = await Promise.all([
      supabase.from('leases').select('tenant_name, property').or(`tenant_name.ilike.${like},property.ilike.${like}`).limit(5),
      supabase.from('payments').select('tenant_name, status, amount').or(`tenant_name.ilike.${like},status.ilike.${like}`).limit(5),
      supabase.from('maintenance').select('issue, property, status').or(`issue.ilike.${like},property.ilike.${like}`).limit(5),
      supabase.from('documents').select('name, type, summary').or(`name.ilike.${like},type.ilike.${like},summary.ilike.${like}`).limit(5),
    ]);
    const groups: { category: string; icon: string; items: { label: string; sub: string; page: string }[] }[] = [];
    if (lRes.data?.length) groups.push({ category: 'Tenants', icon: '◈', items: lRes.data.map(r => ({ label: r.tenant_name || '—', sub: r.property || '', page: 'tenants' })) });
    if (pRes.data?.length) groups.push({ category: 'Payments', icon: '💳', items: pRes.data.map(r => ({ label: r.tenant_name || '—', sub: r.status + (r.amount ? ' · $' + r.amount.toLocaleString() : ''), page: 'tenants' })) });
    if (mRes.data?.length) groups.push({ category: 'Maintenance', icon: '🔧', items: mRes.data.map(r => ({ label: r.issue || 'Issue', sub: (r.property?.split(',')[0] || '') + (r.status ? ' · ' + r.status : ''), page: 'operations' })) });
    if (dRes.data?.length) groups.push({ category: 'Documents', icon: '📋', items: dRes.data.map(r => ({ label: r.name || 'Document', sub: r.type || '', page: 'operations' })) });
    setSearchResults(groups);
    setSearchLoading(false);
  }, []);

  const handleSearchInput = (q: string) => {
    setSearchQuery(q);
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => runSearch(q), 280);
  };

  const navigateToResult = (targetPage: string) => {
    navigateTo(targetPage);
    closeSearch();
  };

  const renderPage = () => {
    switch (page) {
      case 'dashboard': return <Dashboard onNavigate={navigateTo} />;
      case 'portfolio': return <Portfolio />;
      case 'payments': return <Payments />;
      case 'tenants': return <Tenants key={routeKey} autoOpenWizard={openWizardOnTenants} onWizardOpen={() => setOpenWizardOnTenants(false)} />;
      case 'compliance': return <CompliancePlaceholder />;
      case 'operations': return <Operations key={routeKey} />;
      case 'settings': return <Profile onImport={() => setShowOnboarding(true)} />;
      default: return <Dashboard onNavigate={navigateTo} />;
    }
  };

  // SSR / loading state: show Landing so the server-rendered HTML contains the full landing page
  if (loading) return <Landing />;

  // Not authenticated: show Landing
  if (!session) return <Landing />;

  // Preview lease (tenant link)
  if (previewLeaseId) return <TenantDashboard previewLeaseId={previewLeaseId} />;

  // Tenant portal
  if (userRole === 'tenant') return <TenantDashboard />;

  // An offer selected before email sign-in survives the return link. The landlord
  // reviews it here and explicitly chooses whether to open Stripe Checkout.
  if (checkoutPlan) return <CheckoutIntent plan={checkoutPlan} onDismiss={() => {
    setCheckoutPlan(null);
    window.history.replaceState({}, '', '/');
  }} />;

  // Onboarding
  if (showOnboarding) return <Onboarding onComplete={() => setShowOnboarding(false)} />;

  return (
    <ErrorBoundary>
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", background: T.bg, color: T.ink, minHeight: '100vh', display: 'flex' }}>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>{`* { box-sizing: border-box; } body { margin: 0; } button, input, select, textarea { font-family: inherit; }`}</style>

      {/* Sidebar — desktop only */}
      {!isMobile && (
        <div style={{ width: 200, background: T.navy, display: 'flex', flexDirection: 'column', flexShrink: 0, position: 'relative' }}>
          <div style={{ position: 'absolute', inset: 0, opacity: 0.04, backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '20px 20px', pointerEvents: 'none' }} />
          <div style={{ padding: '22px 20px 18px', borderBottom: `1px solid rgba(255,255,255,0.08)`, position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <KeywiseLogo size={28} />
              <div>
                <div style={{ fontSize: 17, fontWeight: 700, color: '#fff', letterSpacing: '-0.3px' }}>Keywise</div>
                <div style={{ fontSize: 9, color: T.teal, letterSpacing: '1.5px', textTransform: 'uppercase', marginTop: 1 }}>CA Compliance</div>
              </div>
            </div>
          </div>
          <div style={{ flex: 1, padding: '16px 0', position: 'relative' }}>
            {NAV.map(item => {
              const active = page === item.id;
              return (
                <div key={item.id} onClick={() => navigateTo(item.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 20px', cursor: 'pointer',
                    background: active ? 'rgba(0,212,170,0.12)' : 'transparent',
                    borderLeft: active ? `2px solid ${T.teal}` : '2px solid transparent',
                    color: active ? '#fff' : 'rgba(255,255,255,0.5)',
                    fontWeight: active ? 600 : 400, fontSize: 14,
                    transition: 'all 0.12s', marginBottom: 2,
                  }}>
                  <span style={{ fontSize: 15, opacity: active ? 1 : 0.7 }}>{item.icon}</span>
                  {item.label}
                </div>
              );
            })}

            {/* Quick Actions */}
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', marginTop: 8, paddingTop: 12 }}>
              <div style={{ padding: '0 20px 8px', fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Quick Actions</div>
              {[
                { id: 'onboard', label: 'Onboard a Unit', icon: '+' },
                { id: 'renewal', label: 'Send Renewal', icon: '📄' },
                { id: 'fmv', label: 'Market Analysis', icon: '📊' },
              ].map(w => (
                <div key={w.id} onClick={() => setActiveWizard(w.id as any)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 500, transition: 'all 0.12s' }}
                  onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.color = '#fff'}
                  onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.color = 'rgba(255,255,255,0.5)'}>
                  <span style={{ fontSize: 13, opacity: 0.7, width: 18, textAlign: 'center' }}>{w.icon}</span>
                  {w.label}
                </div>
              ))}
            </div>

            {/* Compliance Tools */}
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', marginTop: 8, paddingTop: 12 }}>
              <div style={{ padding: '0 20px 8px', fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Compliance Tools</div>
              {[
                { href: '/tools/ca/ab1482-calculator', label: 'Rent Cap Calculator', icon: '✦' },
                { href: '/tools/ca/eviction-notice', label: 'Eviction Notices', icon: '⚖' },
                { href: '/inspections', label: 'Inspections', icon: '📋' },
              ].map(t => (
                <a key={t.href} href={t.href}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 500, transition: 'all 0.12s', textDecoration: 'none' }}
                  onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.color = '#fff'}
                  onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.color = 'rgba(255,255,255,0.5)'}>
                  <span style={{ fontSize: 13, opacity: 0.7, width: 18, textAlign: 'center' }}>{t.icon}</span>
                  {t.label}
                </a>
              ))}
            </div>
          </div>
          <div style={{ padding: '16px 20px', borderTop: `1px solid rgba(255,255,255,0.08)`, display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', zIndex: 10 }}>
            <button onClick={() => setShowFeedback(true)}
              style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', fontSize: 12, cursor: 'pointer', padding: 0, textAlign: 'left' }}>
              💡 Feedback
            </button>
            <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/'; }}
              style={{ width: '100%', background: 'none', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, padding: '10px 14px', color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'inherit' }}>
              <span>👋</span>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        {/* Topbar */}
        <div style={{ background: T.surface, borderBottom: `1px solid ${T.border}`, padding: isMobile ? '12px 16px' : '14px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexShrink: 0 }}>
          {isMobile ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <KeywiseLogo size={24} />
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: T.navy, letterSpacing: '-0.3px' }}>{PAGE_TITLES[page]}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Bell — mobile */}
                <button onClick={() => setNotifOpen(o => !o)} style={{ position: 'relative', background: 'transparent', border: 'none', padding: '6px 8px', cursor: 'pointer' }}>
                  <span style={{ fontSize: 18, lineHeight: 1 }}>🔔</span>
                  {unreadCount > 0 && <span style={{ position: 'absolute', top: 2, right: 2, width: 14, height: 14, borderRadius: '50%', background: '#EF4444', color: '#fff', fontSize: 8, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{unreadCount > 9 ? '9+' : unreadCount}</span>}
                </button>
                <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/'; }}
                  style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, color: T.inkMuted, cursor: 'pointer', fontFamily: 'inherit' }}>
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 20, fontWeight: 700, color: T.navy, letterSpacing: '-0.3px', flexShrink: 0 }}>{PAGE_TITLES[page]}</div>
              <button onClick={openSearch}
                style={{ flex: 1, maxWidth: 360, display: 'flex', alignItems: 'center', gap: 8, background: T.bg, border: `1px solid ${T.border}`, borderRadius: 10, padding: '8px 14px', cursor: 'text', textAlign: 'left' }}>
                <span style={{ color: T.inkMuted, fontSize: 14 }}>⌕</span>
                <span style={{ fontSize: 13, color: T.inkMuted }}>Search tenants, payments, maintenance…</span>
                <span style={{ marginLeft: 'auto', fontSize: 11, color: T.inkMuted, background: T.border, borderRadius: 5, padding: '2px 6px', letterSpacing: '0.3px' }}>⌘K</span>
              </button>
              <div style={{ fontSize: 12, color: T.inkMuted, flexShrink: 0 }}>
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </div>
              {/* Bell — desktop */}
              <div ref={notifRef} style={{ position: 'relative', flexShrink: 0 }}>
                <button onClick={() => setNotifOpen(o => !o)}
                  style={{ position: 'relative', background: notifOpen ? T.bg : 'transparent', border: `1px solid ${notifOpen ? T.border : 'transparent'}`, borderRadius: 10, padding: '7px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: 17, lineHeight: 1 }}>🔔</span>
                  {unreadCount > 0 && (
                    <span style={{ position: 'absolute', top: 2, right: 2, width: 16, height: 16, borderRadius: '50%', background: '#EF4444', color: '#fff', fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>{unreadCount > 9 ? '9+' : unreadCount}</span>
                  )}
                </button>
                {notifOpen && (
                  <div style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: 340, background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radius, boxShadow: '0 8px 32px rgba(15,52,96,0.14)', zIndex: 300, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: `1px solid ${T.border}` }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: T.navy }}>Notifications {unreadCount > 0 && <span style={{ fontSize: 11, background: '#EF4444', color: '#fff', borderRadius: 100, padding: '1px 6px', marginLeft: 4 }}>{unreadCount}</span>}</div>
                      {unreadCount > 0 && <button onClick={markAllRead} style={{ background: 'none', border: 'none', fontSize: 11, color: T.tealDark, fontWeight: 600, cursor: 'pointer' }}>Mark all read</button>}
                    </div>
                    <div style={{ maxHeight: 360, overflowY: 'auto' }}>
                      {notifications.length === 0 ? (
                        <div style={{ padding: '28px 16px', textAlign: 'center', color: T.inkMuted, fontSize: 13 }}>All clear — no alerts.</div>
                      ) : notifications.map(n => {
                        const isRead = readIds.has(n.id);
                        const tc = notifTypeColor(n.type);
                        return (
                          <div key={n.id} onClick={() => { setPage(n.page); setNotifOpen(false); const next = new Set(readIds); next.add(n.id); setReadIds(next); localStorage.setItem('kw_notif_read', JSON.stringify([...next])); }}
                            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 16px', borderBottom: `1px solid ${T.border}`, cursor: 'pointer', background: isRead ? 'transparent' : tc.bg, opacity: isRead ? 0.65 : 1 }}
                            onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.background = T.bg}
                            onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.background = isRead ? 'transparent' : tc.bg}>
                            <span style={{ fontSize: 16, flexShrink: 0 }}>{n.icon}</span>
                            <span style={{ fontSize: 12, color: isRead ? T.inkMuted : tc.color, flex: 1, fontWeight: isRead ? 400 : 600, lineHeight: 1.4 }}>{n.msg}</span>
                            {!isRead && <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#EF4444', flexShrink: 0 }} />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Trial Banner */}
        {userRole === 'landlord' && (
          <TrialBanner
            subscriptionStatus={subscriptionStatus}
            trialEndsAt={trialEndsAt}
            userId={session?.user?.id || ''}
          />
        )}

        {/* Content */}
        <div ref={contentRef} onScroll={(e) => setShowScrollTop((e.target as HTMLDivElement).scrollTop > 400)} style={{ flex: 1, padding: isMobile ? '16px' : '28px 32px', overflowY: 'auto', paddingBottom: isMobile ? 88 : undefined }}>
          {page !== 'dashboard' && (
            <button
              onClick={() => navigateTo('dashboard')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16, background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, color: T.inkMuted, fontFamily: 'inherit', fontWeight: 500 }}
              onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = T.navy}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = T.inkMuted}
            >
              ← Dashboard
            </button>
          )}
          {renderPage()}
        </div>

        {/* Scroll to top — mobile only */}
        {isMobile && showScrollTop && (
          <button onClick={() => contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            style={{ position: 'fixed', bottom: 72, left: 16, zIndex: 210, width: 36, height: 36, borderRadius: '50%', background: T.navy, color: '#fff', border: 'none', boxShadow: '0 2px 8px rgba(15,52,96,0.3)', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.7 }}>
            ↑
          </button>
        )}
      </div>

      {/* Bottom tab bar — mobile only */}
      {isMobile && (
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 200, background: T.surface, borderTop: `1px solid ${T.border}`, display: 'flex', boxShadow: '0 -2px 12px rgba(15,52,96,0.08)' }}>
          {NAV.filter(item => item.id !== 'payments').map(item => {
            const active = page === item.id;
            return (
              <button key={item.id} onClick={() => navigateTo(item.id)}
                style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, padding: '10px 4px 8px', border: 'none', background: 'transparent', cursor: 'pointer', borderTop: active ? `2px solid ${T.navy}` : '2px solid transparent' }}>
                <span style={{ fontSize: 18, lineHeight: 1 }}>{item.icon}</span>
                <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, color: active ? T.navy : T.inkMuted, letterSpacing: '0.1px' }}>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ── MOBILE NOTIFICATIONS PANEL ── */}
      {isMobile && notifOpen && (
        <div onClick={() => setNotifOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,52,96,0.4)', zIndex: 300, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: T.surface, borderRadius: `${T.radius}px ${T.radius}px 0 0`, maxHeight: '70vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: `1px solid ${T.border}` }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: T.navy }}>Notifications {unreadCount > 0 && <span style={{ fontSize: 11, background: '#EF4444', color: '#fff', borderRadius: 100, padding: '1px 6px', marginLeft: 4 }}>{unreadCount}</span>}</div>
              {unreadCount > 0 && <button onClick={markAllRead} style={{ background: 'none', border: 'none', fontSize: 12, color: T.tealDark, fontWeight: 600, cursor: 'pointer' }}>Mark all read</button>}
            </div>
            <div style={{ overflowY: 'auto' }}>
              {notifications.length === 0 ? (
                <div style={{ padding: '32px 20px', textAlign: 'center', color: T.inkMuted, fontSize: 13 }}>All clear — no alerts.</div>
              ) : notifications.map(n => {
                const isRead = readIds.has(n.id);
                const tc = notifTypeColor(n.type);
                return (
                  <div key={n.id} onClick={() => { setPage(n.page); setNotifOpen(false); const next = new Set(readIds); next.add(n.id); setReadIds(next); localStorage.setItem('kw_notif_read', JSON.stringify([...next])); }}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 20px', borderBottom: `1px solid ${T.border}`, cursor: 'pointer', background: isRead ? 'transparent' : tc.bg }}>
                    <span style={{ fontSize: 18, flexShrink: 0 }}>{n.icon}</span>
                    <span style={{ fontSize: 13, color: isRead ? T.inkMuted : tc.color, flex: 1, fontWeight: isRead ? 400 : 600, lineHeight: 1.4 }}>{n.msg}</span>
                    {!isRead && <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#EF4444', flexShrink: 0 }} />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── QUICK ACTIONS FAB ── */}
      {userRole === 'landlord' && (
        <div ref={fabRef} style={{ position: 'fixed', bottom: isMobile ? 72 : 32, right: 24, zIndex: 250, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
          {fabOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
              {[
                { icon: '👤', label: 'Add Tenant', page: 'tenants', wizard: true },
                { icon: '🔧', label: 'Log Maintenance', page: 'operations', wizard: false },
                { icon: '💬', label: 'Send Message', page: 'tenants', wizard: false },
                { icon: '💳', label: 'Request Payment', page: 'tenants', wizard: false },
                { icon: '📁', label: 'Upload Document', page: 'operations', wizard: false },
              ].map(action => (
                <button key={action.label} onClick={() => { setPage(action.page); if (action.wizard) setOpenWizardOnTenants(true); setFabOpen(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: '9px 16px', fontSize: 13, fontWeight: 600, color: T.navy, cursor: 'pointer', boxShadow: T.shadowMd, whiteSpace: 'nowrap' as const }}>
                  <span style={{ fontSize: 16 }}>{action.icon}</span> {action.label}
                </button>
              ))}
            </div>
          )}
          <button onClick={() => setFabOpen(o => !o)}
            style={{ width: 52, height: 52, borderRadius: '50%', background: T.navy, border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 20px rgba(15,52,96,0.3)', fontSize: 26, color: T.teal, transition: 'transform 0.2s', transform: fabOpen ? 'rotate(45deg)' : 'none', fontFamily: 'inherit' }}>
            +
          </button>
        </div>
      )}

      {/* Stripe success toast */}
      {stripeSuccess && (
        <div style={{ position: 'fixed', top: 20, right: 24, zIndex: 2000, background: T.greenLight, border: `1px solid ${T.green}44`, borderRadius: T.radiusSm, padding: '12px 20px', fontSize: 13, fontWeight: 600, color: T.greenDark, boxShadow: T.shadowMd, display: 'flex', alignItems: 'center', gap: 8 }}>
          ✓ Stripe connected successfully!
        </div>
      )}

      {showUpgradedBanner && (
        <div style={{ position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 2000, background: T.teal, borderRadius: T.radiusSm, padding: '13px 24px', fontSize: 14, fontWeight: 600, color: '#fff', boxShadow: T.shadowMd, display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
          🎉 Welcome to Keywise Pro! You now have unlimited units and online rent collection.
          <span onClick={() => setShowUpgradedBanner(false)} style={{ marginLeft: 8, cursor: 'pointer', opacity: 0.7, fontSize: 18, lineHeight: 1 }}>×</span>
        </div>
      )}

      {showPaymentBanner && (
        <div style={{ position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 2000, background: T.greenLight, border: `1px solid ${T.greenDark}33`, borderRadius: T.radiusSm, padding: '13px 24px', fontSize: 14, fontWeight: 600, color: T.greenDark, boxShadow: T.shadowMd, display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
          Payment received successfully!
          <span onClick={() => setShowPaymentBanner(false)} style={{ marginLeft: 8, cursor: 'pointer', opacity: 0.7, fontSize: 18, lineHeight: 1 }}>×</span>
        </div>
      )}

      {/* Feedback modal */}
      {showFeedback && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}
          onClick={() => { setShowFeedback(false); setFeedbackSent(false); }}>
          <div style={{ background: T.surface, borderRadius: 16, padding: 28, width: isMobile ? '90%' : 420, maxWidth: 420 }}
            onClick={e => e.stopPropagation()}>
            {feedbackSent ? (
              <div style={{ textAlign: 'center', padding: '16px 0' }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>✓</div>
                <div style={{ fontWeight: 700, fontSize: 16, color: T.navy, marginBottom: 4 }}>Thanks for your feedback!</div>
                <div style={{ fontSize: 13, color: T.inkMuted }}>We read every message and use it to improve Keywise.</div>
              </div>
            ) : (
              <>
                <div style={{ fontWeight: 700, fontSize: 16, color: T.navy, marginBottom: 16 }}>Share Feedback</div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  {([['bug', '🐛 Bug'], ['feature', '💡 Feature'], ['general', '💬 General']] as const).map(([val, lbl]) => (
                    <button key={val} onClick={() => setFeedbackType(val)}
                      style={{ flex: 1, padding: '8px', borderRadius: T.radiusSm, border: `1.5px solid ${feedbackType === val ? T.navy : T.border}`, background: feedbackType === val ? T.bg : T.surface, cursor: 'pointer', fontSize: 12, fontWeight: 600, color: feedbackType === val ? T.navy : T.inkMuted, fontFamily: 'inherit' }}>
                      {lbl}
                    </button>
                  ))}
                </div>
                <textarea value={feedbackMsg} onChange={e => setFeedbackMsg(e.target.value)}
                  placeholder="What's on your mind?"
                  style={{ width: '100%', padding: '12px 14px', border: `1px solid ${T.border}`, borderRadius: T.radiusSm, fontSize: 13, minHeight: 100, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none' }} />
                <button onClick={async () => {
                  if (!feedbackMsg.trim()) return;
                  setFeedbackSending(true);
                  const { data: { user } } = await supabase.auth.getUser();
                  await supabase.from('feedback').insert({ user_id: user?.id, user_email: user?.email, type: feedbackType, message: feedbackMsg.trim() });
                  setFeedbackSending(false);
                  setFeedbackMsg('');
                  setFeedbackSent(true);
                }} disabled={feedbackSending || !feedbackMsg.trim()}
                  style={{ width: '100%', padding: '12px', background: T.navy, color: '#fff', border: 'none', borderRadius: T.radiusSm, fontSize: 14, fontWeight: 600, cursor: 'pointer', marginTop: 12, opacity: !feedbackMsg.trim() ? 0.5 : 1 }}>
                  {feedbackSending ? 'Sending...' : 'Submit Feedback'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Wizards */}
      {activeWizard === 'onboard' && <WizardOnboardUnit onClose={() => setActiveWizard(null)} />}
      {activeWizard === 'renewal' && <WizardRenewal onClose={() => setActiveWizard(null)} />}
      {activeWizard === 'fmv' && <WizardMarketAnalysis onClose={() => setActiveWizard(null)} />}

      {/* Search overlay */}
      {searchOpen && (
        <div
          onClick={closeSearch}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,52,96,0.45)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 80 }}>
          <div
            onClick={e => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 560, background: T.surface, borderRadius: 16, boxShadow: '0 8px 40px rgba(15,52,96,0.22)', overflow: 'hidden' }}>

            {/* Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: `1px solid ${T.border}` }}>
              <span style={{ color: T.inkMuted, fontSize: 18, lineHeight: 1 }}>⌕</span>
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={e => handleSearchInput(e.target.value)}
                placeholder="Search tenants, payments, maintenance, documents…"
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: 15, color: T.ink, background: 'transparent', fontFamily: 'inherit' }}
              />
              {searchLoading && <span style={{ fontSize: 12, color: T.tealDark }}>searching…</span>}
              <button onClick={closeSearch} style={{ background: 'none', border: 'none', color: T.inkMuted, cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 0 }}>×</button>
            </div>

            {/* Results */}
            <div style={{ maxHeight: 440, overflowY: 'auto' }}>
              {searchQuery.length >= 2 && !searchLoading && searchResults.length === 0 && (
                <div style={{ padding: '28px 18px', textAlign: 'center', color: T.inkMuted, fontSize: 13 }}>
                  No results for "{searchQuery}"
                </div>
              )}
              {searchQuery.length < 2 && (
                <div style={{ padding: '24px 18px', color: T.inkMuted, fontSize: 13 }}>
                  Type to search across your tenants, payments, maintenance issues, and documents.
                </div>
              )}
              {searchResults.map(group => (
                <div key={group.category}>
                  <div style={{ padding: '10px 18px 6px', fontSize: 10, fontWeight: 700, color: T.inkMuted, textTransform: 'uppercase', letterSpacing: '0.6px', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{group.icon}</span> {group.category}
                  </div>
                  {group.items.map((item, i) => (
                    <div key={i} onClick={() => navigateToResult(item.page)}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 18px', cursor: 'pointer', borderRadius: 0 }}
                      onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.background = T.bg}
                      onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.background = 'transparent'}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: T.bg, border: `1px solid ${T.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }}>
                        {group.icon}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: T.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</div>
                        {item.sub && <div style={{ fontSize: 12, color: T.inkMuted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.sub}</div>}
                      </div>
                      <span style={{ fontSize: 12, color: T.inkMuted, background: T.bg, border: `1px solid ${T.border}`, borderRadius: 6, padding: '2px 8px', flexShrink: 0 }}>
                        {PAGE_TITLES[item.page]}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
    </ErrorBoundary>
  );
}
