import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  Plus,
  Send,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  MessageCircle,
  Headphones,
  Bot,
  X,
} from 'lucide-react';
import { Ticket, User } from '../types';
import { apiUrl } from '../services/api';

interface SupportTicketsProps {
  currentUser: User | null;
}

export const SupportTickets: React.FC<SupportTicketsProps> = ({ currentUser }) => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const token = localStorage.getItem('token');

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    try {
      const res = await fetch(apiUrl('/api/tickets'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setTickets(data.tickets || []);
        if (data.tickets && data.tickets.length > 0 && !selectedTicket) {
          setSelectedTicket(data.tickets[0]);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/tickets'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ subject, message }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowCreateModal(false);
        setSubject('');
        setMessage('');
        fetchTickets();
      } else {
        alert(data.error);
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyMessage.trim()) return;

    try {
      const res = await fetch(apiUrl(`/api/tickets/${selectedTicket.id}/reply`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: replyMessage.trim() }),
      });
      if (res.ok) {
        setReplyMessage('');
        fetchTickets();
        const updated = await res.json();
        setSelectedTicket((prev) =>
          prev
            ? {
                ...prev,
                messages: [...prev.messages, updated.reply],
              }
            : null
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-slate-900 dark:text-white" />
            Support Desk & Technical Inquiry
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Submit questions, request service refills, or connect directly with our operational support team.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="self-start sm:self-auto px-4 py-2 rounded-xl btn-primary text-xs font-bold flex items-center gap-2 shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Open New Ticket</span>
        </button>
      </div>

      {/* Inquiry & Telegram Bot Integration Banner */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white font-heading flex items-center gap-2">
                <Headphones className="w-4 h-4 text-slate-900 dark:text-white" />
                ជំនួយបច្ចេកទេស និងសេវាកម្មអតិថិជន (Admin & Technical Assistance)
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                24/7 Priority Queue
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              សម្រាប់បញ្ហាទូទាត់ប្រាក់ បញ្ជាទិញយឺតយ៉ាវ ឬត្រូវការជំនួយបន្ទាន់ លោកអ្នកអាចបើកសំបុត្រជំនួយ (Ticket) ខាងក្រោម ឬទាក់ទងមកកាន់ Admin ផ្ទាល់តាមតេឡេក្រាម។
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://t.me/spanel_support"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl btn-primary text-xs font-bold flex items-center gap-2 shadow-sm transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              <span>ទាក់ទង Admin តាម Telegram</span>
              <ExternalLink className="w-3 h-3 ml-0.5" />
            </a>
          </div>
        </div>

        {/* Telegram Bot Notice Card */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800/60">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <span className="text-slate-900 dark:text-white font-semibold block text-xs">
                Telegram Automated Bot Engine
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                ប្រព័ន្ធផ្ញើសារជូនដំណឹងស្វ័យប្រវត្តិតាម Telegram Bot
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full text-[11px] font-mono bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              Telegram Bot កំពុងស្ថិតក្រោមការអភិវឌ្ឍន៍ (Under Development) - សូមរង់ចាំ / Please wait
            </span>
          </div>
        </div>
      </div>

      {/* Main Tickets Interface */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Ticket List */}
        <div className="glass-panel p-4 space-y-2 h-[550px] overflow-y-auto">
          <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400 px-2 pb-1 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
            <span>Your Tickets</span>
            <span>{tickets.length} Total</span>
          </div>
          {tickets.length === 0 ? (
            <div className="text-center py-16 space-y-2 text-slate-400 dark:text-slate-500">
              <MessageSquare className="w-8 h-8 mx-auto opacity-40" />
              <p className="text-xs">No support tickets found.</p>
            </div>
          ) : (
            tickets.map((t) => {
              const isSelected = selectedTicket?.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTicket(t)}
                  className={`p-3.5 rounded-xl cursor-pointer transition-all border ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-800 dark:text-white dark:border-slate-700 shadow-sm'
                      : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[10px] font-mono ${
                        isSelected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      #{t.id.slice(0, 8)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        isSelected
                          ? 'bg-white text-slate-900'
                          : t.status === 'Answered'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div
                    className={`text-xs font-bold truncate ${
                      isSelected ? 'text-white' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {t.subject}
                  </div>
                  <div
                    className={`text-[10px] mt-1 font-mono ${
                      isSelected ? 'text-slate-300' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {new Date(t.updatedAt).toLocaleDateString()} {new Date(t.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Chat / Message View */}
        <div className="md:col-span-2 glass-panel p-6 flex flex-col h-[550px]">
          {selectedTicket ? (
            <>
              {/* Header */}
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4 mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base font-heading">
                    {selectedTicket.subject}
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Ticket ID: #{selectedTicket.id}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                  {selectedTicket.status}
                </span>
              </div>

              {/* Messages Body */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-none">
                {selectedTicket.messages.map((m) => {
                  const isAdmin = m.sender === 'admin';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}
                    >
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mb-1">
                        {isAdmin ? 'Staff Support' : 'You'} • {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div
                        className={`max-w-[85%] p-3.5 rounded-2xl text-xs leading-relaxed ${
                          isAdmin
                            ? 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-tl-sm'
                            : 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white font-medium rounded-tr-sm shadow-sm'
                        }`}
                      >
                        {m.message}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply Form */}
              <form onSubmit={handleSendReply} className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                <input
                  placeholder="Type your reply message..."
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  className="flex-1 glass-input px-4 py-2.5 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={!replyMessage.trim()}
                  className="px-5 py-2.5 rounded-xl btn-primary text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-xs space-y-2">
              <MessageSquare className="w-10 h-10 opacity-30" />
              <span>Select a support ticket from the list to view dialogue.</span>
            </div>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <form
            onSubmit={handleCreateTicket}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-base font-heading">Open Support Ticket</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">Subject *</label>
              <input
                required
                placeholder="e.g. Order #5215 Delivery Delay Inquiry"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full glass-input px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">Description / Message *</label>
              <textarea
                required
                rows={4}
                placeholder="Provide detailed information regarding your inquiry..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full glass-input px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-xl btn-primary text-xs font-bold transition-all shadow-sm"
              >
                {loading ? 'Submitting...' : 'Submit Ticket'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
