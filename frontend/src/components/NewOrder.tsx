import React, { useState, useMemo } from 'react';
import {
  Zap,
  Link as LinkIcon,
  Layers,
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

interface NewOrderProps {
  services: Service[];
  currentUser: User | null;
  onOrderSuccess: () => void;
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
}

export const NewOrder: React.FC<NewOrderProps> = ({
  services,
  currentUser,
  onOrderSuccess,
  onOpenDeposit,
  onOpenAuth,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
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
        (s) => s.id === cfg.id || String(s.providerServiceId) === String(cfg.providerServiceId) || String(s.serviceId) === String(cfg.providerServiceId)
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

  // Extract unique categories
  const categories = useMemo(() => {
    const list = Array.from(new Set(allServices.map((s) => s.category).filter(Boolean)));
    return ['All', ...list];
  }, [allServices]);

  // Filter services by category
  const filteredServices = useMemo(() => {
    if (selectedCategory === 'All') return allServices;
    return allServices.filter((s) => s.category === selectedCategory);
  }, [allServices, selectedCategory]);

  // Auto-select first service if none selected or category changed
  React.useEffect(() => {
    if (filteredServices.length > 0) {
      const exists = filteredServices.some((s) => s.id === selectedServiceId);
      if (!exists) {
        setSelectedServiceId(filteredServices[0].id);
      }
    }
  }, [filteredServices, selectedServiceId]);

  const activeService = useMemo(() => {
    return allServices.find((s) => s.id === selectedServiceId) || allServices[0];
  }, [allServices, selectedServiceId]);

  // Dynamic Price Calculation
  const numericQuantity = typeof quantity === 'number' ? quantity : 0;
  const totalCost = activeService
    ? parseFloat(((activeService.ratePer1k / 1000) * numericQuantity).toFixed(4))
    : 0;

  const hasInsufficientFunds = currentUser ? currentUser.balance < totalCost : false;
  const isOutOfRange =
    activeService &&
    numericQuantity > 0 &&
    (numericQuantity < activeService.minQuantity || numericQuantity > activeService.maxQuantity);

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

    if (!link.trim() || !link.startsWith('http')) {
      setErrorMsg('Please enter a valid URL (starting with http:// or https://)');
      return;
    }

    if (!numericQuantity || isOutOfRange) {
      setErrorMsg(
        `Quantity must be between ${activeService.minQuantity.toLocaleString()} and ${activeService.maxQuantity.toLocaleString()}`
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
      const res = await fetch(apiUrl('/api/smm/order'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          serviceId: activeService.id,
          link: link.trim(),
          quantity: numericQuantity,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit order.');
      }

      const displayOrderId = data.orderId || data.order?.id || data.order || 'SUCCESS';
      const provId = data.providerOrderId ? ` (SMMSpeed #${data.providerOrderId})` : '';
      setSuccessMsg(`Order #${displayOrderId.toString().slice(0, 8)}${provId} successfully placed and dispatched to SMMSpeed!`);
      setQuantity('');
      setLink('');
      onOrderSuccess();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">
      {/* Page Title & Slogan */}
      <div className="mb-8 text-center sm:text-left">
        <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight flex items-center justify-center sm:justify-start gap-2.5">
          <Zap className="w-7 h-7 text-blue-600 dark:text-cyan-400" />
          Create New Order
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          High-speed social growth automation with instant server dispatching and auto-refund guarantee.
        </p>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-4 scrollbar-none mb-6">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
              selectedCategory === cat
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm font-bold'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 shadow-xs'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="glass-panel p-6 sm:p-8 space-y-6">
            {/* Service Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 font-mono">
                Select Service
              </label>
              <select
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="w-full glass-input px-4 py-3 text-sm focus:border-slate-900 dark:focus:border-white focus:ring-1 focus:ring-slate-900 dark:focus:ring-white bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                {filteredServices.map((service) => {
                  const rateVal = Number(service.rate ?? service.ratePer1k ?? 0);
                  const sId = service.serviceId || service.providerServiceId || service.id.slice(0, 6);
                  return (
                    <option key={service.id} value={service.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                      [{service.category}] #{sId} {service.name} — ${rateVal.toFixed(4)}/1K
                    </option>
                  );
                })}
              </select>

              {/* Service Details & Warning Notice */}
              {activeService && (
                <div className="mt-3 space-y-2">
                  {/* NO REFILL Warning Banner */}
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
                  className="w-full glass-input pl-10 pr-4 py-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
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
                    Min: {activeService.minQuantity.toLocaleString()} | Max: {activeService.maxQuantity.toLocaleString()}
                  </span>
                )}
              </div>
              <input
                type="number"
                required
                min={activeService?.minQuantity || 1}
                max={activeService?.maxQuantity || 1000000}
                placeholder={`Enter quantity (e.g. ${activeService?.minQuantity || 1000})`}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                className={`w-full glass-input px-4 py-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 ${
                  isOutOfRange ? 'border-rose-500 focus:border-rose-500' : ''
                }`}
              />
              {isOutOfRange && (
                <p className="text-xs text-rose-500 dark:text-rose-400 mt-1.5 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Quantity must be between {activeService.minQuantity.toLocaleString()} and{' '}
                  {activeService.maxQuantity.toLocaleString()}.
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
              className="w-full py-3.5 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-sm shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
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
              <Calculator className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
              Live Price Calculator
            </h3>

            <div className="space-y-3 font-mono text-sm">
              <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
                <span>Rate per 1,000:</span>
                <span className="text-slate-900 dark:text-white font-semibold">${activeService?.ratePer1k.toFixed(4) || '0.0000'}</span>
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
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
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
                <span>Instant API v2 automated dispatch</span>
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
