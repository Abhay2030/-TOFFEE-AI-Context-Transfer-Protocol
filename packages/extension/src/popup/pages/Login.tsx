import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Mail, Lock, LogIn, Eye } from 'lucide-react';
import { auth, signInWithGoogle } from '../../lib/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth/web-extension';
import { useGuestStore } from '../stores/guestStore';
import { seedDemoBundles } from '../../db/demoData';

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { enterGuestMode } = useGuestStore();

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGuestMode = async () => {
    setError('');
    setLoading(true);
    try {
      await seedDemoBundles();
      await enterGuestMode();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to enter guest mode');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[600px] bg-[#0A0A0A] p-4 items-center justify-center relative overflow-hidden">
      {/* Cinematic Background elements */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#F59E0B] rounded-full mix-blend-screen filter blur-[120px] opacity-20 pointer-events-none animate-pulse-soft" />
      <div className="absolute bottom-0 right-0 w-80 h-80 bg-[#9333EA] rounded-full mix-blend-screen filter blur-[100px] opacity-20 pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, filter: 'blur(10px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ 
          type: 'spring', stiffness: 300, damping: 30,
          filter: { type: 'tween', ease: 'easeOut', duration: 0.4 }
        }}
        className="w-full max-w-sm glass-card p-8 border border-white/10 relative z-10"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="relative mb-6">
            <div className="absolute inset-0 bg-[#F59E0B] blur-[20px] opacity-40 rounded-full animate-pulse" />
            <div className="relative w-16 h-16 rounded-full glass flex items-center justify-center shadow-lg shadow-[#F59E0B]/20 ring-1 ring-white/20">
              <Sparkles className="w-8 h-8 text-[#F59E0B]" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Access Toffee</h2>
          <p className="text-sm text-white/50 mt-2 text-center">Synchronize your neural context across all AI models.</p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 text-center shadow-lg backdrop-blur-md">
            {error}
          </div>
        )}

        <button
          onClick={handleGoogleAuth}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 bg-white/10 hover:bg-white/20 border border-white/10 text-white rounded-xl font-semibold text-sm transition-all duration-300 mb-6 shadow-sm disabled:opacity-50"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
            <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-4 mb-6 opacity-50">
          <div className="h-px bg-white/20 flex-1" />
          <span className="text-[10px] font-bold text-white uppercase tracking-widest">or email</span>
          <div className="h-px bg-white/20 flex-1" />
        </div>

        <form onSubmit={handleEmailAuth} className="space-y-4">
          <div className="relative group">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40 group-focus-within:text-[#F59E0B] transition-colors" />
            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#F59E0B]/50 focus:ring-1 focus:ring-[#F59E0B]/50 transition-all shadow-inner"
              required
            />
          </div>
          <div className="relative group">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40 group-focus-within:text-[#F59E0B] transition-colors" />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#F59E0B]/50 focus:ring-1 focus:ring-[#F59E0B]/50 transition-all shadow-inner"
              required
            />
          </div>
          
          <button
            type="submit"
            disabled={loading}
            className="w-full relative group overflow-hidden rounded-xl p-[1px] mt-2 disabled:opacity-50"
          >
            <div className="absolute inset-0 toffee-gradient opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative flex items-center justify-center gap-2 px-6 py-3 bg-[#0A0A0A]/80 backdrop-blur-xl rounded-xl group-hover:bg-transparent transition-colors duration-300">
              <span className="text-sm font-semibold text-white tracking-wide">
                {loading ? 'Authenticating...' : (isLogin ? 'Initialize Session' : 'Create Access Key')}
              </span>
              {!loading && <LogIn className="w-4 h-4 text-white" />}
            </div>
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
            className="text-xs font-medium text-white/40 hover:text-white transition-colors"
          >
            {isLogin ? "No access key? Register" : "Have an access key? Connect"}
          </button>
        </div>

        {/* Guest Mode Divider */}
        <div className="flex items-center gap-4 mt-6 opacity-40">
          <div className="h-px bg-white/20 flex-1" />
          <span className="text-[10px] font-bold text-white uppercase tracking-widest">or</span>
          <div className="h-px bg-white/20 flex-1" />
        </div>

        {/* Guest Mode Button */}
        <button
          id="btn-guest-mode"
          onClick={handleGuestMode}
          disabled={loading}
          className="w-full mt-4 flex items-center justify-center gap-3 py-3 px-4 bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] hover:border-white/20 text-white/70 hover:text-white rounded-xl font-medium text-sm transition-all duration-300 disabled:opacity-50 group"
        >
          <Eye className="w-4 h-4 text-[#F59E0B]/70 group-hover:text-[#F59E0B] transition-colors" />
          <span>Explore as Guest</span>
        </button>
        <p className="text-[10px] text-white/30 text-center mt-2">
          Preview with sample data • No account required
        </p>

        {/* Footer / Legal */}
        <div className="mt-8 flex items-center justify-center gap-4 text-[10px] text-white/40">
          <a href="https://toffee-ai-context-transfer-protocol-red.vercel.app/privacy" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">Privacy Policy</a>
          <span>•</span>
          <a href="https://toffee-ai-context-transfer-protocol-red.vercel.app/terms" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">Terms of Service</a>
        </div>
      </motion.div>
    </div>
  );
}
