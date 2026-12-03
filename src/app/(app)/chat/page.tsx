"use client";

import { useState, useRef, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * Module 23 — AI Chat
 * Every response is separated into: what happened, evidence, possible
 * explanation, context, confidence, recommendation (Module 24).
 */
interface Message {
  role: "user" | "assistant";
  content: string;
  toolCalls?: string[];
}

const SUGGESTIONS = [
  "Why did my CPL increase?",
  "Why did my leads decrease?",
  "What changed this week?",
  "Which campaign needs attention?",
  "Which campaign is generating the most leads?",
  "Compare this month with last month.",
  "Give me my weekly advertising report.",
];

/** Render the structured sections if the model used the enforced headers. */
function Explanation({ content }: { content: string }) {
  const sections = content.split(/\n(?=(OBSERVATION|EVIDENCE|POSSIBLE|CONTEXT|CONFIDENCE|RECOMMENDATION))/i);
  const confidence = content.match(/CONFIDENCE[:\s]*(High|Medium|Low)/i)?.[1];

  return (
    <div className="space-y-2">
      {sections.map((s, i) => (
        <p key={i} className="text-sm leading-relaxed whitespace-pre-wrap">
          {s}
        </p>
      ))}
      {confidence && (
        <Badge variant={confidence.toLowerCase() === "high" ? "success" : confidence.toLowerCase() === "medium" ? "warning" : "secondary"}>
          Confidence: {confidence}
        </Badge>
      )}
    </div>
  );
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(text?: string) {
    const message = (text ?? input).trim();
    if (!message || loading) return;
    setInput("");
    setError(null);
    setMessages((m) => [...m, { role: "user", content: message }]);
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message }),
      });
      const body = (await res.json()) as { reply?: string; conversationId?: string; toolCalls?: string[]; error?: string };
      if (!res.ok || body.error) throw new Error(body.error ?? "Request failed");

      if (body.conversationId) setConversationId(body.conversationId);
      setMessages((m) => [...m, { role: "assistant", content: body.reply ?? "", toolCalls: body.toolCalls }]);
    } catch (err) {
      setError(String(err));
      setMessages((m) => m.slice(0, -1)); // remove unanswered user message echo
      setInput(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-screen flex-col p-6">
      <div>
        <h1 className="text-2xl font-bold">AI Chat</h1>
        <p className="text-sm text-muted-foreground">
          Evidence-based answers from your advertising data. The AI analyzes and recommends — you decide.
        </p>
      </div>

      <div className="mt-4 flex-1 space-y-4 overflow-y-auto rounded-xl border p-4">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Try asking:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-full border px-3 py-1 text-sm hover:bg-accent"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <Card className={m.role === "user" ? "max-w-[80%] bg-primary text-primary-foreground" : "max-w-[85%]"}>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase opacity-70">
                  {m.role === "user" ? "You" : "AI Assistant"}
                </CardTitle>
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <CardDescription>
                    Tools used: {m.toolCalls.join(", ")}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent>
                {m.role === "assistant" ? <Explanation content={m.content} /> : <p className="text-sm whitespace-pre-wrap">{m.content}</p>}
              </CardContent>
            </Card>
          </div>
        ))}

        {loading && (
          <p className="text-sm text-muted-foreground">Analyzing your data…</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div ref={bottomRef} />
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Why did my CPL increase?"
          className="min-h-[44px]"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button type="submit" disabled={loading}>
          {loading ? "…" : "Send"}
        </Button>
      </form>
    </div>
  );
}
