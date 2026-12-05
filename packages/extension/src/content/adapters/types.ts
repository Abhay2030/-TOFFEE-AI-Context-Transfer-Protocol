// ============================================================
// PlatformAdapter Interface
// Contract that every AI platform content script must implement
// ============================================================

import type { RawConversation, ConversationTurn } from '@toffee/shared';

export interface InjectionOptions {
  mode: 'auto' | 'manual' | 'clipboard';
  tokenBudget: number;
  template?: string;
}

export interface InjectionResult {
  success: boolean;
  tokensInjected: number;
  method: 'system_prompt' | 'textarea' | 'clipboard';
  error?: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  maxContextWindow: number;
}

interface ToffeeWindow extends Window {
  __toffee_ping_registered?: boolean;
  __toffee_adapters_initialized?: Record<string, boolean>;
}

/**
 * PlatformAdapter: The core abstraction for AI platform integration.
 *
 * Each supported AI platform implements this interface as a content script.
 * Adapters are loaded per-platform based on the manifest.json content_scripts
 * configuration and registered with the adapter registry.
 */
export interface PlatformAdapter {
  /** Unique platform identifier matching Platform enum */
  readonly platformId: string;

  /** Hostname patterns this adapter handles */
  readonly hostPatterns: string[];

  /** Check if this adapter can operate on the current page */
  detect(): boolean;

  /** Extract the complete visible conversation history */
  extractConversation(): Promise<RawConversation>;

  /** Inject a formatted context bundle into the current conversation */
  injectContext(formattedPrompt: string, opts: InjectionOptions): Promise<InjectionResult>;

  /** Get the current model being used (if detectable) */
  detectModel(): string | null;

  /** Get supported models for this platform */
  getSupportedModels(): ModelInfo[];

  /** Get the estimated message count without full extraction */
  getMessageCount(): number;
}

/**
 * Base class with shared utilities for all platform adapters.
 */
export abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract readonly platformId: string;
  abstract readonly hostPatterns: string[];

  detect(): boolean {
    return this.hostPatterns.some((pattern) =>
      window.location.hostname.includes(pattern)
    );
  }

  abstract extractConversation(): Promise<RawConversation>;
  abstract injectContext(formattedPrompt: string, opts: InjectionOptions): Promise<InjectionResult>;
  abstract detectModel(): string | null;
  abstract getSupportedModels(): ModelInfo[];
  abstract getMessageCount(): number;

  /**
   * Safely query a DOM element with error handling, recursively piercing open shadow roots.
   */
  protected safeQuerySelector<T extends Element>(selector: string, root: Document | Element | ShadowRoot = document): T | null {
    try {
      const el = root.querySelector<T>(selector);
      if (el) return el;

      const allElements = root.querySelectorAll('*');
      for (const child of Array.from(allElements)) {
        if (child.shadowRoot) {
          const shadowEl = this.safeQuerySelector<T>(selector, child.shadowRoot);
          if (shadowEl) return shadowEl;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Safely query all matching DOM elements, recursively piercing open shadow roots.
   */
  protected safeQuerySelectorAll<T extends Element>(selector: string, root: Document | Element | ShadowRoot = document): T[] {
    try {
      const results: T[] = [];
      results.push(...Array.from(root.querySelectorAll<T>(selector)));

      const allElements = root.querySelectorAll('*');
      for (const child of Array.from(allElements)) {
        if (child.shadowRoot) {
          results.push(...this.safeQuerySelectorAll<T>(selector, child.shadowRoot));
        }
      }
      return results;
    } catch {
      return [];
    }
  }

  /**
   * Filter out elements that are descendants of another matched element in the same list,
   * preventing duplicate conversation turns when selectors match nested wrappers.
   */
  protected deduplicateNestedElements<T extends Element>(elements: T[]): T[] {
    const set = new Set<Element>(elements);
    return elements.filter((el) => {
      let parent = el.parentElement;
      while (parent) {
        if (set.has(parent)) return false;
        parent = parent.parentElement;
      }
      return true;
    });
  }

  /**
   * Wait for a DOM element to appear (for lazy-loaded content).
   */
  protected waitForElement(selector: string, timeoutMs = 5000): Promise<Element | null> {
    return new Promise((resolve) => {
      const existing = document.querySelector(selector);
      if (existing) {
        resolve(existing);
        return;
      }

      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          observer.disconnect();
          resolve(el);
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeoutMs);
    });
  }

  /**
   * Scroll to load all lazy-loaded conversation messages.
   */
  protected async scrollToLoadAll(containerSelector: string, delayMs = 300): Promise<void> {
    const container = this.safeQuerySelector(containerSelector);
    if (!container) return;

    let previousHeight = 0;
    let attempts = 0;
    const maxAttempts = 50;

    while (attempts < maxAttempts) {
      container.scrollTop = 0;
      await this.sleep(delayMs);

      if (container.scrollHeight === previousHeight) break;
      previousHeight = container.scrollHeight;
      attempts++;
    }

    container.scrollTop = container.scrollHeight;
  }

  /**
   * Graceful Degradation: Fallback extraction if primary DOM selectors fail.
   */
  protected performFallbackExtraction(containerSelector: string): ConversationTurn[] {
    console.warn(`[Toffee:${this.platformId}] Primary selectors failed. Attempting universal fallback extraction...`);
    const turns: ConversationTurn[] = [];
    const container = this.safeQuerySelector(containerSelector) || document.body;

    const contentNodes = this.safeQuerySelectorAll(
      'p, div.whitespace-pre-wrap, div.prose, div.markdown, div[dir="auto"], pre, code, .text-base, .message, user-message, model-response',
      container
    );

    let combinedContent = '';
    const seenText = new Set<string>();

    contentNodes.forEach((node) => {
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return;

      const text = node.textContent?.trim();
      if (text && text.length > 8 && !seenText.has(text)) {
        seenText.add(text);

        if (node.tagName.toLowerCase() === 'pre' || node.tagName.toLowerCase() === 'code') {
          combinedContent += `\n\`\`\`\n${text}\n\`\`\`\n\n`;
        } else {
          combinedContent += text + '\n\n';
        }
      }
    });

    const finalContent = combinedContent.trim();
    if (finalContent.length > 0) {
      turns.push({
        role: 'assistant',
        content: finalContent,
        metadata: {
          hasCode: finalContent.includes('```') || finalContent.includes('function ') || finalContent.includes('const '),
          hasTable: finalContent.includes('|') && finalContent.includes('---'),
        },
      });
    }

    return turns;
  }

  /**
   * Type text into a resolved HTMLElement (textarea, input, or contenteditable).
   * Robust against React synthetic events, Vue, and ProseMirror/Slate/Quill editors.
   */
  protected typeIntoElement(el: HTMLElement | null, text: string): boolean {
    if (!el) return false;

    el.focus();

    if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
      const proto = el instanceof HTMLInputElement
        ? window.HTMLInputElement.prototype
        : window.HTMLTextAreaElement.prototype;
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    if (el.getAttribute('contenteditable') === 'true' || el.isContentEditable) {
      const execSuccess = document.execCommand('insertText', false, text);
      if (execSuccess) return true;

      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', text);
      const pasteEvent = new ClipboardEvent('paste', {
        clipboardData: dataTransfer,
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(pasteEvent);
      return true;
    }

    return false;
  }

  /**
   * Query an element by selector and type text into it.
   */
  protected async typeIntoTextarea(selector: string, text: string): Promise<boolean> {
    const el = this.safeQuerySelector<HTMLElement>(selector);
    return this.typeIntoElement(el, text);
  }

  /**
   * Shared injection flow with clipboard mode and automatic clipboard fallback.
   */
  protected async injectWithClipboardFallback(
    selector: string,
    formattedPrompt: string,
    opts: InjectionOptions
  ): Promise<InjectionResult> {
    if (opts.mode === 'clipboard') {
      await navigator.clipboard.writeText(formattedPrompt);
      return { success: true, tokensInjected: Math.ceil(formattedPrompt.length / 4), method: 'clipboard' };
    }

    const success = await this.typeIntoTextarea(selector, formattedPrompt);
    if (!success) {
      console.warn(`[Toffee:${this.platformId}] textarea injection failed, falling back to clipboard`);
      await navigator.clipboard.writeText(formattedPrompt);
      return { success: true, tokensInjected: Math.ceil(formattedPrompt.length / 4), method: 'clipboard' };
    }

    return {
      success: true,
      tokensInjected: Math.ceil(formattedPrompt.length / 4),
      method: 'textarea',
    };
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Register a PING handler so the background service worker can verify
   * this content script is alive and responsive.
   */
  registerPingHandler(): void {
    const win = window as ToffeeWindow;
    if (win.__toffee_ping_registered) return;
    win.__toffee_ping_registered = true;

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.type === 'TOFFEE_PING') {
        sendResponse({ pong: true, platform: this.platformId });
        return true;
      }
    });
  }
}

/**
 * Shared content-script bootstrap for all platform adapters.
 * Guards against duplicate initialization and handles CAPTURE_REQUEST / INJECT_CONTEXT.
 */
export function initializeAdapter(adapter: BasePlatformAdapter): void {
  const win = window as ToffeeWindow;
  win.__toffee_adapters_initialized = win.__toffee_adapters_initialized || {};

  if (win.__toffee_adapters_initialized[adapter.platformId] || !adapter.detect()) {
    return;
  }

  win.__toffee_adapters_initialized[adapter.platformId] = true;
  console.log(`[Toffee] ${adapter.platformId} platform detected`);

  adapter.registerPingHandler();

  chrome.runtime.sendMessage({
    type: 'PLATFORM_DETECTED',
    payload: { platform: adapter.platformId, model: adapter.detectModel() },
  }).catch(() => {});

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'CAPTURE_REQUEST') {
      adapter
        .extractConversation()
        .then((conversation) => {
          sendResponse({
            success: true,
            messageCount: conversation.turns.length,
            conversation,
          });
        })
        .catch((error: unknown) => {
          const msg = error instanceof Error ? error.message : String(error);
          chrome.runtime.sendMessage({
            type: 'CAPTURE_ERROR',
            payload: { error: msg },
          }).catch(() => {});
          sendResponse({ success: false, error: msg });
        });
      return true;
    }

    if (message.type === 'INJECT_CONTEXT') {
      const payload = message.payload as { formattedPrompt: string; options: InjectionOptions };
      adapter
        .injectContext(payload.formattedPrompt, payload.options)
        .then(sendResponse)
        .catch((error: unknown) => {
          sendResponse({
            success: false,
            error: error instanceof Error ? error.message : String(error),
          });
        });
      return true;
    }
  });
}
