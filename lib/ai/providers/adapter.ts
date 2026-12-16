import "server-only";
import type { AiProviderKey, AiTokenUsage } from "@/lib/ai/types";

export type AiFetchLike = typeof fetch;

export type AiToolDeclaration = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type AiProviderToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type AiConversationTurn =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: AiProviderToolCall[] }
  | { role: "tool"; toolCallId: string; toolName: string; content: string };

export type AiChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
};

export type AiCompletionRequest = {
  modelKey: string;
  systemPrompt: string;
  messages: AiConversationTurn[];
  temperature: number;
  maxTokens: number;
  jsonMode?: boolean;
  tools?: AiToolDeclaration[];
};

export type AiCompletionResponse = {
  content: string;
  modelKey: string;
  usage: AiTokenUsage;
  latencyMs: number;
  finishReason: string;
  toolCalls?: AiProviderToolCall[];
};

export interface AiProviderAdapter {
  readonly providerKey: AiProviderKey;
  complete(request: AiCompletionRequest): Promise<AiCompletionResponse>;
}

export class AiProviderError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "AiProviderError";
    this.status = status;
  }
}

export function sanitizeProviderError(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  return message
    .replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,}|Bearer\s+[A-Za-z0-9._-]{12,})\b/g, "[redacted-key]")
    .slice(0, 260);
}

/**
 * Validate custom OpenAI-compatible base URLs to prevent SSRF against internal metadata/LAN endpoints.
 */
export function validateSafeProviderBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AiProviderError("Provider base URL must be a valid URL.", 400);
  }
  if (parsed.protocol !== "https:") {
    throw new AiProviderError("Provider base URL must use HTTPS.", 400);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host === "169.254.169.254" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host)
  ) {
    throw new AiProviderError("Private or loopback provider endpoints are not permitted.", 400);
  }
  return parsed.toString().replace(/\/+$/, "");
}

async function parseProviderJson<T extends { error?: { message?: string } }>(
  response: Response,
  fallback: string,
): Promise<T> {
  let payload: T;
  try {
    payload = (await response.json()) as T;
  } catch {
    throw new AiProviderError(`${fallback} (HTTP ${response.status}).`, response.status >= 400 && response.status < 500 ? 400 : 502);
  }
  if (!response.ok || payload?.error) {
    const status = response.status === 401 || response.status === 403 ? 502 : response.status >= 400 && response.status < 500 ? 400 : 502;
    throw new AiProviderError(
      sanitizeProviderError(payload?.error?.message, fallback),
      status,
    );
  }
  return payload;
}

class OpenAiChatAdapter implements AiProviderAdapter {
  readonly providerKey: AiProviderKey;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchFn: AiFetchLike;

  constructor(options: {
    providerKey: "openai" | "openai_compatible";
    baseUrl?: string;
    apiKey: string;
    fetchImpl?: AiFetchLike;
  }) {
    this.providerKey = options.providerKey;
    const defaultBase = "https://api.openai.com/v1";
    this.baseUrl = options.baseUrl?.trim() ? validateSafeProviderBaseUrl(options.baseUrl) : defaultBase;
    this.apiKey = options.apiKey;
    this.fetchFn = options.fetchImpl ?? fetch;
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResponse> {
    const startedAt = Date.now();
    const messages: AiChatMessage[] = [
      { role: "system", content: request.systemPrompt },
      ...request.messages.map((m): AiChatMessage => {
        if (m.role === "tool") {
          return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
        }
        if (m.role === "assistant" && m.toolCalls?.length) {
          return {
            role: "assistant",
            content: m.content || "",
            tool_calls: m.toolCalls.map((tc) => ({
              id: tc.id,
              type: "function",
              function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
            })),
          };
        }
        return { role: m.role, content: m.content };
      }),
    ];

    const response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: request.modelKey,
        messages,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        ...(request.jsonMode ? { response_format: { type: "json_object" } } : {}),
        ...(request.tools?.length
          ? {
              tools: request.tools.map((t) => ({
                type: "function",
                function: {
                  name: t.name,
                  description: t.description,
                  parameters: t.parameters,
                },
              })),
            }
          : {}),
      }),
      cache: "no-store",
    });

    type OpenAiPayload = {
      model?: string;
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
        finish_reason?: string;
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      error?: { message?: string };
    };

    const data = await parseProviderJson<OpenAiPayload>(response, "OpenAI provider request failed.");
    const msg = data.choices?.[0]?.message;
    const content = msg?.content?.trim() || "";
    const toolCalls: AiProviderToolCall[] = (msg?.tool_calls || [])
      .filter((tc) => Boolean(tc.function?.name))
      .map((tc, idx) => {
        let parsedArgs: Record<string, unknown> = {};
        try {
          const raw = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          if (raw && typeof raw === "object" && !Array.isArray(raw)) {
            parsedArgs = raw as Record<string, unknown>;
          }
        } catch {
          parsedArgs = {};
        }
        return {
          id: tc.id || `call_${idx + 1}`,
          name: tc.function!.name!,
          arguments: parsedArgs,
        };
      });

    if (!content && toolCalls.length === 0) {
      throw new AiProviderError("AI provider returned an empty response.", 502);
    }

    return {
      content,
      modelKey: data.model || request.modelKey,
      usage: {
        prompt_tokens: Number(data.usage?.prompt_tokens ?? 0),
        completion_tokens: Number(data.usage?.completion_tokens ?? 0),
        total_tokens: Number(data.usage?.total_tokens ?? 0),
      },
      latencyMs: Math.max(1, Date.now() - startedAt),
      finishReason: data.choices?.[0]?.finish_reason || "stop",
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
    };
  }
}

class AnthropicMessagesAdapter implements AiProviderAdapter {
  readonly providerKey: AiProviderKey = "anthropic";
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchFn: AiFetchLike;

  constructor(options: { baseUrl?: string; apiKey: string; fetchImpl?: AiFetchLike }) {
    this.baseUrl = options.baseUrl?.trim()
      ? validateSafeProviderBaseUrl(options.baseUrl)
      : "https://api.anthropic.com/v1";
    this.apiKey = options.apiKey;
    this.fetchFn = options.fetchImpl ?? fetch;
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResponse> {
    const startedAt = Date.now();
    const response = await this.fetchFn(`${this.baseUrl}/messages`, {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: request.modelKey,
        system: request.systemPrompt,
        messages: request.messages.map((m) => {
          if (m.role === "tool") {
            return {
              role: "user",
              content: [{ type: "tool_result", tool_use_id: m.toolCallId, content: m.content }],
            };
          }
          if (m.role === "assistant" && m.toolCalls?.length) {
            return {
              role: "assistant",
              content: [
                ...(m.content ? [{ type: "text", text: m.content }] : []),
                ...m.toolCalls.map((tc) => ({
                  type: "tool_use",
                  id: tc.id,
                  name: tc.name,
                  input: tc.arguments,
                })),
              ],
            };
          }
          return { role: m.role, content: m.content };
        }),
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        ...(request.tools?.length
          ? {
              tools: request.tools.map((t) => ({
                name: t.name,
                description: t.description,
                input_schema: t.parameters,
              })),
            }
          : {}),
      }),
      cache: "no-store",
    });

    type AnthropicPayload = {
      model?: string;
      content?: Array<{
        type?: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }>;
      stop_reason?: string;
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    };

    const data = await parseProviderJson<AnthropicPayload>(response, "Anthropic provider request failed.");
    const text = (data.content || [])
      .filter((part) => part.type === "text" && typeof part.text === "string")
      .map((part) => part.text)
      .join("\n")
      .trim();

    const toolCalls: AiProviderToolCall[] = (data.content || [])
      .filter((part) => part.type === "tool_use" && typeof part.name === "string")
      .map((part, idx) => ({
        id: part.id || `toolu_${idx + 1}`,
        name: part.name!,
        arguments:
          part.input && typeof part.input === "object" && !Array.isArray(part.input)
            ? part.input
            : {},
      }));

    if (!text && toolCalls.length === 0) {
      throw new AiProviderError("Anthropic returned an empty response.", 502);
    }

    const promptTokens = Number(data.usage?.input_tokens ?? 0);
    const completionTokens = Number(data.usage?.output_tokens ?? 0);

    return {
      content: text,
      modelKey: data.model || request.modelKey,
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
      },
      latencyMs: Math.max(1, Date.now() - startedAt),
      finishReason: data.stop_reason || "end_turn",
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
    };
  }
}

class GeminiGenerateContentAdapter implements AiProviderAdapter {
  readonly providerKey: AiProviderKey = "gemini";
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchFn: AiFetchLike;

  constructor(options: { baseUrl?: string; apiKey: string; fetchImpl?: AiFetchLike }) {
    this.baseUrl = options.baseUrl?.trim()
      ? validateSafeProviderBaseUrl(options.baseUrl)
      : "https://generativelanguage.googleapis.com/v1beta";
    this.apiKey = options.apiKey;
    this.fetchFn = options.fetchImpl ?? fetch;
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResponse> {
    const startedAt = Date.now();
    const url = `${this.baseUrl}/models/${encodeURIComponent(request.modelKey)}:generateContent`;

    const response = await this.fetchFn(url, {
      method: "POST",
      headers: {
        "x-goog-api-key": this.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: request.systemPrompt }],
        },
        contents: request.messages.map((m) => {
          if (m.role === "tool") {
            return {
              role: "user",
              parts: [
                {
                  functionResponse: {
                    name: m.toolName,
                    response: { result: m.content },
                  },
                },
              ],
            };
          }
          if (m.role === "assistant" && m.toolCalls?.length) {
            return {
              role: "model",
              parts: [
                ...(m.content ? [{ text: m.content }] : []),
                ...m.toolCalls.map((tc) => ({
                  functionCall: { name: tc.name, args: tc.arguments },
                })),
              ],
            };
          }
          return {
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          };
        }),
        ...(request.tools?.length
          ? {
              tools: [
                {
                  functionDeclarations: request.tools.map((t) => ({
                    name: t.name,
                    description: t.description,
                    parameters: t.parameters,
                  })),
                },
              ],
            }
          : {}),
        generationConfig: {
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens,
          ...(request.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      }),
      cache: "no-store",
    });

    type GeminiPayload = {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            functionCall?: { name?: string; args?: Record<string, unknown> };
          }>;
        };
        finishReason?: string;
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
      error?: { message?: string };
    };

    const data = await parseProviderJson<GeminiPayload>(response, "Gemini provider request failed.");
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p.text || "").join("\n").trim();
    const toolCalls: AiProviderToolCall[] = parts
      .filter((p) => Boolean(p.functionCall?.name))
      .map((p, idx) => ({
        id: `gemini_call_${idx + 1}`,
        name: p.functionCall!.name!,
        arguments:
          p.functionCall?.args && typeof p.functionCall.args === "object"
            ? p.functionCall.args
            : {},
      }));

    if (!text && toolCalls.length === 0) {
      throw new AiProviderError("Gemini returned an empty response.", 502);
    }

    const promptTokens = Number(data.usageMetadata?.promptTokenCount ?? 0);
    const completionTokens = Number(data.usageMetadata?.candidatesTokenCount ?? 0);
    const totalTokens = Number(data.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens);

    return {
      content: text,
      modelKey: request.modelKey,
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: totalTokens,
      },
      latencyMs: Math.max(1, Date.now() - startedAt),
      finishReason: data.candidates?.[0]?.finishReason || "STOP",
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
    };
  }
}

export function createAiProviderAdapter(options: {
  providerKey: AiProviderKey;
  baseUrl?: string;
  apiKey: string;
  fetchImpl?: AiFetchLike;
}): AiProviderAdapter {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new AiProviderError(`Credentials for provider "${options.providerKey}" are not configured.`, 503);
  }

  switch (options.providerKey) {
    case "openai":
    case "openai_compatible":
      return new OpenAiChatAdapter({
        providerKey: options.providerKey,
        baseUrl: options.baseUrl,
        apiKey,
        fetchImpl: options.fetchImpl,
      });
    case "anthropic":
      return new AnthropicMessagesAdapter({
        baseUrl: options.baseUrl,
        apiKey,
        fetchImpl: options.fetchImpl,
      });
    case "gemini":
      return new GeminiGenerateContentAdapter({
        baseUrl: options.baseUrl,
        apiKey,
        fetchImpl: options.fetchImpl,
      });
    default:
      throw new AiProviderError(`Unsupported AI provider "${String(options.providerKey)}".`, 400);
  }
}
