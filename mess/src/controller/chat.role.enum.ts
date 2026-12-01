export const ChatRole = {
  SYSTEM: 'system',
  USER: 'user',
  ASSISTANT: 'assistant',
  TOOL: 'tool',
} as const;

export type ChatRole = (typeof ChatRole)[keyof typeof ChatRole];