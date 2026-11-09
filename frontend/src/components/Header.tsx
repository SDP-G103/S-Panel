import React, { useState, useEffect } from 'react';
import {
  Zap,
  ShoppingBag,
  ListOrdered,
  CreditCard,
  LifeBuoy,
  Code,
  ShieldCheck,
  ShieldAlert,
  LogOut,
  User as UserIcon,
  RefreshCw,
  Plus,
  Sun,
  Moon,
  X,
  Menu,
  Layers,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { User } from '../types';
import { GoogleLogo } from './icons/PlatformIcons';

export interface HeaderProps {
  currentUser: User | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onRefreshUser: () => void;
  currency: 'USD' | 'KHR';
  onToggleCurrency: (c: 'USD' | 'KHR') => void;
  isRefreshingBalance?: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export type NavbarProps = HeaderProps;

const EXCHANGE_RATE = 4100;

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activeTab,
  setActiveTab,
  onOpenDeposit,
  onOpenAuth,
  onLogout,
  onRefreshUser,
  currency,
  onToggleCurrency,
  isRefreshingBalance = false,
  theme,
  onToggleTheme,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Prevent background scrolling and support Escape key when drawer is open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };

    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen]);

  const handleNavClick = (tab: string) => {
    setActiveTab(tab);
    setIsDrawerOpen(false);
  };

  // 1. Core Primary Navigation (Always visible on desktop xl: screens only)
  const coreNavItems = [
    { id: 'new-order', label: 'New Order', icon: ShoppingBag },
    { id: 'services', label: 'Services', icon: Layers },
    { id: 'orders', label: 'Orders', icon: ListOrdered },
    { id: 'deposit', label: 'Deposit', icon: CreditCard },
  ];

  // 2. Secondary & Developer Tools (Moved to Hamburger Drawer on all screens)
  const secondaryNavItems = [
    {
      id: 'fb-report',
      label: 'FB Report',
      icon: ShieldAlert,
      badge: 'Under Dev',
    },
    { id: 'tickets', label: 'Support', icon: LifeBuoy },
    { id: 'api-docs', label: 'API Docs', icon: Code },
  ];

  const isAdmin = currentUser?.role?.toUpperCase() === 'ADMIN';

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-xl shadow-xs transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo & Title (Left) */}
          <div className="flex items-center gap-6 flex-shrink-0">
            <div
              onClick={() => handleNavClick('new-order')}
              className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0 cursor-pointer group select-none"
            >
              <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
                <Zap className="w-5 h-5 fill-current" />
              </div>

              <div className="flex flex-col justify-center">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap leading-none">
                    S-PANEL
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 leading-none">
                    V2.0
                  </span>
                </div>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap leading-tight mt-0.5">
                  High-Speed SMM Engine
                </span>
              </div>
            </div>

            {/* Core Navigation Items (Visible exclusively on xl: screens to prevent clutter) */}
            <nav className="hidden xl:flex items-center gap-1">
              {coreNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Section: Compact Balance, Theme Toggle & Hamburger Drawer Button */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
            {currentUser ? (
              /* Compact Balance Pill with Quick Deposit */
              <div className="flex items-center bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 sm:px-3 py-1 gap-1.5 sm:gap-2 shadow-xs flex-shrink-0">
                <div className="flex flex-col text-right">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono leading-none hidden xs:inline">
                    Balance
                  </span>
                  <span className="text-xs sm:text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 leading-tight">
                    {currency === 'USD'
                      ? `$${Number(currentUser.balance || 0).toFixed(2)}`
                      : `${(Number(currentUser.balance || 0) * EXCHANGE_RATE).toLocaleString()} ៛`}
                  </span>
                </div>

                <button
                  onClick={onRefreshUser}
                  disabled={isRefreshingBalance}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  title="Refresh Balance"
                  aria-label="Refresh Balance"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isRefreshingBalance ? 'animate-spin text-emerald-500' : ''}`}
                  />
                </button>

                <button
                  onClick={onOpenDeposit}
                  className="p-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-xs ml-0.5"
                  title="Deposit Balance"
                  aria-label="Deposit Balance"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="px-3 sm:px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer flex-shrink-0"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}

            {/* Top Bar Theme Toggle */}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 transition-all cursor-pointer flex-shrink-0"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Responsive Hamburger ☰ Menu Button (Visible across all screens as primary drawer/overflow toggle) */}
            <button
              id="mobile-menu-toggle-btn"
              type="button"
              onClick={() => setIsDrawerOpen(!isDrawerOpen)}
              className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 flex-shrink-0 select-none ${
                isDrawerOpen
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-xs'
              }`}
              aria-label={isDrawerOpen ? 'Close navigation drawer' : 'Open navigation drawer'}
              aria-expanded={isDrawerOpen}
            >
              <Menu className="w-4 h-4" />
              <span className="hidden sm:inline-block xl:hidden text-xs font-bold">
                Menu
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Drawer Backdrop Overlay with Smooth Fade & Blur */}
      <div
        className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${
          isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsDrawerOpen(false)}
        aria-hidden="true"
      />

      {/* High-Contrast Responsive Slide-Out Navigation Drawer */}
      <aside
        id="mobile-drawer-menu"
        aria-modal="true"
        role="dialog"
        aria-label="Navigation Menu"
        className={`fixed inset-y-0 right-0 z-50 w-[88vw] max-w-xs sm:max-w-sm bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col justify-between transition-transform duration-300 ease-out transform ${
          isDrawerOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Top Scrollable Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center font-bold shadow-xs">
                <Zap className="w-4 h-4 fill-current" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-sm text-slate-900 dark:text-white">S-PANEL</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    V2.0
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">Navigation Menu</span>
              </div>
            </div>

            <button
              onClick={() => setIsDrawerOpen(false)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User Profile Card (Inside Drawer) */}
          {currentUser ? (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center flex-shrink-0 font-bold">
                    <UserIcon className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {currentUser.email}
                    </span>
                    <span className="text-[10px] uppercase font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {currentUser.role}
                    </span>
                  </div>
                </div>

                <div className="text-right flex-shrink-0 pl-2">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block font-mono">
                    Balance
                  </span>
                  <span className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {currency === 'USD'
                      ? `$${Number(currentUser.balance || 0).toFixed(2)}`
                      : `${(Number(currentUser.balance || 0) * EXCHANGE_RATE).toLocaleString()} ៛`}
                  </span>
                </div>
              </div>

              {/* Quick Actions inside Drawer User Card */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/80">
                <button
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenDeposit();
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Deposit</span>
                </button>

                <button
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onLogout();
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/30 border border-slate-200 dark:border-slate-700 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">
                Access your orders & wallet:
              </span>
              <button
                onClick={() => {
                  setIsDrawerOpen(false);
                  onOpenAuth();
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <GoogleLogo className="w-4 h-4 flex-shrink-0" />
                <span>Sign In with Google</span>
              </button>
            </div>
          )}

          {/* Section 1: Core Navigation Items */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono px-2 block mb-1">
              Main Menu
            </span>
            {coreNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs font-bold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                  <ChevronRight
                    className={`w-3.5 h-3.5 ${
                      isActive ? 'opacity-100 text-current' : 'opacity-40 text-slate-400'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Section 2: Secondary / Overflow Tools */}
          <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono px-2 block mb-1">
              Tools & Support
            </span>
            {secondaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs font-bold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge ? (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded border font-mono ${
                        isActive
                          ? 'bg-slate-800 dark:bg-slate-200 text-slate-200 dark:text-slate-900 border-slate-700 dark:border-slate-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : (
                    <ChevronRight
                      className={`w-3.5 h-3.5 ${
                        isActive ? 'opacity-100 text-current' : 'opacity-40 text-slate-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Section 3: Administration (Conditional on isAdmin) */}
          {isAdmin && (
            <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono px-2 block mb-1">
                Administration
              </span>
              <button
                id="mobile-admin-drawer-btn"
                onClick={() => {
                  window.history.pushState(null, '', '/admin');
                  handleNavClick('admin');
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer border ${
                  activeTab === 'admin'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Admin Panel</span>
                </div>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-200/80 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 font-mono font-bold">
                  ADMIN
                </span>
              </button>
            </div>
          )}

          {/* Section 4: Preferences (Currency & Theme Switches) */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Theme
              </span>
              <button
                onClick={onToggleTheme}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Dark Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-600" />
                    <span>Light Mode</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Currency
              </span>
              <div className="flex items-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 font-mono text-xs">
                <button
                  onClick={() => onToggleCurrency('USD')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    currency === 'USD'
                      ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  USD
                </button>
                <button
                  onClick={() => onToggleCurrency('KHR')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    currency === 'KHR'
                      ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  KHR
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-center">
          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1.5 select-none">
            <Lock className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
            <span>256-Bit SSL Encrypted • S-Panel v2.0</span>
          </p>
        </div>
      </aside>
    </>
  );
};

export const Navbar = Header;
export default Header;
