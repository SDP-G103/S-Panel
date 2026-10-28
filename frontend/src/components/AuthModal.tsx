import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  UserPlus,
  LogIn,
  ShieldAlert,
  Send,
  Eye,
  EyeOff,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  X,
  AlertTriangle,
} from 'lucide-react';
import { User } from '../types';
import { apiUrl } from '../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User, token: string) => void;
}

// Strict RFC 5322 Email regex
const RFC_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Common disposable/temporary email provider keywords
const DISPOSABLE_KEYWORDS = [
  'tempmail',
  '10minutemail',
  'guerrillamail',
  'mailinator',
  'dispostable',
  'throwaway',
  'fakeinbox',
  'trashmail',
  'disposable',
  'yopmail',
  'burnermail',
  'getnada',
  'mohmal',
  'emailondeck',
  'mytemp',
];

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Email verification state
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [codeCountdown, setCodeCountdown] = useState(0);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Timer countdown for resending verification code
  useEffect(() => {
    if (codeCountdown <= 0) return;
    const timer = setInterval(() => {
      setCodeCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [codeCountdown]);

  if (!isOpen) return null;

  // Strict email format and disposable check
  const checkEmailValidity = (input: string): { valid: boolean; error?: string } => {
    const trimmed = input.trim().toLowerCase();
    if (!trimmed) {
      return { valid: false, error: 'Email address is required.' };
    }
    if (!RFC_EMAIL_REGEX.test(trimmed)) {
      return { valid: false, error: 'Please enter a valid, RFC-compliant email address (e.g. name@domain.com).' };
    }

    const domain = trimmed.split('@')[1] || '';
    for (const keyword of DISPOSABLE_KEYWORDS) {
      if (domain.includes(keyword)) {
        return {
          valid: false,
          error: `Temporary/disposable email domain (@${domain}) is blocked. Please provide a permanent email address.`,
        };
      }
    }
    return { valid: true };
  };

  // Handler for sending 6-digit confirmation code
  const handleSendVerificationCode = async () => {
    setErrorMsg(null);
    setSuccessNotice(null);

    const sanitizedEmail = email.trim().toLowerCase();
    setEmail(sanitizedEmail);

    const emailCheck = checkEmailValidity(sanitizedEmail);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error || 'Invalid email address.');
      return;
    }

    setIsSendingCode(true);
    try {
      const res = await fetch(apiUrl('/api/auth/send-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: sanitizedEmail }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.remainingSeconds) {
          setCodeCountdown(data.remainingSeconds);
        }
        throw new Error(data.error || 'Failed to dispatch verification code.');
      }

      setCodeSent(true);
      setCodeCountdown(data.cooldownSeconds || 60); // 60s cooldown
      setSuccessNotice(data.message || `A 6-digit verification code has been dispatched to ${sanitizedEmail}.`);
      if (data.devCode) {
        setDevCodeHint(data.devCode);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsSendingCode(false);
    }
  };

  const validateForm = (): boolean => {
    setErrorMsg(null);
    const sanitizedEmail = email.trim().toLowerCase();
    const emailCheck = checkEmailValidity(sanitizedEmail);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error || 'Please enter a valid email address.');
      return false;
    }

    if (activeTab === 'register') {
      const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
      if (!passwordRegex.test(password)) {
        setErrorMsg('Password must be at least 8 characters long and contain at least one letter and one number.');
        return false;
      }

      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please verify your confirmation password.');
        return false;
      }

      if (!verificationCode || verificationCode.trim().length !== 6) {
        setErrorMsg('Please enter the 6-digit verification code sent to your email.');
        return false;
      }
    } else {
      if (!password) {
        setErrorMsg('Please enter your password.');
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setErrorMsg(null);

    const endpoint = apiUrl(activeTab === 'register' ? '/api/auth/register' : '/api/auth/login');
    const sanitizedEmail = email.trim().toLowerCase();
    setEmail(sanitizedEmail);

    const payload =
      activeTab === 'register'
        ? {
            email: sanitizedEmail,
            password,
            confirmPassword,
            otp: verificationCode.trim(),
            verificationCode: verificationCode.trim(),
            telegramUsername: telegramUsername.trim() || undefined,
          }
        : {
            email: sanitizedEmail,
            password,
          };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed. Please verify your credentials.');
      }

      localStorage.setItem('token', data.token);
      onAuthSuccess(data.user, data.token);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-2xl shadow-2xl p-6 sm:p-8 space-y-5 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-sm font-bold">
              <Lock className="w-4 h-4 fill-current" />
            </div>
            <div>
              <h2 className="text-base font-bold font-heading text-slate-900 dark:text-white">
                {activeTab === 'login' ? 'Account Login' : 'Create Verified Account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTab === 'login'
                  ? 'Enter your credentials to access your dashboard'
                  : 'Strict email validation & anti-bot protection'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setErrorMsg(null);
              setSuccessNotice(null);
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'login'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            ចូលគណនី (Sign In)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              setErrorMsg(null);
              setSuccessNotice(null);
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'register'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            បង្កើតគណនី (Sign Up)
          </button>
        </div>

        {/* Alerts & Feedback */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span>{successNotice}</span>
              {devCodeHint && (
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-200">
                  Verification OTP:{' '}
                  <span className="font-bold underline cursor-pointer" onClick={() => setVerificationCode(devCodeHint)}>
                    {devCodeHint} (Click to Fill)
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email input with Send Code button next to it */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold font-mono text-slate-700 dark:text-slate-300">Email Address *</label>
              {activeTab === 'register' && (
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  No disposable domains
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value.trim().toLowerCase());
                    setErrorMsg(null);
                  }}
                  className="w-full glass-input pl-9 pr-3 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
                />
              </div>
              {activeTab === 'register' && (
                <button
                  type="button"
                  id="send-otp-btn"
                  onClick={handleSendVerificationCode}
                  disabled={isSendingCode || codeCountdown > 0 || !email.trim()}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {isSendingCode ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {codeCountdown > 0
                      ? `${codeCountdown}s`
                      : codeSent
                      ? 'ផ្ញើកូដម្តងទៀត / Resend'
                      : 'Send Code / ផ្ញើកូដ'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Enter 6-Digit Code / បញ្ចូលកូដ ៦ ខ្ទង់ (Below Email) */}
          {activeTab === 'register' && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold font-mono text-slate-700 dark:text-slate-300">
                  Enter 6-Digit Code / បញ្ចូលកូដ ៦ ខ្ទង់ *
                </label>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  {codeSent ? 'ផុតកំណត់ក្នុង ៥ នាទី (Expires in 5 min)' : 'ទាមទារមុនចុះឈ្មោះ (Required)'}
                </span>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  id="otp-verification-code"
                  maxLength={6}
                  required
                  placeholder="123456"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full glass-input pl-9 pr-3 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 font-mono tracking-widest text-sm"
                />
              </div>
            </div>
          )}

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold font-mono text-slate-700 dark:text-slate-300 mb-1">Password *</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full glass-input pl-9 pr-9 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {activeTab === 'register' && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block font-mono">
                Min 8 characters, with letters & numbers.
              </span>
            )}
          </div>

          {activeTab === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="password"
                    required
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full glass-input pl-9 pr-3 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Telegram Username <span className="text-slate-500 dark:text-slate-400">(Optional for alerts)</span>
                </label>
                <div className="relative">
                  <Send className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    placeholder="@username"
                    value={telegramUsername}
                    onChange={(e) => setTelegramUsername(e.target.value)}
                    className="w-full glass-input pl-9 pr-3 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {/* Submit CTA - Only allow submitting when all fields and OTP code are completed */}
          {(() => {
            const isSignUpIncomplete =
              activeTab === 'register' &&
              (!email.trim() ||
                verificationCode.trim().length !== 6 ||
                !password ||
                password.length < 8 ||
                !confirmPassword ||
                password !== confirmPassword);

            const isSignInIncomplete =
              activeTab === 'login' && (!email.trim() || !password);

            const isSubmitDisabled = loading || isSignUpIncomplete || isSignInIncomplete;

            return (
              <button
                type="submit"
                id="auth-submit-btn"
                disabled={isSubmitDisabled}
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-white dark:text-black" />
                ) : activeTab === 'register' ? (
                  <UserPlus className="w-4 h-4" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>
                  {loading
                    ? 'Processing...'
                    : activeTab === 'register'
                    ? 'បង្កើតគណនី • Verify & Register'
                    : 'ចូលគណនី • Sign In'}
                </span>
              </button>
            );
          })()}
        </form>

        {/* Tab switch link */}
        <div className="text-center pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setActiveTab(activeTab === 'login' ? 'register' : 'login');
              setErrorMsg(null);
              setSuccessNotice(null);
            }}
            className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white font-medium transition-colors cursor-pointer"
          >
            {activeTab === 'login'
              ? "Don't have an account yet? Create one now"
              : 'Already have an existing account? Sign In'}
          </button>
        </div>
      </div>
    </div>
  );
};
