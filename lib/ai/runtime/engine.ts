import "server-only";
import { randomUUID } from "node:crypto";
import { AiServiceError } from "@/lib/ai/access";
import { executeToolCall, type ToolGatewayResult } from "@/lib/ai/gateway";
import { retrieveAgencyKnowledge } from "@/lib/ai/memory/agency";
import { checkAgencyCreditPreflight, recordUsageAndDeductCredits } from "@/lib/ai/metering";
import {
  extractAndPersistCustomerMemory,
  retrieveCustomerMemoryContext,
} from "@/lib/ai/memory/customer";
import {
  createAiProviderAdapter,
  type AiConversationTurn,
  type AiFetchLike,
  type AiProviderAdapter,
  type AiToolDeclaration,
} from "@/lib/ai/providers/adapter";
import { resolveApprovedModelAndKey } from "@/lib/ai/providers/registry";
import { buildAgentSystemPrompt } from "@/lib/ai/runtime/prompt-builder";
import { getRegisteredSkillDefinition, listAgentGrantedSkills } from "@/lib/ai/skills/registry";
import type {
  AiAgent,
  AiConversation,
  AiConversationChannel,
  AiMessage,
  AiTokenUsage,
} from "@/lib/ai/types";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type RunAgentTurnInput = {
  agencyId: string;
  agentId: string;
  userMessage: string;
  channel: AiConversationChannel;
  conversationId?: string;
  whatsappContactId?: string | null;
  leadId?: string | null;
  customerKey?: string;
  actorUser?: Pick<User, "id" | "role" | "name">;
  allowTestRun?: boolean;
  storeTranscript?: boolean;
  agencyKnowledgeContext?: string;
  customerMemoryContext?: string;
  availableSkillsSummary?: string;
  adapterOverride?: AiProviderAdapter;
  fetchImpl?: AiFetchLike;
};

export type RunAgentTurnResult = {
  conversation: AiConversation;
  userMessage: AiMessage | null;
  assistantMessage: AiMessage;
  replyText: string;
  modelKey: string;
  usage: AiTokenUsage;
  latencyMs: number;
  toolExecutions: ToolGatewayResult[];
};

export async function listAgencyConversations(options: {
  agencyId: string;
  agentId?: string;
  limit?: number;
}): Promise<AiConversation[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_conversations")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("updated_at", { ascending: false })
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 200));

  if (options.agentId) {
    query = query.eq("agent_id", options.agentId);
  }

  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load AI conversations: ${error.message}`, 500);
  }
  return (data || []) as AiConversation[];
}

export async function getAgencyConversationDetail(options: {
  agencyId: string;
  conversationId: string;
}): Promise<{
  conversation: AiConversation;
  agent: AiAgent | null;
  messages: AiMessage[];
}> {
  const admin = createSupabaseAdminClient();
  const { data: conversation, error: convError } = await admin
    .from("ai_conversations")
    .select("*")
    .eq("id", options.conversationId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (convError) {
    throw new AiServiceError(`Unable to load conversation: ${convError.message}`, 500);
  }
  if (!conversation) {
    throw new AiServiceError("Conversation not found in your agency.", 404);
  }

  const [agentRes, msgsRes] = await Promise.all([
    admin
      .from("ai_agents")
      .select("*")
      .eq("id", conversation.agent_id)
      .eq("agency_id", options.agencyId)
      .maybeSingle(),
    admin
      .from("ai_messages")
      .select("*")
      .eq("conversation_id", conversation.id)
      .eq("agency_id", options.agencyId)
      .order("created_at", { ascending: true })
      .limit(200),
  ]);

  if (msgsRes.error) {
    throw new AiServiceError(`Unable to load conversation messages: ${msgsRes.error.message}`, 500);
  }

  return {
    conversation: conversation as AiConversation,
    agent: (agentRes.data as AiAgent | null) ?? null,
    messages: (msgsRes.data || []) as AiMessage[],
  };
}

/**
 * Reusable, UI-independent AI runtime execution loop.
 * Enforces authenticated server-side agency scope, approved model resolution,
 * conversation persistence, and prompt-injection delimiters.
 */
export async function runAgentConversationTurn(
  input: RunAgentTurnInput,
): Promise<RunAgentTurnResult> {
  const trimmedMessage = input.userMessage.trim();
  if (!trimmedMessage) {
    throw new AiServiceError("Message content cannot be empty.", 400);
  }
  if (trimmedMessage.length > 16000) {
    throw new AiServiceError("Message exceeds the 16,000 character limit.", 400);
  }

  const admin = createSupabaseAdminClient();

  // 1. Verify agency is approved, active, and has ai_agents enabled at DB level.
  const { data: aiEnabled, error: enableErr } = await admin.rpc("realty_ai_enabled", {
    target_agency_id: input.agencyId,
  });
  if (enableErr || aiEnabled !== true) {
    throw new AiServiceError("AI Agents are not enabled for this active agency.", 403);
  }

  // 2. Load agency context and agent strictly scoped to input.agencyId.
  const [agencyRes, agentRes] = await Promise.all([
    admin.from("agencies").select("id,name,city").eq("id", input.agencyId).maybeSingle(),
    admin
      .from("ai_agents")
      .select("*")
      .eq("id", input.agentId)
      .eq("agency_id", input.agencyId)
      .maybeSingle(),
  ]);

  if (agentRes.error || !agentRes.data) {
    throw new AiServiceError("AI agent not found in your agency.", 404);
  }

  const agent = agentRes.data as AiAgent;
  if (agent.status === "archived") {
    throw new AiServiceError("Archived agents cannot execute turns.", 400);
  }
  if (agent.status !== "active" && !input.allowTestRun) {
    throw new AiServiceError("Agent is currently paused and cannot respond.", 409);
  }

  // 2b. Check agency AI credit & entitlement preflight
  await checkAgencyCreditPreflight({ agencyId: input.agencyId });

  // 3. Resolve conversation strictly within (agencyId, agentId).
  let conversation: AiConversation | null = null;
  if (input.conversationId) {
    const { data: existingConv, error: convErr } = await admin
      .from("ai_conversations")
      .select("*")
      .eq("id", input.conversationId)
      .eq("agency_id", input.agencyId)
      .maybeSingle();
    if (convErr || !existingConv) {
      throw new AiServiceError("Conversation not found in your agency.", 404);
    }
    if (existingConv.agent_id !== agent.id) {
      throw new AiServiceError("Conversation belongs to a different AI agent.", 403);
    }
    if (existingConv.status === "closed") {
      throw new AiServiceError("This conversation is closed.", 409);
    }
    conversation = existingConv as AiConversation;
  } else {
    const newConvId = randomUUID();
    const { data: createdConv, error: createConvErr } = await admin
      .from("ai_conversations")
      .insert({
        id: newConvId,
        agency_id: input.agencyId,
        agent_id: agent.id,
        channel: input.channel,
        whatsapp_contact_id: input.whatsappContactId ?? null,
        lead_id: input.leadId ?? null,
        started_by: input.actorUser?.id ?? null,
        title: trimmedMessage.slice(0, 80),
        status: "active",
      })
      .select("*")
      .single();
    if (createConvErr || !createdConv) {
      throw new AiServiceError(
        `Unable to initialize AI conversation: ${createConvErr?.message || "unknown"}`,
        500,
      );
    }
    conversation = createdConv as AiConversation;
  }

  // 4. Load recent history window for multi-turn context.
  const { data: historyRows } = await admin
    .from("ai_messages")
    .select("role,content,is_encrypted")
    .eq("conversation_id", conversation.id)
    .eq("agency_id", input.agencyId)
    .order("created_at", { ascending: true })
    .limit(20);

  const historyMessages: Array<{ role: "user" | "assistant"; content: string }> = (historyRows || [])
    .filter((row) => !row.is_encrypted && (row.role === "user" || row.role === "assistant") && row.content)
    .map((row) => ({
      role: row.role as "user" | "assistant",
      content: row.content,
    }));

  // 5. Resolve approved model + server-side adapter.
  let modelKey = "mock-model";
  let maxTokensCap = agent.max_tokens;
  let creditsPer1kTokens = 1;
  let inputCostPer1m = 0;
  let outputCostPer1m = 0;
  let adapter: AiProviderAdapter;

  if (input.adapterOverride) {
    adapter = input.adapterOverride;
  } else {
    const resolved = await resolveApprovedModelAndKey(agent.model_id);
    modelKey = resolved.model.model_key;
    maxTokensCap = Math.min(agent.max_tokens, resolved.model.max_output_tokens);
    creditsPer1kTokens = Number(resolved.model.credits_per_1k_tokens ?? 1);
    inputCostPer1m = Number(resolved.model.input_cost_per_1m ?? 0);
    outputCostPer1m = Number(resolved.model.output_cost_per_1m ?? 0);
    adapter = createAiProviderAdapter({
      providerKey: resolved.provider.provider_key,
      baseUrl: resolved.provider.base_url,
      apiKey: resolved.apiKey,
      fetchImpl: input.fetchImpl,
    });
  }

  // 6. Load ONLY skills granted to this agent + retrieve agency & customer memory.
  const hasCustomerScope = Boolean(input.customerKey || input.whatsappContactId || input.leadId);
  const [grantedSkills, agencyRag, customerRag] = await Promise.all([
    listAgentGrantedSkills({
      agencyId: input.agencyId,
      agentId: agent.id,
    }),
    input.agencyKnowledgeContext === undefined && agent.memory_config?.agency_memory_enabled !== false
      ? retrieveAgencyKnowledge({ agencyId: input.agencyId, query: trimmedMessage, limit: 6 }).catch(() => ({
          items: [],
          formattedContext: "",
        }))
      : Promise.resolve({ items: [], formattedContext: input.agencyKnowledgeContext || "" }),
    input.customerMemoryContext === undefined &&
    hasCustomerScope &&
    agent.memory_config?.customer_memory_enabled !== false
      ? retrieveCustomerMemoryContext({
          agencyId: input.agencyId,
          customerKey: input.customerKey,
          whatsappContactId: input.whatsappContactId,
          leadId: input.leadId,
          limit: 10,
        }).catch(() => ({ items: [], formattedContext: "" }))
      : Promise.resolve({ items: [], formattedContext: input.customerMemoryContext || "" }),
  ]);

  const tools: AiToolDeclaration[] = [];
  const skillSummaryLines: string[] = [];
  for (const item of grantedSkills) {
    const def = getRegisteredSkillDefinition(item.skill.skill_key);
    tools.push({
      name: item.skill.skill_key,
      description: item.skill.description,
      parameters: def?.jsonSchema ?? item.skill.input_schema,
    });
    skillSummaryLines.push(
      `- ${item.skill.skill_key} (v${item.skill.version}, risk: ${item.skill.risk_level}${item.effectiveRequiresApproval ? ", requires human approval" : ""}): ${item.skill.description}`,
    );
  }

  const systemPrompt = buildAgentSystemPrompt(agent, {
    agencyName: agencyRes.data?.name,
    agencyCity: agencyRes.data?.city,
    channel: input.channel,
    agencyKnowledgeContext: agencyRag.formattedContext,
    customerMemoryContext: customerRag.formattedContext,
    availableSkillsSummary: input.availableSkillsSummary || skillSummaryLines.join("\n"),
  });

  const conversationTurns: AiConversationTurn[] = [
    ...historyMessages,
    { role: "user", content: trimmedMessage },
  ];

  const toolExecutions: ToolGatewayResult[] = [];
  const totalUsage: AiTokenUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  let totalLatencyMs = 0;
  let finalReplyText = "";
  let finalModelKey = modelKey;
  let finalFinishReason = "stop";

  for (let round = 0; round < 3; round += 1) {
    const completion = await adapter.complete({
      modelKey,
      systemPrompt,
      messages: conversationTurns,
      temperature: Number(agent.temperature ?? 0.4),
      maxTokens: maxTokensCap,
      ...(tools.length > 0 ? { tools } : {}),
    });

    totalUsage.prompt_tokens = (totalUsage.prompt_tokens ?? 0) + (completion.usage.prompt_tokens ?? 0);
    totalUsage.completion_tokens =
      (totalUsage.completion_tokens ?? 0) + (completion.usage.completion_tokens ?? 0);
    totalUsage.total_tokens = (totalUsage.total_tokens ?? 0) + (completion.usage.total_tokens ?? 0);
    totalLatencyMs += completion.latencyMs;
    finalModelKey = completion.modelKey;
    finalFinishReason = completion.finishReason;

    if (!completion.toolCalls?.length) {
      finalReplyText = completion.content;
      break;
    }

    conversationTurns.push({
      role: "assistant",
      content: completion.content || "",
      toolCalls: completion.toolCalls,
    });

    for (const tc of completion.toolCalls) {
      const outcome = await executeToolCall({
        agencyId: input.agencyId,
        agentId: agent.id,
        conversationId: conversation.id,
        skillKey: tc.name,
        arguments: tc.arguments,
        idempotencyKey: `${conversation.id}:${tc.id}:${round}`,
        actorUser: input.actorUser,
        allowTestRun: input.allowTestRun,
      });
      toolExecutions.push(outcome);
      conversationTurns.push({
        role: "tool",
        toolCallId: tc.id,
        toolName: tc.name,
        content: JSON.stringify(outcome),
      });
    }

    if (round === 2 && !finalReplyText) {
      finalReplyText =
        completion.content ||
        "I have processed the requested tools. Let me know how you would like to proceed.";
    }
  }

  const shouldPersistText = input.storeTranscript !== false;
  const nowIso = new Date().toISOString();

  let savedUserMessage: AiMessage | null = null;
  if (shouldPersistText) {
    const { data: userRow, error: userInsertErr } = await admin
      .from("ai_messages")
      .insert({
        agency_id: input.agencyId,
        conversation_id: conversation.id,
        agent_id: agent.id,
        role: "user",
        content: trimmedMessage,
        is_encrypted: false,
        metadata: input.actorUser ? { actor_id: input.actorUser.id, actor_role: input.actorUser.role } : {},
      })
      .select("*")
      .single();
    if (userInsertErr) {
      throw new AiServiceError(`Unable to persist user message: ${userInsertErr.message}`, 500);
    }
    savedUserMessage = userRow as AiMessage;
  }

  const { data: assistantRow, error: assistantInsertErr } = await admin
    .from("ai_messages")
    .insert({
      agency_id: input.agencyId,
      conversation_id: conversation.id,
      agent_id: agent.id,
      role: "assistant",
      content: shouldPersistText ? finalReplyText : "[encrypted/ephemeral]",
      is_encrypted: false,
      model_key: finalModelKey,
      token_usage: totalUsage,
      latency_ms: totalLatencyMs,
      metadata: {
        finish_reason: finalFinishReason,
        tool_executions: toolExecutions.map((t) => ({
          skillKey: t.skillKey,
          status: t.status,
          executionId: t.executionId,
        })),
      },
    })
    .select("*")
    .single();

  if (assistantInsertErr || !assistantRow) {
    throw new AiServiceError(
      `Unable to persist assistant reply: ${assistantInsertErr?.message || "unknown"}`,
      500,
    );
  }

  const { data: updatedConv } = await admin
    .from("ai_conversations")
    .update({ last_message_at: nowIso })
    .eq("id", conversation.id)
    .eq("agency_id", input.agencyId)
    .select("*")
    .single();

  if (hasCustomerScope && agent.memory_config?.customer_memory_enabled !== false) {
    await extractAndPersistCustomerMemory({
      agencyId: input.agencyId,
      conversationId: conversation.id,
      userMessage: trimmedMessage,
      assistantReply: finalReplyText,
      customerKey: input.customerKey,
      whatsappContactId: input.whatsappContactId,
      leadId: input.leadId,
    }).catch(() => undefined);
  }

  // 8. Record per-turn token usage & perform atomic credit deduction when entitlements are configured
  await recordUsageAndDeductCredits({
    agencyId: input.agencyId,
    agentId: agent.id,
    conversationId: conversation.id,
    messageId: (assistantRow as AiMessage).id,
    channel: input.channel,
    modelKey: finalModelKey,
    usage: totalUsage,
    creditsPer1kTokens,
    inputCostPer1m,
    outputCostPer1m,
    latencyMs: totalLatencyMs,
    referenceKey: `msg:${(assistantRow as AiMessage).id}`,
  });

  return {
    conversation: (updatedConv as AiConversation | null) ?? conversation,
    userMessage: savedUserMessage,
    assistantMessage: assistantRow as AiMessage,
    replyText: finalReplyText,
    modelKey: finalModelKey,
    usage: totalUsage,
    latencyMs: totalLatencyMs,
    toolExecutions,
  };
}
