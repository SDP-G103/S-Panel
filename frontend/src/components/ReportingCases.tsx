import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  UserCheck,
  AlertTriangle,
  Scale,
  Plus,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  FileText,
  Search,
  ArrowRight,
  Info,
  RefreshCw,
  FolderOpen,
  Link as LinkIcon,
  X,
} from 'lucide-react';
import { ReportingCase, MetaReportingGuide, User } from '../types';
import { apiUrl } from '../services/api';

interface ReportingCasesProps {
  currentUser: User | null;
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
  onRefreshUser: () => void;
}

export const ReportingCases: React.FC<ReportingCasesProps> = ({
  currentUser,
  onOpenDeposit,
  onOpenAuth,
  onRefreshUser,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'cases'>('cases');
  const [selectedService, setSelectedService] = useState<'impersonation' | 'policy_violation' | 'intellectual_property'>('impersonation');
  const [cases, setCases] = useState<ReportingCase[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCase, setSelectedCase] = useState<ReportingCase | null>(null);
  const [selectedMetaGuide, setSelectedMetaGuide] = useState<MetaReportingGuide | null>(null);

  // Form State
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [impersonatedEntity, setImpersonatedEntity] = useState('');
  const [violationCategory, setViolationCategory] = useState('Scam / Financial Fraud');
  const [infringementType, setInfringementType] = useState<'copyright' | 'trademark'>('copyright');
  const [originalWorkUrl, setOriginalWorkUrl] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [evidenceDesc, setEvidenceDesc] = useState('');

  // Additional Evidence inside modal
  const [newEvidenceUrl, setNewEvidenceUrl] = useState('');
  const [newEvidenceDesc, setNewEvidenceDesc] = useState('');
  const [addingEvidence, setAddingEvidence] = useState(false);
  const [isUnderDevModalOpen, setIsUnderDevModalOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const token = localStorage.getItem('token');

  useEffect(() => {
    fetchCases();
  }, []);

  const fetchCases = async () => {
    if (!token) return;
    try {
      const res = await fetch(apiUrl('/api/reporting/cases'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setCases(data.cases || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCaseDetail = async (id: string) => {
    try {
      const res = await fetch(apiUrl(`/api/reporting/cases/${id}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setSelectedCase(data?.case || data?.data?.case || data);
        setSelectedMetaGuide(data?.metaGuide || data?.data?.metaGuide);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUnderDevModalOpen(true);
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !newEvidenceUrl.trim()) return;

    setAddingEvidence(true);
    try {
      const res = await fetch(apiUrl(`/api/reporting/cases/${selectedCase.id}/evidence`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          evidenceType: 'url',
          secureStorageKey: newEvidenceUrl.trim(),
          description: newEvidenceDesc.trim() || 'Supplemental evidence URL',
        }),
      });

      if (res.ok) {
        setNewEvidenceUrl('');
        setNewEvidenceDesc('');
        fetchCaseDetail(selectedCase.id);
        fetchCases();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAddingEvidence(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'submitted':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium badge-pending">
            <Clock className="w-3 h-3" />
            Submitted
          </span>
        );
      case 'under_review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium badge-progress">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
            Under Review
          </span>
        );
      case 'action_required':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <AlertTriangle className="w-3 h-3" />
            Action Required
          </span>
        );
      case 'referred_to_meta':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30">
            <ExternalLink className="w-3 h-3" />
            Referred to Meta
          </span>
        );
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium badge-completed">
            <CheckCircle2 className="w-3 h-3" />
            Resolved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium badge-canceled">
            <XCircle className="w-3 h-3" />
            Rejected
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  const filteredCases = cases.filter((c) => {
    const matchesStatus = filterStatus === 'all' || c.status === filterStatus;
    const matchesSearch =
      searchQuery === '' ||
      c.caseNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.targetUrl.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Title & Slogan */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
              MODULE FB-REPORT
            </span>
            <h1 className="text-2xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-slate-900 dark:text-white" />
              Facebook Page Reporting & Case Management
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Structured evidence management, case docket preparation, and guided referral to official Meta reporting channels.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('create')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'create'
                ? 'btn-primary font-bold shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Plus className="w-4 h-4" />
            New Report Case
          </button>

          <button
            onClick={() => setActiveTab('cases')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'cases'
                ? 'btn-primary font-bold shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            My Cases ({cases.length})
          </button>
        </div>
      </div>

      {/* Prominent Feature Under Development Banner & Status Badge */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <span className="text-sm font-bold text-slate-900 dark:text-white block">
                ប្រព័ន្ធគ្រប់គ្រងសំណុំរឿងរាយការណ៍ Facebook (FB Case Reporting Module)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                Automated Evidence Docketing & Meta Policy Referral System
              </span>
            </div>
          </div>

          <span className="self-start sm:self-auto px-3 py-1 rounded-full text-xs font-mono font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 inline-flex items-center gap-1.5 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            មុខងារនេះកំពុងស្ថិតក្រោមការអភិវឌ្ឍន៍ (Feature Under Development) - សូមរង់ចាំ / Please wait
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/60 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1">
          <p className="flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
            <span>មុខងារប្រមូលភស្តុតាង និងបញ្ជូនសំណុំរឿងស្វ័យប្រវត្តិកំពុងស្ថិតក្រោមការ Upgrade ទៅកាន់ប្រព័ន្ធ API កំណែថ្មី ដើម្បីអនុលោមតាមគោលការណ៍សុវត្ថិភាពរបស់ Meta។ ការបញ្ជូនពាក្យស្នើសុំថ្មីត្រូវបានផ្អាកដំណើរការជាបណ្ដោះអាសន្ន។</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Automated evidence docketing and submission flows are temporarily disabled while our engineering team conducts scheduled architecture upgrades.
          </p>
        </div>
      </div>

      {/* Meta Compliance Disclaimer */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs flex items-start gap-3 shadow-xs">
        <Info className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-bold text-slate-900 dark:text-white block">Meta / Facebook Platform Policy Compliance Notice:</span>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
            Project S-Panel is a case docket & technical evidence organization tool. Decisions regarding content removal, page takedown, or penalties are made strictly and independently by Meta/Facebook. S-Panel does not operate bot farms, mass-reporting automation, or guarantee content removal.
          </p>
        </div>
      </div>

      {/* VIEW: CREATE NEW CASE */}
      {activeTab === 'create' && (
        <div className="space-y-6">
          {/* Service Selector Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Service A */}
            <div
              onClick={() => setSelectedService('impersonation')}
              className={`p-5 rounded-xl cursor-pointer border transition-all ${
                selectedService === 'impersonation'
                  ? 'bg-cyan-500/10 border-cyan-500/40 shadow-md ring-1 ring-cyan-500/30'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
              }`}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Service A: Impersonation</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                For fake pages impersonating an individual public figure, registered brand, or institutional entity.
              </p>
            </div>

            {/* Service B */}
            <div
              onClick={() => setSelectedService('policy_violation')}
              className={`p-5 rounded-xl cursor-pointer border transition-all ${
                selectedService === 'policy_violation'
                  ? 'bg-amber-500/10 border-amber-500/40 shadow-md ring-1 ring-amber-500/30'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
              }`}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Service B: Policy Violation</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                For pages engaged in financial fraud, phishing scams, hate speech, or prohibited adult/counterfeit sales.
              </p>
            </div>

            {/* Service C */}
            <div
              onClick={() => setSelectedService('intellectual_property')}
              className={`p-5 rounded-xl cursor-pointer border transition-all ${
                selectedService === 'intellectual_property'
                  ? 'bg-purple-500/10 border-purple-500/40 shadow-md ring-1 ring-purple-500/30'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
              }`}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <Scale className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Service C: Intellectual Property</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                For verified rights owners or legal representatives reporting copyright or trademark infringements.
              </p>
            </div>
          </div>

          {/* Case Submission Form */}
          <form onSubmit={handleCreateCase} className="glass-panel p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
              <h2 className="text-lg font-bold font-heading text-slate-900 dark:text-white">
                Submit Case Docket —{' '}
                {selectedService === 'impersonation'
                  ? 'Impersonation Assistance'
                  : selectedService === 'policy_violation'
                  ? 'Policy Violation Assistance'
                  : 'Intellectual Property Claim'}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Fixed Case Review & Evidence Structuring Fee: $5.00
              </span>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 text-xs">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-xs">
                {successMsg}
              </div>
            )}

            {/* Target Page URL */}
            <div>
              <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                Target Facebook Page / Content URL *
              </label>
              <input
                type="url"
                required
                placeholder="https://www.facebook.com/target.page.id"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full glass-input px-4 py-2.5 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            {/* Dynamic Fields */}
            {selectedService === 'impersonation' && (
              <div>
                <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Name of Entity or Individual Impersonated *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ACLEDA Bank Plc or Ministry of Economy"
                  value={impersonatedEntity}
                  onChange={(e) => setImpersonatedEntity(e.target.value)}
                  className="w-full glass-input px-4 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            )}

            {selectedService === 'policy_violation' && (
              <div>
                <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Violation Category *
                </label>
                <select
                  value={violationCategory}
                  onChange={(e) => setViolationCategory(e.target.value)}
                  className="w-full glass-input px-4 py-2.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="Scam / Financial Fraud">Scam / Financial Fraud / Phishing</option>
                  <option value="Fake / Deceptive Business">Fake / Deceptive Business Identity</option>
                  <option value="Prohibited Goods Sales">Prohibited Goods / Illicit Narcotics / Firearms</option>
                  <option value="Harassment / Hate Speech">Severe Harassment / Targeted Hate Speech</option>
                  <option value="Explicit / Unauthorized Content">Explicit / Unauthorized Media</option>
                </select>
              </div>
            )}

            {selectedService === 'intellectual_property' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                    Infringement Type *
                  </label>
                  <select
                    value={infringementType}
                    onChange={(e) => setInfringementType(e.target.value as any)}
                    className="w-full glass-input px-4 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="copyright">Copyright (DMCA Protected Media / Artwork / Video)</option>
                    <option value="trademark">Trademark (Registered Brand Name / Logo Abuse)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                    Original Work / Registration URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://yourbrand.com/trademark-registration"
                    value={originalWorkUrl}
                    onChange={(e) => setOriginalWorkUrl(e.target.value)}
                    className="w-full glass-input px-4 py-2.5 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* Description */}
            <div>
              <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                Detailed Case Narrative / Explanation *
              </label>
              <textarea
                required
                rows={4}
                placeholder="Explain why this page violates Meta Community Standards, when the violation was noticed, and impact..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full glass-input px-4 py-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {/* Initial Evidence */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Primary Evidence Link (Screenshot or Cloud URL)
                </label>
                <input
                  type="url"
                  placeholder="https://drive.google.com/... or public image link"
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  className="w-full glass-input px-4 py-2.5 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
                  Evidence Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. Screenshot of fraudulent investment scheme message"
                  value={evidenceDesc}
                  onChange={(e) => setEvidenceDesc(e.target.value)}
                  className="w-full glass-input px-4 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Fee summary & submit */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                <span>Account Balance: </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  ${currentUser?.balance.toFixed(2) || '0.00'}
                </span>
                <span className="ml-3">Submission Fee: </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">$5.00</span>
              </div>

              <button
                type="button"
                onClick={() => setIsUnderDevModalOpen(true)}
                className="w-full sm:w-auto px-6 py-3 rounded-xl btn-primary font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>មុខងារកំពុងស្ថិតក្រោមការអភិវឌ្ឍន៍ • Feature Under Development</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW: CASES LIST & TRACKING */}
      {activeTab === 'cases' && (
        <div className="space-y-6">
          {/* Filters & Search */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 glass-panel p-4">
            <div className="flex items-center gap-1 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
              {[
                { label: 'All Cases', value: 'all' },
                { label: 'Submitted', value: 'submitted' },
                { label: 'Under Review', value: 'under_review' },
                { label: 'Action Required', value: 'action_required' },
                { label: 'Referred to Meta', value: 'referred_to_meta' },
                { label: 'Resolved', value: 'resolved' },
              ].map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setFilterStatus(tab.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    filterStatus === tab.value
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[260px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                placeholder="Search case # or target URL..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full glass-input pl-9 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Cases Table */}
          <div className="glass-panel overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-mono uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3.5 px-4">Case #</th>
                  <th className="py-3.5 px-4">Service Type</th>
                  <th className="py-3.5 px-4">Target URL</th>
                  <th className="py-3.5 px-4">Evidence</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Created</th>
                  <th className="py-3.5 px-4 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {filteredCases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                      No reporting cases found. Click "New Report Case" to submit your first case docket.
                    </td>
                  </tr>
                ) : (
                  filteredCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        {c.caseNumber}
                      </td>
                      <td className="py-3.5 px-4 capitalize font-medium text-slate-700 dark:text-slate-300">
                        {c.reportType.replace('_', ' ')}
                      </td>
                      <td className="py-3.5 px-4 max-w-[200px] truncate font-mono text-cyan-600 dark:text-cyan-400">
                        <a href={c.targetUrl} target="_blank" rel="noreferrer" className="hover:underline truncate block">
                          {c.targetUrl}
                        </a>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400">
                        {c._count?.evidence || 0} items
                      </td>
                      <td className="py-3.5 px-4">{getStatusBadge(c.status)}</td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => fetchCaseDetail(c.id)}
                          className="px-3 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 text-xs font-semibold"
                        >
                          View Dossier
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CASE DOSSIER MODAL */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 my-8 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span className="text-[10px] font-mono font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-widest block">
                  CASE DOSSIER
                </span>
                <h2 className="text-xl font-bold font-mono text-slate-900 dark:text-white flex items-center gap-2">
                  {selectedCase.caseNumber}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                {getStatusBadge(selectedCase.status)}
                <button
                  onClick={() => setSelectedCase(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Official Meta Escalation Route Card */}
            {selectedMetaGuide && (
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300 font-mono flex items-center gap-1.5">
                    <ExternalLink className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                    Official Meta Escalation Channel
                  </span>
                  <a
                    href={selectedMetaGuide.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm transition-all"
                  >
                    Open Meta Portal
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="text-xs text-slate-900 dark:text-white font-semibold">
                  {selectedMetaGuide.channelName}
                </div>
                <p className="text-[11px] text-blue-800/80 dark:text-blue-200/80">
                  {selectedMetaGuide.guidanceText}
                </p>
              </div>
            )}

            {/* Case Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                <span className="text-slate-500 dark:text-slate-400 block">Report Category</span>
                <span className="text-slate-900 dark:text-white capitalize font-semibold">
                  {selectedCase.reportType.replace('_', ' ')}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 truncate">
                <span className="text-slate-500 dark:text-slate-400 block">Target Page URL</span>
                <a
                  href={selectedCase.targetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-600 dark:text-cyan-400 hover:underline truncate block"
                >
                  {selectedCase.targetUrl}
                </a>
              </div>

              {selectedCase.impersonatedEntity && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                  <span className="text-slate-500 dark:text-slate-400 block">Impersonated Entity</span>
                  <span className="text-slate-800 dark:text-slate-200">{selectedCase.impersonatedEntity}</span>
                </div>
              )}

              {selectedCase.violationCategory && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                  <span className="text-slate-500 dark:text-slate-400 block">Violation Reason</span>
                  <span className="text-slate-800 dark:text-slate-200">{selectedCase.violationCategory}</span>
                </div>
              )}
            </div>

            {/* Narrative */}
            <div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Case Description & Narrative
              </span>
              <p className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {selectedCase.description}
              </p>
            </div>

            {/* Evidence Repository */}
            <div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
                Attached Evidence Files & URLs ({selectedCase.evidence?.length || 0})
              </span>
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {selectedCase.evidence && selectedCase.evidence.length > 0 ? (
                  selectedCase.evidence.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-xs font-mono"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <LinkIcon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
                        <span className="text-slate-700 dark:text-slate-300 truncate">{ev.description || ev.secureStorageKey}</span>
                      </div>
                      <a
                        href={ev.secureStorageKey}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 text-[11px] flex-shrink-0 ml-2"
                      >
                        View Source
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500">No evidence attached yet.</p>
                )}
              </div>

              {/* Add Supplemental Evidence Form */}
              <form onSubmit={handleAddEvidence} className="mt-3 flex gap-2">
                <input
                  required
                  placeholder="Paste additional evidence URL..."
                  value={newEvidenceUrl}
                  onChange={(e) => setNewEvidenceUrl(e.target.value)}
                  className="flex-1 glass-input px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={addingEvidence}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 text-xs font-semibold whitespace-nowrap"
                >
                  {addingEvidence ? 'Saving...' : '+ Add Evidence'}
                </button>
              </form>
            </div>

            {/* Timeline / Events History */}
            <div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
                Audit Timeline & Review Notes
              </span>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 max-h-44 overflow-y-auto space-y-2.5">
                {selectedCase.events?.map((ev) => (
                  <div key={ev.id} className="text-xs flex items-start gap-2">
                    <span className="text-cyan-600 dark:text-cyan-400 font-mono text-[10px] mt-0.5">•</span>
                    <div>
                      <div className="text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                        {ev.eventNote}
                      </div>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                        {new Date(ev.createdAt).toLocaleTimeString()} {new Date(ev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Feature Under Development Notice Modal */}
      {isUnderDevModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 flex items-center justify-center font-bold">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm font-heading">
                    Feature Under Development
                  </h3>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    Module FB-Report Architecture
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUnderDevModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-1.5">
                <span className="font-bold text-slate-900 dark:text-white block">
                  មុខងារនេះកំពុងស្ថិតក្រោមការអភិវឌ្ឍន៍ (Under Development)
                </span>
                <p>
                  ប្រព័ន្ធស្វ័យប្រវត្តិកម្មនៃការរៀបចំឯកសារភស្តុតាង និងការបញ្ជូនសំណុំរឿងទាក់ទងនឹង Facebook Page Report កំពុងត្រូវបានកែលម្អប្រព័ន្ធ (Undergoing Scheduled Upgrade & Security Audit)។
                </p>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                ដើម្បីធានាសុវត្ថិភាព និងភាពត្រឹមត្រូវនៃទិន្នន័យ ការដាក់ពាក្យស្នើសុំថ្មីនឹងបើកដំណើរការឡើងវិញនៅពេលដែលការអាប់ដេតត្រូវបានបញ្ចប់។ សូមអរគុណសម្រាប់ការយោគយល់!
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setIsUnderDevModalOpen(false)}
                className="px-5 py-2 rounded-xl btn-primary text-xs font-bold transition-all shadow-sm"
              >
                យល់ព្រម • Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
