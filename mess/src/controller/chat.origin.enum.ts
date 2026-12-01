export const ChatOrigin = {
  WEB: 'WEB',
  MENSAJERIA: 'MENSAJERIA',
} as const;

export type ChatOrigin = (typeof ChatOrigin)[keyof typeof ChatOrigin];