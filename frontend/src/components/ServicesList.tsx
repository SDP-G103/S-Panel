import React, { useState, useMemo } from 'react';
import {
  Search,
  Zap,
  Filter,
  Sparkles,
} from 'lucide-react';
import { Service } from '../types';
import {
  PLATFORM_TABS,
  PlatformKey,
  serviceMatchesPlatform,
} from '../utils/platformFilters';
import { renderPlatformIcon } from './icons/PlatformIcons';

export interface ServicesListProps {
  services: Service[];
  currency: 'USD' | 'KHR';
  onSelectService: (serviceId: string) => void;
}

const EXCHANGE_RATE = 4100;

/**
 * Sanitizes input strings against DOM-based XSS attacks
 */
function sanitizeSearchQuery(input: string): string {
  if (!input) return '';
  return input
    .replace(/[<>'"\\`]/g, '') // remove HTML tag and script delimiter characters
    .trim()
    .slice(0, 100); // prevent oversized strings
}

export const ServicesList: React.FC<ServicesListProps> = ({
  services,
  currency,
  onSelectService,
}) => {
  const [rawSearchQuery, setRawSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey>('All');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Compute live counts per platform tab
  const serviceCounts = useMemo(() => {
    const counts: Record<string, number> = { All: services.length };
    for (const tab of PLATFORM_TABS) {
      if (tab.key !== 'All') {
        counts[tab.key] = services.filter((s) => serviceMatchesPlatform(s, tab.key)).length;
      }
    }
    return counts;
  }, [services]);

  // Compute subcategories within the currently selected platform
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      if (serviceMatchesPlatform(s, selectedPlatform) && s.category) {
        set.add(s.category.trim());
      }
    }
    return ['All', ...Array.from(set).sort()];
  }, [services, selectedPlatform]);

  // Sanitize search query to prevent DOM XSS
  const sanitizedQuery = useMemo(() => {
    return sanitizeSearchQuery(rawSearchQuery).toLowerCase();
  }, [rawSearchQuery]);

  // Filtered services based on platform, subcategory, and sanitized search query
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      // 1. Match Platform
      if (!serviceMatchesPlatform(s, selectedPlatform)) {
        return false;
      }

      // 2. Match Category
      if (selectedCategory !== 'All' && s.category !== selectedCategory) {
        return false;
      }

      // 3. Match Search Query
      if (!sanitizedQuery) return true;

      const nameMatch = s.name.toLowerCase().includes(sanitizedQuery);
      const categoryMatch = s.category.toLowerCase().includes(sanitizedQuery);
      const sIdMatch =
        String(s.serviceId || '').toLowerCase().includes(sanitizedQuery) ||
        String(s.providerServiceId || '').toLowerCase().includes(sanitizedQuery);

      return nameMatch || categoryMatch || sIdMatch;
    });
  }, [services, selectedPlatform, selectedCategory, sanitizedQuery]);

  const handlePlatformChange = (key: PlatformKey) => {
    setSelectedPlatform(key);
    setSelectedCategory('All');
  };

  return (
    <div className="max-w-7xl mx-auto max-w-full overflow-x-hidden px-3 md:px-6 py-6 md:py-8 space-y-6">
      {/* Header Banner - High Contrast in both Light & Dark modes */}
      <div className="p-5 md:p-8 rounded-2xl md:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden space-y-3">
        <div className="relative z-10 space-y-2.5 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-xs font-mono font-bold">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Khmer-SMM Direct API Catalog</span>
          </div>

          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Services &amp; Pricing Catalog
          </h1>

          <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
            Browse over {services.length.toLocaleString()} automated SMM services with instant delivery, high retention, and real-time order tracking.
          </p>
        </div>
      </div>

      {/* Platform Filter Tabs Bar - Horizontal scrollable without scrollbars with high contrast */}
      <div className="overflow-x-auto no-scrollbar flex gap-2 py-2 w-full">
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
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-xs'
              }`}
            >
              <span className="flex items-center justify-center">
                {renderPlatformIcon(tab.key, 'w-4 h-4')}
              </span>
              <span>{tab.label}</span>
              {count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3.5 md:p-4 rounded-xl md:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs w-full">
        {/* Search Input - Full Width on Mobile */}
        <div className="relative w-full flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by service name, category, or ID (e.g. Facebook, Telegram, 16937)..."
            value={rawSearchQuery}
            onChange={(e) => setRawSearchQuery(e.target.value)}
            maxLength={100}
            className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-sky-500 transition-all font-mono"
          />
        </div>

        {/* Subcategory Dropdown Selector */}
        <div className="flex items-center gap-2 flex-shrink-0 w-full md:w-auto">
          <Filter className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full md:w-auto px-3 py-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:outline-hidden cursor-pointer"
          >
            {availableCategories.map((c) => (
              <option key={c} value={c} className="bg-white dark:bg-slate-900">
                {c === 'All'
                  ? selectedPlatform === 'All'
                    ? 'All Categories'
                    : `All ${selectedPlatform} Categories`
                  : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Services Count Indicator */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono px-1">
        <span>
          Showing <strong className="text-slate-800 dark:text-slate-200">{filteredServices.length.toLocaleString()}</strong> of {services.length.toLocaleString()} services
          {selectedPlatform !== 'All' && ` (${selectedPlatform})`}
        </span>
      </div>

      {/* Services Table - Wrapped in responsive scrollable container */}
      <div className="w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
        <table className="w-full text-left text-xs md:text-sm min-w-[640px]">
          <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="p-2.5 md:p-4 text-xs">ID</th>
              <th className="p-2.5 md:p-4 text-xs">Service Name</th>
              <th className="p-2.5 md:p-4 text-xs">Category</th>
              <th className="p-2.5 md:p-4 text-xs text-right">Rate / 1K</th>
              <th className="p-2.5 md:p-4 text-xs text-center">Min - Max</th>
              <th className="p-2.5 md:p-4 text-xs text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
            {filteredServices.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400 font-mono text-xs">
                  No services matched your filter or search query.
                </td>
              </tr>
            ) : (
              filteredServices.map((service, idx) => {
                const rateUSD = Number(service.rate ?? service.ratePer1k ?? 0);
                const min = service.min ?? service.minQuantity ?? 10;
                const max = service.max ?? service.maxQuantity ?? 10000;
                const sId = service.serviceId || service.providerServiceId || service.id.slice(0, 8);

                return (
                  <tr
                    key={service.id || idx}
                    className={`${
                      idx % 2 === 0
                        ? 'bg-white dark:bg-slate-900/40'
                        : 'bg-slate-50/60 dark:bg-slate-800/20'
                    } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                  >
                    <td className="p-2.5 md:p-4 font-mono font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      #{sId}
                    </td>
                    <td className="p-2.5 md:p-4 font-semibold text-slate-900 dark:text-white max-w-xs md:max-w-md">
                      <div className="space-y-0.5">
                        <div className="line-clamp-2 md:line-clamp-none leading-snug">
                          {service.name}
                        </div>
                        {service.badge && (
                          <span className="inline-block text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {service.badge}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-2.5 md:p-4 text-slate-600 dark:text-slate-300 font-mono text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 inline-block whitespace-nowrap">
                        {service.category}
                      </span>
                    </td>
                    <td className="p-2.5 md:p-4 text-right font-mono whitespace-nowrap">
                      <div className="font-bold text-emerald-600 dark:text-emerald-400 text-xs md:text-sm">
                        {currency === 'USD'
                          ? `$${rateUSD.toFixed(4)}`
                          : `${(rateUSD * EXCHANGE_RATE).toLocaleString()} ៛`}
                      </div>
                      <span className="text-[10px] text-slate-400 font-normal block">per 1k</span>
                    </td>
                    <td className="p-2.5 md:p-4 text-center font-mono text-slate-600 dark:text-slate-400 text-xs whitespace-nowrap">
                      {min.toLocaleString()} - {max.toLocaleString()}
                    </td>
                    <td className="p-2.5 md:p-4 text-center whitespace-nowrap">
                      <button
                        onClick={() => onSelectService(service.id)}
                        className="px-2.5 md:px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-all shadow-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Zap className="w-3 h-3 fill-current" />
                        <span>Order</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const Services = ServicesList;
export default ServicesList;
