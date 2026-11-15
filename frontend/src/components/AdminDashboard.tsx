import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  DollarSign,
  Users,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Receipt,
  Search,
  Rocket,
} from 'lucide-react';
import { AdminStats, SystemLog, User, Campaign } from '../types';
import { AdminDeposits } from './AdminDeposits';
import { apiUrl } from '../services/api';
import { FacebookIcon, TikTokIcon } from './icons/PlatformIcons';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'campaigns' | 'users' | 'deposits' | 'logs'>('campaigns');
  const [pendingDepositsCount, setPendingDepositsCount] = useState<number>(0);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignSearchQuery, setCampaignSearchQuery] = useState<string>('');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<string>('all');
  const [campaignPlatformFilter, setCampaignPlatformFilter] = useState<string>('all');
  const [isSyncingCampaigns, setIsSyncingCampaigns] = useState<boolean>(false);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Balance adjustment state
  const [adjustUserId, setAdjustUserId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('');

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

      // Load Targeted Campaigns (S-Panel v0.3)
      const campRes = await fetch(apiUrl('/api/admin/campaigns'), { headers });
      if (campRes.ok) {
        const c = await campRes.json();
        setCampaigns(c.campaigns || []);
      }

      // Load Users
      const usersRes = await fetch(apiUrl('/api/admin/users'), { headers });
      if (usersRes.ok) {
        const u = await usersRes.json();
        setUsers(u.users || []);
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

      // Load Logs
      const logsRes = await fetch(apiUrl('/api/admin/logs'), { headers });
      if (logsRes.ok) {
        const l = await logsRes.json();
        setLogs(l.logs || []);
      }
    } catch (err: any) {
      console.error('Failed to load admin data:', err);
    } finally {
      setLoading(false);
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
            Real-time Campaign Progress, User Wallet Ledger, KHQR Deposits &amp; Audit Logs.
          </p>
        </div>

        {/* Sync & Reload Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleSyncCampaigns}
            disabled={isSyncingCampaigns}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 transition-all cursor-pointer shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCampaigns ? 'animate-spin' : ''}`} />
            <span>Sync Marketing APIs</span>
          </button>
          <button
            onClick={loadAllAdminData}
            title="Reload Admin Data"
            disabled={loading}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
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

      {/* Production KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
        {/* Campaign Revenue */}
        <div className="p-5 space-y-2 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>Campaign Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white">
            ${Number(stats?.overview?.campaignRevenue ?? stats?.overview?.grossRevenue ?? 0).toFixed(2)}
          </div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 block">From TikTok &amp; Meta ad campaigns</span>
        </div>

        {/* Active & Completed Campaigns */}
        <div className="p-5 space-y-2 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>Campaigns</span>
            <Rocket className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white">
            {stats?.campaignStats?.running ?? campaigns.filter((c) => c.status === 'RUNNING').length}{' '}
            <span className="text-xs font-semibold text-slate-400 font-sans">Active</span> /{' '}
            {stats?.campaignStats?.completed ?? campaigns.filter((c) => c.status === 'COMPLETED').length}{' '}
            <span className="text-xs font-semibold text-slate-400 font-sans">Done</span>
          </div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
            {stats?.campaignStats?.deliveredReach?.toLocaleString() ?? 0} audience delivered
          </span>
        </div>

        {/* Total KHQR Deposits */}
        <div className="p-5 space-y-2 rounded-2xl bg-emerald-500/[0.04] dark:bg-emerald-500/[0.08] border border-emerald-500/20 dark:border-emerald-500/30 shadow-sm transition-all">
          <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400 font-mono">
            <span>Total KHQR Deposits</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
            ${Number(stats?.overview?.totalDeposits ?? 0).toFixed(2)}
          </div>
          <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">Total user top-ups via KHQR</span>
        </div>

        {/* Total Users */}
        <div className="p-5 space-y-2 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white">
            {stats?.overview?.totalUsers ?? users.length}
          </div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 block">Registered customer wallets</span>
        </div>
      </div>

      {/* 4 Production Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('campaigns')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'campaigns'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Rocket className="w-3.5 h-3.5 text-indigo-400" />
          <span>Campaigns (TikTok &amp; Facebook)</span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 font-mono font-bold">
            {campaigns.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'users'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-cyan-400" />
          <span>Users &amp; Wallets</span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
            {users.length}
          </span>
        </button>

        <button
          id="tab-pending-deposits"
          onClick={() => setActiveTab('deposits')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'deposits'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Receipt className="w-3.5 h-3.5 text-emerald-400" />
          <span>KHQR Deposits</span>
          {pendingDepositsCount > 0 ? (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse shadow-xs">
              {pendingDepositsCount} pending
            </span>
          ) : (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono">
              (0)
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
          <span>System Logs</span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
            {logs.length}
          </span>
        </button>
      </div>

      {/* Tab: Campaigns (TikTok & Facebook) */}
      {activeTab === 'campaigns' && (
        <div className="space-y-6">
          {renderCampaignsTable()}
        </div>
      )}

      {/* Tab: Deposits */}
      {activeTab === 'deposits' && (
        <AdminDeposits onPendingCountChange={(c) => setPendingDepositsCount(c)} />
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
