"use client";

/**
 * Live voice call with the local AI twin.
 *
 * mic -> AudioWorklet (16 kHz PCM16) -> WebSocket -> gateway (VAD, Whisper, LLM, Kokoro)
 *     <- 24 kHz PCM16 audio per sentence, captions, sources, state
 * Protocol: ai-server/gateway/voice/session.py
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type CallStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "hearing"
  | "thinking"
  | "speaking"
  | "ended"
  | "error";

export type CallSource = { n: number; title: string; url: string };

export type CallTurn = {
  id: number;
  user?: string;
  assistant?: string;
  sources: CallSource[];
  firstAudioMs?: number;
};

type ServerMessage =
  | { type: "ready"; max_seconds: number }
  | { type: "state"; state: "listening" | "hearing" | "thinking" | "speaking" }
  | {
      type: "transcript";
      turn: number;
      role: "user" | "assistant";
      text: string;
      final: boolean;
    }
  | { type: "sources"; turn: number; items: CallSource[] }
  | { type: "interrupt"; turn: number }
  | { type: "metrics"; turn: number; first_audio_ms?: number }
  | { type: "error"; code: string; message: string };

const ERRORS: Record<string, string> = {
  offline: "My AI twin runs on my own GPU and is offline right now.",
  "voice unavailable":
    "Voice isn't available right now. You can still use the text chat.",
  busy: "All voice lines are busy. Please try again in a minute.",
  mic: "I need microphone access for a call. Please allow it in your browser.",
  network: "The call dropped. Please try again.",
};

export function useVoiceCall() {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [turns, setTurns] = useState<CallTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const ws = useRef<WebSocket | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const captureCtx = useRef<AudioContext | null>(null);
  const playCtx = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const playing = useRef(new Set<AudioBufferSourceNode>());
  const nextStart = useRef(0);
  const droppedTurn = useRef(0);
  const serverState = useRef<CallStatus>("listening");
  const mutedRef = useRef(false);
  const micLevel = useRef(0);
  const endedByUs = useRef(false);

  const updateTurn = useCallback(
    (id: number, patch: (t: CallTurn) => Partial<CallTurn>) => {
      setTurns((prev) => {
        const existing = prev.find((t) => t.id === id);
        if (existing)
          return prev.map((t) => (t.id === id ? { ...t, ...patch(t) } : t));
        const fresh: CallTurn = { id, sources: [] };
        return [...prev, { ...fresh, ...patch(fresh) }].slice(-20);
      });
    },
    [],
  );

  const refreshStatus = useCallback(() => {
    setStatus((s) =>
      s === "ended" || s === "error" || s === "idle" || s === "connecting"
        ? s
        : playing.current.size > 0
          ? "speaking"
          : serverState.current,
    );
  }, []);

  const stopPlayback = useCallback(() => {
    for (const node of playing.current) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    }
    playing.current.clear();
    nextStart.current = 0;
  }, []);

  const playChunk = useCallback(
    (data: ArrayBuffer) => {
      const ctx = playCtx.current;
      if (!ctx || data.byteLength <= 4) return;
      const turn = new DataView(data).getUint32(0, true);
      if (turn <= droppedTurn.current) return; // audio of an interrupted answer
      const pcm = new Int16Array(data, 4);
      const buffer = ctx.createBuffer(1, pcm.length, 24000);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768;
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(analyser.current ?? ctx.destination);
      const at = Math.max(ctx.currentTime + 0.03, nextStart.current);
      node.start(at);
      nextStart.current = at + buffer.duration;
      playing.current.add(node);
      node.onended = () => {
        playing.current.delete(node);
        refreshStatus();
      };
      refreshStatus();
    },
    [refreshStatus],
  );

  const teardown = useCallback(() => {
    stopPlayback();
    ws.current?.close();
    ws.current = null;
    for (const track of micStream.current?.getTracks() ?? []) track.stop();
    micStream.current = null;
    captureCtx.current?.close().catch(() => {});
    playCtx.current?.close().catch(() => {});
    captureCtx.current = playCtx.current = null;
    analyser.current = null;
  }, [stopPlayback]);

  const fail = useCallback(
    (key: string) => {
      setError(ERRORS[key] ?? key);
      setStatus("error");
      teardown();
    },
    [teardown],
  );

  const start = useCallback(async () => {
    setError(null);
    setTurns([]);
    setStatus("connecting");
    endedByUs.current = false;
    droppedTurn.current = 0;
    // Create audio contexts inside the click handler so browsers allow sound.
    const capture = new AudioContext();
    const play = new AudioContext({ sampleRate: 24000 });
    captureCtx.current = capture;
    playCtx.current = play;
    const out = play.createAnalyser();
    out.fftSize = 256;
    out.connect(play.destination);
    analyser.current = out;

    let ticket: { url: string; token: string };
    try {
      const res = await fetch("/api/ai/voice", { method: "POST" });
      const body = await res.json();
      if (!res.ok) return fail(body.error ?? "offline");
      ticket = body;
    } catch {
      return fail("offline");
    }

    try {
      micStream.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch {
      return fail("mic");
    }

    let worklet: AudioWorkletNode;
    try {
      await capture.audioWorklet.addModule("/voice/mic-worklet.js");
      worklet = new AudioWorkletNode(capture, "mic-capture");
    } catch {
      return fail(
        "Your browser doesn't support live audio. Try a recent Chrome, Edge or Firefox.",
      );
    }
    const source = capture.createMediaStreamSource(micStream.current);
    const silent = capture.createGain();
    silent.gain.value = 0; // keep the graph pulling audio without playing the mic back
    source.connect(worklet).connect(silent).connect(capture.destination);

    const socket = new WebSocket(
      `${ticket.url}?token=${encodeURIComponent(ticket.token)}`,
    );
    socket.binaryType = "arraybuffer";
    ws.current = socket;

    worklet.port.onmessage = (
      e: MessageEvent<ArrayBuffer | { level: number }>,
    ) => {
      if (e.data instanceof ArrayBuffer) {
        if (socket.readyState === WebSocket.OPEN && !mutedRef.current)
          socket.send(e.data);
      } else {
        micLevel.current = mutedRef.current ? 0 : e.data.level;
      }
    };

    socket.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
      if (typeof e.data !== "string") return playChunk(e.data);
      const msg = JSON.parse(e.data) as ServerMessage;
      switch (msg.type) {
        case "ready":
          serverState.current = "listening";
          setStatus("listening");
          break;
        case "state":
          serverState.current = msg.state;
          refreshStatus();
          break;
        case "transcript":
          updateTurn(msg.turn, () =>
            msg.role === "user" ? { user: msg.text } : { assistant: msg.text },
          );
          break;
        case "sources":
          updateTurn(msg.turn, () => ({ sources: msg.items }));
          break;
        case "interrupt":
          droppedTurn.current = Math.max(droppedTurn.current, msg.turn);
          stopPlayback();
          refreshStatus();
          break;
        case "metrics":
          if (msg.first_audio_ms)
            updateTurn(msg.turn, () => ({ firstAudioMs: msg.first_audio_ms }));
          break;
        case "error":
          if (msg.code === "idle" || msg.code === "time_limit") {
            endedByUs.current = true;
            setStatus("ended");
            teardown();
          } else if (msg.code === "busy" || msg.code === "unavailable") {
            fail(msg.code === "busy" ? "busy" : "voice unavailable");
          } else {
            setError(msg.message);
          }
          break;
      }
    };
    socket.onclose = () => {
      if (!endedByUs.current) {
        setStatus((s) => (s === "error" || s === "ended" ? s : "error"));
        setError((e) => e ?? ERRORS.network);
      }
      teardown();
    };
  }, [fail, playChunk, refreshStatus, stopPlayback, teardown, updateTurn]);

  const end = useCallback(() => {
    endedByUs.current = true;
    if (ws.current?.readyState === WebSocket.OPEN)
      ws.current.send(JSON.stringify({ type: "end" }));
    teardown();
    setStatus((s) => (s === "idle" || s === "error" ? s : "ended"));
  }, [teardown]);

  /** Stop the twin mid-answer (tap on the orb). */
  const interrupt = useCallback(() => {
    if (ws.current?.readyState === WebSocket.OPEN)
      ws.current.send(JSON.stringify({ type: "interrupt" }));
    stopPlayback();
    refreshStatus();
  }, [refreshStatus, stopPlayback]);

  const toggleMute = useCallback(() => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
  }, []);

  /** 0..1: the twin's voice while speaking, otherwise the caller's mic. For the visualiser. */
  const readLevel = useCallback(() => {
    const node = analyser.current;
    if (node && playing.current.size > 0) {
      const data = new Uint8Array(node.fftSize);
      node.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += ((v - 128) / 128) ** 2;
      return Math.min(1, Math.sqrt(sum / data.length) * 4);
    }
    return micLevel.current;
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  return {
    status,
    turns,
    error,
    muted,
    start,
    end,
    interrupt,
    toggleMute,
    readLevel,
  };
}
