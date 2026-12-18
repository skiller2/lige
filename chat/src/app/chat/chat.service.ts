import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { TimeoutError, firstValueFrom, timeout } from 'rxjs';

import { AccesoService } from '../acceso/acceso.service';
import { AccionRapida, ChatMensaje, ChatOpcion, ChatRole, ChatTramo } from './chat.models';

const ESPERA_CONVERSACION_MS = 15000;
// La IA puede demorar: pasado este tiempo se avisa y se puede reintentar
const ESPERA_RESPUESTA_MS = 120000;

// Sin la puntuación que queda pegada al final
const ENLACES = /(https?:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?*])/g;

// Conversación con el asistente (mess /api/asistente-auth, con la sesión de la cookie)
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly acceso = inject(AccesoService);
  private readonly http = inject(HttpClient);
  private contador = 0;
  private cuit = '';

  private readonly _mensajes = signal<ChatMensaje[]>([]);
  readonly mensajes = this._mensajes.asReadonly();

  private readonly _escribiendo = signal(false);
  readonly escribiendo = this._escribiendo.asReadonly();

  // Mientras se recupera la conversación no se puede enviar
  private readonly _cargando = signal(true);
  readonly cargando = this._cargando.asReadonly();

  // Fijas hasta que se definan las acciones rápidas: cada una manda su texto como un mensaje común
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

  // Al entrar a la conversación: trae de mess la que estaba en curso. Si la persona es la misma, conserva
  // el mensaje que no se envió porque venció la sesión (los demás con error ya pueden estar en mess)
  async abrir(): Promise<void> {
    const cuit = this.acceso.cuit();
    const sinEnviar = this.cuit === cuit ? this._mensajes().filter(m => m.porSesion) : [];
    this.cuit = cuit;
    this._escribiendo.set(false);
    this._cargando.set(true);
    this._mensajes.set(sinEnviar);

    try {
      const res: any = await firstValueFrom(this.http.get('/mess/api/asistente-auth/conversacion').pipe(timeout(ESPERA_CONVERSACION_MS)));
      if (!res?.data?.activa) {
        this.acceso.iniciar();
        return;
      }
      if (res.data.mensajes.length) this.agregarAlPrincipio(res.data.mensajes);
      else await this.iniciarConversacion();
    } catch (err) {
      // Se puede seguir igual: queda el saludo fijo
      console.error('[chat] No se pudo recuperar la conversación', err);
      this.saludar();
    } finally {
      this._cargando.set(false);
    }
  }

  // Sin conversación en curso, la arranca mess: el saludo y el menú vienen del asistente
  private async iniciarConversacion(): Promise<void> {
    this._escribiendo.set(true);
    try {
      const res: any = await firstValueFrom(this.http.post('/mess/api/asistente-auth/mensaje', { inicio: true }).pipe(timeout(ESPERA_RESPUESTA_MS)));
      if (!res?.data?.activa) {
        this.acceso.iniciar();
        return;
      }
      this.agregarAlPrincipio(res.data.mensajes);
    } catch (err) {
      console.error('[chat] No se pudo iniciar la conversación', err);
      this.saludar();
    } finally {
      this._escribiendo.set(false);
    }
  }

  private agregarAlPrincipio(mensajes: any[]): void {
    this._mensajes.update(lista => [...mensajes.map(m => this.mensajeDeMess(m)), ...lista]);
  }

  private saludar(): void {
    this._mensajes.update(lista => [this.nuevoMensaje('assistant', this.saludo()), ...lista]);
  }

  async enviar(texto: string): Promise<void> {
    const contenido = texto.trim();
    if (!contenido || this._escribiendo() || this._cargando()) return;

    const mensaje: ChatMensaje = { ...this.nuevoMensaje('user', contenido), estado: 'enviando' };
    this._mensajes.update(lista => [...lista, mensaje]);
    this._escribiendo.set(true);

    try {
      const res: any = await firstValueFrom(this.http.post('/mess/api/asistente-auth/mensaje', { mensaje: contenido }).pipe(timeout(ESPERA_RESPUESTA_MS)));
      // Venció la sesión: se vuelve a confirmar con el teléfono y el mensaje queda para reintentar
      if (!res?.data?.activa) {
        this.marcar(mensaje.id, 'error', 'No se envió porque tu sesión había vencido.', true);
        this.acceso.iniciar();
        return;
      }
      this.marcar(mensaje.id, 'enviado');
      this._mensajes.update(lista => [...lista, ...res.data.mensajes.map((m: any) => this.mensajeDeMess(m))]);
    } catch (err) {
      this.marcar(mensaje.id, 'error', err instanceof TimeoutError ? 'No recibimos la respuesta a tiempo.' : this.acceso.mensajeError(err));
    } finally {
      this._escribiendo.set(false);
    }
  }

  reintentar(mensaje: ChatMensaje): void {
    if (this._escribiendo() || this._cargando()) return;
    this._mensajes.update(lista => lista.filter(m => m.id !== mensaje.id));
    this.enviar(mensaje.content);
  }

  elegirOpcion(op: ChatOpcion): void {
    this.enviar(op.valor ?? op.texto);
  }

  private marcar(id: string, estado: ChatMensaje['estado'], error = '', porSesion = false): void {
    this._mensajes.update(lista => lista.map(m => (m.id === id ? { ...m, estado, error, porSesion } : m)));
  }

  private nuevoMensaje(role: ChatRole, content: string): ChatMensaje {
    return { id: this.nuevoId(), role, content, tramos: this.separarEnlaces(content), fecha: new Date(), estado: 'enviado' };
  }

  private mensajeDeMess(m: any): ChatMensaje {
    return {
      ...this.nuevoMensaje(m.role, m.content),
      fecha: m.fecha ? new Date(m.fecha) : new Date(),
      documentos: m.documentos.map((d: any) => ({ nombre: d.nombre, url: `/mess/api${d.ruta}` }))
    };
  }

  private separarEnlaces(texto: string): ChatTramo[] {
    // Con el grupo de la expresión, split deja los enlaces en las posiciones impares
    return texto.split(ENLACES).map((tramo, i) => ({ texto: tramo, enlace: i % 2 === 1 }));
  }

  private saludo(): string {
    const nombre = this.acceso.nombre();
    return `¡Hola${nombre ? ' ' + nombre : ''}! Soy el asistente de Lince Seguridad. ¿En qué te puedo ayudar?`;
  }

  private nuevoId(): string {
    this.contador++;
    return `m${this.contador}`;
  }
}
