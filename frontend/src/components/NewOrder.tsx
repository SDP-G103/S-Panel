import React, { useState, useMemo, useEffect } from 'react';
import {
  Zap,
  Link as LinkIcon,
  Calculator,
  AlertCircle,
  CheckCircle2,
  DollarSign,
  ArrowRight,
  ShieldAlert,
  AlertTriangle,
} from 'lucide-react';
import { Service, User } from '../types';
import { SERVICES as CONFIG_SERVICES } from '../config/services';
import { apiUrl } from '../services/api';
import {
  PLATFORM_TABS,
  PlatformKey,
  filterServicesByPlatform,
  groupServicesByPlatform,
  serviceMatchesPlatform,
  getServicePlatform,
} from '../utils/platformFilters';

export interface NewOrderProps {
  services: Service[];
  currentUser: User | null;
  onOrderSuccess: (deductedCharge?: number, remainingBalance?: number) => void;
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
  initialServiceId?: string;
  onUpdateUserBalance?: (remainingBalance: number) => void;
}

export const NewOrder: React.FC<NewOrderProps> = ({
  services,
  currentUser,
  onOrderSuccess,
  onOpenDeposit,
  onOpenAuth,
  initialServiceId,
  onUpdateUserBalance,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey>('All');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [link, setLink] = useState<string>('');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Merge centralized configuration with fetched services
  const allServices = useMemo(() => {
    const list: Service[] = services.map((s) => ({
      ...s,
      ratePer1k: Number(s.rate ?? s.ratePer1k ?? 0),
      costPer1k: Number(s.originalRate ?? s.costPer1k ?? 0),
      minQuantity: Number(s.min ?? s.minQuantity ?? 10),
      maxQuantity: Number(s.max ?? s.maxQuantity ?? 10000),
    }));

    for (const cfg of CONFIG_SERVICES) {
      const idx = list.findIndex(
        (s) =>
          s.id === cfg.id ||
          String(s.providerServiceId) === String(cfg.providerServiceId) ||
          String(s.serviceId) === String(cfg.providerServiceId)
      );
      const enriched: Service = {
        id: cfg.id,
        serviceId: cfg.providerServiceId,
        category: cfg.category,
        name: cfg.name,
        rate: cfg.pricePer1k,
        ratePer1k: cfg.pricePer1k,
        originalRate: cfg.providerRatePer1k,
        costPer1k: cfg.providerRatePer1k,
        min: cfg.min,
        minQuantity: cfg.min,
        max: cfg.max,
        maxQuantity: cfg.max,
        isActive: true,
        providerServiceId: cfg.providerServiceId,
        description: cfg.description,
        badge: cfg.badge,
        warningNotice: cfg.warningNotice,
        refill: cfg.refill,
      };

      if (idx >= 0) {
        list[idx] = { ...list[idx], ...enriched };
      } else {
        list.unshift(enriched);
      }
    }
    return list;
  }, [services]);

  // Compute live count of services for each platform tab
  const serviceCounts = useMemo(() => {
    const counts: Record<string, number> = { All: allServices.length };
    for (const tab of PLATFORM_TABS) {
      if (tab.key !== 'All') {
        counts[tab.key] = allServices.filter((s) => serviceMatchesPlatform(s, tab.key)).length;
      }
    }
    return counts;
  }, [allServices]);

  // Filter services by platform tab
  const filteredServices = useMemo(() => {
    return filterServicesByPlatform(allServices, selectedPlatform);
  }, [allServices, selectedPlatform]);

  // Grouped services for clean dropdown when "All" is active
  const groupedPlatformServices = useMemo(() => {
    return groupServicesByPlatform(allServices);
  }, [allServices]);

  // Handle external service selection (e.g. from Services catalog page)
  useEffect(() => {
    if (initialServiceId) {
      const match = allServices.find(
        (s) =>
          s.id === initialServiceId ||
          String(s.serviceId) === String(initialServiceId) ||
          String(s.providerServiceId) === String(initialServiceId)
      );
      if (match) {
        setSelectedServiceId(match.id);
        const platform = getServicePlatform(match);
        setSelectedPlatform(platform);
      }
    }
  }, [initialServiceId, allServices]);

  // Auto-select first service of chosen platform when tab changes or current choice is invalid
  useEffect(() => {
    if (filteredServices.length > 0) {
      const exists = filteredServices.some((s) => s.id === selectedServiceId);
      if (!exists) {
        setSelectedServiceId(filteredServices[0].id);
      }
    }
  }, [filteredServices, selectedServiceId]);

  // Handle manual tab switch
  const handlePlatformChange = (platform: PlatformKey) => {
    setSelectedPlatform(platform);
    const platformServices = filterServicesByPlatform(allServices, platform);
    if (platformServices.length > 0) {
      setSelectedServiceId(platformServices[0].id);
    }
  };

  const activeService = useMemo(() => {
    return (
      allServices.find((s) => s.id === selectedServiceId) ||
      filteredServices[0] ||
      allServices[0]
    );
  }, [allServices, selectedServiceId, filteredServices]);

  // Dynamic Price & Bounds Calculation
  const numericQuantity = typeof quantity === 'number' ? quantity : 0;
  const ratePer1k = Number(activeService?.rate ?? activeService?.ratePer1k ?? 0);
  const minQty = activeService ? Number(activeService.min ?? activeService.minQuantity ?? 10) : 10;
  const maxQty = activeService ? Number(activeService.max ?? activeService.maxQuantity ?? 10000) : 10000;

  const totalCost = activeService
    ? parseFloat(((ratePer1k / 1000) * numericQuantity).toFixed(4))
    : 0;

  const hasInsufficientFunds = currentUser ? currentUser.balance < totalCost : false;
  const isOutOfRange =
    activeService &&
    numericQuantity > 0 &&
    (numericQuantity < minQty || numericQuantity > maxQty);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentUser) {
      onOpenAuth();
      return;
    }

    if (!activeService) {
      setErrorMsg('Please select a service.');
      return;
    }

    // Input sanitization & validation
    const rawLink = link.trim();
    if (!rawLink || (!rawLink.startsWith('http://') && !rawLink.startsWith('https://'))) {
      setErrorMsg('Please enter a valid URL (starting with http:// or https://)');
      return;
    }

    const sanitizedLink = rawLink.replace(/[<>'"\\]/g, '').slice(0, 500);
    const cleanQuantity = Math.floor(numericQuantity);

    if (!cleanQuantity || isOutOfRange) {
      setErrorMsg(
        `Quantity must be between ${minQty.toLocaleString()} and ${maxQty.toLocaleString()}`
      );
      return;
    }

    if (hasInsufficientFunds) {
      setErrorMsg(`Insufficient balance. Please add at least $${(totalCost - currentUser.balance).toFixed(2)}.`);
      return;
    }

    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      // POST to /api/orders
      let res = await fetch(apiUrl('/api/orders'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          serviceId: activeService.id,
          link: sanitizedLink,
          quantity: cleanQuantity,
        }),
      });

      let data: any;
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      // If /api/orders returns an error or 404, fallback to /api/smm/order
      if (!res.ok) {
        const fallbackRes = await fetch(apiUrl('/api/smm/order'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            serviceId: activeService.id,
            link: sanitizedLink,
            quantity: cleanQuantity,
          }),
        });

        const fallbackData = await fallbackRes.json();
        if (!fallbackRes.ok) {
          throw new Error(fallbackData.error || data.error || 'Failed to submit order.');
        }
        data = fallbackData;
      }

      const displayOrderId = data.orderId || data.order?.id || data.order || 'SUCCESS';
      const provId = data.providerOrderId ? ` (Order #${data.providerOrderId})` : '';
      const deductedAmount = typeof data.charge === 'number' ? data.charge : totalCost;
      const rawRemaining = data.remainingBalance !== undefined ? data.remainingBalance : data.newBalance;
      const remainingBalance = typeof rawRemaining === 'number'
        ? rawRemaining
        : (currentUser ? Math.max(0, currentUser.balance - deductedAmount) : undefined);

      // 1. Immediately update user context / state with the new remaining balance returned from backend
      if (typeof remainingBalance === 'number') {
        if (onUpdateUserBalance) {
          onUpdateUserBalance(remainingBalance);
        }
        if (currentUser) {
          currentUser.balance = remainingBalance;
        }
      }

      // 2. Reset the form fields (link, quantity)
      setLink('');
      setQuantity('');

      // 3. Show a success notification stating the amount deducted and new balance
      const balanceNotice = typeof remainingBalance === 'number'
        ? ` • $${deductedAmount.toFixed(4)} deducted from wallet | New Balance: $${remainingBalance.toFixed(4)}`
        : ` • $${deductedAmount.toFixed(4)} deducted from wallet`;

      setSuccessMsg(`Order #${displayOrderId.toString().slice(0, 8)}${provId} successfully placed!${balanceNotice}`);

      // Notify parent app
      onOrderSuccess(deductedAmount, remainingBalance);
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred while placing order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-3 sm:px-6 max-w-full overflow-x-hidden">
      {/* Page Title & Slogan */}
      <div className="mb-6 text-center sm:text-left">
        <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight flex items-center justify-center sm:justify-start gap-2.5">
          <Zap className="w-7 h-7 text-sky-600 dark:text-sky-400" />
          Create New Order
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          High-speed social growth automation with instant server dispatching and auto-refund guarantee.
        </p>
      </div>

      {/* Platform Filter Tabs Bar - Mobile-Friendly with Horizontal Scroll & Solid Sky-600 Highlight */}
      <div className="overflow-x-auto no-scrollbar flex gap-2 py-2 w-full mb-6">
        {PLATFORM_TABS.map((tab) => {
          const isActive = selectedPlatform === tab.key;
          const count = serviceCounts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handlePlatformChange(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer flex-shrink-0 ${
                isActive
                  ? 'bg-sky-600 text-white shadow-sm font-bold ring-2 ring-sky-500/20'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-xs'
              }`}
            >
              <span className="text-sm">{tab.icon}</span>
              <span>{tab.label}</span>
              {count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="glass-panel p-5 sm:p-8 space-y-6">
            {/* Dynamic Service Selection Dropdown */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider font-mono">
                  Select Service
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {filteredServices.length} {selectedPlatform === 'All' ? 'total' : selectedPlatform} services
                </span>
              </div>
              <select
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="w-full glass-input px-4 py-3 text-sm focus:border-sky-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-sky-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 cursor-pointer rounded-xl"
              >
                {selectedPlatform === 'All' ? (
                  groupedPlatformServices.map(({ platform, services }) => (
                    <optgroup
                      key={platform.key}
                      label={`${platform.icon} ${platform.label} (${services.length})`}
                      className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                    >
                      {services.map((service) => {
                        const rateVal = Number(service.rate ?? service.ratePer1k ?? 0);
                        const sId = service.serviceId || service.providerServiceId || service.id.slice(0, 6);
                        return (
                          <option
                            key={service.id}
                            value={service.id}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-normal"
                          >
                            [{service.category}] #{sId} {service.name} — ${rateVal.toFixed(4)}/1K
                          </option>
                        );
                      })}
                    </optgroup>
                  ))
                ) : (
                  filteredServices.map((service) => {
                    const rateVal = Number(service.rate ?? service.ratePer1k ?? 0);
                    const sId = service.serviceId || service.providerServiceId || service.id.slice(0, 6);
                    return (
                      <option
                        key={service.id}
                        value={service.id}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        [{service.category}] #{sId} {service.name} — ${rateVal.toFixed(4)}/1K
                      </option>
                    );
                  })
                )}
              </select>

              {/* Service Details & Warning Notice */}
              {activeService && (
                <div className="mt-3 space-y-2">
                  {/* Warning Notice / Badges */}
                  {(activeService.warningNotice || activeService.refill === false || activeService.id === 'fb-followers-fast') && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-3 shadow-xs">
                      <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-500 dark:text-amber-400 mt-0.5 animate-pulse" />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                            {activeService.badge || 'Speed: Instant | NO REFILL'}
                          </span>
                        </div>
                        <p className="font-semibold text-amber-900 dark:text-amber-200">
                          {activeService.warningNotice || 'NO REFILL - សេវានេះមិនធានាប៉ះប៉ូវឡើងវិញពេលធ្លាក់ចុះឡើយ'}
                        </p>
                        {activeService.description && (
                          <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 font-mono">
                            {activeService.description}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Target Link */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 font-mono flex items-center justify-between">
                <span>Target Link / URL</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Public profile or post URL</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <LinkIcon className="w-4 h-4" />
                </div>
                <input
                  type="url"
                  required
                  placeholder="https://t.me/channel or https://instagram.com/p/..."
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  className="w-full glass-input pl-10 pr-4 py-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>
            </div>

            {/* Quantity */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider font-mono">
                  Quantity
                </label>
                {activeService && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Min: {minQty.toLocaleString()} | Max: {maxQty.toLocaleString()}
                  </span>
                )}
              </div>
              <input
                type="number"
                required
                min={minQty}
                max={maxQty}
                placeholder={`Enter quantity (e.g. ${minQty})`}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                className={`w-full glass-input px-4 py-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 rounded-xl ${
                  isOutOfRange ? 'border-rose-500 focus:border-rose-500' : ''
                }`}
              />
              {isOutOfRange && (
                <p className="text-xs text-rose-500 dark:text-rose-400 mt-1.5 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Quantity must be between {minQty.toLocaleString()} and{' '}
                  {maxQty.toLocaleString()}.
                </p>
              )}
            </div>

            {/* Messages */}
            {errorMsg && (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 flex-shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <span className="font-semibold block">Order Submission Error</span>
                  <span className="text-xs">{errorMsg}</span>
                </div>
              </div>
            )}

            {successMsg && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-sm flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <span className="font-semibold block">Order Dispatched</span>
                  <span className="text-xs">{successMsg}</span>
                </div>
              </div>
            )}

            {/* Action Button */}
            <button
              type="submit"
              disabled={loading || (typeof quantity === 'number' && isOutOfRange)}
              className="w-full py-3.5 px-6 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>Dispatching Order...</span>
              ) : (
                <>
                  <span>Place Order • ${totalCost.toFixed(4)}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Live Cost & Calculation Summary Card */}
        <div className="space-y-6">
          <div className="glass-panel p-6 space-y-5">
            <h3 className="font-heading font-bold text-slate-900 dark:text-white text-base flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <Calculator className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Live Price Calculator
            </h3>

            <div className="space-y-3 font-mono text-sm">
              <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
                <span>Rate per 1,000:</span>
                <span className="text-slate-900 dark:text-white font-semibold">${ratePer1k.toFixed(4)}</span>
              </div>

              <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
                <span>Order Quantity:</span>
                <span className="text-slate-900 dark:text-white font-semibold">{numericQuantity.toLocaleString()}</span>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-900 dark:text-white font-semibold font-sans">Total Charge:</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white font-mono">
                  ${totalCost.toFixed(4)}
                </span>
              </div>
            </div>

            {/* User Balance Check */}
            {currentUser && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
                  <span>Current Balance:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    ${currentUser.balance.toFixed(4)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
                  <span>Balance After Order:</span>
                  <span
                    className={`font-mono font-semibold ${
                      hasInsufficientFunds ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    ${(currentUser.balance - totalCost).toFixed(4)}
                  </span>
                </div>

                {hasInsufficientFunds && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={onOpenDeposit}
                      className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      Add Funds with KHQR
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* System Service Guarantees */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>Instant Khmer-SMM v2 automated dispatch</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>Auto-Refund on partial or canceled orders</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>ACID transaction & anti-race condition protection</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewOrder;
