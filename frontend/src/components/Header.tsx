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
  Layers,
} from 'lucide-react';
import { User } from '../types';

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
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Prevent background scrolling and support Escape key when mobile menu is open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };

    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  const handleNavClick = (tab: string) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const navItems = [
    { id: 'new-order', label: 'New Order', icon: ShoppingBag },
    { id: 'services', label: 'Services', icon: Layers },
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

  const isAdmin = currentUser?.role?.toUpperCase() === 'ADMIN';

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

              {/* Display 🛡️ Admin Panel when user?.role === 'ADMIN' */}
              {isAdmin && (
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
                  title="Admin Dashboard & Approvals"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>🛡️ Admin Panel</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-200/80 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 font-mono font-bold">
                    ADMIN
                  </span>
                </button>
              )}
            </nav>
          </div>

          {/* Right Section: Currency Toggle, Theme Toggle, Balance, User Actions & Mobile Hamburger */}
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
                USD
              </button>
              <button
                onClick={() => onToggleCurrency('KHR')}
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  currency === 'KHR'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                KHR
              </button>
            </div>

            {/* Desktop Theme Toggle Button */}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 transition-all cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2 sm:gap-2.5">
                {/* Live Balance Card */}
                <div className="flex items-center bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 sm:px-3 py-1 gap-2 shadow-xs">
                  <div className="flex flex-col text-right">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono leading-none">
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
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshingBalance ? 'animate-spin text-emerald-500' : ''}`} />
                  </button>

                  <button
                    onClick={onOpenDeposit}
                    className="p-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-xs ml-0.5"
                    title="Deposit Balance"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* User Menu (Desktop) */}
                <div className="hidden lg:flex items-center gap-2 pl-1">
                  <div className="flex flex-col items-end">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white max-w-[120px] truncate leading-tight">
                      {currentUser.email}
                    </span>
                    <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400">
                      {currentUser.role}
                    </span>
                  </div>

                  <button
                    onClick={onLogout}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                    title="Log Out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="px-3.5 sm:px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}

            {/* Mobile Hamburger Toggle Button (ត្រេបី) with Fluid Animation to 'X' */}
            <button
              id="mobile-menu-toggle-btn"
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden relative p-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 focus:outline-hidden transition-colors cursor-pointer select-none"
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
            >
              <div className="w-5 h-4 relative flex flex-col justify-between items-center">
                {/* Top Bar */}
                <span
                  className={`w-5 h-0.5 rounded-full bg-current transition-all duration-300 ease-in-out origin-center ${
                    isMobileMenuOpen ? 'rotate-45 translate-y-[7px]' : 'rotate-0 translate-y-0'
                  }`}
                />
                {/* Middle Bar */}
                <span
                  className={`w-5 h-0.5 rounded-full bg-current transition-all duration-200 ease-in-out ${
                    isMobileMenuOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'
                  }`}
                />
                {/* Bottom Bar */}
                <span
                  className={`w-5 h-0.5 rounded-full bg-current transition-all duration-300 ease-in-out origin-center ${
                    isMobileMenuOpen ? '-rotate-45 -translate-y-[7px]' : 'rotate-0 translate-y-0'
                  }`}
                />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Overlay Backdrop with Smooth Fade */}
      <div
        className={`fixed inset-0 z-50 md:hidden bg-black/60 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Mobile Drawer Navigation sliding seamlessly from the side */}
      <aside
        id="mobile-drawer-menu"
        aria-modal="true"
        role="dialog"
        aria-label="Mobile Navigation"
        className={`fixed inset-y-0 right-0 z-50 w-[84vw] max-w-xs sm:max-w-sm bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col justify-between transition-all duration-300 ease-out transform ${
          isMobileMenuOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Top & Nav Content */}
        <div className="p-5 overflow-y-auto flex-1">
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
                <span className="text-[10px] text-slate-500 dark:text-slate-400">Mobile Menu</span>
              </div>
            </div>

            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Controls: Currency & Theme */}
          <div className="mt-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Theme</span>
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
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Currency</span>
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

          {/* Navigation Links */}
          <div className="mt-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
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

            {/* Display 🛡️ Admin Panel when user is ADMIN */}
            {isAdmin && (
              <button
                id="mobile-admin-drawer-btn"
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
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>🛡️ Admin Panel</span>
                </div>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-200/80 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 font-mono font-bold">
                  ADMIN
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Drawer Footer with User Actions / Auth */}
        <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
          {currentUser ? (
            <div className="space-y-3">
              {/* User Identity & Balance Summary */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 shadow-xs">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-700 dark:text-slate-200 flex-shrink-0">
                    <UserIcon className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {currentUser.email}
                    </span>
                    <span className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400">
                      {currentUser.role}
                    </span>
                  </div>
                </div>

                <div className="text-right flex-shrink-0 pl-2">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono">
                    Balance
                  </span>
                  <span className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {currency === 'USD'
                      ? `$${Number(currentUser.balance || 0).toFixed(2)}`
                      : `${(Number(currentUser.balance || 0) * EXCHANGE_RATE).toLocaleString()} ៛`}
                  </span>
                </div>
              </div>

              {/* Deposit & Logout Quick Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenDeposit();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Deposit</span>
                </button>

                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/30 border border-slate-200 dark:border-slate-700 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenAuth();
              }}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserIcon className="w-4 h-4" />
              <span>Sign In / Register</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
};

export const Navbar = Header;
export default Header;
