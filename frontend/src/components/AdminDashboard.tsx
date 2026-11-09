import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  DollarSign,
  Users,
  Layers,
  RefreshCw,
  Plus,
  ShieldCheck,
  Activity,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  ExternalLink,
  MessageSquare,
  Scale,
  Receipt,
  ListOrdered,
  Search,
  Check,
  Rocket,
} from 'lucide-react';
import { AdminStats, Provider, Service, SystemLog, User, ReportingCase, Order, Campaign } from '../types';
import { AdminDeposits } from './AdminDeposits';
import { apiUrl } from '../services/api';
import { FacebookIcon, TikTokIcon } from './icons/PlatformIcons';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'campaigns' | 'orders' | 'deposits' | 'pending_deposits' | 'providers' | 'users' | 'services' | 'fb-cases' | 'logs'>('overview');
  const [pendingDepositsCount, setPendingDepositsCount] = useState<number>(0);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearchQuery, setOrderSearchQuery] = useState<string>('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignSearchQuery, setCampaignSearchQuery] = useState<string>('');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<string>('all');
  const [campaignPlatformFilter, setCampaignPlatformFilter] = useState<string>('all');
  const [isSyncingCampaigns, setIsSyncingCampaigns] = useState<boolean>(false);
  const [services, setServices] = useState<Service[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [fbCases, setFbCases] = useState<ReportingCase[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Khmer-SMM Services Synchronization State
  const [syncProfitPercentage, setSyncProfitPercentage] = useState<number>(15);
  const [isSyncingServices, setIsSyncingServices] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [serviceSearchQuery, setServiceSearchQuery] = useState<string>('');
  const [serviceCategoryFilter, setServiceCategoryFilter] = useState<string>('all');

  // Balance adjustment state
  const [adjustUserId, setAdjustUserId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('');

  // Add Provider state
  const [showAddProvider, setShowAddProvider] = useState<boolean>(false);
  const [newProviderName, setNewProviderName] = useState<string>('');
  const [newProviderUrl, setNewProviderUrl] = useState<string>('');
  const [newProviderKey, setNewProviderKey] = useState<string>('');

  // FB Case Review state
  const [selectedCaseToReview, setSelectedCaseToReview] = useState<ReportingCase | null>(null);
  const [reviewResult, setReviewResult] = useState<'valid_basis' | 'insufficient_evidence' | 'out_of_scope'>('valid_basis');
  const [reviewTargetStatus, setReviewTargetStatus] = useState<string>('referred_to_meta');
  const [reviewNote, setReviewNote] = useState<string>('');
  const [refundCaseFee, setRefundCaseFee] = useState<boolean>(false);
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  const token = localStorage.getItem('token');

  useEffect(() => {
    loadAllAdminData();
  }, []);

  const loadAllAdminData = async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };

      // Load Stats
      const statsRes = await fetch(apiUrl('/api/admin/stats'), { headers });
      if (statsRes.ok) setStats(await statsRes.json());

      // Load Providers
      const provRes = await fetch(apiUrl('/api/admin/providers'), { headers });
      if (provRes.ok) {
        const p = await provRes.json();
        setProviders(p.providers || []);
      }

      // Load Users
      const usersRes = await fetch(apiUrl('/api/admin/users'), { headers });
      if (usersRes.ok) {
        const u = await usersRes.json();
        setUsers(u.users || []);
      }

      // Load Services
      const servRes = await fetch(apiUrl('/api/services/admin'), { headers });
      if (servRes.ok) {
        const s = await servRes.json();
        setServices(s.services || []);
      }

      // Load FB Reporting Cases
      const casesRes = await fetch(apiUrl('/api/reporting/admin/cases'), { headers });
      if (casesRes.ok) {
        const c = await casesRes.json();
        setFbCases(c.cases || []);
      }

      // Load Logs
      const logsRes = await fetch(apiUrl('/api/admin/logs'), { headers });
      if (logsRes.ok) {
        const l = await logsRes.json();
        setLogs(l.logs || []);
      }

      // Load Pending Deposits Count
      const pendingRes = await fetch(apiUrl('/api/admin/deposits?status=pending'), { headers });
      if (pendingRes.ok) {
        const p = await pendingRes.json();
        const list = p.pending_deposits || p.deposits || [];
        setPendingDepositsCount(list.length);
      } else {
        const fallbackRes = await fetch(apiUrl('/api/admin/payments/pending'), { headers });
        if (fallbackRes.ok) {
          const p = await fallbackRes.json();
          const list = p.pending_deposits || p.deposits || [];
          setPendingDepositsCount(list.length);
        }
      }

      // Load Targeted Campaigns (S-Panel v0.3)
      const campRes = await fetch(apiUrl('/api/admin/campaigns'), { headers });
      if (campRes.ok) {
        const c = await campRes.json();
        setCampaigns(c.campaigns || []);
      }

      // Load Orders for Overview
      const ordersRes = await fetch(apiUrl('/api/admin/orders'), { headers });
      if (ordersRes.ok) {
        const o = await ordersRes.json();
        setOrders(o.orders || []);
      }
    } catch (err: any) {
      console.error('Failed to load admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncServices = async () => {
    if (isSyncingServices) return;
    setIsSyncingServices(true);
    setSyncNotice(null);
    try {
      const res = await fetch(apiUrl('/api/admin/services/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          profitMargin: Number(syncProfitPercentage) || 15,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg = data.message || `Successfully synchronized ${data.count} services from Khmer-SMM!`;
        setSyncNotice(msg);
        alert(msg);
        // Reload services list
        const servRes = await fetch(apiUrl('/api/services/admin'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (servRes.ok) {
          const servData = await servRes.json();
          setServices(servData.services || []);
        }
      } else {
        const errMsg = data.error || 'Failed to synchronize services from Khmer-SMM provider';
        setSyncNotice(errMsg);
        alert(`Sync failed: ${errMsg}`);
      }
    } catch (err: any) {
      const errorText = `Network error: ${err.message}`;
      setSyncNotice(errorText);
      alert(errorText);
    } finally {
      setIsSyncingServices(false);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: string) => {
    setUpdatingRoleId(userId);
    try {
      const res = await fetch(apiUrl(`/api/admin/users/${userId}/role`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user role');
      setActionNotice(`User role updated to ${newRole.toUpperCase()} successfully.`);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole as any } : u))
      );
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleSyncOrders = async () => {
    setActionNotice('Running background order sync and refund worker...');
    try {
      const res = await fetch(apiUrl('/api/admin/sync-orders'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setActionNotice(`Sync complete: ${data.synced} orders updated, ${data.refunded} orders refunded.`);
      loadAllAdminData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSyncCampaigns = async () => {
    setIsSyncingCampaigns(true);
    setActionNotice('Running background campaign progress sync with TikTok & Meta APIs...');
    try {
      const res = await fetch(apiUrl('/api/admin/sync-campaigns'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setActionNotice(`Sync complete: ${data.checked || 0} campaigns checked, ${data.updated || 0} updated, ${data.completed || 0} completed.`);
      loadAllAdminData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSyncingCampaigns(false);
    }
  };

  const handleSyncProviderServices = async (providerId: string) => {
    setActionNotice('Connecting to provider API v2 and importing services...');
    try {
      const res = await fetch(apiUrl(`/api/services/sync/${providerId}`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActionNotice(data.message);
      loadAllAdminData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustUserId) return;

    try {
      const res = await fetch(apiUrl(`/api/admin/users/${adjustUserId}/balance`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount: adjustAmount,
          reason: adjustReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setActionNotice(`Balance successfully adjusted for user.`);
      setAdjustUserId(null);
      setAdjustAmount(0);
      setAdjustReason('');
      loadAllAdminData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(apiUrl('/api/admin/providers'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newProviderName,
          apiUrl: newProviderUrl,
          apiKey: newProviderKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setShowAddProvider(false);
      setNewProviderName('');
      setNewProviderKey('');
      setActionNotice(`Provider ${data.provider.name} registered.`);
      loadAllAdminData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSubmitCaseReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCaseToReview) return;
    setSubmittingReview(true);

    try {
      // 1. Submit review
      const res = await fetch(apiUrl(`/api/reporting/admin/cases/${selectedCaseToReview.id}/review`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reviewResult,
          reviewNote: reviewNote.trim() || 'Reviewed by admin staff.',
          updateStatus: reviewTargetStatus,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Review submission failed');
      }

      // 2. If refund requested
      if (refundCaseFee) {
        await fetch(apiUrl(`/api/reporting/admin/cases/${selectedCaseToReview.id}/status`), {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: reviewTargetStatus,
            note: 'Fee refunded as requested during review',
            refundUser: true,
          }),
        });
      }

      setActionNotice(`Case #${selectedCaseToReview.caseNumber} review saved! Status: ${reviewTargetStatus}`);
      setSelectedCaseToReview(null);
      setReviewNote('');
      setRefundCaseFee(false);
      loadAllAdminData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const formatTime = (isoString: string) => {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(isoString));
    } catch {
      return isoString;
    }
  };

  const renderOrderStatusBadge = (status: string) => {
    const s = status ? status.toLowerCase() : '';
    if (s === 'pending') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          Pending
        </span>
      );
    }
    if (s === 'in_progress' || s === 'processing') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 inline-flex items-center gap-1.5">
          <RefreshCw className="w-2.5 h-2.5 animate-spin" />
          Processing
        </span>
      );
    }
    if (s === 'completed') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-2.5 h-2.5" />
          Completed
        </span>
      );
    }
    if (s === 'partial') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
          Partial
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
        {status || 'Canceled'}
      </span>
    );
  };

  const renderCampaignStatusBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'RUNNING') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Running
        </span>
      );
    }
    if (s === 'COMPLETED') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-2.5 h-2.5" />
          Completed
        </span>
      );
    }
    if (s === 'PROCESSING' || s === 'PENDING') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 inline-flex items-center gap-1.5">
          <RefreshCw className="w-2.5 h-2.5 animate-spin" />
          {s === 'PROCESSING' ? 'Processing' : 'Pending'}
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 inline-flex items-center gap-1.5">
        <AlertCircle className="w-2.5 h-2.5" />
        {status || 'Failed'}
      </span>
    );
  };

  const renderCampaignsTable = (limit?: number) => {
    const filtered = campaigns.filter((c) => {
      const q = campaignSearchQuery.toLowerCase();
      const matchSearch =
        c.id.toLowerCase().includes(q) ||
        (c.targetUrl && c.targetUrl.toLowerCase().includes(q)) ||
        (c.user?.email && c.user.email.toLowerCase().includes(q)) ||
        (c.nicheCategory && c.nicheCategory.toLowerCase().includes(q)) ||
        (c.providerCampaignId && c.providerCampaignId.toLowerCase().includes(q));

      const matchPlatform =
        campaignPlatformFilter === 'all'
          ? true
          : c.platform.toUpperCase() === campaignPlatformFilter.toUpperCase();

      const matchStatus =
        campaignStatusFilter === 'all'
          ? true
          : c.status.toUpperCase() === campaignStatusFilter.toUpperCase();

      return matchSearch && matchPlatform && matchStatus;
    });

    const displayCampaigns = limit ? filtered.slice(0, limit) : filtered;

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Rocket className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase font-mono">
                Targeted Audience Campaigns (S-PANEL v0.3)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Direct TikTok Business &amp; Meta Graph API campaign dispatch and real-time delivery tracking
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Platform Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5 text-[11px] font-mono">
              {[
                { id: 'all', label: 'All Platforms' },
                { id: 'TIKTOK', label: 'TikTok' },
                { id: 'FACEBOOK', label: 'Facebook' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCampaignPlatformFilter(p.id)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    campaignPlatformFilter === p.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5 text-[11px] font-mono">
              {[
                { id: 'all', label: 'All' },
                { id: 'RUNNING', label: 'Running' },
                { id: 'COMPLETED', label: 'Done' },
                { id: 'FAILED', label: 'Failed' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setCampaignStatusFilter(st.id)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    campaignStatusFilter === st.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={campaignSearchQuery}
                onChange={(e) => setCampaignSearchQuery(e.target.value)}
                placeholder="Search URL, user, campaign ID..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 font-mono w-48 sm:w-56"
              />
            </div>

            {/* Sync Campaigns Button */}
            <button
              onClick={handleSyncCampaigns}
              disabled={isSyncingCampaigns}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCampaigns ? 'animate-spin' : ''}`} />
              <span>Sync Progress</span>
            </button>
          </div>
        </div>

        {/* Campaigns Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Platform &amp; Target</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Niche</th>
                  <th className="py-3 px-4">Audience Reach Progress</th>
                  <th className="py-3 px-4">Cost</th>
                  <th className="py-3 px-4">Provider Campaign ID</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Created Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {displayCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-sans text-xs">
                      No matching campaigns found.
                    </td>
                  </tr>
                ) : (
                  displayCampaigns.map((camp, idx) => {
                    const progressPct = Math.min(
                      100,
                      Math.round((camp.deliveredReach / (camp.targetReach || 1)) * 100)
                    );
                    return (
                      <tr
                        key={camp.id}
                        className={`${
                          idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                        } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                              {camp.platform === 'TIKTOK' ? (
                                <TikTokIcon className="w-3.5 h-3.5" />
                              ) : (
                                <FacebookIcon className="w-3.5 h-3.5 text-[#1877F2]" />
                              )}
                            </div>
                            <div className="flex flex-col min-w-0 max-w-[180px] sm:max-w-xs">
                              <a
                                href={camp.targetUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-slate-900 dark:text-white hover:underline truncate flex items-center gap-1"
                              >
                                <span className="truncate">{camp.targetUrl}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-50" />
                              </a>
                              <span className="text-[10px] text-slate-400">
                                ID: #{camp.id.slice(0, 8)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {camp.user?.email || 'N/A'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                            {camp.nicheCategory || 'GENERAL'}
                          </span>
                        </td>
                        <td className="py-3 px-4 min-w-[160px]">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {camp.deliveredReach.toLocaleString()} / {camp.targetReach.toLocaleString()}
                              </span>
                              <span className="text-slate-400">{progressPct}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  camp.status === 'COMPLETED'
                                    ? 'bg-cyan-500'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                          ${camp.cost.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-[140px]">
                          <span
                            className="font-mono"
                            title={camp.providerCampaignId || 'None'}
                          >
                            {camp.providerCampaignId || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {renderCampaignStatusBadge(camp.status)}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                          {formatTime(camp.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderOrdersTable = (limit?: number) => {
    const filteredOrders = orders.filter((o) => {
      const q = orderSearchQuery.toLowerCase();
      const matchSearch =
        o.id.toLowerCase().includes(q) ||
        (o.link && o.link.toLowerCase().includes(q)) ||
        (o.service?.name && o.service.name.toLowerCase().includes(q)) ||
        ((o as any).user?.email && (o as any).user.email.toLowerCase().includes(q));

      const matchStatus =
        orderStatusFilter === 'all'
          ? true
          : orderStatusFilter === 'processing'
          ? o.status === 'In_Progress' || (o.status as any) === 'Processing'
          : o.status.toLowerCase() === orderStatusFilter.toLowerCase();

      return matchSearch && matchStatus;
    });

    const displayOrders = limit ? filteredOrders.slice(0, limit) : filteredOrders;

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
              <ListOrdered className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase font-mono">
                Recent Orders Overview
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Live order dispatching status, quantity, and customer charges
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter Buttons */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5 text-[11px] font-mono">
              {[
                { id: 'all', label: 'All' },
                { id: 'Pending', label: 'Pending' },
                { id: 'processing', label: 'Processing' },
                { id: 'Completed', label: 'Completed' },
                { id: 'Canceled', label: 'Canceled' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setOrderStatusFilter(st.id)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    orderStatusFilter === st.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearchQuery}
                onChange={(e) => setOrderSearchQuery(e.target.value)}
                placeholder="Search orders, email, link..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 font-mono w-48 sm:w-56"
              />
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Target Link</th>
                  <th className="py-3 px-4">Quantity</th>
                  <th className="py-3 px-4">Charge</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Created Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {displayOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-sans text-xs">
                      No matching orders found.
                    </td>
                  </tr>
                ) : (
                  displayOrders.map((o, idx) => (
                    <tr
                      key={o.id}
                      className={`${
                        idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                      } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                    >
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                        #{o.id.slice(0, 8)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {(o as any).user?.email || 'N/A'}
                      </td>
                      <td className="py-3 px-4 font-sans font-medium text-slate-800 dark:text-slate-200 max-w-[200px] truncate" title={o.service?.name}>
                        {o.service?.name || 'Service #' + o.serviceId}
                      </td>
                      <td className="py-3 px-4 max-w-[160px] truncate font-mono text-cyan-600 dark:text-cyan-400">
                        <a href={o.link} target="_blank" rel="noreferrer" className="hover:underline flex items-center gap-1">
                          <span className="truncate">{o.link}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        {o.quantity.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                        ${o.charge.toFixed(3)}
                      </td>
                      <td className="py-3 px-4">
                        {renderOrderStatusBadge(o.status)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                        {formatTime(o.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header Title & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-mono">
              RESTRICTED
            </span>
            <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Admin Backoffice &amp; Operations Engine
            </h1>
          </div>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time Profit Tracking, Provider Integration Hub, User Ledger &amp; FB Reporting Management.
          </p>
        </div>

        {/* Status Sync Worker Button */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleSyncOrders}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 transition-all cursor-pointer shadow-xs"
          >
            <svg className="w-3.5 h-3.5 animate-spin-slow" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Trigger Status Sync Worker
          </button>
          <button
            onClick={loadAllAdminData}
            title="Reload Admin Data"
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">✕</button>
        </div>
      )}

      {/* Financial KPIs */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
          {/* Gross Revenue */}
          <div className="p-5 space-y-2 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>Gross Revenue</span>
              <DollarSign className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div className="text-2xl font-black font-mono text-slate-900 dark:text-white">
              ${stats.overview.grossRevenue.toFixed(2)}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block">From completed customer orders</span>
          </div>

          {/* Provider Cost */}
          <div className="p-5 space-y-2 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>Provider Cost</span>
              <Layers className="w-4 h-4 text-rose-500 dark:text-rose-400" />
            </div>
            <div className="text-2xl font-black font-mono text-slate-900 dark:text-white">
              ${stats.overview.totalProviderCost.toFixed(2)}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block">Paid out to upstream APIs</span>
          </div>

          {/* Net Profit */}
          <div className="p-5 space-y-2 rounded-2xl bg-emerald-500/[0.04] dark:bg-emerald-500/[0.08] border border-emerald-500/20 dark:border-emerald-500/30 shadow-sm transition-all">
            <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400 font-mono">
              <span>Net Profit</span>
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
              ${stats.overview.netProfit.toFixed(2)}
            </div>
            <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">Net platform earnings</span>
          </div>

          {/* Total Deposits */}
          <div className="p-5 space-y-2 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>Total Deposits</span>
              <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div className="text-2xl font-black font-mono text-cyan-600 dark:text-cyan-400">
              ${stats.overview.totalDeposits.toFixed(2)}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block">Total user top-ups via KHQR</span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          Overview &amp; KPIs
        </button>

        <button
          onClick={() => setActiveTab('campaigns')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'campaigns'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Rocket className="w-3.5 h-3.5 text-indigo-400" />
          <span>Targeted Campaigns</span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 font-mono font-bold">
            {campaigns.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('orders')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'orders'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span>Orders Overview</span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
            {orders.length}
          </span>
        </button>

        <button
          id="tab-pending-deposits"
          onClick={() => setActiveTab('deposits')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'deposits' || activeTab === 'pending_deposits'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Pending Deposits</span>
          {pendingDepositsCount > 0 ? (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse shadow-xs">
              {pendingDepositsCount}
            </span>
          ) : (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono">
              (0)
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('fb-cases')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'fb-cases'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          FB Cases ({fbCases.length})
        </button>

        <button
          onClick={() => setActiveTab('providers')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'providers'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          SMM Providers ({providers.length})
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'users'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          Users &amp; Wallets ({users.length})
        </button>

        <button
          onClick={() => setActiveTab('services')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'services'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          Pricing &amp; Margins ({services.length})
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          System Logs ({logs.length})
        </button>
      </div>

      {/* Tab: Deposits */}
      {(activeTab === 'deposits' || activeTab === 'pending_deposits') && (
        <AdminDeposits onPendingCountChange={(c) => setPendingDepositsCount(c)} />
      )}

      {/* Tab: Overview */}
      {activeTab === 'overview' && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-center">
              <span className="text-xs text-amber-500 dark:text-amber-400 font-semibold block">Pending</span>
              <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                {stats.orderStats.pending}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-center">
              <span className="text-xs text-cyan-600 dark:text-cyan-400 font-semibold block">In Progress</span>
              <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                {stats.orderStats.inProgress}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-center">
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold block">Completed</span>
              <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                {stats.orderStats.completed}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-center">
              <span className="text-xs text-purple-600 dark:text-purple-400 font-semibold block">Partial</span>
              <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                {stats.orderStats.partial}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-center">
              <span className="text-xs text-rose-600 dark:text-rose-400 font-semibold block">Canceled</span>
              <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                {stats.orderStats.canceled}
              </span>
            </div>
          </div>

          {/* Embedded Orders Overview Table */}
          <div className="pt-2">
            {renderOrdersTable(15)}
          </div>
        </div>
      )}

      {/* Tab: Targeted Campaigns (S-Panel v0.3) */}
      {activeTab === 'campaigns' && (
        <div className="space-y-6">
          {renderCampaignsTable()}
        </div>
      )}

      {/* Tab: Dedicated Orders Overview */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          {renderOrdersTable()}
        </div>
      )}

      {/* Tab: FB Reporting Cases Queue */}
      {activeTab === 'fb-cases' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase font-mono flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
                Facebook Reporting Case Review Queue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Review submitted case evidence, determine validity, update status, and manage user refunds.
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Case #</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Target URL</th>
                  <th className="py-3 px-4">Fee Paid</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4 text-right">Review Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {fbCases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500">
                      No Facebook reporting cases submitted yet.
                    </td>
                  </tr>
                ) : (
                  fbCases.map((c, idx) => (
                    <tr
                      key={c.id}
                      className={`${
                        idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                      } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">{c.caseNumber}</td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{c.user?.email || 'User'}</td>
                      <td className="py-3 px-4 capitalize font-mono text-cyan-600 dark:text-cyan-400">
                        {c.reportType.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 max-w-[180px] truncate font-mono text-slate-500 dark:text-slate-400">
                        <a href={c.targetUrl} target="_blank" rel="noreferrer" className="hover:underline">
                          {c.targetUrl}
                        </a>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">${c.fee.toFixed(2)}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 text-[11px]">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedCaseToReview(c);
                            setReviewTargetStatus(c.status);
                            setReviewNote('');
                            setRefundCaseFee(false);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 text-xs font-semibold cursor-pointer"
                        >
                          Review Case
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Case Review Modal */}
          {selectedCaseToReview && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
              <form onSubmit={handleSubmitCaseReview} className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5 my-8 shadow-2xl animate-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-cyan-600 dark:text-cyan-400 uppercase">
                      ADMIN REVIEW & TRIAGE
                    </span>
                    <h3 className="font-bold text-slate-900 dark:text-white text-lg font-mono">
                      {selectedCaseToReview.caseNumber}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCaseToReview(null)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-1">
                    <span className="text-slate-500 dark:text-slate-400">Target Page:</span>
                    <a href={selectedCaseToReview.targetUrl} target="_blank" rel="noreferrer" className="text-cyan-600 dark:text-cyan-400 block hover:underline">
                      {selectedCaseToReview.targetUrl}
                    </a>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-slate-500 dark:text-slate-400 block">User Narrative:</span>
                    <p className="text-slate-700 dark:text-slate-200 mt-1 font-sans text-xs">
                      {selectedCaseToReview.description}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">Review Assessment Result *</label>
                    <select
                      value={reviewResult}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        setReviewResult(val);
                        if (val === 'valid_basis') setReviewTargetStatus('referred_to_meta');
                        if (val === 'insufficient_evidence') setReviewTargetStatus('action_required');
                        if (val === 'out_of_scope') setReviewTargetStatus('rejected');
                      }}
                      className="w-full glass-input px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="valid_basis">Valid Basis (Sufficient Proof for Meta Referral)</option>
                      <option value="insufficient_evidence">Insufficient Evidence (Need More Details)</option>
                      <option value="out_of_scope">Out of Scope / Invalid Claim</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">Set Case Status *</label>
                    <select
                      value={reviewTargetStatus}
                      onChange={(e) => setReviewTargetStatus(e.target.value)}
                      className="w-full glass-input px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="under_review">Under Review</option>
                      <option value="action_required">Action Required (Notify Client)</option>
                      <option value="referred_to_meta">Referred to Meta (Official Portal)</option>
                      <option value="resolved">Resolved (Closed)</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                    Staff Review Notes & Next Steps (Visible in Dossier Timeline) *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Enter assessment findings, official escalation guidance, or required additional evidence..."
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    className="w-full glass-input px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {/* Refund option if out of scope / rejected */}
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="refundCheckbox"
                    checked={refundCaseFee}
                    onChange={(e) => setRefundCaseFee(e.target.checked)}
                    className="rounded border-amber-500 text-amber-500 focus:ring-amber-400"
                  />
                  <label htmlFor="refundCheckbox" className="text-xs text-amber-800 dark:text-amber-200 cursor-pointer">
                    Refund submission fee of <strong>${selectedCaseToReview.fee.toFixed(2)}</strong> to user's account balance
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedCaseToReview(null)}
                    className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-5 py-2 rounded-lg btn-primary text-xs font-semibold shadow-sm transition-all"
                  >
                    {submittingReview ? 'Saving Review...' : 'Save Review & Update Case'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Tab: Providers */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase font-mono">
              Upstream SMM Providers
            </h3>
            <button
              onClick={() => setShowAddProvider(true)}
              className="px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 text-xs font-semibold border border-cyan-500/30 flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Provider
            </button>
          </div>

          {showAddProvider && (
            <form onSubmit={handleCreateProvider} className="glass-panel p-5 space-y-4">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase font-mono">Register Upstream SMM Provider</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="Provider Name (e.g. SMM Kings)"
                  value={newProviderName}
                  onChange={(e) => setNewProviderName(e.target.value)}
                  className="glass-input px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  required
                  placeholder="API URL (e.g. https://api.provider.com/v2)"
                  value={newProviderUrl}
                  onChange={(e) => setNewProviderUrl(e.target.value)}
                  className="glass-input px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                />
                <input
                  required
                  placeholder="Provider API Key"
                  value={newProviderKey}
                  onChange={(e) => setNewProviderKey(e.target.value)}
                  className="glass-input px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddProvider(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg btn-primary text-xs font-semibold shadow-sm transition-all"
                >
                  Save Provider
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">API Endpoint</th>
                  <th className="py-3 px-4">Account Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {providers.map((p, idx) => (
                  <tr
                    key={p.id}
                    className={`${
                      idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                    } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">{p.name}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">{p.apiUrl}</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      ${p.balance.toFixed(2)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleSyncProviderServices(p.id)}
                        className="px-3 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 text-xs font-semibold cursor-pointer"
                      >
                        Sync Services
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Users & Wallets */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">User Email</th>
                  <th className="py-3 px-4">Role &amp; Permissions</th>
                  <th className="py-3 px-4">Balance</th>
                  <th className="py-3 px-4">API Key</th>
                  <th className="py-3 px-4 text-right">Balance Adjustment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {users.map((u, idx) => (
                  <tr
                    key={u.id}
                    className={`${
                      idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                    } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{u.email}</div>
                      <div className="text-[10px] text-slate-500 font-mono">ID: {u.id.slice(0, 8)}...</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase font-mono ${
                          u.role?.toUpperCase() === 'ADMIN'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                            : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20'
                        }`}>
                          {u.role?.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'USER'}
                        </span>
                        <select
                          disabled={updatingRoleId === u.id}
                          value={u.role?.toLowerCase() || 'user'}
                          onChange={(e) => handleUpdateRole(u.id, e.target.value)}
                          className="px-2 py-1 rounded-lg text-[10px] font-mono bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer focus:outline-none transition-colors"
                          title="Change user role"
                        >
                          <option value="user">Set USER</option>
                          <option value="admin">Set ADMIN</option>
                        </select>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                      ${u.balance.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                      {u.apiKey ? `${u.apiKey.slice(0, 10)}...` : 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setAdjustUserId(u.id);
                          setAdjustAmount(0);
                          setAdjustReason('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>Adjust Balance</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Adjust Balance Modal */}
          {adjustUserId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
              <form onSubmit={handleAdjustBalance} className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150">
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Adjust User Balance</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Target User: {users.find((u) => u.id === adjustUserId)?.email}
                </p>

                <div>
                  <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                    Amount (Positive to add, Negative to deduct):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(parseFloat(e.target.value) || 0)}
                    className="w-full glass-input px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                    Justification / Reason (Required for Audit):
                  </label>
                  <input
                    required
                    placeholder="e.g. VIP deposit bonus, bank wire clearance"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    className="w-full glass-input px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setAdjustUserId(null)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-400 text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg btn-primary text-xs font-semibold shadow-sm transition-all"
                  >
                    Confirm Adjustment
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Tab: Services & Pricing */}
      {activeTab === 'services' && (
        <div className="space-y-6">
          {/* Khmer-SMM Automated Synchronization Engine Card */}
          <div className="p-6 rounded-3xl bg-linear-to-br from-slate-900 via-slate-800 to-slate-900 text-white shadow-xl border border-slate-700/60 relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-xl">
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold">
                  <RefreshCw className={`w-3 h-3 ${isSyncingServices ? 'animate-spin text-emerald-400' : ''}`} />
                  <span>Khmer-SMM Synchronization Engine</span>
                </div>
                <h3 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  Automated Services &amp; Margin Controller
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Fetches live services catalog directly from Khmer-SMM API v2, automatically applies your profit markup percentage, and updates Neon Database.
                </p>
              </div>

              {/* Profit Input & Sync Action Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-white/10 dark:bg-slate-950/40 p-3 rounded-2xl border border-white/10 backdrop-blur-md">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/10">
                  <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">Profit Margin:</span>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    step="1"
                    value={syncProfitPercentage}
                    onChange={(e) => setSyncProfitPercentage(parseFloat(e.target.value) || 0)}
                    disabled={isSyncingServices}
                    className="w-16 px-2 py-1 text-center font-mono font-bold text-xs bg-slate-900/80 text-emerald-300 rounded-lg border border-emerald-500/30 focus:outline-hidden"
                  />
                  <span className="text-xs font-bold text-emerald-400">%</span>
                </div>

                <button
                  id="btn-sync-khmer-smm"
                  type="button"
                  onClick={handleSyncServices}
                  disabled={isSyncingServices}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800/60 text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingServices ? 'animate-spin' : ''}`} />
                  <span>
                    {isSyncingServices ? 'Synchronizing Catalog...' : 'Sync Services from Khmer-SMM'}
                  </span>
                </button>
              </div>
            </div>

            {/* Sync Notice Alert */}
            {syncNotice && (
              <div className="mt-4 p-3 rounded-xl bg-white/10 border border-white/20 text-xs font-mono flex items-center justify-between">
                <span>{syncNotice}</span>
                <button
                  onClick={() => setSyncNotice(null)}
                  className="text-slate-400 hover:text-white ml-2 text-sm"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search services by ID, name, or category..."
                value={serviceSearchQuery}
                onChange={(e) => setServiceSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden font-mono"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-mono whitespace-nowrap">Category:</span>
              <select
                value={serviceCategoryFilter}
                onChange={(e) => setServiceCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Categories</option>
                {Array.from(new Set(services.map((s) => s.category).filter(Boolean))).sort().map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Services Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>
                Total Database Services: <strong className="text-slate-900 dark:text-white">{services.length.toLocaleString()}</strong>
              </span>
              <button
                onClick={loadAllAdminData}
                className="text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh Table</span>
              </button>
            </div>

            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 backdrop-blur-md">
                  <tr>
                    <th className="py-3 px-4">Provider ID</th>
                    <th className="py-3 px-4">Service</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Khmer-SMM Cost</th>
                    <th className="py-3 px-4 text-right">Selling Rate / 1k</th>
                    <th className="py-3 px-4 text-center">Gross Margin</th>
                    <th className="py-3 px-4 text-center">Min - Max</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {services
                    .filter((s) => {
                      const matchesCategory =
                        serviceCategoryFilter === 'all' || s.category === serviceCategoryFilter;
                      const q = serviceSearchQuery.toLowerCase().trim();
                      const matchesSearch =
                        !q ||
                        s.name.toLowerCase().includes(q) ||
                        s.category.toLowerCase().includes(q) ||
                        String(s.serviceId || '').includes(q) ||
                        String(s.providerServiceId || '').includes(q);
                      return matchesCategory && matchesSearch;
                    })
                    .map((s, idx) => {
                      const cost = Number(s.originalRate ?? s.costPer1k ?? 0);
                      const rate = Number(s.rate ?? s.ratePer1k ?? 0);
                      const margin = cost > 0 && rate > 0 ? ((rate - cost) / rate) * 100 : 15;
                      const min = s.min ?? s.minQuantity ?? 10;
                      const max = s.max ?? s.maxQuantity ?? 10000;
                      const pId = s.serviceId || s.providerServiceId || s.id.slice(0, 8);

                      return (
                        <tr
                          key={s.id || idx}
                          className={`${
                            idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                          } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-500 dark:text-slate-400">
                            #{pId}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 max-w-sm">
                            {s.name}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                              {s.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400">
                            ${cost.toFixed(4)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-cyan-600 dark:text-cyan-400">
                            ${rate.toFixed(4)}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {margin.toFixed(1)}%
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {min.toLocaleString()} - {max.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-500/20">
                              Active
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: System Logs */}
      {activeTab === 'logs' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">IP Address</th>
                <th className="py-3 px-4">Payload</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
              {logs.map((log, idx) => (
                <tr
                  key={log.id}
                  className={`${
                    idx % 2 === 0 ? 'bg-white dark:bg-slate-900/50' : 'bg-slate-50/70 dark:bg-slate-800/30'
                  } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                >
                  <td className="py-3 px-4 font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{log.user?.email || 'System'}</td>
                  <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">{log.ipAddress}</td>
                  <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 max-w-[280px] truncate">
                    {log.payload}
                  </td>
                  <td className="py-3 px-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleTimeString()} {new Date(log.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
