import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Rocket,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  ShoppingCart,
  Sparkles,
  Cpu,
  UtensilsCrossed,
  TrendingUp,
  Link as LinkIcon,
  Check,
  Plus,
  Coins,
  Clock,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { User, Campaign } from '../types';
import { apiUrl } from '../services/api';
import { FacebookIcon, TikTokIcon } from './icons/PlatformIcons';

export interface CampaignDashboardProps {
  currentUser: User | null;
  currency: 'USD' | 'KHR';
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
  onCampaignSuccess?: (newBalance: number) => void;
  onUpdateUserBalance?: (remainingBalance: number) => void;
}

const EXCHANGE_RATE = 4100;

export const NICHE_OPTIONS = [
  {
    id: 'ECOMMERCE',
    name: 'E-Commerce & Retail',
    khmerName: 'អាជីវកម្ម & លក់អនឡាញ',
    icon: ShoppingCart,
    rateUSD: 1.20,
    desc: 'Target online buyers, shoppers, and product enthusiasts.',
    badge: 'High Conversion',
    color: 'from-amber-500/20 to-orange-500/20 text-orange-600 dark:text-orange-400 border-orange-500/30',
  },
  {
    id: 'BEAUTY',
    name: 'Beauty & Fashion',
    khmerName: 'សម្ផស្ស & ម៉ូដសម្លៀកបំពាក់',
    icon: Sparkles,
    rateUSD: 1.10,
    desc: 'Target cosmetics, skincare, fashion, and lifestyle audiences.',
    badge: 'Popular',
    color: 'from-pink-500/20 to-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/30',
  },
  {
    id: 'TECH',
    name: 'Tech & Gaming',
    khmerName: 'បច្ចេកវិទ្យា & ហ្គេម',
    icon: Cpu,
    rateUSD: 1.30,
    desc: 'Target electronics, gamers, developers, and tech buyers.',
    badge: 'High Engagement',
    color: 'from-blue-500/20 to-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
  },
  {
    id: 'FOOD_LIFESTYLE',
    name: 'Food & Hospitality',
    khmerName: 'ម្ហូបអាហារ & ដំណើរកម្សាន្ត',
    icon: UtensilsCrossed,
    rateUSD: 0.95,
    desc: 'Target foodies, cafe goers, travelers, and local diners.',
    badge: 'Best Value',
    color: 'from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  },
  {
    id: 'BUSINESS',
    name: 'Business & Services',
    khmerName: 'សេវាកម្ម & ពាណិជ្ជកម្ម',
    icon: TrendingUp,
    rateUSD: 1.50,
    desc: 'Target business owners, agency leads, and professionals.',
    badge: 'B2B Targeted',
    color: 'from-purple-500/20 to-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
  },
];

const REACH_PRESETS = [1000, 2500, 5000, 10000, 25000];

export const CampaignDashboard: React.FC<CampaignDashboardProps> = ({
  currentUser,
  currency,
  onOpenDeposit,
  onOpenAuth,
  onCampaignSuccess,
  onUpdateUserBalance,
}) => {
  // Campaign Form State
  const [platform, setPlatform] = useState<'TIKTOK' | 'FACEBOOK'>('TIKTOK');
  const [targetUrl, setTargetUrl] = useState('');
  const [nicheCategory, setNicheCategory] = useState<string>('ECOMMERCE');
  const [targetReach, setTargetReach] = useState<number>(2500);

  // Status & List State
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const isLaunchingRef = useRef(false);

  // Active niche metadata
  const selectedNiche = useMemo(() => {
    return NICHE_OPTIONS.find((n) => n.id === nicheCategory) || NICHE_OPTIONS[0];
  }, [nicheCategory]);

  // URL validation
  const urlValidation = useMemo(() => {
    if (!targetUrl.trim()) return { valid: false, message: '' };
    try {
      const url = new URL(targetUrl.trim());
      const host = url.hostname.toLowerCase();
      if (platform === 'TIKTOK') {
        const isTikTok =
          host.includes('tiktok.com') ||
          host.includes('vt.tiktok.com') ||
          host.includes('vm.tiktok.com');
        return isTikTok
          ? { valid: true, message: 'Valid TikTok Video / Profile URL' }
          : { valid: false, message: 'Please enter a valid TikTok link (tiktok.com)' };
      }
      if (platform === 'FACEBOOK') {
        const isFB =
          host.includes('facebook.com') ||
          host.includes('fb.watch') ||
          host.includes('fb.me') ||
          host.includes('m.facebook.com');
        return isFB
          ? { valid: true, message: 'Valid Facebook Post / Page URL' }
          : { valid: false, message: 'Please enter a valid Facebook link (facebook.com)' };
      }
      return { valid: false, message: 'Invalid URL format' };
    } catch {
      return { valid: false, message: 'Please enter a complete URL starting with https://' };
    }
  }, [targetUrl, platform]);

  // Calculate pricing
  const costUSD = useMemo(() => {
    const rate = selectedNiche.rateUSD;
    return parseFloat(((targetReach / 1000) * rate).toFixed(3));
  }, [targetReach, selectedNiche]);

  const costFormatted = useMemo(() => {
    if (currency === 'USD') {
      return `$${costUSD.toFixed(2)}`;
    }
    return `${Math.round(costUSD * EXCHANGE_RATE).toLocaleString()} ៛`;
  }, [costUSD, currency]);

  const balanceUSD = Number(currentUser?.balance || 0);
  const isBalanceSufficient = balanceUSD >= costUSD;
  const balanceAfterUSD = Math.max(0, balanceUSD - costUSD);

  // Fetch campaigns
  const fetchCampaigns = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setLoadingCampaigns(true);
    try {
      const res = await fetch(apiUrl('/api/campaigns'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.campaigns)) {
        setCampaigns(data.campaigns);
      }
    } catch (e) {
      console.warn('[Fetch Campaigns Error]', e);
    } finally {
      setLoadingCampaigns(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchCampaigns();
    }
  }, [currentUser?.id]);

  // Launch Campaign
  const handleLaunchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentUser) {
      onOpenAuth();
      return;
    }

    if (!urlValidation.valid) {
      setErrorMsg(urlValidation.message || 'សូមបញ្ចូលតំណភ្ជាប់ URL ត្រឹមត្រូវ');
      return;
    }

    if (!isBalanceSufficient) {
      setErrorMsg('សមតុល្យរបស់អ្នកមិនគ្រប់គ្រាន់ទេ! សូមធ្វើការបញ្ចូលទឹកប្រាក់ជាមុនសិន។');
      return;
    }

    if (isLaunchingRef.current || loading) return;
    isLaunchingRef.current = true;
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl('/api/campaigns/create'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platform,
          targetUrl: targetUrl.trim(),
          nicheCategory,
          targetReach,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to launch campaign');
      }

      setSuccessMsg(`🚀 យុទ្ធនាការត្រូវបានចាប់ផ្ដើមដោយជោគជ័យ! Target Reach: ${targetReach.toLocaleString()}`);
      setTargetUrl('');

      // Update balance
      if (typeof data.newBalance === 'number') {
        if (onUpdateUserBalance) onUpdateUserBalance(data.newBalance);
        if (onCampaignSuccess) onCampaignSuccess(data.newBalance);
      }

      fetchCampaigns();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error dispatching campaign');
    } finally {
      setLoading(false);
      isLaunchingRef.current = false;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Header Banner - S-Panel v0.3 */}
      <div className="relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 text-white p-6 sm:p-8 shadow-2xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                S-PANEL v0.3
              </span>
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Targeted Social Growth Engine
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white font-heading">
              Launch Targeted Audience Campaigns
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Target active Cambodia & global audiences curated by niche. Zero generic bots, 100% focused engagement for E-Commerce, Creators, and Businesses on TikTok & Facebook.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => {
                const el = document.getElementById('campaign-history-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/10 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Rocket className="w-4 h-4 text-emerald-400" />
              <span>Active Campaigns ({campaigns.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Campaign Dispatcher Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 8 Cols: 4-Step Campaign Builder */}
        <div className="lg:col-span-8 space-y-6">
          <form onSubmit={handleLaunchCampaign} className="space-y-6">
            {/* Step 1: Platform Selection */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black flex items-center justify-center font-mono">
                    1
                  </span>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Select Social Platform
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">Step 1 of 4</span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {/* TikTok Card */}
                <button
                  type="button"
                  onClick={() => setPlatform('TIKTOK')}
                  className={`p-4 sm:p-5 rounded-2xl border-2 transition-all flex flex-col items-start gap-2 text-left cursor-pointer relative ${
                    platform === 'TIKTOK'
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/80 shadow-md ring-2 ring-slate-900/10 dark:ring-white/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shadow-xs">
                      <TikTokIcon className="w-5 h-5 fill-current" />
                    </div>
                    {platform === 'TIKTOK' && (
                      <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center text-xs">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="font-black text-sm text-slate-900 dark:text-white block">
                      TikTok
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      Targeted FYP Algorithmic Push
                    </span>
                  </div>
                </button>

                {/* Facebook Card */}
                <button
                  type="button"
                  onClick={() => setPlatform('FACEBOOK')}
                  className={`p-4 sm:p-5 rounded-2xl border-2 transition-all flex flex-col items-start gap-2 text-left cursor-pointer relative ${
                    platform === 'FACEBOOK'
                      ? 'border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 shadow-md ring-2 ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-10 h-10 rounded-xl bg-[#1877F2] text-white flex items-center justify-center shadow-xs">
                      <FacebookIcon className="w-5 h-5 fill-current" />
                    </div>
                    {platform === 'FACEBOOK' && (
                      <span className="w-5 h-5 rounded-full bg-[#1877F2] text-white flex items-center justify-center text-xs">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="font-black text-sm text-slate-900 dark:text-white block">
                      Facebook
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      Post & Page Audience Delivery
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Target Post/Video URL */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black flex items-center justify-center font-mono">
                    2
                  </span>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Target Post / Video URL
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">Step 2 of 4</span>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <LinkIcon className="w-4 h-4" />
                  </div>
                  <input
                    type="url"
                    required
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder={
                      platform === 'TIKTOK'
                        ? 'https://www.tiktok.com/@username/video/1234567890...'
                        : 'https://www.facebook.com/username/posts/1234567890...'
                    }
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs sm:text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-slate-900 dark:focus:ring-white transition-all"
                  />
                </div>

                {/* Validation Status Indicator */}
                {targetUrl.trim() && (
                  <div className="flex items-center gap-1.5 text-xs">
                    {urlValidation.valid ? (
                      <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{urlValidation.message}</span>
                      </span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{urlValidation.message}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Step 3: Audience Niche Selection */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black flex items-center justify-center font-mono">
                    3
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Select Target Audience Niche
                    </h2>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Our engine matches your content directly with active users interested in this category.
                    </span>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 font-mono shrink-0">Step 3 of 4</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {NICHE_OPTIONS.map((niche) => {
                  const Icon = niche.icon;
                  const isSelected = nicheCategory === niche.id;
                  return (
                    <div
                      key={niche.id}
                      onClick={() => setNicheCategory(niche.id)}
                      className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 relative select-none ${
                        isSelected
                          ? 'border-slate-900 dark:border-white bg-slate-50/80 dark:bg-slate-800/80 shadow-md ring-2 ring-slate-900/10 dark:ring-white/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${niche.color} border flex items-center justify-center shadow-2xs`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white block">
                              {niche.name}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {niche.khmerName}
                            </span>
                          </div>
                        </div>

                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          ${niche.rateUSD.toFixed(2)}/1k
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {niche.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step 4: Audience Reach Selector */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black flex items-center justify-center font-mono">
                    4
                  </span>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Select Audience Reach Count
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">Step 4 of 4</span>
              </div>

              <div className="space-y-3">
                {/* Reach Presets */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {REACH_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTargetReach(preset)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-mono font-bold transition-all border text-center cursor-pointer ${
                        targetReach === preset
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs scale-[1.02]'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {preset.toLocaleString()} Reach
                    </button>
                  ))}
                </div>

                {/* Custom Quantity Input */}
                <div className="flex items-center gap-3 pt-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 font-mono whitespace-nowrap">
                    Custom Reach:
                  </label>
                  <input
                    type="number"
                    min={500}
                    max={500000}
                    step={100}
                    value={targetReach}
                    onChange={(e) => setTargetReach(Math.max(500, parseInt(e.target.value) || 500))}
                    className="w-full max-w-[200px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-bold text-slate-900 dark:text-white"
                  />
                  <span className="text-[11px] text-slate-400 font-mono">
                    (Min: 500 • Max: 500,000)
                  </span>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Right 4 Cols: Live Calculator Summary Card & Launch Trigger */}
        <div className="lg:col-span-4 sticky top-20 space-y-4">
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Rocket className="w-5 h-5 text-indigo-500" />
                <h3 className="font-black text-sm text-slate-900 dark:text-white uppercase tracking-wider font-mono">
                  Campaign Estimate
                </h3>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Live Pricing
              </span>
            </div>

            {/* Parameter Rows */}
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Platform</span>
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {platform === 'TIKTOK' ? (
                    <>
                      <TikTokIcon className="w-3.5 h-3.5" />
                      <span>TikTok</span>
                    </>
                  ) : (
                    <>
                      <FacebookIcon className="w-3.5 h-3.5 text-[#1877F2]" />
                      <span>Facebook</span>
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Target Niche</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {selectedNiche.name}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Target Reach</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {targetReach.toLocaleString()} People
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Rate / 1k Reach</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                  {currency === 'USD'
                    ? `$${selectedNiche.rateUSD.toFixed(2)}`
                    : `${Math.round(selectedNiche.rateUSD * EXCHANGE_RATE).toLocaleString()} ៛`}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Total Charge</span>
                  <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {costFormatted}
                  </span>
                </div>

                {currentUser && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    <span>Wallet Balance</span>
                    <span>
                      {currency === 'USD'
                        ? `$${balanceUSD.toFixed(2)}`
                        : `${Math.round(balanceUSD * EXCHANGE_RATE).toLocaleString()} ៛`}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Error or Success Notices */}
            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2 shadow-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span className="leading-snug">{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2 shadow-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
                <span className="leading-snug">{successMsg}</span>
              </div>
            )}

            {/* Insufficient Funds Action */}
            {currentUser && !isBalanceSufficient && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs space-y-2.5">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>សមតុល្យមិនគ្រប់គ្រាន់ (Insufficient Balance)</span>
                </div>
                <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                  Please deposit funds to launch this campaign.
                </p>
                <button
                  type="button"
                  onClick={onOpenDeposit}
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Deposit Funds (Bakong KHQR)</span>
                </button>
              </div>
            )}

            {/* Launch Campaign Button */}
            {!currentUser ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Sign In to Launch Campaign</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLaunchCampaign}
                disabled={loading || !urlValidation.valid || !isBalanceSufficient}
                className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-black text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Launching Campaign...</span>
                  </span>
                ) : (
                  <>
                    <Rocket className="w-4 h-4" />
                    <span>🚀 បាញ់យុទ្ធនាការ • Launch Campaign</span>
                  </>
                )}
              </button>
            )}

            <div className="text-center pt-2">
              <span className="text-[10px] text-slate-400 font-mono flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>100% Algorithmic Delivery • Instant Start</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Campaign History & Real-Time Progress Section */}
      <div id="campaign-history-section" className="pt-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-heading">
              My Campaigns
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track live audience reach and delivery progress in real time.
            </p>
          </div>

          <button
            onClick={fetchCampaigns}
            disabled={loadingCampaigns}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer text-xs flex items-center gap-1.5"
            title="Refresh Campaigns"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingCampaigns ? 'animate-spin text-emerald-500' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {campaigns.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto">
              <Rocket className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              No Campaigns Yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Select your platform, target post URL, and niche above to launch your first targeted social campaign.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-mono uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Platform & Target URL</th>
                  <th className="py-3 px-4">Target Niche</th>
                  <th className="py-3 px-4">Reach Progress</th>
                  <th className="py-3 px-4">Cost</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                {campaigns.map((camp) => {
                  const progressPct = Math.min(
                    100,
                    Math.round((camp.deliveredReach / (camp.targetReach || 1)) * 100)
                  );
                  const niche = NICHE_OPTIONS.find((n) => n.id === camp.nicheCategory);

                  return (
                    <tr key={camp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            {camp.platform === 'TIKTOK' ? (
                              <TikTokIcon className="w-3.5 h-3.5" />
                            ) : (
                              <FacebookIcon className="w-3.5 h-3.5 text-[#1877F2]" />
                            )}
                          </div>
                          <div className="flex flex-col min-w-0 max-w-[200px] sm:max-w-xs">
                            <a
                              href={camp.targetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-bold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate flex items-center gap-1"
                            >
                              <span className="truncate">{camp.targetUrl}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-50" />
                            </a>
                            <span className="text-[10px] text-slate-400 font-mono">
                              ID: {camp.id.substring(0, 8)}...
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                          {niche?.name || camp.nicheCategory}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 min-w-[160px]">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {camp.deliveredReach.toLocaleString()} / {camp.targetReach.toLocaleString()}
                            </span>
                            <span className="text-slate-400">{progressPct}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        {currency === 'USD'
                          ? `$${camp.cost.toFixed(2)}`
                          : `${Math.round(camp.cost * EXCHANGE_RATE).toLocaleString()} ៛`}
                      </td>

                      <td className="py-3.5 px-4">
                        {camp.status === 'RUNNING' && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5 w-fit">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                            <span>Running</span>
                          </span>
                        )}
                        {camp.status === 'COMPLETED' && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold font-mono bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1 w-fit">
                            <Check className="w-3 h-3 stroke-[3]" />
                            <span>Completed</span>
                          </span>
                        )}
                        {camp.status === 'PENDING' && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold font-mono bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1 w-fit">
                            <Clock className="w-3 h-3" />
                            <span>Pending</span>
                          </span>
                        )}
                        {camp.status === 'CANCELED' && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold font-mono bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 w-fit">
                            Canceled
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-[11px] font-mono text-slate-400 whitespace-nowrap">
                        {new Date(camp.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default CampaignDashboard;
