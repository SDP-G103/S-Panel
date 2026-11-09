import React, { useState, useEffect } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { NewOrder } from './components/NewOrder';
import { OrdersList } from './components/OrdersList';
import { DepositModal } from './components/DepositModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ApiDocs } from './components/ApiDocs';
import { SupportTickets } from './components/SupportTickets';
import { ReportingCases } from './components/ReportingCases';
import { ServicesList } from './components/ServicesList';
import { AuthModal } from './components/AuthModal';
import { User, Service, Order } from './types';
import { apiUrl } from './services/api';

export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<string>('new-order');
  const [services, setServices] = useState<Service[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isDepositOpen, setIsDepositOpen] = useState<boolean>(false);
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [currency, setCurrency] = useState<'USD' | 'KHR'>(() => {
    return (localStorage.getItem('spanel_currency') as 'USD' | 'KHR') || 'USD';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('spanel_theme') as 'light' | 'dark') || 'light';
  });
  const [isRefreshingBalance, setIsRefreshingBalance] = useState<boolean>(false);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    localStorage.setItem('spanel_theme', theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  useEffect(() => {
    // Check URL path on mount and on history navigation
    const checkLocation = () => {
      const path = window.location.pathname;
      if (path === '/admin' || path === '/admin/') {
        setActiveTab('admin');
      } else if (path === '/services' || path === '/services/') {
        setActiveTab('services');
      }
    };
    checkLocation();
    window.addEventListener('popstate', checkLocation);
    return () => window.removeEventListener('popstate', checkLocation);
  }, []);

  useEffect(() => {
    // Check existing valid JWT token
    const token = localStorage.getItem('token');
    if (token) {
      fetchCurrentUser();
    }
    fetchServices();
  }, []);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    if (tab === 'admin') {
      if (window.location.pathname !== '/admin') {
        window.history.pushState(null, '', '/admin');
      }
    } else if (tab === 'services') {
      if (window.location.pathname !== '/services') {
        window.history.pushState(null, '', '/services');
      }
    } else {
      if (window.location.pathname === '/admin' || window.location.pathname === '/services') {
        window.history.pushState(null, '', '/');
      }
    }
  };

  const handleToggleCurrency = (newCur: 'USD' | 'KHR') => {
    setCurrency(newCur);
    localStorage.setItem('spanel_currency', newCur);
  };

  const handleRefreshBalance = async () => {
    setIsRefreshingBalance(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setIsRefreshingBalance(false);
        return;
      }
      const res = await fetch(apiUrl('/api/user/wallet-balance'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.balanceUSD !== undefined) {
        setCurrentUser((prev) => (prev ? { ...prev, balance: data.balanceUSD } : null));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => {
        setIsRefreshingBalance(false);
      }, 350); // visual feedback micro-animation
    }
  };

  const fetchCurrentUser = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const res = await fetch(apiUrl('/api/auth/me'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setCurrentUser(data.user);
        fetchOrders();
      } else {
        localStorage.removeItem('token');
        setCurrentUser(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchServices = async () => {
    try {
      const res = await fetch(apiUrl('/api/services'));
      const data = await res.json();
      if (res.ok) {
        setServices(data.services || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchOrders = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const res = await fetch(apiUrl('/api/orders'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setOrders(data.orders || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCancelOrder = async (id: string) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl(`/api/orders/${id}/cancel`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchCurrentUser();
        fetchOrders();
      } else {
        const data = await res.json();
        alert(data.error);
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setCurrentUser(null);
    setOrders([]);
    setIsAuthOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900 dark:bg-[#0f172a] dark:text-slate-100 transition-colors duration-200">
      {/* Navigation Bar */}
      <Navbar
        currentUser={currentUser}
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onOpenDeposit={() => {
          if (!currentUser) {
            setIsAuthOpen(true);
          } else {
            setIsDepositOpen(true);
          }
        }}
        onOpenAuth={() => setIsAuthOpen(true)}
        onLogout={handleLogout}
        onRefreshUser={handleRefreshBalance}
        currency={currency}
        onToggleCurrency={handleToggleCurrency}
        isRefreshingBalance={isRefreshingBalance}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Main View Router */}
      <main className="flex-1 pb-16">
        {(activeTab === 'new-order' || activeTab === 'new-campaign') && (
          <NewOrder
            currentUser={currentUser}
            currency={currency}
            onUpdateUserBalance={(newBalance) => {
              setCurrentUser((prev) => (prev ? { ...prev, balance: newBalance } : null));
            }}
            onOrderSuccess={(_deducted, newBalance) => {
              setPreselectedServiceId(undefined);
              if (typeof newBalance === 'number') {
                setCurrentUser((prev) => (prev ? { ...prev, balance: newBalance } : null));
              } else {
                fetchCurrentUser();
              }
              fetchOrders();
            }}
            onOpenDeposit={() => setIsDepositOpen(true)}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}

        {activeTab === 'services' && (
          <ServicesList
            services={services}
            currency={currency}
            onSelectService={(serviceId) => {
              setPreselectedServiceId(serviceId);
              handleTabChange('new-campaign');
            }}
          />
        )}

        {(activeTab === 'orders' || activeTab === 'my-campaigns' || activeTab === 'campaigns') && (
          <NewOrder
            currentUser={currentUser}
            currency={currency}
            onUpdateUserBalance={(newBalance) => {
              setCurrentUser((prev) => (prev ? { ...prev, balance: newBalance } : null));
            }}
            onOrderSuccess={(_deducted, newBalance) => {
              if (typeof newBalance === 'number') {
                setCurrentUser((prev) => (prev ? { ...prev, balance: newBalance } : null));
              } else {
                fetchCurrentUser();
              }
            }}
            onOpenDeposit={() => setIsDepositOpen(true)}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}

        {activeTab === 'deposit' && (
          <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">
            <DepositModal
              isOpen={true}
              onClose={() => handleTabChange('new-order')}
              onDepositSuccess={() => {
                fetchCurrentUser();
                fetchOrders();
              }}
              currency={currency}
              onCurrencyChange={handleToggleCurrency}
            />
          </div>
        )}

        {activeTab === 'fb-report' && (
          <ReportingCases
            currentUser={currentUser}
            onOpenDeposit={() => setIsDepositOpen(true)}
            onOpenAuth={() => setIsAuthOpen(true)}
            onRefreshUser={fetchCurrentUser}
          />
        )}

        {activeTab === 'tickets' && <SupportTickets currentUser={currentUser} />}

        {activeTab === 'api-docs' && (
          <ApiDocs currentUser={currentUser} onRefreshUser={fetchCurrentUser} />
        )}

        {activeTab === 'admin' && (
          currentUser?.role?.toUpperCase() === 'ADMIN' ? (
            <AdminDashboard />
          ) : (
            <div className="max-w-xl mx-auto py-16 px-4 text-center">
              <div className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  {currentUser ? 'Admin Access Required' : 'Administrator Sign In Required'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  {currentUser
                    ? 'This section is restricted to administrative staff only. Your account does not have administrator privileges.'
                    : 'Please sign in with your administrator credentials to access the Backoffice & Approvals dashboard.'}
                </p>
                <div className="pt-2 flex justify-center gap-3">
                  <button
                    onClick={() => handleTabChange('new-order')}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                  >
                    Return to Store
                  </button>
                  {!currentUser && (
                    <button
                      onClick={() => setIsAuthOpen(true)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 text-xs text-center font-mono transition-colors">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-slate-700 dark:text-slate-300 font-medium">PROJECT S-PANEL © 2026 • High-Speed SMM Automation Architecture</span>
          <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="text-slate-900 dark:text-white font-semibold">● Cloudflare Protected</span>
            <span>ACID Concurrency Locking</span>
            <span>Bakong KHQR Integrated</span>
          </div>
        </div>
      </footer>

      {/* Floating Modals */}
      <DepositModal
        isOpen={isDepositOpen}
        onClose={() => setIsDepositOpen(false)}
        onDepositSuccess={() => {
          fetchCurrentUser();
          fetchOrders();
        }}
        currency={currency}
        onCurrencyChange={handleToggleCurrency}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          fetchCurrentUser();
          fetchOrders();
        }}
      />
    </div>
  );
}

export default App;
