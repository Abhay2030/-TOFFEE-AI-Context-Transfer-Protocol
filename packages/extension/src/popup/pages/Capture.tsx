import { useEffect, useState } from 'react';
import { Scan, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { v4 as uuid } from 'uuid';
import { useCaptureStore } from '../stores/captureStore';
import { useSettingsStore } from '../stores/settingsStore';
import { db } from '../../db/database';
import { generateToffeeBundle } from '../../core/bundleGenerator';

export default function Capture() {
  const {
    status,
    detectedPlatform,
    capturedConversationId,
    messageCount,
    progress,
    errorMessage,
    setStatus,
    setDetectedPlatform,
    setCapturedConversationId,
    setMessageCount,
    setProgress,
    setError,
    reset,
  } = useCaptureStore();

  const { defaultCompressionProfile } = useSettingsStore();
  const [profile, setProfile] = useState<'minimal' | 'standard' | 'full'>(defaultCompressionProfile);

  useEffect(() => {
    setProfile(defaultCompressionProfile);
  }, [defaultCompressionProfile]);

  useEffect(() => {
    chrome.runtime
      .sendMessage({ type: 'DETECT_PLATFORM' })
      .then((res: { platform?: string | null } | undefined) => {
        setDetectedPlatform(res?.platform ?? null);
      })
      .catch(() => {
        setDetectedPlatform(null);
      });
  }, [setDetectedPlatform]);

  const handleExtract = async () => {
    setStatus('capturing');
    setProgress(25);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: 'CAPTURE_REQUEST',
        payload: { selective: false },
      })) as {
        success?: boolean;
        conversationId?: string;
        platform?: string;
        messageCount?: number;
        error?: string;
      };

      if (response?.success) {
        if (response.platform) setDetectedPlatform(response.platform);
        setCapturedConversationId(response.conversationId ?? null);
        setMessageCount(response.messageCount ?? 0);
        setProgress(100);
        setStatus('complete');
      } else {
        setError(response?.error || 'Failed to capture conversation');
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleGenerateBundle = async () => {
    setStatus('capturing');
    setProgress(60);

    try {
      const conversation = capturedConversationId
        ? await db.conversations.get(capturedConversationId)
        : (await db.conversations.orderBy('capturedAt').reverse().limit(1).toArray())[0];

      if (!conversation) {
        throw new Error('No captured conversation found in local storage');
      }

      const storedBundle = await generateToffeeBundle(conversation, { profile });
      await db.bundles.put(storedBundle);
      await db.conversations.update(conversation.id, { processed: true });
      await db.tokenUsage.put({
        id: uuid(),
        eventType: 'compress',
        platform: storedBundle.sourcePlatform,
        tokensConsumed: storedBundle.tokenCountOriginal,
        tokensSaved: Math.max(0, storedBundle.tokenCountOriginal - storedBundle.tokenCountBundle),
        bundleId: storedBundle.id,
        createdAt: new Date().toISOString(),
      });

      setProgress(100);
      reset();
      window.dispatchEvent(new CustomEvent('navigate', { detail: { tab: 'home' } }));
    } catch (e: unknown) {
      console.error(e);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="pt-2 pb-28 space-y-6">
      <div className="text-center space-y-3 py-6 relative">
        {(status === 'detecting' || status === 'capturing') && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32">
            <div className="absolute inset-0 border-2 border-[#F59E0B] rounded-full animate-ping opacity-20" />
            <div className="absolute inset-2 border border-[#F59E0B] rounded-full animate-ping opacity-40" style={{ animationDelay: '300ms' }} />
          </div>
        )}

        <div
          className={`
            relative w-20 h-20 mx-auto rounded-full flex items-center justify-center transition-all duration-500 z-10
            ${status === 'idle' ? 'bg-white/5 border border-white/10 shadow-inner' : ''}
            ${status === 'detecting' ? 'toffee-gradient shadow-[0_0_40px_rgba(245,158,11,0.4)]' : ''}
            ${status === 'capturing' ? 'toffee-gradient shadow-[0_0_40px_rgba(245,158,11,0.4)] scale-110' : ''}
            ${status === 'complete' ? 'bg-emerald-500/20 border border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.3)]' : ''}
            ${status === 'error' ? 'bg-rose-500/20 border border-rose-500/50 shadow-[0_0_30px_rgba(225,29,72,0.3)]' : ''}
          `}
        >
          {status === 'idle' && <Scan className="w-8 h-8 text-white/50" />}
          {status === 'detecting' && <Loader2 className="w-8 h-8 text-white animate-spin" />}
          {status === 'capturing' && <Loader2 className="w-8 h-8 text-white animate-spin" />}
          {status === 'complete' && <CheckCircle2 className="w-8 h-8 text-emerald-400" />}
          {status === 'error' && <AlertCircle className="w-8 h-8 text-rose-400" />}
        </div>

        <div className="relative z-10 mt-6">
          <h2 className="text-lg font-bold text-white tracking-wide">
            {status === 'idle' && 'Ready to Extract'}
            {status === 'detecting' && 'Detecting AI Interface...'}
            {status === 'capturing' && 'Extracting Memory Crystal...'}
            {status === 'complete' && 'Extraction Successful'}
            {status === 'error' && 'Extraction Failed'}
          </h2>
        </div>

        {detectedPlatform && (
          <p className="text-sm text-white/50 mt-1">
            Target:
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#F59E0B] bg-[#F59E0B]/10 px-2 py-0.5 rounded-full ml-1">
              {detectedPlatform}
            </span>
          </p>
        )}

        {status === 'error' && (
          <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 text-center shadow-lg backdrop-blur-md">
            {errorMessage?.includes('Content script not available')
              ? <span><strong>Tab is stale!</strong> Please press F5 to refresh this page so the extension can connect.</span>
              : errorMessage || 'Unknown error occurred'}
          </div>
        )}
      </div>

      {/* Progress */}
      {status === 'capturing' && (
        <div className="space-y-3 glass-card p-4">
          <div className="flex justify-between text-xs text-white/60 font-medium">
            <span className="animate-pulse">Processing conversation...</span>
            <span className="text-[#F59E0B]">{messageCount} nodes found</span>
          </div>
          <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden shadow-inner">
            <div
              className="h-full toffee-gradient rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Compression Profile Selector */}
      {status === 'complete' && (
        <div className="space-y-2 glass-card p-3">
          <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Compression Profile</p>
          <div className="grid grid-cols-3 gap-2">
            {(['minimal', 'standard', 'full'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProfile(p)}
                className={`py-2 px-2 rounded-xl text-xs font-semibold capitalize border transition-all ${
                  profile === p
                    ? 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-white'
                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-3 mt-4">
        {(status === 'idle' || status === 'error') && (
          <button
            id="btn-start-capture"
            className="w-full relative group overflow-hidden rounded-2xl p-[1px]"
            onClick={handleExtract}
          >
            <div className="absolute inset-0 toffee-gradient opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative flex items-center justify-center gap-2 px-6 py-4 bg-[#0A0A0A]/80 backdrop-blur-xl rounded-2xl group-hover:bg-transparent transition-colors duration-300">
              <Scan className="w-5 h-5 text-white" />
              <span className="text-base font-semibold text-white tracking-wide">Extract Context</span>
            </div>
          </button>
        )}

        {status === 'complete' && (
          <div className="space-y-3">
            <button
              id="btn-generate-bundle"
              className="w-full relative group overflow-hidden rounded-2xl p-[1px]"
              onClick={handleGenerateBundle}
            >
              <div className="absolute inset-0 bg-emerald-500 opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="relative flex items-center justify-center gap-2 px-6 py-4 bg-[#0A0A0A]/80 backdrop-blur-xl rounded-2xl group-hover:bg-transparent transition-colors duration-300">
                <CheckCircle2 className="w-5 h-5 text-white" />
                <span className="text-base font-semibold text-white tracking-wide">Save to Memory</span>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Tips */}
      <div className="glass-card p-4 space-y-2 mt-8 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-32 h-32 bg-[#F59E0B]/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 group-hover:bg-[#F59E0B]/20 transition-colors" />
        <p className="text-xs font-bold text-[#F59E0B] tracking-wider uppercase">💡 Pro Tip</p>
        <p className="text-xs text-white/60 leading-relaxed relative z-10">
          Open any conversation on ChatGPT, Claude, Gemini, Copilot, Grok, or Perplexity in Microsoft Edge to extract context.
        </p>
      </div>
    </div>
  );
}
