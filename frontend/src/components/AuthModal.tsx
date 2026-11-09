import React, { useState, useEffect, useRef } from 'react';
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
  RefreshCw,
  X,
} from 'lucide-react';
import { User } from '../types';
import { apiUrl } from '../services/api';
import { GoogleLogo } from './icons/PlatformIcons';

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User, token: string) => void;
}

// Strict RFC 5322 Email regex
const RFC_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const googleBtnContainerRef = useRef<HTMLDivElement>(null);

  const GOOGLE_CLIENT_ID =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID) ||
    '1088737291234-s-panel-oauth.apps.googleusercontent.com';

  const handleGoogleCredentialResponse = async (response: { credential: string }) => {
    if (!response?.credential) {
      setErrorMsg('Google did not return an identity token. Please try again.');
      return;
    }

    setGoogleLoading(true);
    setErrorMsg(null);
    setSuccessNotice(null);

    try {
      const res = await fetch(apiUrl('/api/auth/google'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Google authentication failed.');
      }

      localStorage.setItem('token', data.token);
      onAuthSuccess(data.user, data.token);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred during Google authentication.');
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    let timer: any = null;
    const initGoogleGsi = () => {
      if (typeof window !== 'undefined' && window.google?.accounts?.id) {
        try {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: handleGoogleCredentialResponse,
            auto_select: false,
            cancel_on_tap_outside: true,
          });

          if (googleBtnContainerRef.current) {
            window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
              type: 'standard',
              theme: 'outline',
              size: 'large',
              text: activeTab === 'register' ? 'signup_with' : 'continue_with',
              shape: 'rectangular',
              logo_alignment: 'left',
              width: 380,
            });
          }
        } catch (e) {
          console.warn('[Google Identity Services Init]', e);
        }
        return true;
      }
      return false;
    };

    if (!initGoogleGsi()) {
      timer = setInterval(() => {
        if (initGoogleGsi()) {
          clearInterval(timer);
        }
      }, 250);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isOpen, activeTab]);

  const handleGoogleClick = () => {
    setErrorMsg(null);
    if (typeof window !== 'undefined' && window.google?.accounts?.id) {
      try {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: handleGoogleCredentialResponse,
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        window.google.accounts.id.prompt();
      } catch (err: any) {
        console.error('[Google Prompt Error]', err);
      }
    } else {
      setErrorMsg('Google Sign-In is initializing. Please verify your connection or use email login.');
    }
  };

  if (!isOpen) return null;

  const validateForm = (): boolean => {
    setErrorMsg(null);
    const sanitizedEmail = email.trim().toLowerCase();

    if (!sanitizedEmail) {
      setErrorMsg('Email address is required.');
      return false;
    }

    if (!RFC_EMAIL_REGEX.test(sanitizedEmail)) {
      setErrorMsg('Please enter a valid, RFC-compliant email address (e.g. name@domain.com).');
      return false;
    }

    if (activeTab === 'register') {
      const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
      if (!strongPasswordRegex.test(password)) {
        setErrorMsg('Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, and one number.');
        return false;
      }

      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please verify your confirmation password.');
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
    setSuccessNotice(null);

    const endpoint = apiUrl(activeTab === 'register' ? '/api/auth/register' : '/api/auth/login');
    const sanitizedEmail = email.trim().toLowerCase();

    const payload =
      activeTab === 'register'
        ? {
            email: sanitizedEmail,
            password,
            confirmPassword,
            telegram: telegramUsername.trim() || undefined,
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
        throw new Error(data.error || 'Authentication failed. Please verify your details.');
      }

      localStorage.setItem('token', data.token);
      onAuthSuccess(data.user, data.token);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred during authentication.');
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
                {activeTab === 'login' ? 'Account Login' : 'Create Account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTab === 'login'
                  ? 'Enter your credentials to access your dashboard'
                  : 'Fast, secure registration with email domain verification'}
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
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {successNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
            <span className="leading-relaxed">{successNotice}</span>
          </div>
        )}

        {/* Prominent Official Google One-Click Login */}
        <div className="space-y-3">
          <div className="relative">
            <button
              type="button"
              id="google-continue-btn"
              onClick={handleGoogleClick}
              disabled={loading || googleLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              {googleLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin text-slate-500" />
              ) : (
                <GoogleLogo className="w-4 h-4" />
              )}
              <span>{activeTab === 'register' ? 'Sign up with Google' : 'Continue with Google'}</span>
            </button>

            {/* Official Google Identity Services native button anchor overlay */}
            <div
              ref={googleBtnContainerRef}
              id="g_id_signin_anchor"
              className="absolute inset-0 opacity-0 overflow-hidden cursor-pointer flex items-center justify-center pointer-events-auto"
              title="Sign in with Google"
            />
          </div>

          {/* Divider ("OR") between traditional email login and Google Sign-In */}
          <div className="relative flex items-center justify-center my-3">
            <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
            <span className="bg-white dark:bg-[#0f172a] px-3 text-[10px] font-bold font-mono tracking-wider uppercase text-slate-400 dark:text-slate-500 relative select-none">
              OR
            </span>
            <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email input */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold font-mono text-slate-700 dark:text-slate-300">
                Email Address *
              </label>
              {activeTab === 'register' && (
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  Real domain with active MX
                </span>
              )}
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="email"
                id="auth-email-input"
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
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold font-mono text-slate-700 dark:text-slate-300 mb-1">
              Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                id="auth-password-input"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg(null);
                }}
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
                Min 8 characters, containing uppercase, lowercase & numbers.
              </span>
            )}
          </div>

          {activeTab === 'register' && (
            <>
              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-semibold font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="password"
                    id="auth-confirm-password-input"
                    required
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full glass-input pl-9 pr-3 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Optional Telegram Username */}
              <div>
                <label className="block text-xs font-semibold font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Telegram Username <span className="text-slate-500 dark:text-slate-400">(Optional for alerts)</span>
                </label>
                <div className="relative">
                  <Send className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    id="auth-telegram-input"
                    placeholder="@username"
                    value={telegramUsername}
                    onChange={(e) => setTelegramUsername(e.target.value)}
                    className="w-full glass-input pl-9 pr-3 py-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {/* Submit CTA */}
          {(() => {
            const isSignUpIncomplete =
              activeTab === 'register' &&
              (!email.trim() ||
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
                    ? 'បង្កើតគណនី • Register'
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

export default AuthModal;
