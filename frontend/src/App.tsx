import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { NewOrder } from './components/NewOrder';
import { OrdersList } from './components/OrdersList';
import { DepositModal } from './components/DepositModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ApiDocs } from './components/ApiDocs';
import { SupportTickets } from './components/SupportTickets';
import { ReportingCases } from './components/ReportingCases';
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
    // Check existing valid JWT token
    const token = localStorage.getItem('token');
    if (token) {
      fetchCurrentUser();
    }
    fetchServices();
  }, []);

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
        setActiveTab={setActiveTab}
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
        {activeTab === 'new-order' && (
          <NewOrder
            services={services}
            currentUser={currentUser}
            onOrderSuccess={() => {
              fetchCurrentUser();
              fetchOrders();
              setActiveTab('orders');
            }}
            onOpenDeposit={() => setIsDepositOpen(true)}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersList
            orders={orders}
            onRefresh={fetchOrders}
            onCancelOrder={handleCancelOrder}
          />
        )}

        {activeTab === 'deposit' && (
          <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">
            <DepositModal
              isOpen={true}
              onClose={() => setActiveTab('new-order')}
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

        {activeTab === 'admin' && currentUser?.role === 'admin' && <AdminDashboard />}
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
