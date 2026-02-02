import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Cell
} from 'recharts';
import {
  ShieldAlert, UserPlus, BarChart3,
  MessageSquare, ChevronRight, ShieldCheck, User,
  TrendingUp, Building2, Landmark, Fingerprint, Globe, ExternalLink
} from 'lucide-react';

// Firebase Imports
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, query, addDoc, writeBatch, getDocs } from 'firebase/firestore';

// --- CONFIGURATION & CONSTANTS ---
const BANKS = ['SBI', 'HDFC', 'ICICI', 'Axis', 'PNB', 'Kotak', 'IndusInd', 'Yes Bank'];
const RISK_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

const apiKey = "";

// Firebase Configuration from Environment
const getFirebaseConfig = () => {
  try {
    return JSON.parse(__firebase_config);
  } catch (e) {
    console.warn("Firebase config missing, using mock values for development.");
    return {
      apiKey: "mock", authDomain: "mock", projectId: "mock", storageBucket: "mock", messagingSenderId: "mock", appId: "mock"
    };
  }
};

const firebaseConfig = getFirebaseConfig();
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'insightx-corporate';

const App = () => {
  const [activeTab, setActiveTab] = useState('data-entry');
  const [user, setUser] = useState(null);
  const [data, setData] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const [formData, setFormData] = useState({
    user_name: '',
    amount_inr: '',
    sender_bank: 'SBI',
    receiver_bank: 'HDFC',
    risk_factor: 'Low',
    transaction_status: 'SUCCESS'
  });

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: "Secure InsightX Terminal online. Connected to Google Cloud Intelligence for real-time compliance grounding.",
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) { console.error("Auth failed:", error); }
    };
    initAuth();
    const unsubscribeAuth = onAuthStateChanged(auth, setUser);
    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!user || firebaseConfig.apiKey === "mock") return;
    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'transactions'));
    const unsubscribeData = onSnapshot(q, (snapshot) => {
      const items = [];
      snapshot.forEach((doc) => items.push({ ...doc.data(), id: doc.id }));
      setData(items);
    }, (error) => console.error("Firestore Error:", error));
    return () => unsubscribeData();
  }, [user]);

  const wipeData = async () => {
    if (!window.confirm("Action Required: Confirm permanent deletion of all ledger records?")) return;
    setIsProcessing(true);
    try {
      const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'transactions'));
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      snapshot.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    } catch (err) {
      console.error("Wipe failed:", err);
    } finally {
      setIsProcessing(false);
    }
  };

  const addManualTransaction = async (e) => {
    e.preventDefault();
    if (!formData.user_name || !formData.amount_inr) return;

    setIsProcessing(true);
    const newTxn = {
      ...formData,
      transaction_id: `TXN-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      amount_inr: Number(formData.amount_inr)
    };

    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'transactions'), newTxn);
      setFormData(prev => ({ ...prev, user_name: '', amount_inr: '' }));
    } catch (err) {
      console.error("Submission error:", err);
    } finally {
      setIsProcessing(false);
    }
  };

  const stats = useMemo(() => {
    if (!data.length) return null;
    const total = data.length;
    return {
      total,
      success_rate: ((data.filter(d => d.transaction_status === 'SUCCESS').length / total) * 100).toFixed(1) + '%',
      high_risk_count: data.filter(d => d.risk_factor === 'High' || d.risk_factor === 'Critical').length,
      volume: data.reduce((sum, d) => sum + Number(d.amount_inr), 0),
      by_risk: RISK_LEVELS.map(r => ({ name: r, count: data.filter(d => d.risk_factor === r).length })),
    };
  }, [data]);

  const handleAIQuery = async (e) => {
    if (e) e.preventDefault();
    const queryStr = chatInput;
    if (!queryStr.trim()) return;

    const newMessages = [...messages, { role: 'user', content: queryStr }];
    setMessages(newMessages);
    setChatInput('');
    setIsTyping(true);
    setActiveTab('chat');

    const systemPrompt = `You are a Corporate Risk Analysis Engine with Google Search grounding. 
    Current Session Data: ${JSON.stringify(stats)}. 
    Instructions: Provide professional risk summaries. When discussing banks or financial regulations, use the integrated Google Search tool to find the latest real-world news or compliance updates. Use terminology like 'liquidity', 'exposure', and 'compliance'.`;

    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: newMessages.map(m => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }]
          })),
          systemInstruction: { parts: [{ text: systemPrompt }] },
          tools: [{ "google_search": {} }]
        })
      });

      const result = await response.json();
      const candidate = result.candidates?.[0];
      const text = candidate?.content?.parts?.[0]?.text;
      const sources = candidate?.groundingMetadata?.groundingAttributions?.map(a => ({
        uri: a.web?.uri,
        title: a.web?.title
      })) || [];

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: text || "Communication timeout with core engine.",
        sources: sources
      }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: "Gateway offline." }]);
    } finally {
      setIsTyping(false);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="flex h-screen bg-[#0a0f1c] text-slate-300 font-sans selection:bg-blue-500/30">
      {/* Professional Sidebar */}
      <aside className="w-72 border-r border-white/5 bg-[#0f172a] flex flex-col z-50">
        <div className="p-8">
          <div className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Fingerprint className="text-white" size={22} />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white leading-none">INSIGHT<span className="text-blue-500">X</span></h1>
              <div className="text-[8px] font-bold text-slate-500 uppercase tracking-[0.2em] mt-1 text-nowrap">Cloud Intelligence</div>
            </div>
          </div>

          <nav className="space-y-1.5">
            <SidebarBtn icon={<UserPlus size={16} />} label="Transaction Entry" active={activeTab === 'data-entry'} onClick={() => setActiveTab('data-entry')} />
            <SidebarBtn icon={<BarChart3 size={16} />} label="Risk Intelligence" active={activeTab === 'dashboard'} disabled={!data.length} onClick={() => setActiveTab('dashboard')} />
            <SidebarBtn icon={<MessageSquare size={16} />} label="AI Risk Advisory" active={activeTab === 'chat'} disabled={!data.length} onClick={() => setActiveTab('chat')} />
          </nav>
        </div>

        <div className="mt-auto p-8 border-t border-white/5 space-y-4">
          <div className="flex items-center gap-2 px-2 py-1 bg-blue-500/5 rounded border border-blue-500/10">
            <Globe size={10} className="text-blue-500 animate-pulse" />
            <span className="text-[8px] font-bold uppercase text-blue-400">Google Cloud Grounding Active</span>
          </div>
          <button onClick={wipeData} className="w-full py-3 border border-slate-700 text-slate-500 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-rose-900/20 hover:text-rose-400 hover:border-rose-900/50 transition-all">
            Reset Environment
          </button>
        </div>
      </aside>

      {/* Main Framework */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-16 border-b border-white/5 px-8 flex items-center justify-between bg-[#0f172a]/80 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <div className={`w-1.5 h-1.5 rounded-full ${data.length > 0 ? 'bg-blue-500 shadow-[0_0_8px_#3b82f6]' : 'bg-slate-700'}`} />
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              System Status: <span className="text-slate-200">{data.length > 0 ? 'Operational - Live Analysis' : 'Ready'}</span>
            </span>
          </div>
          {data.length > 0 && stats && (
            <div className="flex items-center gap-8">
              <HeaderStat icon={<TrendingUp size={14} />} value={`₹${stats.volume.toLocaleString()}`} label="Exposure" />
              <HeaderStat icon={<ShieldAlert size={14} />} value={stats.high_risk_count.toString()} label="Anomalies" />
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar bg-[#0a0f1c]">
          {activeTab === 'data-entry' && (
            <div className="max-w-7xl mx-auto grid grid-cols-1 xl:grid-cols-12 gap-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="xl:col-span-4 space-y-6">
                <div className="bg-slate-900/40 border border-white/5 p-8 rounded-2xl shadow-xl">
                  <h2 className="text-xl font-bold text-white mb-2">Record Entry</h2>
                  <p className="text-slate-500 text-xs mb-8">Standard transaction logging for compliance verification.</p>

                  <form onSubmit={addManualTransaction} className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Beneficiary Name</label>
                      <div className="relative">
                        <User size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" />
                        <input
                          value={formData.user_name}
                          onChange={e => setFormData({ ...formData, user_name: e.target.value })}
                          placeholder="Full Legal Name"
                          className="w-full bg-[#0a0f1c] border border-slate-800 p-3.5 pl-11 rounded-lg text-sm outline-none focus:border-blue-500/50 transition-all text-white placeholder:text-slate-700"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Amount (INR)</label>
                        <input
                          type="number"
                          value={formData.amount_inr}
                          onChange={e => setFormData({ ...formData, amount_inr: e.target.value })}
                          className="w-full bg-[#0a0f1c] border border-slate-800 p-3.5 rounded-lg text-sm outline-none focus:border-blue-500/50 text-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Risk Level</label>
                        <select
                          value={formData.risk_factor}
                          onChange={e => setFormData({ ...formData, risk_factor: e.target.value })}
                          className="w-full bg-[#0a0f1c] border border-slate-800 p-3.5 rounded-lg text-sm outline-none focus:border-blue-500/50 text-white appearance-none"
                        >
                          {RISK_LEVELS.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Institution Chain</label>
                        <div className="flex gap-2">
                          <select
                            value={formData.sender_bank}
                            onChange={e => setFormData({ ...formData, sender_bank: e.target.value })}
                            className="flex-1 bg-[#0a0f1c] border border-slate-800 p-3 rounded-lg text-[11px] text-white outline-none"
                          >
                            {BANKS.map(b => <option key={b} value={b}>{b}</option>)}
                          </select>
                          <div className="flex items-center text-slate-600"><ChevronRight size={14} /></div>
                          <select
                            value={formData.receiver_bank}
                            onChange={e => setFormData({ ...formData, receiver_bank: e.target.value })}
                            className="flex-1 bg-[#0a0f1c] border border-slate-800 p-3 rounded-lg text-[11px] text-white outline-none"
                          >
                            {BANKS.map(b => <option key={b} value={b}>{b}</option>)}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4">
                      <button
                        type="submit"
                        disabled={isProcessing || !formData.user_name}
                        className="w-full py-4 bg-blue-600 text-white rounded-lg font-bold text-xs uppercase tracking-widest shadow-lg shadow-blue-600/10 hover:bg-blue-500 transition-all active:scale-[0.98] disabled:opacity-20"
                      >
                        {isProcessing ? 'Processing...' : 'Authorize Transaction'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              <div className="xl:col-span-8 space-y-4">
                <div className="bg-[#0f172a] border border-white/5 rounded-2xl overflow-hidden shadow-2xl">
                  <div className="px-6 py-4 border-b border-white/5 bg-slate-900/50 flex justify-between items-center">
                    <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Live Transaction Registry</h3>
                    <div className="text-[10px] text-slate-600 font-mono">SECURE_ENV_v4.2</div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-950/50 text-slate-500">
                        <tr>
                          <th className="px-6 py-4 font-bold uppercase tracking-tighter">Beneficiary/ID</th>
                          <th className="px-6 py-4 font-bold uppercase tracking-tighter">Routing</th>
                          <th className="px-6 py-4 font-bold uppercase tracking-tighter">Exposure</th>
                          <th className="px-6 py-4 font-bold uppercase tracking-tighter text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {data.length === 0 ? (
                          <tr><td colSpan="4" className="px-6 py-32 text-center text-slate-700 text-xs italic">System idle. Awaiting registry entries.</td></tr>
                        ) : (
                          data.map(row => (
                            <tr key={row.id} className="hover:bg-blue-500/[0.02] transition-colors group">
                              <td className="px-6 py-4">
                                <div className="font-bold text-slate-200">{row.user_name}</div>
                                <div className="text-[9px] text-slate-600 font-mono mt-0.5">{row.transaction_id}</div>
                              </td>
                              <td className="px-6 py-4 text-slate-400">
                                <div className="flex items-center gap-2">
                                  <Building2 size={10} className="text-slate-600" />
                                  <span>{row.sender_bank}</span>
                                  <span className="text-slate-700">→</span>
                                  <span>{row.receiver_bank}</span>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <div className={`w-1 h-3 rounded-full ${row.risk_factor === 'Low' ? 'bg-emerald-500' :
                                      row.risk_factor === 'Medium' ? 'bg-yellow-500' :
                                        'bg-rose-500'
                                    }`} />
                                  <span className="font-bold text-slate-300">₹{row.amount_inr.toLocaleString()}</span>
                                </div>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${row.transaction_status === 'SUCCESS'
                                    ? 'border-emerald-500/20 text-emerald-500 bg-emerald-500/5'
                                    : 'border-rose-500/20 text-rose-500 bg-rose-500/5'
                                  }`}>
                                  {row.transaction_status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'dashboard' && stats && (
            <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in duration-500">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <DashboardStat label="System Integrity" value={stats.success_rate} sub="Success Confidence" />
                <DashboardStat label="Flagged anomalies" value={stats.high_risk_count.toString()} sub="Escalation Required" warn={stats.high_risk_count > 0} />
                <DashboardStat label="Settlement Volume" value={`₹${stats.volume.toLocaleString()}`} sub="Gross Managed Assets" />
              </div>

              <div className="bg-[#0f172a] border border-white/5 p-10 rounded-2xl shadow-xl">
                <h4 className="text-xs font-bold text-slate-400 mb-10 flex items-center gap-2 uppercase tracking-[0.2em]">
                  Risk Classification Matrix
                </h4>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.by_risk}>
                      <XAxis dataKey="name" stroke="#475569" fontSize={10} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: 'rgba(255,255,255,0.02)' }} contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #ffffff10', borderRadius: '8px', fontSize: '10px' }} />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} barSize={60}>
                        {stats.by_risk.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={
                            entry.name === 'Low' ? '#10b981' :
                              entry.name === 'Medium' ? '#f59e0b' :
                                '#ef4444'
                          } />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="max-w-4xl mx-auto h-[calc(100vh-240px)] flex flex-col bg-[#0f172a] border border-white/5 rounded-2xl overflow-hidden shadow-2xl">
              <div className="flex-1 overflow-y-auto p-10 space-y-6 custom-scrollbar bg-slate-900/20">
                {messages.map((msg, idx) => (
                  <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] p-5 rounded-xl ${msg.role === 'user' ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-800/80 text-slate-200 border border-white/5'}`}>
                      <div className="text-[8px] font-bold uppercase tracking-widest mb-1.5 opacity-50">{msg.role === 'user' ? 'Risk Officer' : 'InsightX Advisory'}</div>
                      <div className="text-sm leading-relaxed whitespace-pre-wrap font-medium">{msg.content}</div>
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-white/10">
                          <div className="text-[8px] font-black uppercase text-slate-500 mb-2">Grounding Sources</div>
                          <div className="flex flex-wrap gap-2">
                            {msg.sources.map((s, i) => (
                              <a key={i} href={s.uri} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-2 py-1 bg-slate-900 rounded border border-white/5 text-[9px] hover:border-blue-500/50 transition-colors">
                                <Globe size={10} className="text-blue-500" />
                                <span className="truncate max-w-[150px]">{s.title || 'Reference'}</span>
                                <ExternalLink size={8} className="text-slate-600" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {isTyping && <div className="text-[10px] font-bold text-blue-400 animate-pulse tracking-widest uppercase">Querying Google Cloud Intelligence...</div>}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={handleAIQuery} className="p-6 bg-slate-950/50 border-t border-white/5">
                <div className="flex gap-3 items-center bg-slate-900 p-1.5 rounded-xl border border-white/5 shadow-inner">
                  <input
                    value={chatInput}
                    onChange={e => setChatInput(e.target.value)}
                    placeholder="Search for news or query risk parameters..."
                    className="flex-1 bg-transparent px-5 py-3 outline-none text-sm text-slate-200"
                  />
                  <button className="h-11 w-11 bg-blue-600 text-white rounded-lg flex items-center justify-center hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/20">
                    <ChevronRight size={20} />
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

// --- CORPORATE HELPERS ---
const SidebarBtn = ({ icon, label, active, onClick, disabled }) => (
  <button onClick={onClick} disabled={disabled} className={`w-full flex items-center gap-4 px-5 py-3.5 rounded-lg transition-all ${disabled ? 'opacity-10 cursor-not-allowed' : active ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 hover:bg-white/5 hover:text-slate-300'}`}>
    {icon} <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
  </button>
);

const HeaderStat = ({ icon, value, label }) => (
  <div className="flex items-center gap-3">
    <div className="p-2 bg-white/5 rounded text-slate-500 border border-white/5">{icon}</div>
    <div>
      <div className="text-xs font-bold text-white leading-none">{value}</div>
      <div className="text-[8px] font-bold text-slate-600 uppercase tracking-tighter mt-0.5">{label}</div>
    </div>
  </div>
);

const DashboardStat = ({ label, value, sub, warn }) => (
  <div className={`p-8 rounded-2xl border ${warn ? 'bg-rose-500/5 border-rose-500/20' : 'bg-slate-900/40 border-white/5'} shadow-lg`}>
    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.1em] mb-4">{label}</div>
    <div className={`text-3xl font-bold mb-1 tracking-tight ${warn ? 'text-rose-500' : 'text-white'}`}>{value}</div>
    <div className="text-[9px] font-medium text-slate-600 uppercase">{sub}</div>
  </div>
);

export default App;
