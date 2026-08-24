"use client";

import { ArchiveIcon, ArrowLeftIcon, SearchIcon, SendIcon, SlidersHorizontalIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupTextarea } from "@/components/ui/input-group";
import { Message, MessageContent, MessageFooter, MessageGroup } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { getConversation, getConversations, sendAdminMessage, setConversationStatus } from "@/lib/api/admin";
import { cn } from "@/lib/utils";
import type { Conversation } from "@/types";

export default function AdminInboxPage({ conversations }: { conversations: Conversation[] }) {
  const [items, setItems] = useState(conversations);
  const [active, setActive] = useState<Conversation | null>(conversations[0] ?? null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return items.filter((conversation) => {
      if (openOnly && conversation.status !== "open") return false;
      return !normalized || conversation.customerName.toLowerCase().includes(normalized) || conversation.lastMessage.toLowerCase().includes(normalized);
    });
  }, [items, openOnly, query]);

  const activeId = active?.id;
  useEffect(() => {
    let mounted = true;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const [nextItems, nextActive] = await Promise.all([
          getConversations(),
          activeId ? getConversation(activeId) : Promise.resolve(null),
        ]);
        if (!mounted) return;
        setItems(nextItems);
        if (nextActive) setActive(nextActive);
      } catch {
        // Keep the last synchronized view during transient network failures.
      }
    }
    const interval = window.setInterval(() => void refresh(), 5_000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [activeId]);

  async function select(conversation: Conversation) {
    setError(null);
    try {
      setActive(await getConversation(conversation.id));
      setMobileOpen(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load transmission.");
    }
  }

  async function changeStatus(status: "open" | "resolved" | "archived") {
    if (!active) return;
    try {
      const updated = await setConversationStatus(active.id, status);
      setActive(updated);
      setItems((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update transmission status.");
    }
  }

  async function send() {
    if (!active || !body.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const updated = await sendAdminMessage(active.id, body.trim());
      setActive(updated);
      setItems((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
      setBody("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Transmission failed.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="-m-4 grid min-h-[calc(100svh-4rem)] overflow-hidden md:-m-8 lg:grid-cols-[380px_1fr]">
      <aside className={cn("border-r bg-[#06131f]", mobileOpen && "hidden lg:block")}>
        <div className="flex h-20 items-center justify-between border-b px-6">
          <h1 className="font-heading text-2xl font-bold uppercase">Active transmissions</h1>
          <div className="flex gap-2">
            <Button variant={openOnly ? "secondary" : "ghost"} size="icon-sm" aria-label="Filter open conversations" onClick={() => setOpenOnly((value) => !value)}>
              <SlidersHorizontalIcon />
            </Button>
          </div>
        </div>
        <div className="border-b p-3">
          <InputGroup className="rounded-none bg-background">
            <InputGroupAddon><SearchIcon /></InputGroupAddon>
            <InputGroupInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="SEARCH TRANSMISSIONS..." />
          </InputGroup>
        </div>
        <div className="flex flex-col">
          {visibleItems.map((conversation) => (
            <button
              key={conversation.id}
              className={cn(
                "flex gap-4 border-l-4 border-transparent p-5 text-left hover:bg-muted/50",
                conversation.id === active?.id && "border-primary bg-primary/10",
              )}
              type="button"
              onClick={() => void select(conversation)}
            >
              <Avatar className="size-12 rounded-none border border-border">
                <AvatarImage src={conversation.avatar} />
                <AvatarFallback>{conversation.customerInitials}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-4">
                  <span className="truncate font-heading font-semibold uppercase">{conversation.customerName}</span>
                  <span className="shrink-0 text-sm font-medium text-primary">{conversation.lastMessageAt}</span>
                </span>
                <span className="mt-1 block truncate font-mono text-xs text-muted-foreground">{conversation.lastMessage}</span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      {active ? <section className={cn("min-h-0 flex-col", mobileOpen ? "flex" : "hidden lg:flex")}>
        <header className="flex h-20 items-center gap-4 border-b px-6">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Back to conversations" onClick={() => setMobileOpen(false)}><ArrowLeftIcon /></Button>
          <Avatar className="size-12 rounded-none border border-primary">
            <AvatarImage src={active.avatar} />
            <AvatarFallback>{active.customerInitials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-xl font-bold uppercase text-primary">{active.customerName}</h2>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="secondary">{active.status}</Badge>
              <span>{active.messages.length} messages</span>
            </div>
          </div>
          <Button variant="outline" onClick={() => void changeStatus("archived")}>
            <ArchiveIcon data-icon="inline-start" />
            Archive
          </Button>
          <Button onClick={() => void changeStatus(active.status === "open" ? "resolved" : "open")}>{active.status === "open" ? "Resolve" : "Reopen"}</Button>
        </header>
        <MessageScrollerProvider>
          <MessageScroller className="hud-grid flex-1 bg-muted/20">
            <MessageScrollerViewport>
              <MessageScrollerContent className="gap-7 px-8 py-10">
                <MessageScrollerItem className="flex justify-center">
                  <div className="border border-border bg-background px-4 py-1 font-mono text-[10px] uppercase text-muted-foreground">Transmission log // Today</div>
                </MessageScrollerItem>
                <MessageGroup>
                  {active.messages.map((message) => {
                    const fromBusiness = message.sender === "business";

                    return (
                      <MessageScrollerItem key={message.id} scrollAnchor={message.id === active.messages.at(-1)?.id}>
                        <Message align={fromBusiness ? "end" : "start"}>
                          <MessageContent>
                            <Bubble align={fromBusiness ? "end" : "start"} variant={fromBusiness ? "default" : "tinted"}>
                              <BubbleContent>{message.body}</BubbleContent>
                            </Bubble>
                            <MessageFooter>{message.timestamp}</MessageFooter>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })}
                </MessageGroup>
                {error ? <MessageScrollerItem className="text-center text-sm text-destructive">{error}</MessageScrollerItem> : null}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
        <footer className="border-t bg-[#06131f] p-6">
          <InputGroup className="h-auto rounded-none bg-background font-mono text-xs">
            <InputGroupTextarea
              placeholder={`TRANSMIT TO ${active.customerName.toUpperCase()}...`}
              rows={3}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              onKeyDown={(event) => {
                if (event.ctrlKey && event.key === "Enter") {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <InputGroupAddon align="block-end" className="justify-between border-t">
              <span className="text-xs text-muted-foreground">Press Ctrl + Enter to send</span>
              <InputGroupButton disabled={sending || active.status !== "open"} onClick={() => void send()}>
                Send
                <SendIcon data-icon="inline-end" />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </footer>
      </section> : <section className="hidden items-center justify-center font-mono text-sm text-muted-foreground lg:flex">No active transmissions.</section>}
    </div>
  );
}
