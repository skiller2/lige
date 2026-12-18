// Mensajes del chat con mess (roles alineados con mess/src/controller/chat.role.enum.ts).

export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatOpcion {
  id: string;
  texto: string;
  valor?: string;
}

// El archivo se descarga de la API de mess
export interface ChatDocumento {
  nombre: string;
  url: string;
}

// Tramo del texto: con enlace se muestra para tocar
export interface ChatTramo {
  texto: string;
  enlace: boolean;
}

export interface ChatMensaje {
  id: string;
  role: ChatRole;
  content: string;
  tramos: ChatTramo[];
  documentos?: ChatDocumento[];
  fecha: Date;
  opciones?: ChatOpcion[];
  estado?: 'enviando' | 'enviado' | 'error';
  // Motivo por el que no se pudo enviar
  error?: string;
  // No se envió porque venció la sesión: se conserva al volver a la conversación
  porSesion?: boolean;
  // Operación directa de mess que pidió la persona: al reintentar se vuelve a pedir
  operacion?: string;
}

// Botón de operación frecuente, configurado en mess (PWAOP): con mensaje lo responde la IA;
// sin mensaje ni acciones, mess lo resuelve directo
export interface AccionRapida {
  id: string;
  etiqueta: string;
  icono: string;
  color?: string;
  mensaje?: string;
  acciones?: AccionRapida[];
}
