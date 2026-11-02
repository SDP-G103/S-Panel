import React, { useState, useEffect } from 'react';
import {
  Search,
  ExternalLink,
  Clock,
  CheckCircle,
  AlertTriangle,
  XCircle,
  X,
  RefreshCw,
  Eye,
  Copy,
  Check,
} from 'lucide-react';
import { Order } from '../types';
import { apiUrl } from '../services/api';

interface OrdersListProps {
  orders: Order[];
  onRefresh: () => void;
  onCancelOrder: (id: string) => Promise<void>;
}

export const OrdersList: React.FC<OrdersListProps> = ({ orders, onRefresh, onCancelOrder }) => {
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Load / refresh orders on mount
  useEffect(() => {
    onRefresh();
  }, []);

  const statuses = [
    { label: 'All Orders', value: 'all' },
    { label: 'Pending', value: 'Pending' },
    { label: 'In Progress', value: 'In_Progress' },
    { label: 'Completed', value: 'Completed' },
    { label: 'Partial', value: 'Partial' },
    { label: 'Canceled', value: 'Canceled' },
  ];

  // Global Sync with Khmer-SMM Provider
  const handleSyncAll = async () => {
    setIsSyncing(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl('/api/orders/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        console.warn('Orders sync notice:', data.error);
      }
      onRefresh();
    } catch (err) {
      console.error('Failed to sync orders:', err);
      onRefresh();
    } finally {
      setTimeout(() => {
        setIsSyncing(false);
      }, 400);
    }
  };

  // Re-check individual order status
  const handleSyncSingle = async (orderId: string) => {
    setSyncingOrderId(orderId);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl(`/api/orders/${orderId}/sync`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (res.ok) {
        onRefresh();
      } else {
        alert(data.error || 'Failed to check order status.');
      }
    } catch (err: any) {
      alert(err.message || 'Error re-checking order status.');
    } finally {
      setSyncingOrderId(null);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredOrders = orders.filter((order) => {
    const rawStatus = (order.status || '').toLowerCase();
    let matchesStatus = filterStatus === 'all';

    if (filterStatus === 'Pending') {
      matchesStatus = rawStatus === 'pending';
    } else if (filterStatus === 'In_Progress') {
      matchesStatus = rawStatus === 'in_progress' || rawStatus === 'in progress' || rawStatus === 'processing';
    } else if (filterStatus === 'Completed') {
      matchesStatus = rawStatus === 'completed';
    } else if (filterStatus === 'Partial') {
      matchesStatus = rawStatus === 'partial';
    } else if (filterStatus === 'Canceled') {
      matchesStatus = rawStatus === 'canceled' || rawStatus === 'cancelled' || rawStatus === 'refunded';
    }

    const serviceName = order.service?.name || (order as any).serviceName || '';
    const matchesSearch =
      searchQuery === '' ||
      order.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.link.toLowerCase().includes(searchQuery.toLowerCase()) ||
      serviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (order.providerOrderId && order.providerOrderId.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesStatus && matchesSearch;
  });

  const getStatusBadge = (status: string) => {
    const s = String(status || '').toLowerCase().trim();
    if (s === 'pending') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30">
          <Clock className="w-3 h-3 text-amber-500 dark:text-amber-400" />
          Pending
        </span>
      );
    }
    if (s === 'in progress' || s === 'in_progress' || s === 'processing') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 border border-slate-900 dark:border-white shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-white dark:bg-black animate-ping" />
          In Progress
        </span>
      );
    }
    if (s === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
          <CheckCircle className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          Completed
        </span>
      );
    }
    if (s === 'partial') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          <AlertTriangle className="w-3 h-3 text-slate-500 dark:text-slate-400" />
          Partial
        </span>
      );
    }
    if (s === 'canceled' || s === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-800 dark:text-rose-300 border border-rose-500/30">
          <XCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
          Canceled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
        {status}
      </span>
    );
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm('Are you sure you want to cancel this order and refund your balance?')) {
      return;
    }
    setCancellingId(id);
    try {
      await onCancelOrder(id);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            Order Tracking & History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time synchronization with primary SMM providers (Khmer-SMM API v2) and automated logs.
          </p>
        </div>
        <button
          type="button"
          disabled={isSyncing}
          onClick={handleSyncAll}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center gap-2 transition-all disabled:opacity-50 shadow-sm cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? 'Syncing with Provider...' : 'Refresh Orders'}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 glass-panel p-4">
        {/* Status Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
          {statuses.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilterStatus(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                filterStatus === tab.value
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative min-w-[260px]">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            placeholder="Search by ID, link, or service name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full glass-input pl-9 pr-8 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Orders Table */}
      <div className="glass-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-mono tracking-wider">
                <th className="py-3.5 px-4 font-semibold">ID</th>
                <th className="py-3.5 px-4 font-semibold">Service Details</th>
                <th className="py-3.5 px-4 font-semibold">Link</th>
                <th className="py-3.5 px-4 font-semibold">Quantity</th>
                <th className="py-3.5 px-4 font-semibold">Charge</th>
                <th className="py-3.5 px-4 font-semibold">Remains</th>
                <th className="py-3.5 px-4 font-semibold">Status</th>
                <th className="py-3.5 px-4 font-semibold">Date</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    No orders found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const serviceName = order.service?.name || (order as any).serviceName || 'SMM Service';
                  const serviceCategory = order.service?.category || 'SMM';

                  return (
                    <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      {/* ID */}
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-900 dark:text-slate-200">
                        <div className="flex items-center gap-1.5">
                          <span>#{order.id.slice(0, 8)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(order.id, order.id)}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer"
                            title="Copy full Order ID"
                          >
                            {copiedId === order.id ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        {order.providerOrderId && (
                          <span className="block text-[10px] text-blue-600 dark:text-cyan-400 font-mono mt-0.5">
                            Ext: #{order.providerOrderId}
                          </span>
                        )}
                      </td>

                      {/* Service Details */}
                      <td className="py-3.5 px-4 max-w-[220px]">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 mr-1.5">
                          {serviceCategory}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-200 truncate block mt-0.5" title={serviceName}>
                          {serviceName}
                        </span>
                      </td>

                      {/* Link */}
                      <td className="py-3.5 px-4 max-w-[180px]">
                        <a
                          href={order.link}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 dark:text-cyan-400 hover:underline flex items-center gap-1 truncate"
                          title={order.link}
                        >
                          <span className="truncate">{order.link}</span>
                          <ExternalLink className="w-3 h-3 flex-shrink-0" />
                        </a>
                      </td>

                      {/* Quantity */}
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-200">
                        {order.quantity.toLocaleString()}
                      </td>

                      {/* Charge */}
                      <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        ${order.charge.toFixed(4)}
                      </td>

                      {/* Remains */}
                      <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-300">
                        <span className={order.remains !== undefined && order.remains === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}>
                          {order.remains !== undefined ? order.remains.toLocaleString() : order.quantity.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                          / {order.quantity.toLocaleString()}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">{getStatusBadge(order.status)}</td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap font-mono">
                        <div>{new Date(order.createdAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Re-check live status with provider */}
                          <button
                            type="button"
                            disabled={syncingOrderId === order.id}
                            onClick={() => handleSyncSingle(order.id)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            title="Re-check status from Khmer-SMM"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                syncingOrderId === order.id ? 'animate-spin text-blue-600 dark:text-cyan-400' : ''
                              }`}
                            />
                          </button>

                          {/* View details modal button */}
                          <button
                            type="button"
                            onClick={() => setSelectedOrderDetails(order)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            title="View order details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Cancel button if Pending */}
                          {order.status === 'Pending' && (
                            <button
                              type="button"
                              disabled={cancellingId === order.id}
                              onClick={() => handleCancel(order.id)}
                              className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[10px] font-semibold border border-rose-500/30 transition-all cursor-pointer"
                              title="Cancel order and refund"
                            >
                              {cancellingId === order.id ? '...' : 'Cancel'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Details Lightbox Modal */}
      {selectedOrderDetails && (
        <div
          className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedOrderDetails(null)}
        >
          <div
            className="relative max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white font-heading">
                  Order Details #{selectedOrderDetails.id.slice(0, 8)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Created {new Date(selectedOrderDetails.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderDetails(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Details Grid */}
            <div className="grid grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Local Order ID</span>
                <span className="text-slate-900 dark:text-slate-200 font-semibold select-all">
                  {selectedOrderDetails.id}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Provider Order ID</span>
                <span className="text-blue-600 dark:text-cyan-400 font-semibold">
                  {selectedOrderDetails.providerOrderId ? `#${selectedOrderDetails.providerOrderId}` : 'Internal'}
                </span>
              </div>

              <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Service</span>
                <span className="text-slate-900 dark:text-slate-200 font-semibold block">
                  [{selectedOrderDetails.service?.category || 'SMM'}] {selectedOrderDetails.service?.name || (selectedOrderDetails as any).serviceName}
                </span>
              </div>

              <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Target URL</span>
                <a
                  href={selectedOrderDetails.link}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 dark:text-cyan-400 hover:underline break-all block"
                >
                  {selectedOrderDetails.link}
                </a>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Quantity</span>
                <span className="text-slate-900 dark:text-white font-bold text-sm">
                  {selectedOrderDetails.quantity.toLocaleString()}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Total Charge</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                  ${selectedOrderDetails.charge.toFixed(4)}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Remains</span>
                <span className="text-slate-900 dark:text-slate-200 font-bold text-sm">
                  {selectedOrderDetails.remains !== undefined ? selectedOrderDetails.remains.toLocaleString() : '0'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block uppercase">Status</span>
                <div className="pt-0.5">{getStatusBadge(selectedOrderDetails.status)}</div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const id = selectedOrderDetails.id;
                  setSelectedOrderDetails(null);
                  handleSyncSingle(id);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-check Provider</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedOrderDetails(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
