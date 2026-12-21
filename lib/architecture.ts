/**
 * Architecture diagrams for AI-architect proposals, built only from a fixed catalogue.
 * The LLM picks component ids; labels and edges come from here, so a diagram can't
 * contain model-written text (no Mermaid injection) and always renders.
 * Mirror of COMPONENTS in ai-server/gateway/scoper.py.
 */

export const LAYERS = [
  { id: "channels", label: "Channels" },
  { id: "gateway", label: "Gateway" },
  { id: "core", label: "AI capabilities" },
  { id: "models", label: "Models" },
  { id: "data", label: "Data" },
  { id: "ops", label: "Operations" },
] as const;

export type LayerId = (typeof LAYERS)[number]["id"];

export const COMPONENTS: Record<string, { layer: LayerId; label: string }> = {
  web_chat: { layer: "channels", label: "Web chat widget" },
  voice_agent: { layer: "channels", label: "Voice agent" },
  messaging: { layer: "channels", label: "WhatsApp / messaging" },
  internal_app: { layer: "channels", label: "Internal web app" },
  team_chat_bot: { layer: "channels", label: "Slack / Teams bot" },
  public_api: { layer: "channels", label: "API for your systems" },
  ai_gateway: { layer: "gateway", label: "AI gateway: auth, quotas, routing" },
  guardrails: { layer: "gateway", label: "Guardrails: safety and PII checks" },
  rag: { layer: "core", label: "RAG over your documents" },
  nl2sql: { layer: "core", label: "NL2SQL analytics" },
  agents: { layer: "core", label: "Agent workflows with tools (MCP)" },
  workflow_automation: { layer: "core", label: "Workflow automation" },
  document_ai: { layer: "core", label: "Document AI and extraction" },
  dashboards: { layer: "core", label: "Dashboards and reports" },
  predictive_ml: { layer: "core", label: "Predictive ML models" },
  llm_onprem: { layer: "models", label: "LLM on your own GPUs (vLLM / NIM)" },
  llm_cloud: { layer: "models", label: "LLM via cloud API" },
  embeddings: { layer: "models", label: "Embedding model" },
  speech: { layer: "models", label: "Speech: STT and TTS" },
  vector_db: { layer: "data", label: "Vector database" },
  business_db: { layer: "data", label: "Your business databases" },
  document_store: { layer: "data", label: "Document store" },
  data_pipeline: { layer: "data", label: "Data pipelines and ETL" },
  observability: { layer: "ops", label: "Observability and evals" },
  sso: { layer: "ops", label: "SSO and access control" },
};

/** Components grouped by layer, in diagram order; unknown ids are dropped. */
export function groupByLayer(ids: string[]) {
  return LAYERS.map((layer) => ({
    ...layer,
    items: ids
      .filter((id) => COMPONENTS[id]?.layer === layer.id)
      .map((id) => ({ id, label: COMPONENTS[id].label })),
  })).filter((l) => l.items.length > 0);
}

/** Left-to-right flowchart: users -> channels -> gateway -> capabilities -> models/data; ops on the side. */
export function architectureMermaid(ids: string[]): string {
  const layers = groupByLayer(ids);
  const has = (id: LayerId) => layers.some((l) => l.id === id);
  const lines = ["flowchart LR", '  users(["Your users"])'];
  for (const layer of layers) {
    lines.push(`  subgraph ${layer.id}["${layer.label}"]`, "    direction TB");
    for (const item of layer.items)
      lines.push(`    ${item.id}["${item.label}"]`);
    lines.push("  end");
  }
  const flow = (["channels", "gateway", "core"] as LayerId[]).filter(has);
  if (flow.length) lines.push(`  users --> ${flow[0]}`);
  for (let i = 1; i < flow.length; i++)
    lines.push(`  ${flow[i - 1]} --> ${flow[i]}`);
  const last = flow.at(-1);
  if (last) {
    if (has("models")) lines.push(`  ${last} --> models`);
    if (has("data")) lines.push(`  ${last} --> data`);
    if (has("ops"))
      lines.push(`  ops -.-> ${has("gateway") ? "gateway" : last}`);
  }
  return lines.join("\n");
}
