import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { isOpenAiModel, type Effort } from "@/lib/models";

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** One tutor model on the Lovable AI gateway: Claude via Messages, OpenAI via Responses. */
export function tutorModel(id: string, opts: { baseURL: string; apiKey: string; fetch: FetchLike }): LanguageModel {
  const common = { baseURL: opts.baseURL, apiKey: opts.apiKey, headers: { "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: opts.fetch };
  return isOpenAiModel(id) ? createOpenAI(common).responses(id) : createAnthropic(common)(id);
}

/** Reasoning options per provider; Claude settings stay exactly as before. */
export function tutorProviderOptions(id: string, effort: Effort, adaptive: boolean) {
  if (isOpenAiModel(id)) return { openai: { store: false } };
  return adaptive ? { anthropic: { thinking: { type: "adaptive" as const }, effort } } : {};
}
