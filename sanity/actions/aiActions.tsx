"use client";

/**
 * Studio document actions backed by the local AI gateway (owner only, via /api/studio/*).
 * - Draft with AI: paste rough notes, get the fields filled in (numbers are never invented).
 * - Ask the twin: see how the AI twin would answer about this draft before publishing.
 */
import { CommentIcon, SparklesIcon } from "@sanity/icons";
import {
  Box,
  Button,
  Card,
  Flex,
  Spinner,
  Stack,
  Text,
  TextArea,
  TextInput,
} from "@sanity/ui";
import { useState } from "react";
import { type DocumentActionComponent, useDocumentOperation } from "sanity";

type Kind = "project" | "experience";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

function DraftForm({
  kind,
  onDraft,
}: {
  kind: Kind;
  onDraft: (set: Record<string, unknown>) => void;
}) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Stack space={4} padding={4}>
      <Text size={1} muted>
        Paste rough notes: what the {kind === "project" ? "project" : "role"}{" "}
        was, what you built, tools, and any numbers. The local AI fills in the
        fields. It only uses your notes and drops any number that isn&apos;t in
        them. Empty results leave existing fields unchanged. Review before
        publishing.
      </Text>
      <TextArea
        rows={12}
        value={notes}
        onChange={(e) => setNotes(e.currentTarget.value)}
        placeholder="e.g. Built an internal RAG assistant for the support team at ... 1,200 agents, cut handling time 35% ..."
      />
      {error && (
        <Card tone="critical" padding={3} radius={2}>
          <Text size={1}>{error}</Text>
        </Card>
      )}
      <Flex gap={3} align="center">
        <Button
          text={busy ? "Drafting… (about 30 s)" : "Draft fields"}
          tone="primary"
          icon={busy ? Spinner : SparklesIcon}
          disabled={busy || notes.trim().length < 40}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const { set } = await post<{ set: Record<string, unknown> }>(
                "/api/studio/draft",
                { kind, notes },
              );
              if (!Object.keys(set).length)
                throw new Error(
                  "Nothing usable came back. Add more detail to the notes.",
                );
              onDraft(set);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Draft failed");
            } finally {
              setBusy(false);
            }
          }}
        />
      </Flex>
    </Stack>
  );
}

function AskForm({ kind, id }: { kind: Kind; id: string }) {
  const [question, setQuestion] = useState(
    kind === "project"
      ? "What did you build here, and what was the result?"
      : "What did you do in this role?",
  );
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Stack space={4} padding={4}>
      <Text size={1} muted>
        Answers use only this document as it is saved now (including unpublished
        changes), so you can check what the twin will say before you publish.
      </Text>
      <TextInput
        value={question}
        onChange={(e) => setQuestion(e.currentTarget.value)}
      />
      <Box>
        <Button
          text={busy ? "Asking…" : "Ask"}
          tone="primary"
          icon={busy ? Spinner : CommentIcon}
          disabled={busy || question.trim().length < 3}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const out = await post<{ answer: string }>(
                "/api/studio/preview",
                { kind, id, question },
              );
              setAnswer(out.answer);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Preview failed");
            } finally {
              setBusy(false);
            }
          }}
        />
      </Box>
      {error && (
        <Card tone="critical" padding={3} radius={2}>
          <Text size={1}>{error}</Text>
        </Card>
      )}
      {answer && (
        <Card padding={4} radius={2} tone="primary" border>
          <Text size={2} style={{ whiteSpace: "pre-wrap" }}>
            {answer}
          </Text>
        </Card>
      )}
    </Stack>
  );
}

export const DraftWithAiAction: DocumentActionComponent = (props) => {
  const { patch } = useDocumentOperation(props.id, props.type);
  const [open, setOpen] = useState(false);
  return {
    label: "Draft with AI",
    icon: SparklesIcon,
    onHandle: () => setOpen(true),
    dialog: open && {
      type: "dialog",
      header: "Draft with AI (local GPU)",
      width: "medium",
      onClose: () => setOpen(false),
      content: (
        <DraftForm
          kind={props.type as Kind}
          onDraft={(set) => {
            patch.execute([{ set }]);
            setOpen(false);
          }}
        />
      ),
    },
  };
};

export const AskTwinAction: DocumentActionComponent = (props) => {
  const [open, setOpen] = useState(false);
  return {
    label: "Ask the twin",
    icon: CommentIcon,
    disabled: !props.draft && !props.published,
    title:
      !props.draft && !props.published ? "Save the document first" : undefined,
    onHandle: () => setOpen(true),
    dialog: open && {
      type: "dialog",
      header: "How the AI twin answers about this",
      width: "medium",
      onClose: () => setOpen(false),
      content: <AskForm kind={props.type as Kind} id={props.id} />,
    },
  };
};

export const AI_ACTION_TYPES = new Set(["project", "experience"]);
