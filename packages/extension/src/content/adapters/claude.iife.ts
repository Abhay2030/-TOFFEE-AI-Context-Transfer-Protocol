// ============================================================
// Claude Platform Adapter (P0)
// Handles: claude.ai
// ============================================================

import type { RawConversation, ConversationTurn } from '@toffee/shared';
import { BasePlatformAdapter, initializeAdapter, type InjectionOptions, type InjectionResult, type ModelInfo } from './types';

class ClaudeAdapter extends BasePlatformAdapter {
  readonly platformId = 'claude';
  readonly hostPatterns = ['claude.ai'];

  private readonly SELECTORS = {
    conversationContainer: '.flex-1.flex.flex-col, main',
    humanMessage: '[data-testid="human-turn"], .font-user-message',
    assistantMessage: '[data-testid="assistant-turn"], .font-claude-message',
    codeBlock: 'pre code',
    textarea: '[contenteditable="true"], .ProseMirror',
  };

  async extractConversation(): Promise<RawConversation> {
    console.log('[Toffee:Claude] Starting conversation extraction...');

    const turns: ConversationTurn[] = [];
    const allMessages = this.deduplicateNestedElements(
      this.safeQuerySelectorAll(`${this.SELECTORS.humanMessage}, ${this.SELECTORS.assistantMessage}`)
    );

    for (const el of allMessages) {
      const isHuman = el.matches(this.SELECTORS.humanMessage);
      const content = el.textContent?.trim() || '';
      const hasCode = el.querySelector(this.SELECTORS.codeBlock) !== null;

      if (content) {
        turns.push({
          role: isHuman ? 'user' : 'assistant',
          content,
          metadata: {
            hasCode,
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

    console.log(`[Toffee:Claude] Extracted ${turns.length} turns`);

    return {
      platform: 'claude',
      model: this.detectModel() || 'claude-sonnet-4-20250514',
      capturedAt: new Date().toISOString(),
      turns,
    };
  }

  async injectContext(formattedPrompt: string, opts: InjectionOptions): Promise<InjectionResult> {
    return this.injectWithClipboardFallback(this.SELECTORS.textarea, formattedPrompt, opts);
  }

  detectModel(): string | null {
    const modelText = document.querySelector('[data-testid="model-selector"]')?.textContent;
    if (modelText) {
      if (modelText.includes('Opus')) return 'claude-opus-4-20250514';
      if (modelText.includes('Sonnet')) return 'claude-sonnet-4-20250514';
      if (modelText.includes('Haiku')) return 'claude-3-5-haiku-20241022';
    }
    return null;
  }

  getSupportedModels(): ModelInfo[] {
    return [
      { id: 'claude-opus-4-20250514', name: 'Claude Opus 4', maxContextWindow: 200_000 },
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', maxContextWindow: 200_000 },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', maxContextWindow: 200_000 },
    ];
  }

  getMessageCount(): number {
    return this.deduplicateNestedElements(
      this.safeQuerySelectorAll(`${this.SELECTORS.humanMessage}, ${this.SELECTORS.assistantMessage}`)
    ).length;
  }
}

initializeAdapter(new ClaudeAdapter());
