import React, { useState, useEffect, useRef } from 'react';
import {
  Zap,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  X,
  Lock,
} from 'lucide-react';
import { User } from '../types';
import { apiUrl } from '../services/api';
import { GoogleLogo } from './icons/PlatformIcons';

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User, token: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [isGsiRendered, setIsGsiRendered] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const googleBtnContainerRef = useRef<HTMLDivElement>(null);

  const GOOGLE_CLIENT_ID =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID) ||
    '184032797083-nv5qgrijt49907jejvp8pe41cb0fd8ms.apps.googleusercontent.com';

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
      setSuccessNotice('ចូលប្រើប្រាស់ជោគជ័យ! (Authenticated successfully)');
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
              text: 'continue_with',
              shape: 'rectangular',
              logo_alignment: 'left',
              width: 360,
            });
            setIsGsiRendered(true);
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
      setIsGsiRendered(false);
    };
  }, [isOpen]);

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
      setErrorMsg('Google Sign-In is initializing. Please verify your connection and try again.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 animate-in zoom-in-95 duration-200 relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-5 top-5 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header: S-Panel Brand, Title & Subtext */}
        <div className="flex flex-col items-center text-center space-y-3 pt-2">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-lg transform hover:scale-105 transition-transform">
            <Zap className="w-7 h-7 fill-current" />
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-black font-heading tracking-tight text-slate-900 dark:text-white">
              ចូលប្រើប្រាស់ S-PANEL
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
              ចូលប្រើប្រាស់ភ្លាមៗដោយសុវត្ថិភាពតាមរយៈគណនី Google របស់អ្នក
            </p>
          </div>
        </div>

        {/* Feedback Alerts */}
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

        {/* Body: Single prominent full-width Google Sign-In Button */}
        <div className="py-2 flex justify-center w-full min-h-[46px]">
          {/* Official Google Identity Services Rendered Button */}
          <div
            ref={googleBtnContainerRef}
            id="g_id_signin_container"
            className={`w-full flex justify-center ${isGsiRendered ? 'block' : 'hidden'}`}
          />

          {/* Standby/Fallback Button while GSI loads or if script is blocked */}
          {!isGsiRendered && (
            <button
              type="button"
              id="google-sso-primary-btn"
              onClick={handleGoogleClick}
              disabled={googleLoading}
              className="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/90 border-2 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white text-sm font-bold shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 group"
            >
              {googleLoading ? (
                <RefreshCw className="w-5 h-5 animate-spin text-slate-600 dark:text-slate-300" />
              ) : (
                <GoogleLogo className="w-5 h-5 flex-shrink-0 group-hover:scale-110 transition-transform" />
              )}
              <span>Continue with Google</span>
            </button>
          )}
        </div>

        {/* Footer: Security & Encryption Badge */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-center">
          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1.5 select-none">
            <Lock className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
            <span>256-Bit SSL Encrypted • Powered by Google Identity</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
