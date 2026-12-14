// Base del futuro contrato estructurado con mess (roles alineados con mess/src/controller/chat.role.enum.ts).

export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatOpcion {
  id: string;
  texto: string;
  valor?: string;
}

export interface ChatMensaje {
  id: string;
  role: ChatRole;
  content: string;
  fecha: Date;
  opciones?: ChatOpcion[];
  estado?: 'enviando' | 'enviado' | 'error';
}

export interface AccionRapida {
  id: string;
  etiqueta: string;
  icono: string;
  color?: string;
  mensaje?: string;
  acciones?: AccionRapida[];
}
