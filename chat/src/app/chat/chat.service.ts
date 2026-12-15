import { Injectable, inject, signal } from '@angular/core';

import { AccesoService } from '../acceso/acceso.service';
import { AccionRapida, ChatMensaje, ChatOpcion } from './chat.models';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly acceso = inject(AccesoService);
  private contador = 0;

  private readonly _mensajes = signal<ChatMensaje[]>([
    {
      id: this.nuevoId(),
      role: 'assistant',
      content: this.saludo(),
      fecha: new Date(),
      estado: 'enviado'
    }
  ]);
  readonly mensajes = this._mensajes.asReadonly();

  private readonly _escribiendo = signal(false);
  readonly escribiendo = this._escribiendo.asReadonly();

  // datos de ejemplo; en el paso 5 vienen de mess
  readonly accionesRapidas: readonly AccionRapida[] = [
    { id: 'recibo', etiqueta: 'Último recibo', icono: 'file-text', color: '#1677ff', mensaje: 'Quiero descargar mi último recibo' },
    { id: 'ingreso', etiqueta: 'Ingreso a trabajar', icono: 'login', color: '#52c41a', mensaje: 'Ingreso a trabajar' },
    { id: 'salida', etiqueta: 'Me retiro', icono: 'logout', color: '#fa541c', mensaje: 'Me retiro' },
    {
      id: 'gestiones',
      etiqueta: 'Mis gestiones',
      icono: 'folder-open',
      color: '#722ed1',
      acciones: [
        { id: 'horarios', etiqueta: 'Consultar horarios', icono: 'clock-circle', color: '#13c2c2', mensaje: 'Quiero consultar mis horarios' },
        { id: 'liquidaciones', etiqueta: 'Consultar liquidaciones', icono: 'dollar', color: '#faad14', mensaje: 'Quiero consultar mis liquidaciones' },
        { id: 'vacaciones', etiqueta: 'Solicitar vacaciones', icono: 'calendar', color: '#eb2f96', mensaje: 'Quiero solicitar vacaciones' },
        { id: 'administracion', etiqueta: 'Contactar administración', icono: 'message', color: '#2f54eb', mensaje: 'Quiero contactar a administración' }
      ]
    }
  ];

  enviar(texto: string): void {
    const contenido = texto.trim();
    if (!contenido) return;

    this._mensajes.update(lista => [
      ...lista,
      { id: this.nuevoId(), role: 'user', content: contenido, fecha: new Date(), estado: 'enviado' }
    ]);
    this._escribiendo.set(true);

    setTimeout(() => {
      this._mensajes.update(lista => [...lista, this.respuestaSimulada(contenido)]);
      this._escribiendo.set(false);
    }, 1200);
  }

  elegirOpcion(op: ChatOpcion): void {
    this.enviar(op.valor ?? op.texto);
  }

  private respuestaSimulada(texto: string): ChatMensaje {
    if (texto.toLowerCase().includes('recibo')) {
      return {
        id: this.nuevoId(),
        role: 'assistant',
        content: 'Encontré tu último recibo. ¿Qué querés hacer?',
        fecha: new Date(),
        estado: 'enviado',
        opciones: [
          { id: 'pdf', texto: 'Descargar PDF' },
          { id: 'liquidacion', texto: 'Consultar liquidación' },
          { id: 'menu', texto: 'Volver al menú' }
        ]
      };
    }
    return {
      id: this.nuevoId(),
      role: 'assistant',
      content: `Recibí tu mensaje: "${texto}". Por ahora es una respuesta de ejemplo.`,
      fecha: new Date(),
      estado: 'enviado'
    };
  }

  // El servicio se crea al entrar a la conversación, cuando el ingreso ya dejó el nombre
  private saludo(): string {
    const nombre = this.acceso.nombre();
    return `¡Hola${nombre ? ' ' + nombre : ''}! Soy el asistente de Lince Seguridad. ¿En qué te puedo ayudar?`;
  }

  private nuevoId(): string {
    this.contador++;
    return `m${this.contador}`;
  }
}
