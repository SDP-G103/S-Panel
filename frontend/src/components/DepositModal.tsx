import React, { useState, useEffect, useRef } from 'react';
import {
  CreditCard,
  QrCode,
  Coins,
  CheckCircle2,
  Copy,
  RefreshCw,
  AlertCircle,
  Clock,
  Sparkles,
  ArrowRight,
  RotateCcw,
  AlertTriangle,
  UploadCloud,
  Image as ImageIcon,
  FileText,
  Eye,
  X,
  Download,
  Info,
  Landmark,
} from 'lucide-react';
import { Transaction } from '../types';
import { apiUrl } from '../services/api';

interface DepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDepositSuccess: () => void;
  currency?: 'USD' | 'KHR';
  onCurrencyChange?: (c: 'USD' | 'KHR') => void;
  initialCurrency?: 'USD' | 'KHR';
}

const EXCHANGE_RATE = 4100; // 1 USD = 4,100 KHR

export const DepositModal: React.FC<DepositModalProps> = ({
  isOpen,
  onClose,
  onDepositSuccess,
  currency: propCurrency,
  onCurrencyChange,
  initialCurrency = 'USD',
}) => {
  const [activeTab, setActiveTab] = useState<'khqr' | 'crypto'>('khqr');
  const [currency, setCurrency] = useState<'USD' | 'KHR'>(propCurrency || initialCurrency);
  const [amount, setAmount] = useState<number>(25);
  const [loading, setLoading] = useState<boolean>(false);
  const [fetchingHistory, setFetchingHistory] = useState<boolean>(false);

  // Dynamic KHQR data
  const [khqrData, setKhqrData] = useState<{
    transactionId: string;
    qrString?: string;
    qr_string?: string;
    md5Hash?: string;
    md5?: string;
    billNumber?: string;
    bill_number?: string;
    deepLink?: string;
    amount: number;
    currency: string;
    expiresAt?: string;
    expires_at?: string;
    qrImage?: string | null;
    qr_image?: string | null;
    preset_image?: string | null;
    standee_image?: string | null;
    standeeImage?: string | null;
  } | null>(null);

  // Countdown timer in seconds
  const [timeLeft, setTimeLeft] = useState<number>(180);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [paymentSuccess, setPaymentSuccess] = useState<boolean>(false);

  // Silent Polling & Retry State (No alert loops)
  const [pollNetworkRetries, setPollNetworkRetries] = useState<number>(0);
  const [authErrorNotice, setAuthErrorNotice] = useState<string | null>(null);
  const [depositErrorNotice, setDepositErrorNotice] = useState<string | null>(null);

  const [cryptoData, setCryptoData] = useState<{
    transactionId: string;
    paymentMethod: string;
    depositAddress: string;
    amount: number;
    billNumber: string;
  } | null>(null);

  const [copied, setCopied] = useState<boolean>(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Slip Upload & Verification State
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const [slipPreview, setSlipPreview] = useState<string | null>(null);
  const [submittingSlip, setSubmittingSlip] = useState<boolean>(false);
  const [slipSubmittedNotice, setSlipSubmittedNotice] = useState<string | null>(null);
  const [showFullPoster, setShowFullPoster] = useState<boolean>(false);

  const pollIntervalRef = useRef<any>(null);
  const timerIntervalRef = useRef<any>(null);
  const isGeneratingRef = useRef<boolean>(false);

  // Official merchant denominations (5, 10, 25, 50, 100, 250)
  const presetsUSD = [5, 10, 25, 50, 100, 250];
  const presetsKHR = [20500, 41000, 102500, 205000, 410000, 1025000];

  const playSuccessChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const playTone = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur);
      };
      playTone(523.25, now, 0.25); // C5
      playTone(659.25, now + 0.1, 0.25); // E5
      playTone(783.99, now + 0.2, 0.25); // G5
      playTone(1046.5, now + 0.3, 0.5); // C6
    } catch (e) {
      console.error('Audio chime error:', e);
    }
  };

  const getOfficialQrImage = (_amt?: number, _cur?: string): string => {
    return '/images/acleda_khqr_square.jpg';
  };

  useEffect(() => {
    if (propCurrency) {
      setCurrency(propCurrency);
    }
  }, [propCurrency]);

  useEffect(() => {
    if (isOpen) {
      fetchTransactionHistory();
      const activeCur = propCurrency || initialCurrency;
      setCurrency(activeCur);
      if (activeCur === 'KHR') {
        setAmount(102500);
      } else {
        setAmount(25);
      }
    } else {
      clearAllTimers();
      setKhqrData(null);
      setPaymentSuccess(false);
      setIsExpired(false);
      setSlipFile(null);
      setSlipPreview(null);
      setSlipSubmittedNotice(null);
      setPollNetworkRetries(0);
      setAuthErrorNotice(null);
      setDepositErrorNotice(null);
    }
    return () => clearAllTimers();
  }, [isOpen, initialCurrency]);

  const clearAllTimers = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const handleSlipFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSlipFile(file);
      setSlipPreview(URL.createObjectURL(file));
      setSlipSubmittedNotice(null);
      setDepositErrorNotice(null);
    }
  };

  const handleSubmitSlip = async () => {
    if (!slipFile || !khqrData) return;
    const billNum = khqrData.billNumber || khqrData.bill_number;
    if (!billNum) return;

    setSubmittingSlip(true);
    setDepositErrorNotice(null);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('bill_number', billNum);
      formData.append('slip', slipFile);

      const res = await fetch(apiUrl('/api/payments/khqr/submit-slip'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit payment slip');

      setSlipSubmittedNotice('សំណើរបស់អ្នកត្រូវបានបញ្ជូន! លុយនឹងចូលគណនីក្នុងរយៈពេល ១ ទៅ ៣ នាទីបន្ទាប់ពីពិនិត្យរួចរាល់។');
      setSlipFile(null);
      setSlipPreview(null);
      fetchTransactionHistory();
    } catch (err: any) {
      // Catch error without modal alerts
      setDepositErrorNotice(err.message || 'Error submitting slip');
    } finally {
      setSubmittingSlip(false);
    }
  };

  // Switch Currency with Dynamic Presets and Value Recalculation
  const handleCurrencyChange = (newCur: 'USD' | 'KHR') => {
    if (newCur === currency) return;
    setCurrency(newCur);
    if (onCurrencyChange) {
      onCurrencyChange(newCur);
    }
    if (newCur === 'KHR') {
      setAmount(Math.round(amount * EXCHANGE_RATE));
    } else {
      setAmount(parseFloat((amount / EXCHANGE_RATE).toFixed(2)) || 5);
    }
  };

  const fetchTransactionHistory = async () => {
    setFetchingHistory(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl('/api/user/transactions'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setTransactions(data.transactions || []);
      }
      onDepositSuccess(); // Refresh header balance simultaneously
    } catch (e) {
      console.error(e);
    } finally {
      setFetchingHistory(false);
    }
  };

  // Generate Real Dynamic Bakong KHQR with Ref Guard to Prevent Rapid-Click Duplicates
  const handleGenerateKhqr = async () => {
    if (isGeneratingRef.current || loading) return;
    isGeneratingRef.current = true;

    clearAllTimers();
    setLoading(true);
    setIsExpired(false);
    setPaymentSuccess(false);
    setSlipFile(null);
    setSlipPreview(null);
    setSlipSubmittedNotice(null);
    setDepositErrorNotice(null);
    setAuthErrorNotice(null);
    setPollNetworkRetries(0);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl('/api/payments/khqr/generate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount, currency }),
      });

      const rawJson = await res.json();
      if (!res.ok) throw new Error(rawJson.error || 'Failed to generate KHQR');

      const data = rawJson.data ? { ...rawJson.data, ...rawJson } : rawJson;
      setKhqrData(data);

      if (data.expires_at || data.expiresAt) {
        const expiresTime = new Date(data.expires_at || data.expiresAt).getTime();
        const diffSecs = Math.max(0, Math.floor((expiresTime - Date.now()) / 1000));
        setTimeLeft(diffSecs > 0 ? diffSecs : 180);
      } else {
        setTimeLeft(180); // 3 minutes default
      }

      // Start countdown timer
      startCountdownTimer();

      // Start real-time status polling every 3 seconds
      const billNum = data.billNumber || data.bill_number;
      if (billNum) {
        startStatusPolling(billNum);
      }

      fetchTransactionHistory();
    } catch (err: any) {
      // Display subtle error without browser alert()
      setDepositErrorNotice(err.message || 'Error generating KHQR');
    } finally {
      setLoading(false);
      isGeneratingRef.current = false;
    }
  };

  // 3-Minute Countdown Timer
  const startCountdownTimer = () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

    timerIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerIntervalRef.current!);
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          setIsExpired(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Real-time Silent Payment Status Polling (Every 3 seconds, 10 min inactivity timeout, no alert loops)
  const startStatusPolling = (billNumber: string) => {
    clearAllTimers();
    const pollingStartTime = Date.now();
    const MAX_POLLING_DURATION_MS = 10 * 60 * 1000; // 10 minutes maximum duration limit

    pollIntervalRef.current = setInterval(async () => {
      // Automatically stop polling after 10 minutes of inactivity
      if (Date.now() - pollingStartTime > MAX_POLLING_DURATION_MS) {
        clearAllTimers();
        setPollNetworkRetries(0);
        return;
      }

      try {
        const token = localStorage.getItem('token');
        if (!token) {
          clearAllTimers();
          setAuthErrorNotice('សូមចូលប្រើប្រាស់គណនីឡើងវិញដើម្បីផ្ទៀងផ្ទាត់ការទូទាត់ (Please sign in to verify payment)');
          return;
        }

        const res = await fetch(apiUrl(`/api/payments/khqr/check-status/${billNumber}`), {
          headers: { Authorization: `Bearer ${token}` },
        });

        // Handle 401 Unauthorized gently without modal alerts
        if (res.status === 401) {
          clearAllTimers();
          setAuthErrorNotice('សម័យកាលចូលប្រើប្រាស់របស់អ្នកបានផុតកំណត់ សូមចូលគណនីឡើងវិញ (Session expired. Please sign in)');
          return;
        }

        if (!res.ok) {
          // Catch HTTP errors silently and increment retry counter
          setPollNetworkRetries((prev) => prev + 1);
          return;
        }

        const data = await res.json();
        // Successfully reached backend
        setPollNetworkRetries(0);
        setAuthErrorNotice(null);

        if (data.status === 'success') {
          clearAllTimers();
          playSuccessChime();
          setPaymentSuccess(true);
          onDepositSuccess();
          fetchTransactionHistory();
        } else if (data.status === 'expired') {
          clearAllTimers();
          setIsExpired(true);
        }
      } catch (_err) {
        // Catch network errors completely SILENTLY (No window.alert loops)
        setPollNetworkRetries((prev) => prev + 1);
      }
    }, 3000);
  };

  const handleGenerateCrypto = async () => {
    if (isGeneratingRef.current || loading) return;
    isGeneratingRef.current = true;
    setLoading(true);
    setDepositErrorNotice(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl('/api/wallet/crypto/generate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount, network: 'TRC20' }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate crypto address');
      setCryptoData(data);
      fetchTransactionHistory();
    } catch (err: any) {
      setDepositErrorNotice(err.message || 'Error generating crypto address');
    } finally {
      setLoading(false);
      isGeneratingRef.current = false;
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Format seconds to MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Format transaction timestamps to Cambodia Local Time (UTC+7)
  const formatCambodiaTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(date);
    } catch {
      return isoString;
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-2xl shadow-2xl overflow-hidden my-8 transition-colors">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0c1322]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 dark:bg-cyan-500/10 border border-blue-500/20 dark:border-cyan-500/20 flex items-center justify-center text-blue-600 dark:text-cyan-400">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold font-heading text-slate-900 dark:text-white">Deposit & Fund Wallet</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automated instant balance crediting via Bakong KHQR (USD & KHR) & USDT
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900">
          <button
            onClick={() => {
              setActiveTab('khqr');
              clearAllTimers();
              setKhqrData(null);
            }}
            className={`flex-1 py-3.5 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'khqr'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white bg-white dark:bg-slate-800/50 font-bold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span className="text-base">🇰🇭</span>
            Bakong KHQR (Cambodia Instant)
          </button>

          <button
            onClick={() => {
              setActiveTab('crypto');
              clearAllTimers();
              setKhqrData(null);
            }}
            className={`flex-1 py-3.5 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'crypto'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white bg-white dark:bg-slate-800/50 font-bold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>USDT / Crypto</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded font-mono bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
              Under Dev
            </span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          {/* Subtle Inline Error / Session Notices (No alert() loops) */}
          {depositErrorNotice && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="font-medium">{depositErrorNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setDepositErrorNotice(null)}
                className="text-rose-400 hover:text-rose-700 dark:hover:text-white p-0.5"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {authErrorNotice && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-medium">{authErrorNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setAuthErrorNotice(null)}
                className="text-amber-500 hover:text-amber-800 dark:hover:text-white p-0.5"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* KHQR TAB */}
          {activeTab === 'khqr' && (
            <div className="space-y-6">
              {!khqrData ? (
                <>
                  {/* Currency Switcher */}
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider font-mono">
                      Deposit Currency
                    </label>
                    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-black/40 p-1 border border-slate-200 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => handleCurrencyChange('USD')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          currency === 'USD'
                            ? 'bg-slate-900 dark:bg-cyan-500 text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        $ USD
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCurrencyChange('KHR')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          currency === 'KHR'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        ៛ KHR (រៀល)
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Presets */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider font-mono">
                        Quick Amount Presets
                      </label>
                      <span className="text-[10px] text-blue-600 dark:text-cyan-400 font-mono bg-blue-500/10 dark:bg-cyan-500/10 px-2 py-0.5 rounded border border-blue-500/20 dark:border-cyan-500/20">
                        ACLEDA KHQR • POV PANHA
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">
                      {(currency === 'USD' ? presetsUSD : presetsKHR).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setAmount(p)}
                          className={`py-2 px-1.5 sm:px-3 rounded-xl text-xs font-mono font-bold transition-all border text-center cursor-pointer ${
                            amount === p
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/60 shadow-xs scale-[1.02]'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/5 dark:hover:bg-white/10'
                          }`}
                        >
                          {currency === 'USD' ? `$${p}` : `${p.toLocaleString()} ៛`}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-mono text-sm">
                        {currency === 'USD' ? '$' : '៛'}
                      </div>
                      <input
                        type="number"
                        min={currency === 'USD' ? 1 : 4100}
                        step={currency === 'USD' ? '0.01' : '100'}
                        value={amount}
                        onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                        placeholder={`Enter amount in ${currency}`}
                        className="w-full glass-input pl-8 pr-28 py-3 text-sm font-mono bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
                      />
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {currency === 'USD'
                          ? `≈ ${(amount * EXCHANGE_RATE).toLocaleString()} ៛`
                          : `≈ $${(amount / EXCHANGE_RATE).toFixed(2)}`}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block font-mono">
                      Exchange Rate: 1 USD = {EXCHANGE_RATE.toLocaleString()} KHR
                    </span>
                  </div>

                  <button
                    onClick={handleGenerateKhqr}
                    disabled={loading || isGeneratingRef.current || amount <= 0}
                    className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Generating Bakong KHQR...</span>
                      </span>
                    ) : (
                      <>
                        <QrCode className="w-4 h-4" />
                        <span>
                          Generate Dynamic KHQR •{' '}
                          {currency === 'USD' ? `$${amount.toFixed(2)}` : `${amount.toLocaleString()} ៛`}
                        </span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                /* Production Bakong Dynamic QR Card with Countdown Timer */
                <div className="flex flex-col items-center space-y-4">
                  {/* Payment Confirmed Success Screen */}
                  {paymentSuccess ? (
                    <div className="w-full p-8 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-4">
                      <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-10 h-10" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold font-heading text-white">Payment Confirmed!</h3>
                        <p className="text-xs text-slate-300 mt-1 font-mono">
                          Funds have been credited instantly to your S-Panel wallet balance.
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-black/40 border border-white/5 font-mono text-sm text-emerald-400">
                        Amount: {khqrData.currency === 'USD' ? `$${khqrData.amount.toFixed(2)}` : `${khqrData.amount.toLocaleString()} ៛`}
                      </div>
                      <button
                        onClick={() => {
                          setKhqrData(null);
                          setPaymentSuccess(false);
                        }}
                        className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
                      >
                        Make Another Deposit
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Synchronized 3-Minute Countdown Timer & Reconnecting Badge */}
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <div
                          className={`flex items-center gap-2 px-4 py-1.5 rounded-full font-mono text-xs font-bold transition-all ${
                            isExpired
                              ? 'bg-red-500/20 text-red-500 border border-red-500/50'
                              : timeLeft <= 30
                              ? 'bg-red-500/20 text-red-500 border border-red-500/60 animate-pulse'
                              : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{isExpired ? 'QR Code ផុតកំណត់ហើយ' : `ផុតកំណត់ក្នុងរយៈពេល: ${formatTime(timeLeft)}`}</span>
                        </div>

                        {pollNetworkRetries > 0 && !isExpired && !paymentSuccess && (
                          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-mono text-[11px] font-semibold animate-pulse">
                            <RefreshCw className="w-3 h-3 animate-spin text-amber-500" />
                            <span>កំពុងភ្ជាប់ទៅកាន់ប្រព័ន្ធធនាគារឡើងវិញ... ({pollNetworkRetries})</span>
                          </div>
                        )}
                      </div>

                      {/* ACLEDA Bank Official Standee KHQR Card */}
                      <div className="w-full max-w-[340px] bg-white rounded-3xl overflow-hidden shadow-2xl border-2 border-slate-200 text-slate-900 relative transition-transform hover:scale-[1.01]">
                        {/* ACLEDA Bank Top Brand Banner */}
                        <div className="bg-[#0b2149] text-white px-5 py-3.5 flex items-center justify-between border-b border-[#081836]">
                          <div className="flex items-center gap-2">
                            <Landmark className="w-5 h-5 text-amber-400" />
                            <div className="text-left">
                              <div className="text-xs font-black tracking-wide font-heading text-white">
                                អេស៊ីលីដា ACLEDA BANK
                              </div>
                              <div className="text-[9px] text-amber-300/90 font-mono tracking-wider uppercase">
                                Official Merchant Standee
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowFullPoster(true)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 text-[10px] font-bold border border-amber-400/30 transition-colors"
                            title="មើលផ្ទាំង QR ពេញលេញ"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Full Card</span>
                          </button>
                        </div>

                        {/* Red KHQR Badge Section */}
                        <div className="bg-[#e51a24] text-white py-2 px-4 text-center flex items-center justify-between shadow-sm">
                          <span className="text-lg font-black tracking-widest font-heading">KHQR</span>
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-black/20 px-2 py-0.5 rounded">
                            {khqrData.currency}
                          </span>
                        </div>

                        {/* Card Body */}
                        <div className="p-5 flex flex-col items-center relative bg-gradient-to-b from-white via-white to-slate-50">
                          {/* Merchant Details */}
                          <div className="text-center mb-2.5">
                            <span className="text-base font-black text-slate-900 uppercase block tracking-tight font-heading">
                              POV PANHA
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono block">
                              ACLEDA Mobile: <span className="text-slate-800 font-bold">087 236 766</span>
                            </span>
                          </div>

                          {/* Target Amount */}
                          <div className="mb-3 text-center">
                            <span className="text-2xl font-black text-slate-950 font-mono block tracking-tight">
                              {khqrData.currency === 'USD'
                                ? `$${khqrData.amount.toFixed(2)}`
                                : `${khqrData.amount.toLocaleString()} ៛`}
                            </span>
                          </div>

                          {/* Dashed Separator Line like the standee card */}
                          <div className="w-full border-t-2 border-dashed border-slate-300 mb-4 relative">
                            <div className="absolute -left-7 -top-2.5 w-5 h-5 rounded-full bg-[#030712]" />
                            <div className="absolute -right-7 -top-2.5 w-5 h-5 rounded-full bg-[#030712]" />
                          </div>

                          {/* Authentic Square QR Image Container */}
                          <div
                            onClick={() => setShowFullPoster(true)}
                            className="group relative w-56 h-56 bg-white border-2 border-slate-800 rounded-2xl p-2 flex items-center justify-center shadow-md cursor-pointer transition-transform hover:shadow-lg"
                            title="ចុចដើម្បីមើលផ្ទាំង Standee ពេញលេញ (Click to view full poster)"
                          >
                            <img
                              src={khqrData.qr_image || khqrData.qrImage || '/images/acleda_khqr_square.jpg'}
                              alt="ACLEDA Bank KHQR POV PANHA 087236766"
                              className="w-full h-full object-contain rounded-lg"
                            />

                            {/* Hover overlay hint */}
                            <div className="absolute inset-0 bg-slate-900/60 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white backdrop-blur-[2px]">
                              <Eye className="w-6 h-6 text-amber-400" />
                              <span className="text-[11px] font-bold">មើលផ្ទាំង Standee</span>
                            </div>

                            {/* Expired Overlay */}
                            {isExpired && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute inset-0 bg-slate-950/92 backdrop-blur-md rounded-xl flex flex-col items-center justify-center p-4 text-center space-y-2.5 z-20"
                              >
                                <AlertTriangle className="w-10 h-10 text-rose-500 animate-bounce" />
                                <span className="text-white text-sm font-bold font-heading leading-tight">
                                  QR Code ផុតកំណត់ហើយ
                                </span>
                                <p className="text-[11px] text-rose-300 font-mono">
                                  សូមបង្កើត QR ថ្មី (Please generate a new QR)
                                </p>
                                <button
                                  type="button"
                                  onClick={handleGenerateKhqr}
                                  disabled={loading || isGeneratingRef.current}
                                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-rose-600/30 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                >
                                  {loading ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  )}
                                  <span>{loading ? 'កំពុងបង្កើត...' : 'បង្កើត QR ថ្មី'}</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Footer scan text */}
                          <div className="mt-3.5 text-center">
                            <span className="text-[11px] font-semibold text-slate-700 block">
                              ស្កេនទូទាត់ ជាមួយគ្រប់កម្មវិធីទូរសព្ទដែលគាំទ្រ KHQR
                            </span>
                            <span className="text-[10px] text-slate-400 block font-mono mt-0.5">
                              Scan with ABA, ACLEDA, Wing, Sathapana or Bakong
                            </span>
                          </div>
                        </div>

                        {/* Live Polling Status Bar */}
                        <div className="bg-slate-100 p-2 text-center text-[10px] text-slate-700 border-t border-slate-200 font-mono flex items-center justify-center gap-1.5">
                          {pollNetworkRetries > 0 ? (
                            <>
                              <RefreshCw className="w-3 h-3 text-amber-500 animate-spin" />
                              <span className="text-amber-600 font-semibold">
                                កំពុងភ្ជាប់ទៅកាន់ប្រព័ន្ធធនាគារឡើងវិញ... ({pollNetworkRetries})
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                              <span>Listening for ACLEDA Bank confirmation...</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Action buttons under QR */}
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1 font-mono text-xs">
                        <button
                          type="button"
                          onClick={() => setShowFullPoster(true)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center gap-1.5 transition-all shadow-sm"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>មើលផ្ទាំង Standee</span>
                        </button>

                        <a
                          href={khqrData.deepLink || `bakong://khqr?qr=${encodeURIComponent(khqrData.qrString || khqrData.qr_string || '')}`}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-500/20 to-red-600/20 hover:from-rose-500/30 hover:to-red-600/30 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 transition-all shadow-sm"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Open in Bakong App</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(khqrData.qrString || khqrData.qr_string || '');
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 flex items-center gap-1.5 transition-all"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copied ? 'Copied QR Payload!' : 'Copy QR Text'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            clearAllTimers();
                            setKhqrData(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-slate-200 border border-white/10 transition-colors"
                        >
                          Change Amount
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-500 font-mono text-center">
                        Ref: <span className="text-slate-400 select-all">{khqrData.billNumber}</span>
                      </div>

                      {/* Manual Payment Slip Upload Section */}
                      <div className="w-full mt-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white font-heading">
                          <UploadCloud className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                          <span>បានផ្ទេរប្រាក់រួចហើយ? បញ្ចូលរូបភាពវិក្កយបត្រ (Upload Slip)</span>
                        </div>

                        {slipSubmittedNotice ? (
                          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-mono flex items-start gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                            <div className="space-y-1">
                              <p className="font-bold text-emerald-900 dark:text-emerald-200">{slipSubmittedNotice}</p>
                              <p className="text-[10px] text-emerald-700 dark:text-emerald-400/80">
                                Bill No: <span className="font-semibold">{khqrData.billNumber || khqrData.bill_number}</span>
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-3">
                              <label className="cursor-pointer px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20 text-slate-800 dark:text-cyan-400 border border-slate-300 dark:border-cyan-500/30 text-xs font-semibold flex items-center gap-2 transition-all shadow-xs">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>{slipFile ? 'ប្តូររូបភាព (Change)' : 'ជ្រើសរើសរូបភាព (Choose File)'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/jpg,image/webp"
                                  className="hidden"
                                  onChange={handleSlipFileChange}
                                />
                              </label>

                              {slipFile && (
                                <span className="text-xs text-slate-700 dark:text-slate-300 font-mono truncate max-w-[220px]">
                                  {slipFile.name}
                                </span>
                              )}
                            </div>

                            {/* Instant Preview Thumbnail */}
                            {slipPreview && (
                              <div className="relative w-32 h-32 rounded-xl overflow-hidden border-2 border-slate-300 dark:border-cyan-500/40 shadow-md bg-white dark:bg-black/40">
                                <img
                                  src={slipPreview}
                                  alt="Slip Preview"
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSlipFile(null);
                                    setSlipPreview(null);
                                  }}
                                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-red-500 text-white flex items-center justify-center text-xs transition-colors"
                                  title="Remove image"
                                >
                                  ✕
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={handleSubmitSlip}
                              disabled={!slipFile || submittingSlip}
                              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold font-heading flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                            >
                              {submittingSlip ? (
                                <>
                                  <RefreshCw className="w-4 h-4 animate-spin" />
                                  <span>កំពុងបញ្ជូន...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>បញ្ជាក់ការផ្ទេរប្រាក់ (Confirm Payment)</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* CRYPTO TAB - USDT (TRC-20) */}
          {activeTab === 'crypto' && (
            <div className="space-y-6">
              {/* Prominent Under Development Status Badge & Banner */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center font-bold">
                      <Coins className="w-5 h-5 fill-current" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                        USDT TRC-20 Crypto Gateway
                      </h4>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        On-Chain Automated Settlement Node
                      </span>
                    </div>
                  </div>

                  <span className="self-start sm:self-auto px-3 py-1 rounded-full text-xs font-mono font-semibold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 inline-flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    ប្រព័ន្ធទូទាត់ USDT កំពុងស្ថិតក្នុងការអភិវឌ្ឍន៍ (Under Development)
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed space-y-1.5">
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-sky-500 flex-shrink-0" />
                    <span>ការទូទាត់តាមរយៈរូបិយប័ណ្ណគ្រីបតូ USDT (Tron TRC-20) កំពុងស្ថិតក្នុងការតភ្ជាប់ប្រព័ន្ធ On-Chain Node ស្វ័យប្រវត្តិ។</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                    ដើម្បីការពារការបាត់បង់ ឬការយឺតយ៉ាវនៃប្រតិបត្តិការ ការផ្ទេរប្រាក់ និងការចម្លងអាសយដ្ឋាន (Direct copy/transfer) ត្រូវបានបិទដំណើរការជាបណ្ដោះអាសន្ន។ សូមប្រើប្រាស់ការទូទាត់តាមរយៈ <strong>Bakong KHQR (USD / KHR)</strong> ដើម្បីទទួលបានការបញ្ចូលទឹកប្រាក់ភ្លាមៗ។
                  </p>
                </div>
              </div>

              {/* Disabled USDT Form */}
              <div className="glass-panel p-6 space-y-4 opacity-75">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-400 uppercase tracking-wider font-mono">
                      USDT Deposit Amount (USD)
                    </label>
                    <span className="text-[11px] text-slate-500 font-mono">
                      Status: Maintenance
                    </span>
                  </div>
                  <input
                    type="number"
                    disabled
                    value={amount || 50}
                    placeholder="Enter USDT amount"
                    className="w-full glass-input px-4 py-3 text-sm font-mono text-slate-400 bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 cursor-not-allowed"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between">
                  <span>Merchant Deposit Address:</span>
                  <span className="font-mono text-[11px] text-slate-400 select-none">
                    TRC20-ADDRESS-DISABLED-TEMPORARILY
                  </span>
                </div>

                <button
                  type="button"
                  disabled
                  className="w-full py-3.5 rounded-xl bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold text-xs transition-all flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <Coins className="w-4 h-4 opacity-50" />
                  <span>ប្រព័ន្ធទូទាត់ USDT កំពុងស្ថិតក្នុងការអភិវឌ្ឍន៍ (Under Development)</span>
                </button>
              </div>
            </div>
          )}

          {/* REAL DEPOSIT LEDGER (TRANSACTION HISTORY) */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase font-mono tracking-wider text-slate-700 dark:text-slate-300">
                DEPOSIT LEDGER
              </h4>
              <button
                onClick={fetchTransactionHistory}
                disabled={fetchingHistory}
                className="text-xs text-blue-600 dark:text-cyan-400 hover:text-blue-700 dark:hover:text-cyan-300 flex items-center gap-1 font-mono transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingHistory ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-2">
              {transactions.length === 0 ? (
                /* Empty state */
                <div className="p-6 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 font-mono space-y-1">
                  <p className="font-semibold text-slate-700 dark:text-slate-400">មិនទាន់មានប្រតិបត្តិការបញ្ចូលប្រាក់នៅឡើយទេ</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-600">No deposit transactions yet. Generate a QR code to fund your account.</p>
                </div>
              ) : (
                transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.02] dark:hover:bg-white/[0.04] border border-slate-200 dark:border-slate-800 text-xs font-mono transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                          {tx.paymentMethod}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400 text-[11px] truncate max-w-[120px] sm:max-w-[180px]">
                          {tx.billNumber}
                        </span>
                        <button
                          onClick={() => handleCopy(tx.billNumber)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                          title="Copy Bill Number"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500">
                        {formatCambodiaTime(tx.createdAt)}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        +{tx.currency === 'USD' ? `$${tx.amount.toFixed(2)}` : `${tx.amount.toLocaleString()} ៛`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          tx.status === 'success'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : tx.status === 'expired' || tx.status === 'failed'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                            : tx.slipUrl
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/50 animate-pulse'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {tx.status === 'pending' && tx.slipUrl ? 'រង់ចាំការត្រួតពិនិត្យ' : tx.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Full ACLEDA Bank Standee Poster Modal Lightbox */}
      {showFullPoster && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowFullPoster(false)}
        >
          <div
            className="relative max-w-sm sm:max-w-md w-full bg-slate-900 border border-white/10 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-950/80">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-xs font-bold text-white font-heading">
                    អេស៊ីលីដា ACLEDA BANK - POV PANHA
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Official KHQR Standee • 087 236 766
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFullPoster(false)}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Poster Image */}
            <div className="p-3 bg-slate-950 flex items-center justify-center overflow-auto flex-1">
              <img
                src={khqrData?.standee_image || khqrData?.standeeImage || '/images/acleda_khqr_panha.jpg'}
                alt="ACLEDA Bank Official KHQR Standee POV PANHA"
                className="w-full max-h-[72vh] object-contain rounded-xl shadow-lg border border-white/10"
              />
            </div>

            {/* Footer with actions */}
            <div className="p-3 bg-slate-950/90 border-t border-white/10 flex items-center justify-between gap-2 text-xs font-mono">
              <span className="text-[11px] text-slate-400 truncate">
                POV PANHA (087 236 766)
              </span>
              <div className="flex items-center gap-2">
                <a
                  href="/images/acleda_khqr_panha.jpg"
                  target="_blank"
                  rel="noreferrer"
                  download="acleda_khqr_panha.jpg"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center gap-1.5 text-xs transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowFullPoster(false)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
