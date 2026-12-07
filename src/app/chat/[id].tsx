import { useLocalSearchParams } from 'expo-router';

import { ChatThread } from '@/components/chat-thread';

/** A conversation as its own screen. On a laptop, Inbox shows the same thread on its right side. */
export default function ChatScreen() {
  const { id, draft } = useLocalSearchParams<{ id: string; draft?: string }>();
  return <ChatThread id={id} draft={draft} />;
}
