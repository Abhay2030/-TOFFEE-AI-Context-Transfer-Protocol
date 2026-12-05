import type { RawConversation, ConversationTurn } from '@toffee/shared';
import { BasePlatformAdapter, initializeAdapter, type InjectionOptions, type InjectionResult, type ModelInfo } from './types';

class GrokAdapter extends BasePlatformAdapter {
  readonly platformId = 'grok';
  readonly hostPatterns = ['grok.com', 'x.com'];

  // ── DOM Selectors (maintained for Grok UI) ────────────
  private readonly SELECTORS = {
    conversationContainer: 'div[data-testid="conversation"], main, div[role="main"]',
    messageGroup: 'div[data-testid="message"], div[dir="auto"].message, div[data-testid="user-message"], div[data-testid="bot-message"]',
    userMessage: 'div[data-testid="user-message"], div[data-message-author="user"]',
    textarea: 'textarea[data-testid="prompt-textarea"], textarea, [contenteditable="true"]',
    modelSelector: 'button[data-testid="model-selector"]',
  };

  async extractConversation(): Promise<RawConversation> {
    console.log('[Toffee:Grok] Starting conversation extraction...');

    await this.scrollToLoadAll(this.SELECTORS.conversationContainer);

    const messageElements = this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    );
    const turns: ConversationTurn[] = [];

    for (const el of messageElements) {
      const isUser =
        el.matches(this.SELECTORS.userMessage) ||
        el.querySelector(this.SELECTORS.userMessage) !== null ||
        el.getAttribute('data-message-author') === 'user';

      const content = el.textContent?.trim() || '';
      if (!content) continue;

      turns.push({
        role: isUser ? 'user' : 'assistant',
        content,
        metadata: {
          hasCode: el.querySelector('pre code') !== null,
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

    console.log(`[Toffee:Grok] Extracted ${turns.length} turns`);

    return {
      platform: 'grok',
      model: this.detectModel() || 'grok-3',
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
      if (text.includes('grok 3')) return 'grok-3';
      if (text.includes('grok 2')) return 'grok-2';
    }
    return null;
  }

  getSupportedModels(): ModelInfo[] {
    return [
      { id: 'grok-3', name: 'Grok 3', maxContextWindow: 131_072 },
      { id: 'grok-2', name: 'Grok 2', maxContextWindow: 32_768 },
    ];
  }

  getMessageCount(): number {
    return this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    ).length;
  }
}

initializeAdapter(new GrokAdapter());
