export const ChatOrigin = {
  WEB: 'WEB',
  MENSAJERIA: 'MENSAJERIA',
  PWA: 'PWA',
} as const;

export type ChatOrigin = (typeof ChatOrigin)[keyof typeof ChatOrigin];