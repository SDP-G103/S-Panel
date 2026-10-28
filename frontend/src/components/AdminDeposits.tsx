import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  Eye,
  RefreshCw,
  Clock,
  User,
  AlertTriangle,
  Receipt,
  ExternalLink,
  Search,
  Copy,
  Check,
  Filter,
} from 'lucide-react';
import { Transaction } from '../types';
import { apiUrl } from '../services/api';

interface AdminDepositsProps {
  onPendingCountChange?: (count: number) => void;
}

export const AdminDeposits: React.FC<AdminDepositsProps> = ({ onPendingCountChange }) => {
  const [deposits, setDeposits] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processingBill, setProcessingBill] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewBill, setPreviewBill] = useState<string | null>(null);
  const [copiedBill, setCopiedBill] = useState<string | null>(null);

  // Reject modal state
  const [rejectBill, setRejectBill] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('មិនឃើញមានការផ្ទេរប្រាក់ក្នុងគណនី (Payment not found in bank)');

  // Filter / Search / View modes
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewFilter, setViewFilter] = useState<'slips_only' | 'all'>('slips_only');

  const token = localStorage.getItem('token');

  // Pleasant Web Audio API success chime
  const playSuccessSound = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Audio playback is optional; ignore browser autoplay restrictions
    }
  };

  useEffect(() => {
    fetchPendingDeposits(viewFilter === 'all');
  }, [viewFilter]);

  const fetchPendingDeposits = async (showAll = viewFilter === 'all') => {
    setLoading(true);
    try {
      // First try /api/admin/deposits, fallback to /api/admin/payments/pending
      let url = apiUrl(showAll ? '/api/admin/deposits?status=all' : '/api/admin/deposits?status=pending');
      let res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok && res.status === 404) {
        url = apiUrl(showAll ? '/api/admin/payments/pending?all=true' : '/api/admin/payments/pending');
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }

      const data = await res.json();
      if (res.ok) {
        const list = data.pending_deposits || data.deposits || [];
        setDeposits(list);
        onPendingCountChange?.(list.length);
      } else {
        setNotice({ type: 'error', message: data.error || 'Failed to fetch pending deposits' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', message: err.message || 'Network error fetching deposits' });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyBill = (bill: string) => {
    if (!bill) return;
    navigator.clipboard.writeText(bill);
    setCopiedBill(bill);
    setTimeout(() => setCopiedBill(null), 2000);
  };

  const handleApprove = async (id: string, billNumber: string) => {
    if (!window.confirm(`តើអ្នកពិតជាចង់អនុម័តការបញ្ចូលប្រាក់វិក្កយបត្រ ${billNumber} នេះមែនទេ? (Confirm / Approve deposit?)`)) {
      return;
    }

    setProcessingBill(billNumber);
    try {
      // Call primary endpoint: POST /api/admin/deposits/:id/approve
      let res = await fetch(apiUrl(`/api/admin/deposits/${id}/approve`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ bill_number: billNumber }),
      });

      if (!res.ok && res.status === 404) {
        // Fallback to alias if needed
        res = await fetch(apiUrl('/api/admin/payments/approve'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ bill_number: billNumber }),
        });
      }

      const data = await res.json();
      if (res.ok) {
        playSuccessSound();

        // Instantly remove row from queue and update badge
        setDeposits((prev) => {
          const next = prev.filter((d) => d.id !== id && d.billNumber !== billNumber);
          onPendingCountChange?.(next.length);
          return next;
        });

        setNotice({
          type: 'success',
          message: data.message || `✅ បានអនុម័តការបញ្ចូលប្រាក់ ${billNumber} ដោយជោគជ័យ! បន្ថែមសមតុល្យរួចរាល់។`,
        });
        setTimeout(() => setNotice(null), 5000);
      } else {
        setNotice({ type: 'error', message: data.error || 'Failed to approve deposit' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', message: err.message || 'Error executing approval' });
    } finally {
      setProcessingBill(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectBill) return;
    setProcessingBill(rejectBill);

    try {
      const res = await fetch(apiUrl('/api/admin/payments/reject'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bill_number: rejectBill,
          reason: rejectReason,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setDeposits((prev) => {
          const next = prev.filter((d) => d.billNumber !== rejectBill);
          onPendingCountChange?.(next.length);
          return next;
        });

        setNotice({
          type: 'success',
          message: data.message || `❌ បានបដិសេធវិក្កយបត្រ ${rejectBill} រួចរាល់។`,
        });
        setRejectBill(null);
        setTimeout(() => setNotice(null), 5000);
      } else {
        setNotice({ type: 'error', message: data.error || 'Failed to reject deposit' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', message: err.message || 'Error executing rejection' });
    } finally {
      setProcessingBill(null);
    }
  };

  const formatCambodiaTime = (isoString: string) => {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(isoString));
    } catch {
      return isoString;
    }
  };

  const filteredDeposits = deposits.filter((d) => {
    const q = searchQuery.toLowerCase();
    const userEmail = d.user?.email?.toLowerCase() || '';
    const billNum = d.billNumber?.toLowerCase() || '';
    return userEmail.includes(q) || billNum.includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Notice Banner */}
      {notice && (
        <div
          className={`p-4 rounded-xl text-xs font-mono border flex items-center justify-between shadow-lg transition-all animate-in fade-in slide-in-from-top-2 duration-200 ${
            notice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <span className="font-medium text-xs sm:text-sm">{notice.message}</span>
          </div>
          <button
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-white ml-3 p-1 rounded-lg hover:bg-white/10"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-xs">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white font-heading">
                Pending Deposits Queue
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                {deposits.length} awaiting review
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ពិនិត្យវិក្កយបត្រដែលបាន Upload និងចុច Approve ដើម្បីបញ្ចូលលុយទៅគណនី User ភ្លាមៗ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Filter Toggle */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5 text-[11px] font-mono">
            <button
              onClick={() => setViewFilter('slips_only')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                viewFilter === 'slips_only'
                  ? 'bg-emerald-500 text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              With Slips
            </button>
            <button
              onClick={() => setViewFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                viewFilter === 'all'
                  ? 'bg-emerald-500 text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Pending
            </button>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search email or bill..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 font-mono w-44 sm:w-52"
            />
          </div>

          {/* Refresh Button */}
          <button
            onClick={() => fetchPendingDeposits()}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 text-xs font-mono font-medium flex items-center gap-1.5 transition-colors active:scale-95 disabled:opacity-50"
            title="Refresh pending transactions"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Deposits Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase text-[11px] tracking-wider">
                <th className="py-3.5 px-4 font-semibold">User Email</th>
                <th className="py-3.5 px-4 font-semibold">Amount</th>
                <th className="py-3.5 px-4 font-semibold">Method (KHQR/Bank)</th>
                <th className="py-3.5 px-4 font-semibold">Slip Preview</th>
                <th className="py-3.5 px-4 font-semibold">Submission Date</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-slate-400">
                    <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-2.5 text-cyan-500" />
                    <span className="text-xs">កំពុងទាញយកទិន្នន័យ Pending Deposits...</span>
                  </td>
                </tr>
              ) : filteredDeposits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div className="max-w-md mx-auto space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        គ្មានសំណើបញ្ចូលប្រាក់ដែលកំពុងរង់ចាំឡើយ (No pending deposit requests)
                      </h4>
                      <p className="text-xs text-slate-500">
                        រាល់សំណើបញ្ចូលប្រាក់ទាំងអស់ត្រូវបានត្រួតពិនិត្យ និងអនុម័តរួចរាល់។
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredDeposits.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    {/* 1. User Email */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                          <User className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                        </div>
                        <div>
                          <span className="text-slate-900 dark:text-white font-semibold block text-xs">
                            {item.user?.email || 'Unknown User'}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono">
                            Bill #{item.billNumber}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* 2. Amount */}
                    <td className="py-3.5 px-4">
                      <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm block font-mono">
                        +{item.currency === 'USD' ? `$${item.amount.toFixed(2)} USD` : `${item.amount.toLocaleString()} ៛ KHR`}
                      </span>
                      {item.currency === 'KHR' && (
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono">
                          ≈ ${(item.amount / 4100).toFixed(2)} USD
                        </span>
                      )}
                    </td>

                    {/* 3. Method (KHQR/Bank) */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 font-mono">
                          {item.paymentMethod || 'KHQR / Bank'}
                        </span>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>{item.billNumber}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyBill(item.billNumber)}
                            title="Copy bill number"
                            className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors"
                          >
                            {copiedBill === item.billNumber ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* 4. Slip Preview */}
                    <td className="py-3.5 px-4">
                      {item.slipUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewImage(item.slipUrl || null);
                            setPreviewBill(item.billNumber);
                          }}
                          className="group relative w-12 h-12 rounded-xl overflow-hidden border border-cyan-500/30 hover:border-cyan-500 transition-all flex items-center justify-center bg-slate-100 dark:bg-black/60 shadow-xs hover:shadow-cyan-500/20 cursor-pointer"
                          title="Click to preview full-size slip"
                        >
                          <img
                            src={item.slipUrl}
                            alt="Payment Slip Thumbnail"
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye className="w-4 h-4 text-white drop-shadow" />
                          </div>
                        </button>
                      ) : (
                        <span className="px-2 py-1 rounded text-[10px] text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                          No slip uploaded
                        </span>
                      )}
                    </td>

                    {/* 5. Submission Date */}
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="font-medium">{formatCambodiaTime(item.createdAt)}</span>
                      </div>
                      <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 font-sans">
                        Cambodia Time (UTC+7)
                      </span>
                    </td>

                    {/* 6. Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* [ Prominent Green Confirm / Approve Button ] */}
                        <button
                          type="button"
                          onClick={() => handleApprove(item.id, item.billNumber)}
                          disabled={processingBill === item.billNumber}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                          title="Confirm and Approve Deposit"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{processingBill === item.billNumber ? 'Approving...' : 'Confirm / Approve'}</span>
                        </button>

                        {/* [ ❌ Reject ] */}
                        <button
                          type="button"
                          onClick={() => {
                            setRejectBill(item.billNumber);
                            setRejectReason('មិនឃើញមានការផ្ទេរប្រាក់ក្នុងគណនី (Payment not found in bank)');
                          }}
                          disabled={processingBill === item.billNumber}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lightbox Modal for Slip Preview */}
      {previewImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative max-w-xl w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl p-4 space-y-3 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-white font-heading">
                  Payment Slip Preview: {previewBill}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewImage(null);
                  setPreviewBill(null);
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="max-h-[72vh] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-black/80 flex items-center justify-center p-2">
              <img
                src={previewImage}
                alt="Payment Slip Full Preview"
                className="max-h-[70vh] w-auto object-contain rounded-lg shadow-xl"
              />
            </div>

            <div className="flex justify-between items-center pt-1 text-xs">
              <a
                href={previewImage}
                target="_blank"
                rel="noreferrer"
                className="text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 font-mono transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open original image in new tab</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setPreviewImage(null);
                  setPreviewBill(null);
                }}
                className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-rose-500/30 overflow-hidden shadow-2xl p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-500">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white font-heading">
                  បដិសេធប្រតិបត្តិការ (Reject Deposit)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">Bill: {rejectBill}</p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                មូលហេតុនៃការបដិសេធ (Reason for rejection):
              </label>

              <div className="space-y-1.5">
                {[
                  'មិនឃើញមានការផ្ទេរប្រាក់ក្នុងគណនី (Payment not found in bank)',
                  'រូបភាពវិក្កយបត្រមិនច្បាស់ ឬមិនត្រឹមត្រូវ (Invalid/Unclear slip)',
                  'ចំនួនទឹកប្រាក់ផ្ទេរមិនត្រូវតាមវិក្កយបត្រ (Amount mismatch)',
                  'វិក្កយបត្រត្រូវបានប្រើប្រាស់រួចហើយ (Duplicate slip)',
                ].map((reasonText) => (
                  <button
                    key={reasonText}
                    type="button"
                    onClick={() => setRejectReason(reasonText)}
                    className={`w-full text-left p-2 rounded-lg text-xs font-mono transition-colors border ${
                      rejectReason === reasonText
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    • {reasonText}
                  </button>
                ))}
              </div>

              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={2}
                placeholder="Or type custom reason..."
                className="w-full mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500 font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectBill(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectSubmit}
                disabled={processingBill === rejectBill || !rejectReason.trim()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
              >
                {processingBill === rejectBill ? 'Processing...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
