import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { messageService, type Message, type ConversationPreview } from "@/services/messageService";
import { profileService } from "@/services/profileService";
import { supabase } from "@/integrations/supabase/client";
import { useAccessControl } from "@/hooks/useAccessControl";
import { AccessRestricted } from "@/components/AccessRestricted";
import { ArrowLeft, Loader2, Send, MessageSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function MessagesPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { loading: accessLoading, user, isDernekUyesi } = useAccessControl();
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accessLoading && isDernekUyesi) {
      loadConversations();
    }
  }, [accessLoading, isDernekUyesi]);

  // Allow starting or opening a chat via /messages?to=<userId> (e.g. from Directory)
  useEffect(() => {
    if (!router.isReady || accessLoading || !isDernekUyesi || conversationsLoading || !user) return;
    const to = typeof router.query.to === "string" ? router.query.to : null;
    if (!to || to === user.id) return;

    const existing = conversations.find((c) => c.partnerId === to);
    if (existing) {
      setSelectedPartnerId(to);
      return;
    }

    let active = true;
    profileService.getProfileById(to).then(({ data }) => {
      if (!active || !data) return;
      setConversations((prev) => {
        if (prev.some((c) => c.partnerId === data.id)) return prev;
        return [
          {
            partnerId: data.id,
            partnerName: data.full_name || "Kullanıcı",
            partnerAvatar: data.avatar_url || null,
            lastMessage: "",
            lastMessageTime: new Date().toISOString(),
            unreadCount: 0,
          },
          ...prev,
        ];
      });
      setSelectedPartnerId(data.id);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.to, accessLoading, isDernekUyesi, conversationsLoading, user?.id]);

  useEffect(() => {
    if (!selectedPartnerId || !user) return;
    let active = true;
    const partnerId = selectedPartnerId;

    const load = async () => {
      const { data } = await messageService.getConversation(partnerId);
      if (!active) return;
      setMessages(data || []);
      await messageService.markAsRead(partnerId);
      if (!active) return;
      setConversations((prev) =>
        prev.map((c) => (c.partnerId === partnerId ? { ...c, unreadCount: 0 } : c))
      );
    };

    load();

    const channel = messageService.subscribeToMessages(user.id, partnerId, (message) => {
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      setConversations((prev) =>
        prev.map((c) =>
          c.partnerId === partnerId
            ? { ...c, lastMessage: message.content, lastMessageTime: message.created_at ?? c.lastMessageTime, unreadCount: 0 }
            : c
        )
      );
      messageService.markAsRead(partnerId);
    });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [selectedPartnerId, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedPartnerId]);

  const loadConversations = async () => {
    const { data } = await messageService.getConversations();
    setConversations(data || []);
    setConversationsLoading(false);
  };

  const handleBackToList = () => {
    setSelectedPartnerId(null);
    if (router.query.to) {
      router.replace("/messages", undefined, { shallow: true });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedPartnerId) return;

    setSending(true);
    const { data, error } = await messageService.sendMessage(selectedPartnerId, newMessage.trim());

    if (error) {
      toast({
        title: "Hata",
        description: "Mesaj gönderilemedi.",
        variant: "destructive",
      });
    } else if (data) {
      setMessages((prev) => [...prev, data]);
      setConversations((prev) =>
        prev.map((c) =>
          c.partnerId === selectedPartnerId
            ? { ...c, lastMessage: data.content, lastMessageTime: data.created_at ?? c.lastMessageTime }
            : c
        )
      );
      setNewMessage("");
    }
    setSending(false);
  };

  const selectedConversation = conversations.find((c) => c.partnerId === selectedPartnerId);

  if (accessLoading || (isDernekUyesi && conversationsLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isDernekUyesi) {
    return (
      <>
        <SEO
          title="Mesajlar - Mezunlar Derneği"
          description="Mezunlarla sohbet edin"
        />
        <div className="min-h-screen bg-background">
          <Navigation />
          <AccessRestricted featureName="Mesajlar" />
        </div>
      </>
    );
  }

  return (
    <>
      <SEO
        title="Mesajlar - Mezunlar Derneği"
        description="Mezunlarla sohbet edin"
      />

      <div className="min-h-screen bg-background">
        <Navigation />

        <main className="container py-8">
          <h1 className="text-3xl font-heading font-bold mb-6">Mesajlar</h1>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-[calc(100vh-16rem)] min-h-[420px]">
            {/* Conversations List */}
            <Card className={`md:col-span-1 ${selectedPartnerId ? "hidden md:block" : "block"}`}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" />
                  Sohbetler
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[calc(100vh-20rem)] min-h-[340px]">
                  {conversations.length === 0 ? (
                    <div className="p-6 text-center text-muted-foreground">
                      Henüz mesajınız yok
                    </div>
                  ) : (
                    <div className="divide-y">
                      {conversations.map((conv) => (
                        <button
                          key={conv.partnerId}
                          type="button"
                          onClick={() => setSelectedPartnerId(conv.partnerId)}
                          className={`w-full p-4 hover:bg-muted/50 transition-colors text-left ${
                            selectedPartnerId === conv.partnerId ? "bg-muted" : ""
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <Avatar className="h-12 w-12 flex-shrink-0">
                              <AvatarImage src={conv.partnerAvatar || undefined} alt={conv.partnerName} />
                              <AvatarFallback className="bg-primary text-primary-foreground">
                                {conv.partnerName.charAt(0)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-1">
                                <h3 className="font-semibold truncate">{conv.partnerName}</h3>
                                {conv.unreadCount > 0 && (
                                  <Badge variant="default" className="ml-2">
                                    {conv.unreadCount}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-sm text-muted-foreground truncate">
                                {conv.lastMessage}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {new Date(conv.lastMessageTime).toLocaleDateString("tr-TR")}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>

            {/* Active Conversation */}
            <Card className={`md:col-span-2 flex-col ${selectedPartnerId ? "flex" : "hidden md:flex"}`}>
              {selectedConversation ? (
                <>
                  <CardHeader className="border-b">
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="md:hidden flex-shrink-0"
                        onClick={handleBackToList}
                        aria-label="Sohbetlere dön"
                      >
                        <ArrowLeft className="h-5 w-5" />
                      </Button>
                      <Avatar className="h-12 w-12">
                        <AvatarImage src={selectedConversation.partnerAvatar || undefined} alt={selectedConversation.partnerName} />
                        <AvatarFallback className="bg-primary text-primary-foreground">
                          {selectedConversation.partnerName.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <CardTitle className="truncate">{selectedConversation.partnerName}</CardTitle>
                      </div>
                    </div>
                  </CardHeader>

                  <ScrollArea className="flex-1 p-4">
                    <div className="space-y-4">
                      {messages.map((msg) => {
                        const isSent = msg.sender_id === user?.id;
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isSent ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[75%] rounded-lg px-4 py-2 break-words ${
                                isSent
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-muted"
                              }`}
                            >
                              <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                              <p className={`text-xs mt-1 ${isSent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                                {msg.created_at
                                  ? new Date(msg.created_at).toLocaleTimeString("tr-TR", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : ""}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </div>
                  </ScrollArea>

                  <CardContent className="border-t p-4">
                    <form onSubmit={handleSendMessage} className="flex gap-3">
                      <Input
                        placeholder="Mesajınızı yazın..."
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        disabled={sending}
                      />
                      <Button type="submit" disabled={sending || !newMessage.trim()}>
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </form>
                  </CardContent>
                </>
              ) : (
                <CardContent className="flex-1 flex items-center justify-center">
                  <div className="text-center text-muted-foreground">
                    <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-50" />
                    <p>Bir sohbet seçin</p>
                  </div>
                </CardContent>
              )}
            </Card>
          </div>
        </main>
      </div>
    </>
  );
}