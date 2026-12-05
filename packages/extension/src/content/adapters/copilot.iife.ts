import type { RawConversation, ConversationTurn } from '@toffee/shared';
import { BasePlatformAdapter, initializeAdapter, type InjectionOptions, type InjectionResult, type ModelInfo } from './types';

class CopilotAdapter extends BasePlatformAdapter {
  readonly platformId = 'copilot';
  readonly hostPatterns = ['copilot.microsoft.com', 'www.bing.com'];

  // ── DOM Selectors (maintained for Copilot UI) ────────────
  private readonly SELECTORS = {
    conversationContainer: 'cib-chat-main, main, cib-serp, #b_sydConvCont',
    messageGroup: 'cib-chat-turn, div.turn, cib-message-group',
    userMessage: 'cib-message-group[source="user"], div.user-message, [data-content="user-message"]',
    assistantMessage: 'cib-message-group[source="bot"], div.bot-message, [data-content="ai-message"]',
    textarea: '#userInput, #searchbox, textarea, [contenteditable="true"]',
  };

  async extractConversation(): Promise<RawConversation> {
    console.log('[Toffee:Copilot] Starting conversation extraction...');

    const turns: ConversationTurn[] = [];
    const messageElements = this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    );

    const extractUserText = (el?: Element | null): string | null => {
      if (!el) return null;
      return el.shadowRoot?.querySelector('.content')?.textContent?.trim() || el.textContent?.trim() || null;
    };

    const extractBotText = (el?: Element | null): string | null => {
      if (!el) return null;
      const messageBlocks = el.shadowRoot?.querySelectorAll('cib-message') || [];
      if (messageBlocks.length > 0) {
        return Array.from(messageBlocks)
          .map((b) => b.shadowRoot?.querySelector('.content')?.textContent?.trim() || '')
          .join('\n')
          .trim() || null;
      }
      return el.textContent?.trim() || null;
    };

    for (const el of messageElements) {
      const userGroup = el.querySelector(this.SELECTORS.userMessage) || el.shadowRoot?.querySelector(this.SELECTORS.userMessage);
      const botGroup = el.querySelector(this.SELECTORS.assistantMessage) || el.shadowRoot?.querySelector(this.SELECTORS.assistantMessage);

      const userText = extractUserText(userGroup);
      if (userText) {
        turns.push({
          role: 'user',
          content: userText,
          metadata: { hasCode: false, hasTable: false },
        });
      }

      const botText = extractBotText(botGroup);
      if (botText) {
        turns.push({
          role: 'assistant',
          content: botText,
          metadata: {
            hasCode: botText.includes('```'),
            hasTable: botText.includes('|') && botText.includes('---'),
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

    console.log(`[Toffee:Copilot] Extracted ${turns.length} turns`);

    return {
      platform: 'copilot',
      model: this.detectModel() || 'gpt-4o',
      capturedAt: new Date().toISOString(),
      turns,
    };
  }

  async injectContext(formattedPrompt: string, opts: InjectionOptions): Promise<InjectionResult> {
    return this.injectWithClipboardFallback(this.SELECTORS.textarea, formattedPrompt, opts);
  }

  detectModel(): string | null {
    return 'gpt-4o';
  }

  getSupportedModels(): ModelInfo[] {
    return [
      { id: 'gpt-4o', name: 'Copilot (GPT-4o)', maxContextWindow: 128_000 },
      { id: 'gpt-4', name: 'Copilot (GPT-4)', maxContextWindow: 32_000 },
    ];
  }

  getMessageCount(): number {
    return this.deduplicateNestedElements(
      this.safeQuerySelectorAll(this.SELECTORS.messageGroup)
    ).length;
  }
}

initializeAdapter(new CopilotAdapter());
