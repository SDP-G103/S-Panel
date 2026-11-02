import React, { useState } from 'react';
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
  Menu,
  X,
  Plus,
  Sun,
  Moon,
} from 'lucide-react';
import { User } from '../types';

interface NavbarProps {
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

const EXCHANGE_RATE = 4100;

export const Navbar: React.FC<NavbarProps> = ({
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
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleNavClick = (tab: string) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const navItems = [
    { id: 'new-order', label: 'New Order', icon: ShoppingBag },
    { id: 'orders', label: 'Orders', icon: ListOrdered },
    { id: 'deposit', label: 'Deposit', icon: CreditCard },
    {
      id: 'fb-report',
      label: 'FB Report',
      icon: ShieldAlert,
      badge: 'Under Dev',
    },
    { id: 'tickets', label: 'Support', icon: LifeBuoy },
    { id: 'api-docs', label: 'API Docs', icon: Code },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-xl shadow-xs transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-6 flex-shrink-0">
            <div
              onClick={() => handleNavClick('new-order')}
              className="flex items-center gap-3 flex-shrink-0 cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                </svg>
              </div>

              <div className="flex flex-col justify-center select-none">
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

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[9px] px-1 py-0.2 rounded border font-mono ${
                          isActive
                            ? 'bg-slate-800 dark:bg-slate-200 text-slate-200 dark:text-slate-900 border-slate-700 dark:border-slate-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              {currentUser?.role?.toUpperCase() === 'ADMIN' && (
                <button
                  id="admin-header-btn"
                  onClick={() => {
                    window.history.pushState(null, '', '/admin');
                    handleNavClick('admin');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                    activeTab === 'admin'
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 dark:hover:bg-emerald-900/60'
                  }`}
                  title="Admin Backoffice & Approvals"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Admin Backoffice</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-200/80 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 font-mono font-bold">
                    ADMIN
                  </span>
                </button>
              )}
            </nav>
          </div>

          {/* Right Section: Currency Toggle, Theme Toggle, Balance, User Actions & Mobile Toggle */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Desktop Currency Switcher */}
            <div className="hidden sm:flex items-center bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-full p-0.5 text-xs font-mono">
              <button
                onClick={() => onToggleCurrency('USD')}
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  currency === 'USD'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                $ USD
              </button>
              <button
                onClick={() => onToggleCurrency('KHR')}
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  currency === 'KHR'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                ៛ KHR
              </button>
            </div>

            {/* Desktop Theme Toggle Button (Sun ☀️ / Moon 🌙) */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to Clean Light Mode' : 'Switch to Night Dark Mode'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-400 transition-all shadow-xs flex items-center justify-center cursor-pointer"
              aria-label="Toggle theme mode"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            {currentUser ? (
              <div className="hidden md:flex items-center gap-2.5">
                {/* Live Balance Pill */}
                <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-full px-3 py-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Balance:</span>
                  <span className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                    {currency === 'USD'
                      ? `$${currentUser.balance.toFixed(2)}`
                      : `${Math.round(currentUser.balance * EXCHANGE_RATE).toLocaleString()} ៛`}
                  </span>
                  <button
                    onClick={onRefreshUser}
                    disabled={isRefreshingBalance}
                    title="Refresh real-time balance"
                    className="text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors p-0.5 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshingBalance ? 'animate-spin text-slate-900 dark:text-white' : ''}`} />
                  </button>
                  <button
                    onClick={onOpenDeposit}
                    className="ml-1 px-2.5 py-0.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Funds</span>
                  </button>
                </div>

                {/* User email & logout */}
                <div className="flex items-center gap-2 border-l border-slate-200 dark:border-slate-800 pl-2.5">
                  {currentUser.role?.toUpperCase() === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => {
                        window.history.pushState(null, '', '/admin');
                        handleNavClick('admin');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer border ${
                        activeTab === 'admin'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-emerald-500/20'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800/60'
                      }`}
                      title="Admin Panel & Approvals"
                    >
                      <span>🛡️ Admin Panel &amp; Approvals</span>
                    </button>
                  )}
                  <div className="flex flex-col text-right">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[120px]">
                      {currentUser.email}
                    </span>
                    <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400">
                      {currentUser.role}
                    </span>
                  </div>
                  <button
                    onClick={onLogout}
                    title="Logout"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="hidden md:flex items-center gap-2 px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5" />
                Sign In / Register
              </button>
            )}

            {/* Mobile Hamburger Button with Smooth 3-bar to X Morphing */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden relative w-9 h-9 flex flex-col items-center justify-center gap-1 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer focus:outline-none"
              aria-label="Toggle navigation menu"
              aria-expanded={isMobileMenuOpen}
            >
              <span
                className={`w-4 h-0.5 bg-current rounded-full transform transition-all duration-300 ease-in-out ${
                  isMobileMenuOpen ? 'rotate-45 translate-y-1.5' : ''
                }`}
              />
              <span
                className={`w-4 h-0.5 bg-current rounded-full transition-all duration-200 ease-in-out ${
                  isMobileMenuOpen ? 'opacity-0 scale-x-0' : 'opacity-100'
                }`}
              />
              <span
                className={`w-4 h-0.5 bg-current rounded-full transform transition-all duration-300 ease-in-out ${
                  isMobileMenuOpen ? '-rotate-45 -translate-y-1.5' : ''
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Sidebar Drawer & Backdrop with Smooth 300ms Transitions */}
      <div
        className={`fixed inset-0 z-50 md:hidden transition-all duration-300 ease-in-out ${
          isMobileMenuOpen ? 'pointer-events-auto visible opacity-100' : 'pointer-events-none invisible opacity-0'
        }`}
      >
        {/* Backdrop Overlay */}
        <div
          className={`fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${
            isMobileMenuOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setIsMobileMenuOpen(false)}
        />

        {/* Slide-out Sidebar Drawer */}
        <div
          className={`fixed inset-y-0 right-0 max-w-xs w-full bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-800 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto z-10 transition-transform duration-300 ease-in-out ${
            isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
            <div className="space-y-6">
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center font-black">
                    <Zap className="w-4 h-4 fill-current" />
                  </div>
                  <div>
                    <span className="font-heading text-base font-bold text-slate-900 dark:text-white block">
                      S-PANEL
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      Menu Navigation
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Theme Switcher in Mobile Drawer */}
              <div className="space-y-1.5">
                <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400">Theme Mode</span>
                <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-1 text-xs font-mono">
                  <button
                    onClick={() => {
                      if (theme !== 'light') onToggleTheme();
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold text-center transition-all flex items-center justify-center gap-1.5 ${
                      theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    <span>Light Mode</span>
                  </button>
                  <button
                    onClick={() => {
                      if (theme !== 'dark') onToggleTheme();
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold text-center transition-all flex items-center justify-center gap-1.5 ${
                      theme === 'dark'
                        ? 'bg-slate-700 text-white shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 text-amber-400" />
                    <span>Dark Mode</span>
                  </button>
                </div>
              </div>

              {/* Currency Toggle inside Mobile Drawer */}
              <div className="space-y-1.5">
                <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400">Display Currency</span>
                <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-1 text-xs font-mono">
                  <button
                    onClick={() => onToggleCurrency('USD')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold text-center transition-all ${
                      currency === 'USD'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    $ USD
                  </button>
                  <button
                    onClick={() => onToggleCurrency('KHR')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold text-center transition-all ${
                      currency === 'KHR'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    ៛ KHR
                  </button>
                </div>
              </div>

              {/* Mobile Balance Card */}
              {currentUser && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Wallet Balance:</span>
                    <button
                      onClick={onRefreshUser}
                      disabled={isRefreshingBalance}
                      className="text-slate-400 hover:text-slate-900 dark:hover:text-white p-1"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingBalance ? 'animate-spin text-slate-900 dark:text-white' : ''}`} />
                    </button>
                  </div>
                  <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {currency === 'USD'
                      ? `$${currentUser.balance.toFixed(2)}`
                      : `${Math.round(currentUser.balance * EXCHANGE_RATE).toLocaleString()} ៛`}
                  </div>
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenDeposit();
                    }}
                    className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Funds (Deposit)</span>
                  </button>
                </div>
              )}

              {/* Navigation Items in Drawer */}
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400 block mb-2">Navigation</span>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm font-bold'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </div>
                      {item.badge && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded border font-mono ${
                            isActive
                              ? 'bg-slate-800 dark:bg-slate-200 text-slate-200 dark:text-slate-900 border-slate-700 dark:border-slate-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}

                {currentUser?.role?.toUpperCase() === 'ADMIN' && (
                  <button
                    onClick={() => {
                      window.history.pushState(null, '', '/admin');
                      handleNavClick('admin');
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer border ${
                      activeTab === 'admin'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4" />
                      <span>🛡️ Admin Panel &amp; Approvals</span>
                    </div>
                  </button>
                )}
              </div>
            </div>

            {/* Drawer Footer: User Profile / Logout / Login */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 mt-6">
              {currentUser ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200">
                      <UserIcon className="w-4 h-4" />
                    </div>
                    <div className="flex flex-col overflow-hidden">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {currentUser.email}
                      </span>
                      <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400">
                        {currentUser.role}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserIcon className="w-4 h-4" />
                  <span>Sign In / Register</span>
                </button>
              )}
            </div>
          </div>
        </div>
    </>
  );
};
