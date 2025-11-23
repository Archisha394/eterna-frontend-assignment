"use client";
import React, { useState, useEffect, useReducer, useContext, useMemo, useCallback, useRef } from 'react';
import { 
  ArrowUp, 
  ArrowDown, 
  Search, 
  Filter, 
  MoreHorizontal, 
  ExternalLink, 
  Copy, 
  TrendingUp, 
  Activity, 
  Clock, 
  ShieldCheck, 
  Zap,
  X,
  Info,
  Sparkles,
  BrainCircuit,
  Bot,
  Globe,
  Twitter,
  Send,
  Lock,
  Flame,
  Menu,
  Wallet,
  Settings,
  Bell,
  Monitor,
  ChevronDown
} from 'lucide-react';

// --- GEMINI API INTEGRATION ---

const callGeminiAPI = async (prompt: string): Promise<string> => {
  const apiKey = ""; // Injected by runtime environment
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }]
  };

  const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) throw new Error(`API Error: ${response.status}`);

      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || "Analysis unavailable.";
    } catch (error) {
      if (attempt === 2) return "AI services are currently busy. Please try again later.";
      await delay(1000 * Math.pow(2, attempt)); 
    }
  }
  return "Failed to connect to AI service.";
};

// --- TYPES & INTERFACES ---

type TokenType = 'new' | 'final' | 'migrated';

interface Token {
  id: string;
  symbol: string;
  name: string;
  price: number;
  priceChange: number; 
  volume: number;
  marketCap: number;
  age: string; 
  liquidity: number;
  type: TokenType;
  transactions: number;
  holders: number;
  status: 'safe' | 'warning' | 'verified';
  imageUrl: string;
  socials: {
    website?: boolean;
    twitter?: boolean;
    telegram?: boolean;
  };
  devAction: 'holding' | 'sold' | 'buying';
  auditScore: number; // 0-100
  isLocked: boolean;
  isBurned: boolean;
}

interface AppState {
  tokens: Record<string, Token>;
  lists: {
    new: string[];
    final: string[];
    migrated: string[];
  };
  isLoading: boolean;
  error: string | null;
  sortConfig: {
    key: keyof Token;
    direction: 'asc' | 'desc';
  };
  filter: string;
  selectedTokenId: string | null;
  marketPulse: {
    text: string | null;
    isLoading: boolean;
    isOpen: boolean;
  };
}

type Action = 
  | { type: 'INIT_DATA'; payload: Token[] }
  | { type: 'UPDATE_PRICE'; payload: { id: string; price: number } }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_SORT'; payload: { key: keyof Token; direction: 'asc' | 'desc' } }
  | { type: 'SET_FILTER'; payload: string }
  | { type: 'SELECT_TOKEN'; payload: string | null }
  | { type: 'AI_PULSE_START' }
  | { type: 'AI_PULSE_SUCCESS'; payload: string }
  | { type: 'TOGGLE_AI_MODAL'; payload: boolean };

// --- MOCK DATA GENERATOR ---

const generateMockTokens = (count: number): Token[] => {
  const prefixes = ['PEPE', 'DOGE', 'ELON', 'MOON', 'SAFE', 'CAT', 'AI', 'GPT', 'ETH', 'SOL'];
  const suffixes = ['INU', 'BONK', 'VERSE', 'SWAP', 'DAO', 'FI', 'LABS', 'X', 'Z', 'AI'];
  
  // Generate distinct colors for placeholder images
  const colors = ['FF6B6B', '4ECDC4', '45B7D1', '96CEB4', 'FFEEAD', 'D4A5A5', '9B59B6', '3498DB'];

  const tokens: Token[] = [];
  
  for (let i = 0; i < count; i++) {
    const type: TokenType = Math.random() > 0.6 ? 'migrated' : Math.random() > 0.3 ? 'final' : 'new';
    const symbol = `${prefixes[Math.floor(Math.random() * prefixes.length)]}${suffixes[Math.floor(Math.random() * suffixes.length)]}`;
    const name = symbol.charAt(0) + symbol.slice(1).toLowerCase();
    const price = Math.random() * 0.01;
    
    tokens.push({
      id: `token-${i}`,
      symbol,
      name,
      price,
      priceChange: (Math.random() * 40) - 10,
      volume: Math.random() * 50000,
      marketCap: Math.random() * 200000,
      age: `${Math.floor(Math.random() * 59)}s`,
      liquidity: Math.random() * 20000,
      type,
      transactions: Math.floor(Math.random() * 500),
      holders: Math.floor(Math.random() * 2000),
      status: Math.random() > 0.8 ? 'verified' : Math.random() > 0.5 ? 'safe' : 'warning',
      imageUrl: `https://placehold.co/100x100/${colors[i % colors.length]}/FFFFFF?text=${symbol[0]}`,
      socials: {
        website: Math.random() > 0.5,
        twitter: Math.random() > 0.3,
        telegram: Math.random() > 0.3,
      },
      devAction: Math.random() > 0.7 ? 'sold' : Math.random() > 0.5 ? 'buying' : 'holding',
      auditScore: Math.floor(Math.random() * 100),
      isLocked: Math.random() > 0.4,
      isBurned: Math.random() > 0.6,
    });
  }
  return tokens;
};

// --- REDUX-STYLE STORE ---

const initialState: AppState = {
  tokens: {},
  lists: { new: [], final: [], migrated: [] },
  isLoading: true,
  error: null,
  sortConfig: { key: 'age', direction: 'asc' },
  filter: '',
  selectedTokenId: null,
  marketPulse: { text: null, isLoading: false, isOpen: false },
};

function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'INIT_DATA': {
      const tokens: Record<string, Token> = {};
      const lists = { new: [] as string[], final: [] as string[], migrated: [] as string[] };
      action.payload.forEach(token => {
        tokens[token.id] = token;
        lists[token.type].push(token.id);
      });
      return { ...state, tokens, lists, isLoading: false };
    }
    case 'UPDATE_PRICE': {
      const { id, price } = action.payload;
      const token = state.tokens[id];
      if (!token) return state;
      return {
        ...state,
        tokens: { ...state.tokens, [id]: { ...token, price } }
      };
    }
    case 'SET_LOADING': return { ...state, isLoading: action.payload };
    case 'SET_SORT': return { ...state, sortConfig: action.payload };
    case 'SET_FILTER': return { ...state, filter: action.payload };
    case 'SELECT_TOKEN': return { ...state, selectedTokenId: action.payload };
    case 'AI_PULSE_START': return { ...state, marketPulse: { ...state.marketPulse, isLoading: true, isOpen: true } };
    case 'AI_PULSE_SUCCESS': return { ...state, marketPulse: { ...state.marketPulse, isLoading: false, text: action.payload } };
    case 'TOGGLE_AI_MODAL': return { ...state, marketPulse: { ...state.marketPulse, isOpen: action.payload } };
    default: return state;
  }
}

const StoreContext = React.createContext<{
  state: AppState;
  dispatch: React.Dispatch<Action>;
}>({ state: initialState, dispatch: () => null });

// --- UTILITIES ---

const formatCurrency = (val: number) => {
  if (val < 0.0001) return `$${val.toFixed(6)}`;
  if (val < 1) return `$${val.toFixed(4)}`;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
};

const formatCompact = (val: number) => {
  return new Intl.NumberFormat('en-US', { notation: "compact", maximumFractionDigits: 1 }).format(val);
};

// --- COMPONENTS ---

// 1. Tooltip
const Tooltip = ({ children, content }: { children: React.ReactNode; content: string }) => {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <div className="relative inline-block" onMouseEnter={() => setIsVisible(true)} onMouseLeave={() => setIsVisible(false)}>
      {children}
      {isVisible && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-slate-900 text-[10px] text-slate-200 rounded border border-slate-700 whitespace-nowrap z-50">
          {content}
        </div>
      )}
    </div>
  );
};

// 2. Popover
const Popover = ({ trigger, content }: { trigger: React.ReactNode; content: React.ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={popoverRef}>
      <div className="cursor-pointer" onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}>
        {trigger}
      </div>
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-48 bg-[#1a1d26] border border-slate-700 rounded-lg shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          {content}
        </div>
      )}
    </div>
  );
};

// 3. AI Market Pulse Modal
const MarketPulseModal = () => {
  const { state, dispatch } = useContext(StoreContext);
  const { marketPulse } = state;
  if (!marketPulse.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#0b0e11] border border-blue-500/30 w-full max-w-2xl rounded-xl shadow-2xl shadow-blue-500/10 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-blue-900/10">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-bold text-white">AI Market Pulse</h2>
          </div>
          <button onClick={() => dispatch({ type: 'TOGGLE_AI_MODAL', payload: false })} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-8 min-h-[200px] flex items-center justify-center">
          {marketPulse.isLoading ? (
            <div className="flex flex-col items-center gap-4">
              <BrainCircuit className="w-10 h-10 text-blue-500 animate-pulse" />
              <p className="text-blue-200/70 font-mono text-sm">Analyzing on-chain data...</p>
            </div>
          ) : (
            <div className="prose prose-invert prose-blue max-w-none text-slate-300 whitespace-pre-line text-sm leading-relaxed">
              {marketPulse.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// 4. Token Details Modal with AI Audit
const TokenModal = ({ isOpen, onClose, token }: { isOpen: boolean; onClose: () => void; token: Token | null }) => {
  const [aiAudit, setAiAudit] = useState<string | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);

  useEffect(() => { setAiAudit(null); setIsAuditing(false); }, [token?.id]);

  const handleAiAudit = async () => {
    if (!token) return;
    setIsAuditing(true);
    const prompt = `Analyze this token risk (simulated): ${token.symbol}. Liquidity: ${token.liquidity}, Age: ${token.age}. Is it safe?`;
    const result = await callGeminiAPI(prompt);
    setAiAudit(result);
    setIsAuditing(false);
  };

  if (!isOpen || !token) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in zoom-in-95 duration-200">
      <div className="bg-[#0b0e11] border border-slate-800 w-full max-w-md rounded-xl shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-[#13161f]">
          <div className="flex items-center gap-3">
            <img src={token.imageUrl} className="w-8 h-8 rounded" alt={token.symbol} />
            <div>
              <h2 className="text-lg font-bold text-white leading-none">{token.name}</h2>
              <span className="text-xs text-slate-500">{token.symbol}</span>
            </div>
          </div>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        
        <div className="p-5 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-900/50 p-3 rounded border border-slate-800">
              <div className="text-[10px] text-slate-500 uppercase">Market Cap</div>
              <div className="text-xl font-mono text-cyan-400">${formatCompact(token.marketCap)}</div>
            </div>
            <div className="bg-slate-900/50 p-3 rounded border border-slate-800">
              <div className="text-[10px] text-slate-500 uppercase">Liquidity</div>
              <div className="text-xl font-mono text-white">${formatCompact(token.liquidity)}</div>
            </div>
          </div>

          <div className="bg-slate-900/30 rounded p-3 border border-slate-800/50">
             <div className="flex justify-between items-center mb-2">
                <h3 className="text-sm font-bold text-slate-200 flex gap-2 items-center"><Bot className="w-4 h-4 text-purple-400"/> AI Risk Audit</h3>
                {!aiAudit && !isAuditing && (
                   <button onClick={handleAiAudit} className="text-[10px] bg-purple-500/20 text-purple-300 px-2 py-1 rounded hover:bg-purple-500/30 transition-colors">
                     Run Scan
                   </button>
                )}
             </div>
             {isAuditing && <div className="text-xs text-slate-500 animate-pulse">Scanning contract...</div>}
             {aiAudit && <div className="text-xs text-slate-300 leading-relaxed">{aiAudit}</div>}
          </div>

          <div className="flex gap-2">
            <button className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded font-bold text-sm transition-colors">
              Buy 0.1 SOL
            </button>
            <button className="px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700">
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 5. Pixel-Perfect Token Row
const TokenRow = React.memo(({ id, onClick }: { id: string; onClick: (id: string) => void }) => {
  const { state } = useContext(StoreContext);
  const token = state.tokens[id];
  const prevPriceRef = useRef(token.price);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (token.price > prevPriceRef.current) setFlash('up');
    else if (token.price < prevPriceRef.current) setFlash('down');
    prevPriceRef.current = token.price;
    const timer = setTimeout(() => setFlash(null), 1000);
    return () => clearTimeout(timer);
  }, [token.price]);

  if (!token) return null;

  return (
    <div 
      onClick={() => onClick(id)}
      className="group relative flex gap-3 p-2 bg-[#0b0e11] hover:bg-[#13161f] border-b border-[#1e222d] cursor-pointer transition-colors duration-200 select-none items-center h-[88px]"
    >
      {/* Image Section */}
      <div className="relative shrink-0">
        <img src={token.imageUrl} alt={token.symbol} className="w-[60px] h-[60px] rounded-sm object-cover" />
        <div className="absolute -bottom-1 -right-1 bg-[#0b0e11] p-0.5 rounded-full">
            <div className={`w-2.5 h-2.5 rounded-full border border-[#0b0e11] ${token.priceChange >= 0 ? 'bg-green-500' : 'bg-red-500'}`}></div>
        </div>
      </div>

      {/* Info Section */}
      <div className="flex-1 min-w-0 flex flex-col justify-between h-[60px]">
        {/* Top Row: Symbol & Name */}
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-200 text-sm truncate leading-none">{token.symbol}</span>
          <span className="text-[11px] text-slate-500 truncate leading-none">{token.name}</span>
          <Copy className="w-3 h-3 text-slate-600 hover:text-slate-400 cursor-pointer" />
        </div>

        {/* Middle Row: Age & Icons */}
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[11px] font-bold text-green-400">{token.age}</span>
          <div className="flex items-center gap-1 text-slate-500">
             {token.socials.website && <Globe className="w-3 h-3 text-slate-400" />}
             {token.socials.telegram && <Send className="w-3 h-3 text-slate-400" />}
             {token.socials.twitter && <Twitter className="w-3 h-3 text-slate-400" />}
          </div>
        </div>

        {/* Bottom Row: Badges */}
        <div className="flex items-center gap-2 mt-1">
           {token.isLocked && (
               <div className="flex items-center gap-0.5 text-[10px] text-green-500 bg-green-500/10 px-1 rounded border border-green-500/20">
                   <Lock className="w-2.5 h-2.5" /> 100%
               </div>
           )}
           {token.isBurned && <Flame className="w-3 h-3 text-orange-500" />}
           <div className="text-[10px] text-slate-500">TX {token.transactions}</div>
        </div>
      </div>

      {/* Metrics Section */}
      <div className="flex flex-col justify-between items-end h-[60px] min-w-[70px]">
        <div className="text-right">
            <div className="flex items-center justify-end gap-1">
                <span className="text-[10px] text-slate-500 font-bold">MC</span>
                <span className="text-sm font-bold text-cyan-400 font-mono tracking-tight">${formatCompact(token.marketCap)}</span>
            </div>
            <div className="flex items-center justify-end gap-1 -mt-0.5">
                <span className="text-[10px] text-slate-600 font-bold">V</span>
                <span className="text-xs font-bold text-white font-mono">${formatCompact(token.volume)}</span>
            </div>
        </div>

        <button className="bg-[#3b82f6] hover:bg-[#2563eb] text-white text-[10px] font-bold px-3 py-1 rounded-full w-full mt-auto transition-colors flex items-center justify-center gap-1">
            <Zap className="w-3 h-3 fill-current" /> 0 SOL
        </button>
      </div>
      
    </div>
  );
}, (prev, next) => prev.id === next.id);

// 6. Token Column
const TokenColumn = ({ title, type }: { title: string; type: TokenType }) => {
  const { state, dispatch } = useContext(StoreContext);
  const list = state.lists[type];
  
  const sortedList = useMemo(() => {
    return [...list].sort((aId, bId) => {
      const a = state.tokens[aId];
      const b = state.tokens[bId];
      if (!a || !b) return 0;
      const valA = a[state.sortConfig.key];
      const valB = b[state.sortConfig.key];
      if (typeof valA === 'string' && typeof valB === 'string') return state.sortConfig.direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      // @ts-ignore 
      return state.sortConfig.direction === 'asc' ? valA - valB : valB - valA;
    }).filter(id => {
      if (!state.filter) return true;
      const t = state.tokens[id];
      return t.symbol.toLowerCase().includes(state.filter.toLowerCase()) || t.name.toLowerCase().includes(state.filter.toLowerCase());
    });
  }, [list, state.tokens, state.sortConfig, state.filter]);

  return (
    <div className="flex flex-col h-full min-w-[340px] flex-1 bg-[#050505] border-r border-[#1e222d] last:border-r-0">
      <div className="p-3 border-b border-[#1e222d] bg-[#0b0e11] sticky top-0 z-10 flex justify-between items-center">
        <div className="flex items-center gap-2">
           <h2 className="text-sm font-bold text-slate-200">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
            <div className="text-[10px] text-slate-500 flex gap-1 bg-[#13161f] px-1.5 py-0.5 rounded border border-slate-800">
               <Zap className="w-3 h-3" /> {sortedList.length}
            </div>
             <Popover 
                trigger={<button className="text-slate-500 hover:text-white"><Filter className="w-3.5 h-3.5" /></button>}
                content={
                   <div className="flex flex-col bg-[#1a1d26]">
                      <div className="px-3 py-2 text-[10px] text-slate-500 font-bold uppercase">Sort By</div>
                      {['age', 'price', 'marketCap', 'volume'].map(key => (
                         <button key={key} onClick={() => dispatch({ type: 'SET_SORT', payload: { key: key as any, direction: 'desc' } })} 
                            className="px-4 py-2 text-xs text-left text-slate-300 hover:bg-slate-800 capitalize">
                            {key}
                         </button>
                      ))}
                   </div>
                }
             />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent bg-[#050505]">
        {state.isLoading ? (
          <div className="p-4 space-y-4 animate-pulse">
             {[...Array(5)].map((_, i) => <div key={i} className="h-20 bg-[#0b0e11] rounded border border-slate-800/50" />)}
          </div>
        ) : (
          sortedList.map(id => <TokenRow key={id} id={id} onClick={(tid) => dispatch({ type: 'SELECT_TOKEN', payload: tid })} />)
        )}
      </div>
    </div>
  );
};

// 7. Axiom-Style Header
const DashboardHeader = () => {
  const { state, dispatch } = useContext(StoreContext);

  const handlePulse = async () => {
    dispatch({ type: 'AI_PULSE_START' });
    const prompt = "Give me a snappy, degen-style summary of the current crypto market sentiment based on 'New Pairs' activity. Mention high volume and volatility.";
    const result = await callGeminiAPI(prompt);
    dispatch({ type: 'AI_PULSE_SUCCESS', payload: result });
  };

  return (
    <>
      {/* Top Nav */}
      <header className="h-14 border-b border-[#1e222d] bg-[#050505] flex items-center justify-between px-4 sticky top-0 z-30">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 cursor-pointer">
            <div className="w-6 h-6 bg-white rounded-sm transform rotate-45 flex items-center justify-center">
                <div className="w-3 h-3 bg-black transform -rotate-45" />
            </div>
            <h1 className="text-lg font-bold text-white tracking-wide">AXIOM <span className="text-slate-500 font-normal">Pro</span></h1>
          </div>
          
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
             <a href="#" className="hover:text-white transition-colors">Discover</a>
             <a href="#" className="text-white">Pulse</a>
             <a href="#" className="hover:text-white transition-colors">Trackers</a>
             <a href="#" className="hover:text-white transition-colors">Perpetuals</a>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative hidden lg:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input 
              type="text"
              placeholder="Search by token or CA..."
              value={state.filter}
              onChange={(e) => dispatch({ type: 'SET_FILTER', payload: e.target.value })}
              className="bg-[#0b0e11] border border-[#1e222d] text-slate-200 text-xs rounded-full pl-9 pr-4 py-2 w-64 focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-600"
            />
          </div>

          <button className="flex items-center gap-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white px-4 py-1.5 rounded-full text-xs font-bold transition-colors">
             <Wallet className="w-3.5 h-3.5" /> Connect Wallet
          </button>
          
          <div className="flex gap-3 text-slate-400">
             <Settings className="w-5 h-5 hover:text-white cursor-pointer" />
             <Menu className="w-5 h-5 md:hidden hover:text-white cursor-pointer" />
          </div>
        </div>
      </header>

      {/* Pulse Sub-Header */}
      <div className="h-12 border-b border-[#1e222d] bg-[#050505] flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
             <h2 className="text-xl font-bold text-white">Pulse</h2>
             <div className="flex gap-1 bg-[#0b0e11] p-0.5 rounded border border-[#1e222d]">
                 <button className="px-2 py-0.5 bg-[#1e222d] rounded text-xs text-white shadow-sm"><Activity className="w-3 h-3 inline mr-1"/> Live</button>
                 <button className="px-2 py-0.5 hover:bg-[#1e222d] rounded text-xs text-slate-500 transition-colors"><Monitor className="w-3 h-3 inline mr-1"/> TV</button>
             </div>
          </div>
          
          <div className="flex items-center gap-3">
             <button onClick={handlePulse} className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-full text-xs font-bold transition-all">
                <BrainCircuit className="w-3.5 h-3.5" /> AI Insight
             </button>
             <div className="h-4 w-[1px] bg-[#1e222d]" />
             <button className="flex items-center gap-1 text-slate-400 hover:text-white text-xs font-bold border border-[#1e222d] px-3 py-1.5 rounded bg-[#0b0e11]">
                 <Settings className="w-3.5 h-3.5" /> Display
             </button>
          </div>
      </div>
    </>
  );
};

// --- MAIN LAYOUT ---

const AppContent = () => {
  const { state, dispatch } = useContext(StoreContext);

  useEffect(() => {
    const timer = setTimeout(() => {
      const data = generateMockTokens(40);
      dispatch({ type: 'INIT_DATA', payload: data });
    }, 1000);
    return () => clearTimeout(timer);
  }, [dispatch]);

  // WebSocket Simulation
  useEffect(() => {
    if (state.isLoading) return;
    const interval = setInterval(() => {
      const allIds = Object.keys(state.tokens);
      if (allIds.length === 0) return;
      for (let i = 0; i < 5; i++) {
        const randomId = allIds[Math.floor(Math.random() * allIds.length)];
        const currentPrice = state.tokens[randomId].price;
        const multiplier = 1 + ((Math.random() * 0.05) - 0.025); 
        dispatch({ type: 'UPDATE_PRICE', payload: { id: randomId, price: currentPrice * multiplier } });
      }
    }, 800);
    return () => clearInterval(interval);
  }, [state.isLoading, state.tokens, dispatch]);

  const selectedToken = state.selectedTokenId ? state.tokens[state.selectedTokenId] : null;

  return (
    <div className="flex flex-col h-screen bg-[#050505] text-slate-200 font-sans selection:bg-blue-500/30 overflow-hidden">
      <DashboardHeader />
      
      <main className="flex-1 overflow-hidden relative">
        <div className="absolute inset-0 flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-[#1e222d] overflow-x-auto">
          <TokenColumn title="New Pairs" type="new" />
          <TokenColumn title="Final Stretch" type="final" />
          <TokenColumn title="Migrated" type="migrated" />
        </div>
      </main>

      <TokenModal 
        isOpen={!!selectedToken} 
        onClose={() => dispatch({ type: 'SELECT_TOKEN', payload: null })}
        token={selectedToken}
      />
      <MarketPulseModal />
    </div>
  );
};

export default function TokenDashboard() {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const contextValue = useMemo(() => ({ state, dispatch }), [state]);

  return (
    <StoreContext.Provider value={contextValue}>
      <AppContent />
    </StoreContext.Provider>
  );
}