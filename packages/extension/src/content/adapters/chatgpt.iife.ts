// ============================================================
// ChatGPT Platform Adapter (P0)
// Handles: chat.openai.com, chatgpt.com
// ============================================================

import type { RawConversation, ConversationTurn } from '@toffee/shared';
import { BasePlatformAdapter, initializeAdapter, type InjectionOptions, type InjectionResult, type ModelInfo } from './types';

class ChatGPTAdapter extends BasePlatformAdapter {
  readonly platformId = 'chatgpt';
  readonly hostPatterns = ['chat.openai.com', 'chatgpt.com'];

  // ── DOM Selectors (maintained for ChatGPT UI) ────────────
  private readonly SELECTORS = {
    conversationContainer: 'main, [role="presentation"], div.flex-1.overflow-hidden',
    messageRoleNode: '[data-message-author-role="user"], [data-message-author-role="assistant"]',
    messageGroup: 'article, div[data-testid^="conversation-turn"]',
    messageContent: '.markdown, .whitespace-pre-wrap, .prose, [data-message-author-role="user"] > div, div.text-base',
    codeBlock: 'pre code',
    textarea: '#prompt-textarea',
    modelSelector: '[class*="model"]',
  };

  async extractConversation(): Promise<RawConversation> {
    console.log('[Toffee:ChatGPT] Starting conversation extraction...');

    await this.scrollToLoadAll(this.SELECTORS.conversationContainer);

    const turns: ConversationTurn[] = [];
    const roleElements = this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageRoleNode)
    );

    if (roleElements.length > 0) {
      for (const el of roleElements) {
        const role = el.getAttribute('data-message-author-role');
        if (role !== 'user' && role !== 'assistant') continue;

        const contentEl = el.querySelector(this.SELECTORS.messageContent) || el;
        const content = contentEl.textContent?.trim() || '';
        if (!content) continue;

        turns.push({
          role,
          content,
          metadata: {
            hasCode: el.querySelector(this.SELECTORS.codeBlock) !== null,
            hasTable: content.includes('|') && content.includes('---'),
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

    console.log(`[Toffee:ChatGPT] Extracted ${turns.length} turns`);

    return {
      platform: 'chatgpt',
      model: this.detectModel() || 'gpt-4o',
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
      if (text.includes('4o')) return 'gpt-4o';
      if (text.includes('4')) return 'gpt-4';
      if (text.includes('3.5')) return 'gpt-3.5-turbo';
    }
    return null;
  }

  getSupportedModels(): ModelInfo[] {
    return [
      { id: 'gpt-4o', name: 'GPT-4o', maxContextWindow: 128_000 },
      { id: 'gpt-4o-mini', name: 'GPT-4o mini', maxContextWindow: 128_000 },
      { id: 'gpt-4', name: 'GPT-4', maxContextWindow: 8_192 },
    ];
  }

  getMessageCount(): number {
    return this.safeQuerySelectorAll(this.SELECTORS.messageRoleNode).length ||
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup).length;
  }
}

initializeAdapter(new ChatGPTAdapter());
