export type Message = {
  id: string;
  text: string;
  outgoing: boolean;
  time: string;
  timestamp: number;
};
export type Conversation = {
  id: string;
  name: string;
  initial: string;
  tone: string;
  time: string;
  unread: number;
  updatedAt: number;
  messages: Message[];
};
export type ServerEvent =
  | { type: "instance"; instanceId: string }
  | { type: "snapshot"; conversations: Conversation[] }
  | { type: "sent"; requestId: string }
  | { type: "error"; requestId?: string; message: string };
