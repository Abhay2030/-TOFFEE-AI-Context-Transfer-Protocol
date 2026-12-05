// ============================================================
// MV3 Service Worker — Background Script
// Production-grade content script injection & message routing
// ============================================================

import type { RawConversation } from '@toffee/shared';
import { requestPersistentStorage, db } from '../db/database';
import { v4 as uuid } from 'uuid';
import { runFullSync, getSyncStatus, queueDeleteForSync } from './syncEngine';

// ── Installation & Setup ─────────────────────────────────────

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    console.log('[Toffee] Extension installed — requesting persistent storage');
    const persisted = await requestPersistentStorage();
    console.log(`[Toffee] Persistent storage: ${persisted ? 'granted' : 'best-effort'}`);

    // Set default settings in chrome.storage
    await chrome.storage.local.set({
      toffee_settings: {
        cloudSync: false,
        darkMode: true,
        language: 'en',
        defaultCompressionProfile: 'standard',
        defaultTokenBudget: 4096,
        defaultInjectionMode: 'auto',
        onboardingComplete: false,
      },
    });
  }

  if (details.reason === 'update') {
    console.log(`[Toffee] Extension updated to v${chrome.runtime.getManifest().version}`);
  }
});

// ── Message Router ───────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const fireAndForget = ['PLATFORM_DETECTED', 'CAPTURE_RESULT', 'CAPTURE_ERROR'];
  const isAsync = !fireAndForget.includes(message.type);

  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error: unknown) => {
      console.error('[Toffee] Message handling error:', error);
      sendResponse({ error: error instanceof Error ? error.message : String(error) });
    });

  return isAsync; // Only hold the port open if necessary
});

async function handleMessage(
  message: { type: string; payload?: unknown },
  _sender: chrome.runtime.MessageSender
): Promise<unknown> {
  switch (message.type) {
    case 'DETECT_PLATFORM':
      return handleDetectPlatform();

    case 'CAPTURE_REQUEST':
      return handleCaptureRequest();

    case 'CAPTURE_RESULT':
      return handleCaptureResult(message.payload);

    case 'CAPTURE_ERROR':
      return handleCaptureError(message.payload);

    case 'PLATFORM_DETECTED':
      return handlePlatformDetected(message.payload);

    case 'INJECT_REQUEST':
      return handleInjectRequest(message.payload);

    case 'GET_LIBRARY':
      return handleGetLibrary();

    case 'SYNC_STATUS':
      return handleSyncStatus();

    case 'TRIGGER_SYNC':
      return handleTriggerSync();

    case 'DELETE_BUNDLE':
      return handleDeleteBundle(message.payload);

    default:
      console.warn(`[Toffee] Unknown message type: ${message.type}`);
      return { error: `Unknown message type: ${message.type}` };
  }
}

// ── Platform URL Mapping ─────────────────────────────────────

interface WebAccessibleResourceEntry {
  resources?: string[];
  matches?: string[];
}

function detectPlatformFromUrl(tabUrl: string): string | null {
  try {
    const { hostname, pathname } = new URL(tabUrl);
    if (hostname.includes('chatgpt.com') || hostname.includes('chat.openai.com')) return 'chatgpt';
    if (hostname.includes('claude.ai')) return 'claude';
    if (hostname.includes('gemini.google.com')) return 'gemini';
    if (hostname.includes('copilot.microsoft.com') || (hostname.includes('bing.com') && pathname.startsWith('/chat'))) {
      return 'copilot';
    }
    if (hostname.includes('grok.com') || (hostname.includes('x.com') && pathname.startsWith('/i/grok'))) {
      return 'grok';
    }
    if (hostname.includes('perplexity.ai')) return 'perplexity';
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolve content script JS files for the active tab URL by reading
 * the manifest's content_scripts entries (and web_accessible_resources
 * fallback if present).
 */
function getContentScriptChunks(tabUrl: string): string[] {
  try {
    const manifest = chrome.runtime.getManifest();
    const url = new URL(tabUrl);

    const contentScripts = manifest.content_scripts || [];
    for (const entry of contentScripts) {
      const matches = entry.matches || [];
      if (matches.some((pattern) => urlMatchesPattern(url, pattern))) {
        const jsFiles = (entry.js || []).filter((r) => r.endsWith('.js'));
        if (jsFiles.length > 0) {
          return jsFiles;
        }
      }
    }

    const resources = (manifest.web_accessible_resources || []) as WebAccessibleResourceEntry[];
    for (const entry of resources) {
      if (typeof entry !== 'object' || !entry.matches) continue;

      const matches = entry.matches || [];
      if (matches.length === 1 && matches[0] === '<all_urls>') continue;

      for (const pattern of matches) {
        if (pattern === '<all_urls>') continue;

        if (urlMatchesPattern(url, pattern)) {
          const jsChunks = (entry.resources || []).filter((r) => r.endsWith('.js'));
          if (jsChunks.length > 0) {
            return jsChunks;
          }
        }
      }
    }
  } catch (err) {
    console.error('[Toffee] Failed to resolve content script chunks:', err);
  }
  return [];
}

/**
 * Check if a URL matches an Edge extension match pattern.
 * Handles patterns like "https://chat.openai.com/*" and "https://x.com/i/grok*".
 */
function urlMatchesPattern(url: URL, pattern: string): boolean {
  try {
    // Parse the match pattern: scheme://host/path
    const match = pattern.match(/^(\*|https?|ftp):\/\/(\*|(?:\*\.)?[^/*]+)\/(.*)$/);
    if (!match) return false;

    const [, scheme, host, path] = match;

    // Check scheme
    if (scheme !== '*' && scheme !== url.protocol.replace(':', '')) return false;

    // Check host
    if (host !== '*') {
      if (host.startsWith('*.')) {
        const baseDomain = host.slice(2);
        if (url.hostname !== baseDomain && !url.hostname.endsWith('.' + baseDomain)) return false;
      } else {
        if (url.hostname !== host) return false;
      }
    }

    // Check path (escape regex metacharacters except '*')
    if (path !== '*') {
      const escaped = path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      const pathRegex = new RegExp('^/' + escaped + '$');
      if (!pathRegex.test(url.pathname + url.search)) return false;
    }

    return true;
  } catch {
    return false;
  }
}

// ── Content Script Injection Engine ──────────────────────────

/**
 * Probe whether a content script is alive in the given tab.
 * Uses a lightweight ping/pong to avoid false negatives.
 */
async function isContentScriptAlive(tabId: number): Promise<boolean> {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: 'TOFFEE_PING' });
    return response?.pong === true;
  } catch {
    return false;
  }
}

/**
 * Programmatically inject all required content script chunks into a tab.
 * This bypasses CSP restrictions because chrome.scripting.executeScript
 * runs in the "isolated" world and is not subject to page-level CSP.
 *
 * We inject the shared types chunk FIRST, then the platform-specific chunk.
 */
async function injectContentScript(tabId: number, tabUrl: string): Promise<boolean> {
  const chunks = getContentScriptChunks(tabUrl);
  if (chunks.length === 0) {
    console.warn(`[Toffee] No content script chunks found for URL: ${tabUrl}`);
    return false;
  }

  try {
    // Sort: inject shared dependencies first (types), then platform scripts
    const sorted = [...chunks].sort((a, b) => {
      if (a.includes('types')) return -1;
      if (b.includes('types')) return 1;
      return 0;
    });

    for (const chunk of sorted) {
      // Content scripts require the ISOLATED world so chrome.runtime messaging works.
      await chrome.scripting.executeScript({
        target: { tabId },
        files: [chunk],
      });
    }

    // Poll the content script until it's alive, max 2000ms
    let alive = false;
    for (let i = 0; i < 40; i++) {
      if (await isContentScriptAlive(tabId)) {
        alive = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    console.log(`[Toffee] Programmatically injected ${sorted.length} chunks into tab ${tabId}. Alive: ${alive}`);
    return alive;
  } catch (err) {
    console.error('[Toffee] Programmatic injection failed:', err);
    return false;
  }
}

/**
 * Ensure a content script is running in the active tab.
 * First checks if one is already alive (ping), then injects if not.
 */
async function ensureContentScript(tabId: number, tabUrl: string): Promise<boolean> {
  const alive = await isContentScriptAlive(tabId);
  if (alive) {
    console.log('[Toffee] Content script already alive in tab');
    return true;
  }

  console.log('[Toffee] Content script not alive, injecting programmatically...');
  return injectContentScript(tabId, tabUrl);
}

// ── Message Handlers ─────────────────────────────────────────

async function handleDetectPlatform() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) {
    return { platform: null, supported: false };
  }
  const platform = detectPlatformFromUrl(tab.url);
  return { platform, supported: platform !== null };
}

async function handleCaptureRequest() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return { error: 'No active tab found' };

  const platform = detectPlatformFromUrl(tab.url);
  const chunks = getContentScriptChunks(tab.url);
  if (chunks.length === 0) {
    return {
      error:
        'This page is not a supported AI platform. Navigate to ChatGPT, Claude, Gemini, Copilot, Grok, or Perplexity.',
    };
  }

  const ready = await ensureContentScript(tab.id, tab.url);
  if (!ready) {
    return { error: 'Content script not available on this page. Try refreshing the page (F5).' };
  }

  try {
    const response = (await chrome.tabs.sendMessage(tab.id, {
      type: 'CAPTURE_REQUEST',
      payload: { selective: false },
    })) as {
      success?: boolean;
      messageCount?: number;
      conversation?: RawConversation;
      error?: string;
    };

    if (response?.success && response.conversation) {
      const saved = await saveCapturedConversation(response.conversation);
      if (!saved.success) {
        return { success: false, error: saved.error || 'Failed to persist captured conversation' };
      }
      return {
        success: true,
        conversationId: saved.id,
        platform: response.conversation.platform || platform,
        messageCount: response.conversation.turns.length,
      };
    }

    return response;
  } catch {
    return { error: 'Content script not available on this page. Try refreshing the page (F5).' };
  }
}

async function saveCapturedConversation(
  conversation: RawConversation
): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const id = uuid();
    await db.conversations.put({
      id,
      platform: conversation.platform,
      model: conversation.model,
      turns: JSON.stringify(conversation.turns),
      messageCount: conversation.turns.length,
      capturedAt: conversation.capturedAt || new Date().toISOString(),
      processed: false,
    });
    return { success: true, id };
  } catch (error: unknown) {
    console.error('[Toffee] Failed to save conversation:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function handleCaptureResult(payload: unknown) {
  console.log('[Toffee] Capture result received', payload);
  const data = payload as Partial<RawConversation> | null;
  if (!data || !Array.isArray(data.turns) || !data.platform || !data.model) {
    return { success: false, error: 'Invalid payload' };
  }
  return saveCapturedConversation(data as RawConversation);
}

async function handleCaptureError(payload: unknown) {
  console.error('[Toffee] Capture error:', payload);
  return { acknowledged: true };
}

async function handlePlatformDetected(payload: unknown) {
  console.log('[Toffee] Platform detected:', payload);
  return { acknowledged: true };
}

async function handleInjectRequest(payload: unknown) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return { error: 'No active tab found' };

  const chunks = getContentScriptChunks(tab.url);
  if (chunks.length === 0) {
    return {
      error:
        'This page is not a supported AI platform. Navigate to ChatGPT, Claude, Gemini, Copilot, Grok, or Perplexity (or use Clipboard mode).',
    };
  }

  const ready = await ensureContentScript(tab.id, tab.url);
  if (!ready) {
    return { error: 'Content script not available on this page. Try refreshing the page (F5).' };
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: 'INJECT_CONTEXT',
      payload,
    });
    return response;
  } catch {
    return { error: 'Content script not available on this page. Try refreshing the page (F5).' };
  }
}

async function handleGetLibrary() {
  try {
    const bundles = await db.bundles.orderBy('createdAt').reverse().toArray();
    return { bundles, total: bundles.length };
  } catch (error: unknown) {
    console.error('[Toffee] Failed to get library from Dexie:', error);
    return { bundles: [], total: 0, error: error instanceof Error ? error.message : String(error) };
  }
}

async function handleSyncStatus() {
  return getSyncStatus();
}

async function handleTriggerSync() {
  console.log('[Toffee] Manual sync triggered from popup');
  const result = await runFullSync();
  return { success: result.errors.length === 0, ...result };
}

async function handleDeleteBundle(payload: unknown) {
  const data = payload as { bundleId?: string } | null;
  if (!data?.bundleId) return { error: 'Missing bundleId' };

  try {
    // Only queue remote delete for cloud-synced bundles (not local demo bundles)
    if (!data.bundleId.startsWith('demo-')) {
      await queueDeleteForSync(data.bundleId);
    }
    await db.bundles.delete(data.bundleId);
    console.log(`[Toffee] Bundle ${data.bundleId} deleted locally.`);
    return { success: true };
  } catch (error: unknown) {
    console.error('[Toffee] Delete bundle error:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// ── Alarm-based Background Sync ──────────────────────────────

chrome.alarms.get('toffee-sync', (existing) => {
  if (!existing) {
    chrome.alarms.create('toffee-sync', { periodInMinutes: 5 });
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'toffee-sync') {
    runFullSync().catch((err) => {
      console.error('[Toffee] Background sync alarm error:', err);
    });
  }
});

console.log('[Toffee] Service worker initialized');
