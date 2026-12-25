/**
 * Copyright 2026-present Termlnk
 *
 * Licensed under the PolyForm Noncommercial License 1.0.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://polyformproject.org/licenses/noncommercial/1.0.0
 *
 * Use of this software for any commercial purpose is prohibited.
 * The software is provided "AS IS", WITHOUT WARRANTY OR CONDITION OF ANY KIND,
 * either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import type { Api, Model, RetryPolicy } from '@earendil-works/pi-ai';
import type { ICompactConfig, ICompactOptions, ILLMProviderService } from '@termlnk/agent';
import type { ITranscriptEntry } from '../agent/chat-transcript';
import { contentText, retryAssistantCall } from '@earendil-works/pi-ai';
import { estimateMessageTokens } from '@earendil-works/pi-ai/utils/estimate';
import { generateRandomId } from '@termlnk/core';
import { buildCompactUserPrompt, buildSummaryUserMessage, SUMMARIZATION_SYSTEM_PROMPT } from './compact-prompt';

const SUMMARY_MAX_OUTPUT_TOKENS = 20000;
/** Kept entries may use at most this share of the trigger threshold, so compaction always frees room. */
const MAX_KEPT_SHARE = 0.5;

export interface ICompactionPlan {
  readonly summarized: readonly ITranscriptEntry[];
  readonly kept: readonly ITranscriptEntry[];
  readonly previousSummary?: string;
}

export function getCompactThreshold(contextWindow: number, config: ICompactConfig): number {
  return (config.thresholdPercent / 100) * contextWindow;
}

function entryTokens(entry: ITranscriptEntry): number {
  return entry.agentMessages.reduce((sum, message) => sum + estimateMessageTokens(message), 0);
}

/**
 * Splits the transcript into entries to summarize and entries to keep. An entry holds an assistant message with all
 * of its tool results, so any split leaves tool calls paired. Returns null when there is nothing to summarize.
 */
export function planCompaction(
  entries: readonly ITranscriptEntry[],
  contextWindow: number,
  config: ICompactConfig
): ICompactionPlan | null {
  const conversation = entries.filter((entry) => entry.message.role !== 'compact_boundary');
  const maxKeptTokens = getCompactThreshold(contextWindow, config) * MAX_KEPT_SHARE;

  let firstKept = Math.max(0, conversation.length - config.keepRecentMessages);
  let keptTokens = conversation.slice(firstKept).reduce((sum, entry) => sum + entryTokens(entry), 0);
  while (firstKept < conversation.length - 1 && keptTokens > maxKeptTokens) {
    keptTokens -= entryTokens(conversation[firstKept]);
    firstKept += 1;
  }
  if (firstKept === 0) {
    return null;
  }

  return {
    summarized: conversation.slice(0, firstKept),
    kept: conversation.slice(firstKept),
    previousSummary: entries.findLast((entry) => entry.message.role === 'compact_boundary')?.message.compactMetadata?.summary,
  };
}

export interface ISummarizeOptions {
  readonly model: Model<Api>;
  readonly instructions?: string;
  readonly retry: RetryPolicy;
  readonly signal: AbortSignal;
}

export async function summarize(
  llmProviderService: ILLMProviderService,
  plan: ICompactionPlan,
  { model, instructions, retry, signal }: ISummarizeOptions
): Promise<string> {
  const content = buildCompactUserPrompt(plan.summarized.map((entry) => entry.message), instructions, plan.previousSummary);
  const response = await retryAssistantCall(
    () => llmProviderService.completeSimple(
      model,
      { systemPrompt: SUMMARIZATION_SYSTEM_PROMPT, messages: [{ role: 'user', content, timestamp: Date.now() }] },
      { maxTokens: SUMMARY_MAX_OUTPUT_TOKENS, signal }
    ),
    retry,
    signal
  );
  if (response.stopReason === 'error' || response.stopReason === 'aborted') {
    throw new Error(response.errorMessage ?? `Summarization ${response.stopReason}`);
  }
  const summary = contentText(response.content).trim();
  if (!summary) {
    throw new Error('Summarization returned no text');
  }
  return summary;
}

/** The entry that stands in for the summarized part: a boundary in the chat view, the summary in the context. */
export function createBoundaryEntry(
  plan: ICompactionPlan,
  summary: string,
  preTokens: number,
  options: ICompactOptions
): ITranscriptEntry {
  const timestamp = Date.now();
  return {
    message: {
      id: generateRandomId(),
      role: 'compact_boundary',
      parts: [{ type: 'text', text: 'Conversation compacted' }],
      createdAt: timestamp,
      compactMetadata: {
        trigger: options.trigger,
        preTokens,
        messagesSummarized: plan.summarized.length,
        summary,
        userInstructions: options.instructions,
      },
    },
    agentMessages: [{ role: 'user', content: buildSummaryUserMessage(summary, options.instructions), timestamp }],
  };
}
