import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FolderOpen, Plus, Search, FileText, ArrowRightLeft, Trash2, Copy, Check, Loader2 } from 'lucide-react';
import { useLibraryStore } from '../stores/libraryStore';
import { db } from '../../db/database';

export default function Home() {
  const { bundles, setBundles, removeBundle, searchQuery, setSearchQuery } = useLibraryStore();
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch bundles on mount
  useEffect(() => {
    async function fetchBundles() {
      try {
        const storedBundles = await db.bundles.orderBy('createdAt').reverse().toArray();
        setBundles(storedBundles as any);
      } catch (err) {
        console.error('Failed to load bundles:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchBundles();
  }, [setBundles]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await db.bundles.delete(id);
      removeBundle(id);
    } catch (err) {
      console.error('Failed to delete bundle:', err);
    }
  };

  const handleCopy = async (id: string, bundleData: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(bundleData);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy bundle:', err);
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Enforce a hard file size limit before reading (5 MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('Import failed: File exceeds the 5 MB size limit for .toffee bundles.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          alert('Import failed: File is not valid JSON.');
          return;
        }

        // ── Schema Validation ─────────────────────────────────
        // Treat every imported .toffee file as UNTRUSTED input.
        // Validate all fields before touching IndexedDB.
        if (
          typeof parsed !== 'object' ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          alert('Unsupported file format. Please import a .toffee backup.');
          return;
        }

        const obj = parsed as Record<string, unknown>;

        // Required fields and type checks
        const validationErrors: string[] = [];

        if (typeof obj.bundleData !== 'string') validationErrors.push('bundleData must be a string');
        if (typeof obj.displayName !== 'string') validationErrors.push('displayName must be a string');
        if (typeof obj.sourcePlatform !== 'string') validationErrors.push('sourcePlatform must be a string');
        if (typeof obj.sourceModel !== 'string') validationErrors.push('sourceModel must be a string');
        if (typeof obj.compressionProfile !== 'string') validationErrors.push('compressionProfile must be a string');
        if (typeof obj.tokenCountOriginal !== 'number') validationErrors.push('tokenCountOriginal must be a number');
        if (typeof obj.tokenCountBundle !== 'number') validationErrors.push('tokenCountBundle must be a number');
        if (!Array.isArray(obj.tags)) validationErrors.push('tags must be an array');
        if (typeof obj.createdAt !== 'string') validationErrors.push('createdAt must be a string');
        if (typeof obj.version !== 'number') validationErrors.push('version must be a number');

        // Length limits to prevent oversized data
        if (typeof obj.displayName === 'string' && obj.displayName.length > 512) {
          validationErrors.push('displayName exceeds 512 character limit');
        }
        if (typeof obj.bundleData === 'string' && obj.bundleData.length > 5_000_000) {
          validationErrors.push('bundleData exceeds size limit');
        }
        if (Array.isArray(obj.tags) && obj.tags.length > 50) {
          validationErrors.push('tags array exceeds 50 item limit');
        }
        if (Array.isArray(obj.tags) && obj.tags.some((t) => typeof t !== 'string' || t.length > 100)) {
          validationErrors.push('Each tag must be a string under 100 characters');
        }

        if (validationErrors.length > 0) {
          alert(`Import failed: Invalid bundle format.\n\n${validationErrors.join('\n')}`);
          return;
        }

        // Safe to import — assign a new ID to prevent ID collisions
        const safeBundle = {
          ...(obj as any),
          id: crypto.randomUUID(), // Always generate a new ID for imported bundles
          hmacSignature: typeof obj.hmacSignature === 'string' ? obj.hmacSignature : '',
          updatedAt: new Date().toISOString(),
        };
        await db.bundles.put(safeBundle);

        // Refresh bundles
        const storedBundles = await db.bundles.orderBy('createdAt').reverse().toArray();
        setBundles(storedBundles as any);
      } catch (err) {
        console.error('Import failed', err);
        alert('Failed to import bundle. File is corrupted or invalid.');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  // Filter bundles based on search query
  const filteredBundles = bundles.filter(b => 
    b.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.sourcePlatform.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (b.tags && b.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase())))
  );

  return (
    <div className="pt-2 pb-28 space-y-6">
      {/* Search */}
      <div className="relative group">
        <div className="absolute inset-0 bg-white/5 rounded-full blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div className="relative glass-pill flex items-center px-4 py-2 ring-1 ring-white/10 group-focus-within:ring-[#F59E0B]/50 transition-all">
          <Search className="w-4 h-4 text-white/50 mr-2" />
          <input
            id="search-bundles"
            type="text"
            placeholder="Search your memories..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent border-none outline-none text-sm text-white placeholder:text-white/30"
          />
        </div>
      </div>

      {/* Hidden File Input */}
      <input 
        type="file" 
        accept=".toffee,.json" 
        className="hidden" 
        ref={fileInputRef} 
        onChange={handleImport} 
      />

      {/* Quick Actions */}
      <div className="flex gap-3">
        <button 
          id="btn-new-capture" 
          onClick={() => window.dispatchEvent(new CustomEvent('navigate', { detail: { tab: 'capture' } }))}
          className="flex-1 relative group overflow-hidden rounded-2xl p-[1px]"
        >
          <div className="absolute inset-0 toffee-gradient opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="relative h-full flex items-center justify-center gap-2 px-4 py-3 bg-[#0A0A0A]/80 backdrop-blur-xl rounded-2xl group-hover:bg-[#0A0A0A]/60 transition-colors duration-300">
            <Plus className="w-4 h-4 text-[#F59E0B]" />
            <span className="text-sm font-semibold text-white">Capture</span>
          </div>
        </button>
        <button 
          id="btn-import-bundle" 
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 glass-card flex items-center justify-center gap-2 px-4 py-3 hover:bg-white/10 transition-colors duration-300 group"
        >
          <FolderOpen className="w-4 h-4 text-white/60 group-hover:text-white transition-colors" />
          <span className="text-sm font-medium text-white/80 group-hover:text-white transition-colors">Import</span>
        </button>
      </div>

      {/* Bundle List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-white/40 uppercase tracking-widest">
            Memories ({filteredBundles.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center p-10">
            <Loader2 className="w-6 h-6 text-[#F59E0B] animate-spin" />
          </div>
        ) : filteredBundles.length === 0 ? (
          <EmptyState searchQuery={searchQuery} />
        ) : (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filteredBundles.map((bundle, i) => (
                <motion.div
                  key={bundle.id}
                  layout
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                  transition={{ delay: i * 0.05, type: 'spring', stiffness: 300, damping: 25 }}
                  className="group relative"
                >
                  {/* Crystal Glow Effect behind card */}
                  <div className="absolute inset-0 toffee-gradient opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-500 rounded-2xl" />
                  
                  <div className="relative glass-card p-4 hover:ring-[#F59E0B]/30 transition-all duration-300">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="mt-0.5 w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 shadow-inner group-hover:scale-110 transition-transform duration-300">
                          <FileText className="w-5 h-5 text-white/80" />
                        </div>
                        <div className="min-w-0 flex-1 pr-2">
                          <p className="text-sm font-medium text-white truncate group-hover:text-[#F59E0B] transition-colors">
                            {bundle.displayName || 'Untitled Memory'}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full bg-white/10 text-white/60">
                              {bundle.sourcePlatform}
                            </span>
                            <span className="text-[10px] text-white/40">
                              {bundle.tokenCountBundle?.toLocaleString() || 0} tokens
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      {/* Hover Actions */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[#0A0A0A]/90 p-1 rounded-lg backdrop-blur-md">
                        <button 
                          onClick={(e) => handleCopy(bundle.id, (bundle as any).bundleData, e)}
                          className="p-1.5 rounded-md hover:bg-white/10 transition-colors"
                          title="Copy Context"
                        >
                          {copiedId === bundle.id ? (
                            <Check className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4 text-white/60 hover:text-white" />
                          )}
                        </button>
                        <button 
                          onClick={(e) => handleDelete(bundle.id, e)}
                          className="p-1.5 rounded-md hover:bg-red-500/20 transition-colors"
                          title="Delete Memory"
                        >
                          <Trash2 className="w-4 h-4 text-white/60 hover:text-red-400" />
                        </button>
                        <button 
                          onClick={() => {
                            localStorage.setItem('toffee_inject_preselect', bundle.id);
                            window.dispatchEvent(new CustomEvent('navigate', { detail: { tab: 'inject' } }));
                          }}
                          className="p-1.5 rounded-md hover:bg-[#F59E0B]/20 transition-colors"
                          title="Inject Context"
                        >
                          <ArrowRightLeft className="w-4 h-4 text-white/60 hover:text-[#F59E0B]" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ searchQuery }: { searchQuery: string }) {
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="text-center py-12 px-4 relative overflow-hidden glass-card rounded-2xl"
    >
      <div className="absolute inset-0 bg-[#F59E0B] blur-[100px] opacity-10 rounded-full animate-pulse" />
      <div className="relative w-16 h-16 mx-auto rounded-2xl bg-white/5 flex items-center justify-center mb-4 shadow-[0_0_30px_rgba(245,158,11,0.2)]">
        {searchQuery ? (
          <Search className="w-8 h-8 text-white/50" />
        ) : (
          <FileText className="w-8 h-8 text-[#F59E0B]" />
        )}
      </div>
      <div className="relative">
        <p className="text-base font-semibold text-white">
          {searchQuery ? 'No results found' : 'No memories yet'}
        </p>
        <p className="text-xs text-white/50 mt-2 leading-relaxed max-w-[200px] mx-auto">
          {searchQuery 
            ? `We couldn't find any memories matching "${searchQuery}".`
            : <><strong className="text-[#F59E0B] font-medium">Capture</strong> conversations to extract your first memory crystal.</>
          }
        </p>
      </div>
    </motion.div>
  );
}
