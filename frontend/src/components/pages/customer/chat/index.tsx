"use client";

import { SendIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Message, MessageContent, MessageFooter, MessageGroup } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { getCurrentConversation, sendCustomerMessage } from "@/lib/api/customer";
import type { Conversation } from "@/types";

export default function CustomerChatPage() {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await getCurrentConversation();
        if (active) {
          setConversation(next);
          setError(null);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to open uplink.");
      }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  async function send() {
    const message = body.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    try {
      setConversation(await sendCustomerMessage(message));
      setBody("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Transmission failed.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="grid flex-1 overflow-hidden md:grid-cols-[320px_1fr]">
      <aside className="hidden border-r bg-[#06131f] md:block">
        <div className="flex h-20 items-center justify-between border-b px-5">
          <h1 className="font-heading text-2xl font-bold uppercase">Active uplinks</h1>
        </div>
        <button className="flex w-full gap-4 border-l-4 border-primary bg-primary/10 p-5 text-left shadow-[inset_0_0_18px_rgb(0_231_242/0.08)]" type="button">
          <Avatar className="size-12 rounded-none border border-primary">
            <AvatarImage src="/window.svg" />
            <AvatarFallback>DV</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="flex justify-between gap-4 font-heading font-semibold uppercase">
              DplugVIP Business <span className="text-sm font-normal text-muted-foreground">{conversation?.lastMessageAt ?? "--"}</span>
            </span>
            <span className="block truncate font-mono text-xs text-muted-foreground">{conversation?.lastMessage ?? "No transmissions yet."}</span>
          </span>
        </button>
      </aside>
      <section className="flex min-h-0 flex-col">
        <header className="flex h-20 items-center gap-4 border-b px-4 md:px-6">
          <Avatar className="size-12 rounded-none border border-primary">
            <AvatarImage src="/window.svg" />
            <AvatarFallback>DV</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-2xl font-bold uppercase text-primary">DplugVIP operator</h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              <span className="mr-2 inline-block size-2 bg-secondary" />
              Connection secure // PRX-92A
            </p>
          </div>
        </header>
        <MessageScrollerProvider>
          <MessageScroller className="hud-grid flex-1 bg-muted/20">
            <MessageScrollerViewport>
              <MessageScrollerContent className="gap-7 px-4 py-8 md:px-10">
                <MessageScrollerItem className="flex justify-center">
                  <div className="border border-border bg-background px-4 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Transmission log // Today</div>
                </MessageScrollerItem>
                <MessageGroup>
                  {(conversation?.messages ?? []).map((message) => {
                    const fromCustomer = message.sender === "customer";

                    return (
                      <MessageScrollerItem key={message.id} scrollAnchor={message.id === conversation?.messages.at(-1)?.id}>
                        <Message align={fromCustomer ? "end" : "start"}>
                          <MessageContent>
                            <Bubble align={fromCustomer ? "end" : "start"} variant={fromCustomer ? "tinted" : "default"}>
                              <BubbleContent>{message.body}</BubbleContent>
                            </Bubble>
                            <MessageFooter>{message.timestamp}</MessageFooter>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })}
                </MessageGroup>
                {!conversation && !error ? <MessageScrollerItem className="text-center font-mono text-xs text-muted-foreground">Establishing secure uplink...</MessageScrollerItem> : null}
                {error ? <MessageScrollerItem className="text-center font-mono text-xs text-destructive">{error}</MessageScrollerItem> : null}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
        <footer className="border-t bg-[#06131f] p-4 md:p-6">
          <InputGroup className="h-14 rounded-none bg-background font-mono text-xs">
            <InputGroupInput
              placeholder="ENTER TRANSMISSION..."
              value={body}
              onChange={(event) => setBody(event.target.value)}
              disabled={conversation?.status !== "open"}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-sm" className="rounded-none bg-primary text-primary-foreground" aria-label="Send message" disabled={sending || conversation?.status !== "open"} onClick={() => void send()}>
                <SendIcon />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {conversation && conversation.status !== "open" ? <p className="mt-3 text-center font-mono text-[10px] uppercase text-muted-foreground">This conversation is {conversation.status}. Contact support to reopen it.</p> : null}
          <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">Private operator channel // Secure HTTPS connection</p>
        </footer>
      </section>
    </main>
  );
}
