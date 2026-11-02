import React, { useState, useMemo } from 'react';
import {
  Search,
  Layers,
  Zap,
  ArrowRight,
  ShieldCheck,
  Filter,
  Sparkles,
} from 'lucide-react';
import { Service } from '../types';

interface ServicesListProps {
  services: Service[];
  currency: 'USD' | 'KHR';
  onSelectService: (serviceId: string) => void;
}

const EXCHANGE_RATE = 4100;

export const ServicesList: React.FC<ServicesListProps> = ({
  services,
  currency,
  onSelectService,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Compute unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      if (s.category) set.add(s.category);
    }
    return ['All', ...Array.from(set).sort()];
  }, [services]);

  // Filtered services
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchesCategory =
        selectedCategory === 'All' || s.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        String(s.serviceId || '').includes(q) ||
        String(s.providerServiceId || '').includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [services, selectedCategory, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-linear-to-r from-slate-900 via-slate-800 to-slate-900 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>Khmer-SMM Direct API Catalog</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Services &amp; Pricing Catalog
          </h1>
          <p className="text-sm text-slate-300">
            Browse over {services.length.toLocaleString()} automated SMM services with instant delivery, high retention, and real-time order tracking.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by service name, category, or ID (e.g. Facebook, Telegram, 16937)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-slate-900 dark:focus:ring-white transition-all font-mono"
          />
        </div>

        {/* Category Dropdown */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:outline-hidden cursor-pointer"
          >
            {categories.map((c) => (
              <option key={c} value={c} className="bg-white dark:bg-slate-900">
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Pills (Horizontal Scrollable) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {categories.slice(0, 15).map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              selectedCategory === cat
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm font-bold'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{cat}</span>
          </button>
        ))}
      </div>

      {/* Services Count Indicator */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
        <span>
          Showing {filteredServices.length} of {services.length} services
        </span>
      </div>

      {/* Services Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4">ID</th>
                <th className="py-3.5 px-4">Service Name</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4 text-right">Rate / 1K</th>
                <th className="py-3.5 px-4 text-center">Min - Max</th>
                <th className="py-3.5 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
              {filteredServices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 font-mono">
                    No services matched your filter or search query.
                  </td>
                </tr>
              ) : (
                filteredServices.map((service, idx) => {
                  const rateUSD = Number(service.rate ?? service.ratePer1k ?? 0);
                  const min = service.min ?? service.minQuantity ?? 10;
                  const max = service.max ?? service.maxQuantity ?? 10000;
                  const sId = service.serviceId || service.providerServiceId || service.id;

                  return (
                    <tr
                      key={service.id || idx}
                      className={`${
                        idx % 2 === 0
                          ? 'bg-white dark:bg-slate-900/40'
                          : 'bg-slate-50/60 dark:bg-slate-800/20'
                      } hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-500 dark:text-slate-400">
                        #{sId}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white max-w-md">
                        <div className="space-y-0.5">
                          <div>{service.name}</div>
                          {service.badge && (
                            <span className="inline-block text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {service.badge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
                          {service.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        <div className="text-emerald-600 dark:text-emerald-400 text-sm">
                          {currency === 'USD'
                            ? `$${rateUSD.toFixed(4)}`
                            : `${(rateUSD * EXCHANGE_RATE).toLocaleString()} ៛`}
                        </div>
                        <span className="text-[10px] text-slate-400 font-normal">per 1,000</span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-400 text-[11px]">
                        {min.toLocaleString()} — {max.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => onSelectService(service.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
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
    </div>
  );
};

export default ServicesList;
