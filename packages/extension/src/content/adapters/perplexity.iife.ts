import type { RawConversation, ConversationTurn } from '@toffee/shared';
import { BasePlatformAdapter, initializeAdapter, type InjectionOptions, type InjectionResult, type ModelInfo } from './types';

class PerplexityAdapter extends BasePlatformAdapter {
  readonly platformId = 'perplexity';
  readonly hostPatterns = ['www.perplexity.ai'];

  // ── DOM Selectors (maintained for Perplexity UI) ────────────
  private readonly SELECTORS = {
    conversationContainer: 'main, div.overflow-y-auto, div[role="main"]',
    messageGroup: '.group\\/turn, div.col-span-12, div:has(> .prose)',
    assistantMessage: 'div.prose, div.markdown',
    textarea: 'textarea, [contenteditable="true"]',
    modelSelector: 'button:has(svg[data-icon="sparkles"])',
  };

  async extractConversation(): Promise<RawConversation> {
    console.log('[Toffee:Perplexity] Starting conversation extraction...');

    await this.scrollToLoadAll(this.SELECTORS.conversationContainer);

    const messageElements = this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    );
    const turns: ConversationTurn[] = [];
    const seen = new Set<string>();

    for (const el of messageElements) {
      const userQueryEl = el.querySelector('.text-textMain.font-display, h1');
      const userText = userQueryEl?.textContent?.trim();
      if (userText && !seen.has(`u:${userText}`)) {
        seen.add(`u:${userText}`);
        turns.push({
          role: 'user',
          content: userText,
          metadata: { hasCode: false, hasTable: false },
        });
      }

      const assistantEl = el.querySelector(this.SELECTORS.assistantMessage);
      const assistantText = assistantEl?.textContent?.trim();
      if (assistantText && !seen.has(`a:${assistantText}`)) {
        seen.add(`a:${assistantText}`);
        turns.push({
          role: 'assistant',
          content: assistantText,
          metadata: {
            hasCode: assistantEl?.querySelector('pre code') !== null,
            hasTable: assistantText.includes('|') && assistantText.includes('---'),
          },
        });
      }
    }

    if (turns.length === 0) {
      turns.push(...this.performFallbackExtraction(this.SELECTORS.conversationContainer));
    }

    if (turns.length === 0) {
      throw new Error('No conversation found on this page. If the UI updated, please wait for a Toffee update or capture manually.');
    }

    console.log(`[Toffee:Perplexity] Extracted ${turns.length} turns`);

    return {
      platform: 'perplexity',
      model: this.detectModel() || 'perplexity-default',
      capturedAt: new Date().toISOString(),
      turns,
    };
  }

  async injectContext(formattedPrompt: string, opts: InjectionOptions): Promise<InjectionResult> {
    return this.injectWithClipboardFallback(this.SELECTORS.textarea, formattedPrompt, opts);
  }

  detectModel(): string | null {
    const proToggle = this.safeQuerySelector(this.SELECTORS.modelSelector);
    if (proToggle?.getAttribute('data-state') === 'checked') {
      return 'perplexity-pro';
    }
    return 'perplexity-default';
  }

  getSupportedModels(): ModelInfo[] {
    return [
      { id: 'perplexity-pro', name: 'Perplexity Pro', maxContextWindow: 32_000 },
      { id: 'perplexity-default', name: 'Perplexity Default', maxContextWindow: 32_000 },
    ];
  }

  getMessageCount(): number {
    return this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    ).length;
  }
}

initializeAdapter(new PerplexityAdapter());
