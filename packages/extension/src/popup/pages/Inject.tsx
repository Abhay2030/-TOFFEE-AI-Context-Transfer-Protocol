import { useState, useEffect } from 'react';
import { PLATFORMS, type Platform, type ToffeeBundle } from '@toffee/shared';
import { Zap, ChevronDown, FileText, Gauge, Loader2, Check, AlertCircle } from 'lucide-react';
import { v4 as uuid } from 'uuid';
import { db, type StoredBundle } from '../../db/database';
import { optimizeBundleForInjection } from '../../core/injection/tokenOptimizer';
import { decompressStoredBundleData } from '../../core/compression';
import { useSettingsStore } from '../stores/settingsStore';

export default function Inject() {
  const { defaultInjectionMode, defaultTokenBudget } = useSettingsStore();
  const [bundles, setBundles] = useState<StoredBundle[]>([]);
  const [selectedBundleId, setSelectedBundleId] = useState<string>('');
  const [mode, setMode] = useState<'auto' | 'manual' | 'clipboard'>(defaultInjectionMode);
  const [tokenBudget, setTokenBudget] = useState(defaultTokenBudget);
  const [activePlatform, setActivePlatform] = useState<Platform | null>(null);
  const [isInjecting, setIsInjecting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setMode(defaultInjectionMode);
    setTokenBudget(defaultTokenBudget);
  }, [defaultInjectionMode, defaultTokenBudget]);

  useEffect(() => {
    db.bundles.orderBy('createdAt').reverse().toArray().then((results) => {
      setBundles(results);
      const preselect = localStorage.getItem('toffee_inject_preselect');
      if (preselect && results.some((b) => b.id === preselect)) {
        setSelectedBundleId(preselect);
        localStorage.removeItem('toffee_inject_preselect');
      } else if (results.length > 0) {
        setSelectedBundleId(results[0].id);
      }
    });

    chrome.runtime
      .sendMessage({ type: 'DETECT_PLATFORM' })
      .then((res: { platform?: Platform | null } | undefined) => {
        setActivePlatform(res?.platform ?? null);
      })
      .catch(() => setActivePlatform(null));
  }, []);

  const handleInject = async () => {
    setIsInjecting(true);
    setFeedback(null);
    try {
      const bundleRecord = bundles.find((b) => b.id === selectedBundleId);
      if (!bundleRecord) throw new Error('Bundle not found');

      let rawBundle: ToffeeBundle;
      try {
        const decompressedJson = await decompressStoredBundleData(bundleRecord.bundleData);
        rawBundle = JSON.parse(decompressedJson) as ToffeeBundle;
      } catch (decompressErr: unknown) {
        const msg = decompressErr instanceof Error ? decompressErr.message : String(decompressErr);
        throw new Error(`Unable to read bundle data. (${msg})`);
      }

      if (!rawBundle || typeof rawBundle !== 'object' || !rawBundle.summary) {
        throw new Error('Bundle data is malformed. Please re-capture this conversation.');
      }

      const targetModel =
        (activePlatform && PLATFORMS[activePlatform]?.defaultModel) || 'gpt-4o';

      const { optimizedBundle, tokensProjected } = optimizeBundleForInjection(rawBundle, {
        targetModel,
        maxAbsoluteTokens: tokenBudget,
      });

      let formattedPrompt = `[Toffee Context Bundle — Session Continuation]

I am resuming a conversation from a previous session. The following is a structured context summary saved by the Toffee AI Context Transfer extension.

Please review this context and treat it as background knowledge for our conversation. After reviewing, acknowledge with "Context loaded. Ready to continue." and wait for my next message.

${JSON.stringify(optimizedBundle, null, 2)}

[End of Toffee Context Bundle]`;

      if (rawBundle.summary?.critical_context?.includes('[RAW CONTEXT INJECTED VIA MOCK MODE]')) {
        formattedPrompt = rawBundle.summary.critical_context.replace(
          '[RAW CONTEXT INJECTED VIA MOCK MODE]\n\n',
          ''
        );
      }

      if (mode === 'clipboard') {
        await navigator.clipboard.writeText(formattedPrompt);
        await db.tokenUsage.put({
          id: uuid(),
          eventType: 'inject',
          platform: activePlatform || 'clipboard',
          tokensConsumed: tokensProjected,
          tokensSaved: 0,
          bundleId: bundleRecord.id,
          createdAt: new Date().toISOString(),
        });
        setFeedback({ type: 'success', text: `Copied ${tokensProjected.toLocaleString()} tokens to clipboard!` });
        return;
      }

      const response = (await chrome.runtime.sendMessage({
        type: 'INJECT_REQUEST',
        payload: {
          formattedPrompt,
          options: { mode, tokenBudget },
        },
      })) as { success?: boolean; method?: string; tokensInjected?: number; error?: string };

      if (response?.success) {
        const injectedTokens = response.tokensInjected ?? tokensProjected;
        await db.tokenUsage.put({
          id: uuid(),
          eventType: 'inject',
          platform: activePlatform || 'other',
          tokensConsumed: injectedTokens,
          tokensSaved: 0,
          bundleId: bundleRecord.id,
          createdAt: new Date().toISOString(),
        });
        setFeedback({
          type: 'success',
          text:
            response.method === 'clipboard'
              ? 'Input field not found — context copied to clipboard!'
              : `Injected ${injectedTokens.toLocaleString()} tokens into chat.`,
        });
      } else {
        setFeedback({ type: 'error', text: response?.error || 'Failed to inject context' });
      }
    } catch (e: unknown) {
      setFeedback({ type: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setIsInjecting(false);
    }
  };

  return (
    <div className="pt-2 pb-28 space-y-6">
      <div className="text-center space-y-3 py-6 relative">
        <div className="relative w-20 h-20 mx-auto rounded-full flex items-center justify-center bg-white/5 border border-white/10 shadow-inner z-10">
          <Zap className="w-8 h-8 text-[#F59E0B]" />
        </div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 bg-[#F59E0B] rounded-full blur-[60px] opacity-20 pointer-events-none" />
        <div className="relative z-10 mt-6">
          <h2 className="text-lg font-bold text-white tracking-wide">Inject Context</h2>
          <p className="text-sm text-white/50 mt-1 max-w-[250px] mx-auto leading-relaxed">
            Transfer a memory crystal into the active AI session.
          </p>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs border ${
            feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <Check className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{feedback.text}</span>
        </div>
      )}

      {/* Bundle Selector */}
      <div className="space-y-2 relative group">
        <div className="absolute inset-0 bg-white/5 rounded-2xl blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div className="relative glass-card flex items-center p-2 ring-1 ring-white/10 group-focus-within:ring-[#F59E0B]/50 transition-all">
          <FileText className="w-5 h-5 text-white/50 ml-3 absolute pointer-events-none" />
          <select
            id="btn-select-bundle"
            className="w-full bg-transparent border-none outline-none text-sm text-white appearance-none pl-11 pr-10 py-2 cursor-pointer"
            value={selectedBundleId}
            onChange={(e) => setSelectedBundleId(e.target.value)}
          >
            {bundles.length === 0 && <option value="" className="bg-[#0A0A0A]">No memories available</option>}
            {bundles.map((b) => (
              <option key={b.id} value={b.id} className="bg-[#0A0A0A]">
                {b.displayName} ({b.tokenCountBundle} tokens)
              </option>
            ))}
          </select>
          <ChevronDown className="w-5 h-5 text-white/40 absolute right-4 pointer-events-none" />
        </div>
      </div>

      {/* Injection Mode */}
      <div className="space-y-3 mt-6">
        <label className="text-xs font-semibold text-white/40 uppercase tracking-widest pl-1">Delivery Method</label>
        <div className="grid grid-cols-3 gap-3">
          {(['auto', 'manual', 'clipboard'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`relative group overflow-hidden rounded-xl p-[1px] transition-all duration-300 ${mode === m ? 'scale-105' : 'hover:scale-105'}`}
            >
              <div className={`absolute inset-0 transition-opacity duration-300 ${mode === m ? 'toffee-gradient opacity-100' : 'bg-white/10 opacity-50 group-hover:opacity-100'}`} />
              <div className={`relative h-full flex flex-col items-center justify-center p-3 rounded-xl backdrop-blur-md transition-colors duration-300 ${mode === m ? 'bg-[#0A0A0A]/60' : 'bg-[#0A0A0A]/90'}`}>
                <p className={`text-xs font-semibold capitalize ${mode === m ? 'text-white' : 'text-white/60'}`}>{m}</p>
                <p className="text-[10px] text-white/40 mt-1">
                  {m === 'auto' && 'Prepend'}
                  {m === 'manual' && 'On trigger'}
                  {m === 'clipboard' && 'Copy'}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Token Budget */}
      <div className="space-y-3 mt-6 glass-card p-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-white/60 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#F59E0B]" />
            Context Budget
          </label>
          <span className="text-xs font-mono font-bold text-[#F59E0B]">{tokenBudget.toLocaleString()}</span>
        </div>
        <input
          id="token-budget-slider"
          type="range"
          min="100"
          max="128000"
          value={tokenBudget}
          onChange={(e) => setTokenBudget(parseInt(e.target.value, 10))}
          step="100"
          className="w-full accent-[#F59E0B] h-1.5 bg-black/40 rounded-full appearance-none outline-none"
        />
        <div className="flex justify-between text-[10px] text-white/40 font-mono">
          <span>100</span>
          <span>128K</span>
        </div>
      </div>

      {/* Inject Button */}
      <div className="mt-8">
        <button
          id="btn-inject-context"
          className="w-full relative group overflow-hidden rounded-2xl p-[1px] disabled:opacity-50"
          disabled={isInjecting || !selectedBundleId}
          onClick={handleInject}
        >
          <div className="absolute inset-0 toffee-gradient opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="relative flex items-center justify-center gap-2 px-6 py-4 bg-[#0A0A0A]/80 backdrop-blur-xl rounded-2xl group-hover:bg-transparent transition-colors duration-300">
            {isInjecting ? <Loader2 className="w-5 h-5 text-white animate-spin" /> : <Zap className="w-5 h-5 text-white" />}
            <span className="text-base font-semibold text-white tracking-wide">
              {isInjecting ? 'Transferring...' : 'Inject Context'}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
}
