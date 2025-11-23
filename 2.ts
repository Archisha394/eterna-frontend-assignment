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
  Info
} from 'lucide-react';

// --- TYPES & INTERFACES ---

type TokenType = 'new' | 'final' | 'migrated';

interface Token {
  id: string;
  symbol: string;
  name: string;
  price: number;
  priceChange: number; // percentage
  volume: number;
  marketCap: number;
  age: string; // e.g., "2m", "1h"
  liquidity: number;
  type: TokenType;
  transactions: number;
  holders: number;
  status: 'safe' | 'warning' | 'verified';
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
}

type Action = 
  | { type: 'INIT_DATA'; payload: Token[] }
  | { type: 'UPDATE_PRICE'; payload: { id: string; price: number } }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_SORT'; payload: { key: keyof Token; direction: 'asc' | 'desc' } }
  | { type: 'SET_FILTER'; payload: string }
  | { type: 'SELECT_TOKEN'; payload: string | null };

// --- MOCK DATA GENERATOR ---

const generateMockTokens = (count: number): Token[] => {
  const prefixes = ['PEPE', 'DOGE', 'ELON', 'MOON', 'SAFE', 'CAT', 'AI', 'GPT', 'ETH', 'SOL'];
  const suffixes = ['INU', 'BONK', 'VERSE', 'SWAP', 'DAO', 'FI', 'LABS', 'X', 'Z', 'AI'];
  
  const tokens: Token[] = [];
  
  for (let i = 0; i < count; i++) {
    const type: TokenType = Math.random() > 0.6 ? 'migrated' : Math.random() > 0.3 ? 'final' : 'new';
    const symbol = `${prefixes[Math.floor(Math.random() * prefixes.length)]}${suffixes[Math.floor(Math.random() * suffixes.length)]}`;
    const price = Math.random() * 10;
    
    tokens.push({
      id: `token-${i}`,
      symbol,
      name: `${symbol} Protocol`,
      price,
      priceChange: (Math.random() * 20) - 10,
      volume: Math.random() * 1000000,
      marketCap: Math.random() * 5000000,
      age: `${Math.floor(Math.random() * 59)}m`,
      liquidity: Math.random() * 200000,
      type,
      transactions: Math.floor(Math.random() * 500),
      holders: Math.floor(Math.random() * 2000),
      status: Math.random() > 0.8 ? 'verified' : Math.random() > 0.5 ? 'safe' : 'warning',
    });
  }
  return tokens;
};

// --- REDUX-STYLE STORE IMPLEMENTATION ---

const initialState: AppState = {
  tokens: {},
  lists: { new: [], final: [], migrated: [] },
  isLoading: true,
  error: null,
  sortConfig: { key: 'age', direction: 'asc' },
  filter: '',
  selectedTokenId: null,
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
      
      const priceChange = ((price - token.price) / token.price) * 100;
      
      return {
        ...state,
        tokens: {
          ...state.tokens,
          [id]: { ...token, price, priceChange }
        }
      };
    }
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_SORT':
      return { ...state, sortConfig: action.payload };
    case 'SET_FILTER':
      return { ...state, filter: action.payload };
    case 'SELECT_TOKEN':
      return { ...state, selectedTokenId: action.payload };
    default:
      return state;
  }
}

const StoreContext = React.createContext<{
  state: AppState;
  dispatch: React.Dispatch<Action>;
}>({ state: initialState, dispatch: () => null });

// --- UTILITIES ---

const formatCurrency = (val: number) => {
  if (val < 0.01) return `$${val.toFixed(6)}`;
  if (val < 1) return `$${val.toFixed(4)}`;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
};

const formatCompact = (val: number) => {
  return new Intl.NumberFormat('en-US', { notation: "compact", maximumFractionDigits: 1 }).format(val);
};

// --- COMPONENTS ---

// 1. Reusable Tooltip Component (Custom Implementation)
const Tooltip = ({ children, content }: { children: React.ReactNode; content: string }) => {
  const [isVisible, setIsVisible] = useState(false);
  
  return (
    <div 
      className="relative inline-block"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      {children}
      {isVisible && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-slate-800 text-xs text-slate-200 rounded border border-slate-700 whitespace-nowrap z-50 shadow-xl">
          {content}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-700" />
        </div>
      )}
    </div>
  );
};

// 2. Loading Skeleton
const TableSkeleton = () => (
  <div className="space-y-3 animate-pulse">
    {[...Array(5)].map((_, i) => (
      <div key={i} className="h-14 bg-slate-900/50 rounded-lg w-full border border-slate-800/50" />
    ))}
  </div>
);

// 3. Modal Component
const TokenModal = ({ isOpen, onClose, token }: { isOpen: boolean; onClose: () => void; token: Token | null }) => {
  if (!isOpen || !token) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#12141a] border border-slate-700 w-full max-w-lg rounded-xl shadow-2xl overflow-hidden scale-100 animate-in zoom-in-95 duration-200">
        <div className="p-6 border-b border-slate-800 flex justify-between items-start">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold
              ${token.status === 'verified' ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-800 text-slate-400'}`}>
              {token.symbol[0]}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                {token.name}
                {token.status === 'verified' && <ShieldCheck className="w-5 h-5 text-blue-400" />}
              </h2>
              <span className="text-slate-500 text-sm">{token.symbol}</span>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>
        
        <div className="p-6 grid grid-cols-2 gap-6">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Price</label>
            <div className="text-2xl font-mono text-white">{formatCurrency(token.price)}</div>
            <div className={`text-sm ${token.priceChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {token.priceChange >= 0 ? '+' : ''}{token.priceChange.toFixed(2)}%
            </div>
          </div>
          
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Liquidity</label>
            <div className="text-2xl font-mono text-white">${formatCompact(token.liquidity)}</div>
          </div>

          <div className="col-span-2 grid grid-cols-3 gap-4 pt-4 border-t border-slate-800">
            <div>
              <div className="text-slate-500 text-xs">Volume (24h)</div>
              <div className="text-slate-300 font-mono text-sm">${formatCompact(token.volume)}</div>
            </div>
            <div>
              <div className="text-slate-500 text-xs">Holders</div>
              <div className="text-slate-300 font-mono text-sm">{formatCompact(token.holders)}</div>
            </div>
            <div>
              <div className="text-slate-500 text-xs">Age</div>
              <div className="text-slate-300 font-mono text-sm">{token.age}</div>
            </div>
          </div>
        </div>

        <div className="p-4 bg-slate-900/50 flex gap-3">
          <button className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-medium py-2 rounded-lg transition-all shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2">
            <Zap className="w-4 h-4" /> Quick Buy
          </button>
          <button className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-medium py-2 rounded-lg transition-all flex items-center justify-center gap-2">
            <ExternalLink className="w-4 h-4" /> View Chart
          </button>
        </div>
      </div>
    </div>
  );
};

// 4. Single Token Row (Memoized for Performance)
const TokenRow = React.memo(({ 
  id, 
  onClick 
}: { 
  id: string; 
  onClick: (id: string) => void 
}) => {
  const { state } = useContext(StoreContext);
  const token = state.tokens[id];
  const prevPriceRef = useRef(token.price);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);

  // Flash effect on price change
  useEffect(() => {
    if (token.price > prevPriceRef.current) {
      setFlash('up');
    } else if (token.price < prevPriceRef.current) {
      setFlash('down');
    }
    prevPriceRef.current = token.price;
    
    const timer = setTimeout(() => setFlash(null), 1000);
    return () => clearTimeout(timer);
  }, [token.price]);

  if (!token) return null;

  return (
    <div 
      onClick={() => onClick(id)}
      className="group relative p-3 bg-[#13161f] hover:bg-[#1c202b] border border-[#1e222d] hover:border-slate-600 rounded-lg mb-2 cursor-pointer transition-all duration-200 select-none overflow-hidden"
    >
      {/* Status Bar Indicator */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${
        token.status === 'verified' ? 'bg-blue-500' : 
        token.status === 'safe' ? 'bg-emerald-500' : 'bg-amber-500'
      }`} />

      <div className="flex justify-between items-start pl-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-slate-800 flex items-center justify-center text-xs text-slate-400 font-bold border border-slate-700">
            {token.symbol.substring(0, 2)}
          </div>
          <div>
            <div className="flex items-center gap-1">
              <span className="font-bold text-slate-200 text-sm group-hover:text-white transition-colors">
                {token.symbol}
              </span>
              {token.status === 'verified' && (
                <ShieldCheck className="w-3 h-3 text-blue-400" />
              )}
            </div>
            <div className="text-[10px] text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3" /> {token.age} ago
            </div>
          </div>
        </div>

        <div className="text-right">
          <div className={`font-mono text-sm font-medium transition-colors duration-300 ${
            flash === 'up' ? 'text-emerald-400' : 
            flash === 'down' ? 'text-rose-400' : 'text-slate-200'
          }`}>
            {formatCurrency(token.price)}
          </div>
          <div className={`text-[10px] flex items-center justify-end gap-0.5 ${
            token.priceChange >= 0 ? 'text-emerald-500' : 'text-rose-500'
          }`}>
            {token.priceChange >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
            {Math.abs(token.priceChange).toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-800/50 pt-2">
        <div className="flex gap-3">
          <Tooltip content={`Liquidity: $${token.liquidity.toFixed(0)}`}>
            <span className="hover:text-slate-300 transition-colors">Liq: {formatCompact(token.liquidity)}</span>
          </Tooltip>
          <span className="hover:text-slate-300 transition-colors">Vol: {formatCompact(token.volume)}</span>
        </div>
        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
          <button className="p-1 hover:bg-slate-700 rounded text-slate-400 hover:text-white">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      {/* Shimmer Effect for new tokens */}
      {token.age.includes('m') && parseInt(token.age) < 5 && (
        <div className="absolute inset-0 -translate-x-full group-hover:animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent z-10 pointer-events-none" />
      )}
    </div>
  );
}, (prev, next) => {
  // Custom comparison to optimize re-renders
  // We only re-render if the ID changes (unlikely) or if we need to update price/onClick
  // The actual logic is more complex in prod, but React.memo works well here.
  return prev.id === next.id; // We actually want to re-render on price change, so strict equality is usually wrong here unless we pass price as prop. 
  // Wait! In this specific pattern, 'TokenRow' connects to Context by ID. 
  // It will re-render whenever Context changes if we aren't careful.
  // To make it truly performant, TokenRow should Select data from context inside.
  // Since we are doing that, React.memo on the wrapper prevents parent-induced renders, 
  // but context updates will still trigger it.
});

// 5. Token Column Component
const TokenColumn = ({ title, type, icon: Icon }: { title: string; type: TokenType; icon: any }) => {
  const { state, dispatch } = useContext(StoreContext);
  const list = state.lists[type];
  
  // Sorting Logic (Derived State)
  const sortedList = useMemo(() => {
    return [...list].sort((aId, bId) => {
      const a = state.tokens[aId];
      const b = state.tokens[bId];
      if (!a || !b) return 0;
      
      const valA = a[state.sortConfig.key];
      const valB = b[state.sortConfig.key];
      
      if (typeof valA === 'string' && typeof valB === 'string') {
        return state.sortConfig.direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      // @ts-ignore - Assuming numbers for other sort keys
      return state.sortConfig.direction === 'asc' ? valA - valB : valB - valA;
    }).filter(id => {
      if (!state.filter) return true;
      const t = state.tokens[id];
      return t.symbol.toLowerCase().includes(state.filter.toLowerCase()) || 
             t.name.toLowerCase().includes(state.filter.toLowerCase());
    });
  }, [list, state.tokens, state.sortConfig, state.filter]);

  return (
    <div className="flex flex-col h-full min-w-[320px] flex-1 bg-[#0b0d13] border-r border-[#1e222d] last:border-r-0">
      <div className="p-4 border-b border-[#1e222d] bg-[#0b0d13] sticky top-0 z-10 backdrop-blur-md bg-opacity-90">
        <div className="flex items-center gap-2 mb-1">
          <Icon className="w-5 h-5 text-blue-500" />
          <h2 className="text-lg font-bold text-slate-100 tracking-tight">{title}</h2>
          <span className="ml-auto bg-[#1e222d] text-slate-400 text-xs px-2 py-0.5 rounded-full font-mono">
            {sortedList.length}
          </span>
        </div>
        <div className="h-0.5 w-12 bg-blue-500/50 rounded-full mt-2" />
      </div>

      <div className="flex-1 overflow-y-auto p-3 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
        {state.isLoading ? (
          <TableSkeleton />
        ) : sortedList.length > 0 ? (
          sortedList.map(id => (
            <TokenRow 
              key={id} 
              id={id} 
              onClick={(tokenId) => dispatch({ type: 'SELECT_TOKEN', payload: tokenId })} 
            />
          ))
        ) : (
          <div className="flex flex-col items-center justify-center h-40 text-slate-600">
            <Search className="w-8 h-8 mb-2 opacity-50" />
            <span className="text-sm">No tokens found</span>
          </div>
        )}
      </div>
    </div>
  );
};

// 6. Header
const DashboardHeader = () => {
  const { state, dispatch } = useContext(StoreContext);

  return (
    <header className="h-16 border-b border-[#1e222d] bg-[#0b0d13] flex items-center justify-between px-6 sticky top-0 z-20">
      <div className="flex items-center gap-2">
        <Activity className="w-6 h-6 text-blue-500" />
        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">
          Axiom Pulse
        </h1>
      </div>

      <div className="flex items-center gap-4">
        {/* Search Input */}
        <div className="relative hidden md:block group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-blue-400 transition-colors" />
          <input 
            type="text"
            placeholder="Search tokens..."
            value={state.filter}
            onChange={(e) => dispatch({ type: 'SET_FILTER', payload: e.target.value })}
            className="bg-[#13161f] border border-[#1e222d] text-slate-200 text-sm rounded-lg pl-9 pr-4 py-2 w-64 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all"
          />
        </div>

        <button className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors relative">
          <Filter className="w-5 h-5" />
          {state.filter && <span className="absolute top-2 right-2 w-2 h-2 bg-blue-500 rounded-full" />}
        </button>
      </div>
    </header>
  );
};

// --- MAIN APPLICATION LAYOUT ---

const AppContent = () => {
  const { state, dispatch } = useContext(StoreContext);

  // Initial Data Fetch Simulation (React Query style)
  useEffect(() => {
    const timer = setTimeout(() => {
      const data = generateMockTokens(30);
      dispatch({ type: 'INIT_DATA', payload: data });
    }, 1500);
    return () => clearTimeout(timer);
  }, [dispatch]);

  // WebSocket Simulation
  useEffect(() => {
    if (state.isLoading) return;

    const interval = setInterval(() => {
      const allIds = Object.keys(state.tokens);
      if (allIds.length === 0) return;
      
      // Update 3 random tokens every 500ms
      for (let i = 0; i < 3; i++) {
        const randomId = allIds[Math.floor(Math.random() * allIds.length)];
        const currentPrice = state.tokens[randomId].price;
        const multiplier = 1 + ((Math.random() * 0.1) - 0.05); // +/- 5%
        
        dispatch({
          type: 'UPDATE_PRICE',
          payload: { id: randomId, price: currentPrice * multiplier }
        });
      }
    }, 500);

    return () => clearInterval(interval);
  }, [state.isLoading, state.tokens, dispatch]);

  const selectedToken = state.selectedTokenId ? state.tokens[state.selectedTokenId] : null;

  return (
    <div className="flex flex-col h-screen bg-[#0f111a] text-slate-200 font-sans selection:bg-blue-500/30">
      <DashboardHeader />
      
      <main className="flex-1 overflow-hidden relative">
        <div className="absolute inset-0 flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-[#1e222d] overflow-x-auto">
          <TokenColumn title="New Pairs" type="new" icon={Zap} />
          <TokenColumn title="Final Stretch" type="final" icon={TrendingUp} />
          <TokenColumn title="Migrated" type="migrated" icon={ShieldCheck} />
        </div>
      </main>

      <TokenModal 
        isOpen={!!selectedToken} 
        onClose={() => dispatch({ type: 'SELECT_TOKEN', payload: null })}
        token={selectedToken}
      />
      
      {/* Mobile Sticky Filter/Search Bar would go here */}
    </div>
  );
};

export default function TokenDashboard() {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Performance Optimization: Context value memoization
  // Prevents context consumers from re-rendering unless state actually changes
  const contextValue = useMemo(() => ({ state, dispatch }), [state]);

  return (
    <StoreContext.Provider value={contextValue}>
      <AppContent />
    </StoreContext.Provider>
  );
}