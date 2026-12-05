import type { RawConversation, ConversationTurn } from '@toffee/shared';
import { BasePlatformAdapter, initializeAdapter, type InjectionOptions, type InjectionResult, type ModelInfo } from './types';

class GeminiAdapter extends BasePlatformAdapter {
  readonly platformId = 'gemini';
  readonly hostPatterns = ['gemini.google.com'];

  // ── DOM Selectors (maintained for Gemini UI) ────────────
  private readonly SELECTORS = {
    conversationContainer: 'chat-app, main',
    messageGroup: 'user-query, user-message, model-response',
    codeBlock: 'pre code',
    textarea: 'rich-textarea .ql-editor, .ql-editor[contenteditable="true"], rich-textarea p',
    modelSelector: '.model-selector-button',
  };

  async extractConversation(): Promise<RawConversation> {
    console.log('[Toffee:Gemini] Starting conversation extraction...');

    await this.scrollToLoadAll(this.SELECTORS.conversationContainer);

    const messageElements = this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    );
    const turns: ConversationTurn[] = [];

    for (const el of messageElements) {
      const tag = el.tagName.toLowerCase();
      const isUser =
        tag === 'user-query' ||
        tag === 'user-message' ||
        el.classList.contains('user-query') ||
        el.closest('user-query, user-message, .user-message-container') !== null;

      const content = el.textContent?.trim() || '';
      if (!content) continue;

      turns.push({
        role: isUser ? 'user' : 'assistant',
        content,
        metadata: {
          hasCode: el.querySelector(this.SELECTORS.codeBlock) !== null,
          hasTable: content.includes('|') && content.includes('---'),
        },
      });
    }

    if (turns.length === 0) {
      turns.push(...this.performFallbackExtraction(this.SELECTORS.conversationContainer));
    }

    if (turns.length === 0) {
      throw new Error('No conversation found on this page. If the UI updated, please wait for a Toffee update or capture manually.');
    }

    console.log(`[Toffee:Gemini] Extracted ${turns.length} turns`);

    return {
      platform: 'gemini',
      model: this.detectModel() || 'gemini-2.5-pro',
      capturedAt: new Date().toISOString(),
      turns,
    };
  }

  async injectContext(formattedPrompt: string, opts: InjectionOptions): Promise<InjectionResult> {
    return this.injectWithClipboardFallback(this.SELECTORS.textarea, formattedPrompt, opts);
  }

  detectModel(): string | null {
    const modelEl = this.safeQuerySelector(this.SELECTORS.modelSelector);
    if (modelEl?.textContent) {
      const text = modelEl.textContent.toLowerCase();
      if (text.includes('2.5')) return 'gemini-2.5-pro';
      if (text.includes('advanced')) return 'gemini-advanced';
      if (text.includes('1.5 pro')) return 'gemini-1.5-pro';
    }
    return null;
  }

  getSupportedModels(): ModelInfo[] {
    return [
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', maxContextWindow: 1_000_000 },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro', maxContextWindow: 2_000_000 },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash', maxContextWindow: 1_000_000 },
    ];
  }

  getMessageCount(): number {
    return this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    ).length;
  }
}

initializeAdapter(new GeminiAdapter());
