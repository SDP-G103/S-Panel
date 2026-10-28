import React, { useState } from 'react';
import { Code, Copy, Key, Terminal, Check, RefreshCw } from 'lucide-react';
import { User } from '../types';
import { apiUrl, API_BASE_URL } from '../services/api';

interface ApiDocsProps {
  currentUser: User | null;
  onRefreshUser: () => void;
}

export const ApiDocs: React.FC<ApiDocsProps> = ({ currentUser, onRefreshUser }) => {
  const [copiedKey, setCopiedKey] = useState(false);
  const [activeCodeTab, setActiveCodeTab] = useState<'curl' | 'node' | 'python'>('curl');
  const [regenerating, setRegenerating] = useState(false);

  const apiKey = currentUser?.apiKey || 'YOUR_API_KEY_HERE';
  const apiEndpoint = `${API_BASE_URL}/api/v2`;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleRegenerateKey = async () => {
    if (!window.confirm('Regenerating will immediately invalidate your old API key. Proceed?')) return;
    setRegenerating(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl('/api/auth/api-key/regenerate'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onRefreshUser();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setRegenerating(false);
    }
  };

  const getCurlSnippet = (action: string) => {
    if (action === 'add') {
      return `curl -X POST ${apiEndpoint} \\
  -H "Content-Type: application/json" \\
  -d '{
    "key": "${apiKey}",
    "action": "add",
    "service": "SERVICE_UUID",
    "link": "https://t.me/yourchannel",
    "quantity": 1000
  }'`;
    }
    if (action === 'status') {
      return `curl -X POST ${apiEndpoint} \\
  -H "Content-Type: application/json" \\
  -d '{
    "key": "${apiKey}",
    "action": "status",
    "order": "ORDER_UUID"
  }'`;
    }
    return `curl -X POST ${apiEndpoint} \\
  -H "Content-Type: application/json" \\
  -d '{
    "key": "${apiKey}",
    "action": "${action}"
  }'`;
  };

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <Code className="w-7 h-7 text-blue-600 dark:text-cyan-400" />
          Standard SMM API v2 Documentation
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Automate orders, balance inquiries, and service synchronization using industry-standard SMM API v2 POST endpoints.
        </p>
      </div>

      {/* API Key Box */}
      <div className="glass-panel p-6 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider font-mono flex items-center gap-1.5">
            <Key className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
            Your Private SMM API Key
          </label>
          <button
            onClick={handleRegenerateKey}
            disabled={regenerating || !currentUser}
            className="text-xs text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white font-medium flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${regenerating ? 'animate-spin' : ''}`} />
            Regenerate Key
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            readOnly
            value={apiKey}
            className="w-full glass-input px-4 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700"
          />
          <button
            onClick={() => copyToClipboard(apiKey)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
          >
            {copiedKey ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copiedKey ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Endpoint URL */}
      <div className="glass-panel p-6 space-y-2">
        <span className="text-xs font-mono text-slate-500 dark:text-neutral-400 uppercase">HTTP POST Gateway URL:</span>
        <div className="p-3 rounded-xl bg-slate-900 text-slate-100 dark:bg-slate-950 dark:border-slate-800 border border-slate-800 font-mono text-sm">
          POST {apiEndpoint}
        </div>
      </div>

      {/* Action 1: Add Order */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="font-bold font-mono text-base text-slate-900 dark:text-white">1. Action: add (Place Order)</h3>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            HTTP POST
          </span>
        </div>

        <div className="space-y-2">
          <pre className="p-4 rounded-xl bg-slate-900 text-slate-200 dark:bg-slate-950 border border-slate-800 dark:border-slate-800 font-mono text-xs overflow-x-auto">
            {getCurlSnippet('add')}
          </pre>
          <span className="text-xs text-slate-500 dark:text-neutral-400 block">Response Example:</span>
          <pre className="p-3 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-emerald-400 font-mono text-xs">
            {`{ "order": "62d6934f-bc3e-486a-b738-760e45d8ade5" }`}
          </pre>
        </div>
      </div>

      {/* Action 2: Check Status */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="font-bold font-mono text-base text-slate-900 dark:text-white">2. Action: status (Check Status)</h3>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            HTTP POST
          </span>
        </div>

        <div className="space-y-2">
          <pre className="p-4 rounded-xl bg-slate-900 text-slate-200 dark:bg-slate-950 border border-slate-800 dark:border-slate-800 font-mono text-xs overflow-x-auto">
            {getCurlSnippet('status')}
          </pre>
          <span className="text-xs text-slate-500 dark:text-neutral-400 block">Response Example:</span>
          <pre className="p-3 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-emerald-400 font-mono text-xs">
            {`{
  "charge": "1.8000",
  "start_count": "150",
  "status": "In_Progress",
  "remains": "850",
  "currency": "USD"
}`}
          </pre>
        </div>
      </div>

      {/* Action 3: Services & Balance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel p-6 space-y-3">
          <h3 className="font-bold font-mono text-sm text-slate-900 dark:text-white">3. Action: services</h3>
          <pre className="p-3 rounded-xl bg-slate-900 text-slate-200 dark:bg-slate-950 border border-slate-800 dark:border-slate-800 font-mono text-xs overflow-x-auto">
            {getCurlSnippet('services')}
          </pre>
        </div>

        <div className="glass-panel p-6 space-y-3">
          <h3 className="font-bold font-mono text-sm text-slate-900 dark:text-white">4. Action: balance</h3>
          <pre className="p-3 rounded-xl bg-slate-900 text-slate-200 dark:bg-slate-950 border border-slate-800 dark:border-slate-800 font-mono text-xs overflow-x-auto">
            {getCurlSnippet('balance')}
          </pre>
        </div>
      </div>
    </div>
  );
};
