import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { TimeoutError, firstValueFrom, timeout } from 'rxjs';

export type PasoAcceso = 'inicio' | 'cuit' | 'metodo' | 'codigo' | 'cara' | 'vincular' | 'autenticar' | 'aviso' | 'sinConexion' | 'listo';

// Cómo valida su identidad la persona
export type MetodoValidacion = 'cara' | 'whatsapp';

// Detección del rostro en pantalla: parámetro general ROSTR, el mismo de registro-asistencia
export interface DeteccionRostro {
  intervaloDeteccionMs: number;
  tiempoEstableMs: number;
  tamanioMinimoRostro: number;
  desvioMaximoCentro: number;
  confianzaMinimaDeteccion: number;
  ladoFoto: number;
}

// CUIT del último ingreso en este dispositivo: al abrir la app se vuelve a identificar sin pedirlo
const CLAVE_CUIT = 'asistente-cuit';

// Si al abrir la app mess no responde en este tiempo, se muestra la pantalla sin conexión
const ESPERA_INICIO_MS = 15000;

const MENSAJE_SIN_BLOQUEO = 'Para usar el asistente, tu teléfono tiene que tener un bloqueo de pantalla: cara, huella, PIN o patrón. Activalo en los ajustes del teléfono y volvé a intentar.';

// Ingreso a la PWA (mess /api/asistente-auth): CUIT, validación de identidad si hace falta (la cara o un
// código por WhatsApp, a elección), y vinculación del teléfono o confirmación con el ya vinculado.
@Injectable({ providedIn: 'root' })
export class AccesoService {
  private readonly http = inject(HttpClient);

  private readonly _paso = signal<PasoAcceso>('inicio');
  readonly paso = this._paso.asReadonly();

  // Siempre sin guiones, como lo espera mess (en el teléfono puede haber quedado guardado con guiones)
  private readonly _cuit = signal((localStorage.getItem(CLAVE_CUIT) ?? '').replace(/\D/g, ''));
  readonly cuit = this._cuit.asReadonly();

  private readonly _telefonoOculto = signal('');
  readonly telefonoOculto = this._telefonoOculto.asReadonly();

  private readonly _codigoEnviado = signal(false);
  readonly codigoEnviado = this._codigoEnviado.asReadonly();

  private readonly _nombre = signal('');
  readonly nombre = this._nombre.asReadonly();

  private readonly _cargando = signal(false);
  readonly cargando = this._cargando.asReadonly();

  private readonly _error = signal('');
  readonly error = this._error.asReadonly();

  // Mensaje de la pantalla 'aviso': no se pudo verificar la identidad y no se puede seguir
  private readonly _mensajeAviso = signal('');
  readonly mensajeAviso = this._mensajeAviso.asReadonly();

  // En la pantalla 'aviso': se puede volver y elegir el otro método
  private readonly _otroMetodo = signal(false);
  readonly otroMetodo = this._otroMetodo.asReadonly();

  // Solo tiene valor cuando la cara no coincidió
  private readonly _intentosRestantes = signal<number | null>(null);
  readonly intentosRestantes = this._intentosRestantes.asReadonly();

  // Llega al elegir la cara, antes de pasar a esa pantalla
  private readonly _deteccion = signal<DeteccionRostro | null>(null);
  readonly deteccion = this._deteccion.asReadonly();

  // Paso que sigue cuando la cara coincidió: vincular este teléfono o confirmar con el ya vinculado
  private pasoTrasRostro = '';

  constructor() {
    this.iniciar();
  }

  // Al abrir la app y al reintentar sin conexión. Con la sesión vigente se entra directo; si no, y ya se
  // conoce el CUIT, mess decide con PWAWA si alcanza con el teléfono vinculado o si hay que validar la identidad
  async iniciar(): Promise<void> {
    this._paso.set('inicio');
    try {
      const res: any = await firstValueFrom(this.http.get('mess/api/asistente-auth/sesion').pipe(timeout(ESPERA_INICIO_MS)));
      if (res?.data?.activa) {
        this._nombre.set(res.data.nombre ?? '');
        this.ingresar();
        return;
      }
    } catch (err) {
      console.error('[acceso] No se pudo consultar la sesión', err);
      if (this.sinRespuesta(err)) {
        this._paso.set('sinConexion');
        return;
      }
    }
    if (this._cuit()) await this.identificar(this._cuit());
    else this._paso.set('cuit');
  }

  async identificar(cuit: string): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    this._cuit.set(cuit);
    try {
      const res: any = await firstValueFrom(this.http.get('mess/api/asistente-auth/identificar', { params: { cuit } }));
      const data = res?.data;
      if (data?.paso === 'autenticar') await this.pedirAutenticacion();
      else this._paso.set('metodo');
    } catch (err) {
      if (this.sinRespuesta(err)) {
        this._paso.set('sinConexion');
        return;
      }
      this._paso.set('cuit');
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
  }

  // Recién acá mess manda el código por WhatsApp o habilita la foto de la cara
  async elegirMetodo(metodo: MetodoValidacion): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    this._intentosRestantes.set(null);
    try {
      // Sin bloqueo de pantalla no se va a poder vincular: se avisa antes de validar
      if (!(await platformAuthenticatorIsAvailable())) {
        this.avisar(MENSAJE_SIN_BLOQUEO);
        return;
      }
      const res: any = await firstValueFrom(this.http.post('mess/api/asistente-auth/metodo', { cuit: this._cuit(), metodo }));
      const data = res?.data;
      if (data?.paso === 'aviso') this.avisar(data.mensaje, data.otroMetodo);
      else if (data?.paso === 'autenticar') await this.pedirAutenticacion();
      else if (data?.paso === 'cara') {
        this._deteccion.set(data.deteccion);
        this._paso.set('cara');
      } else {
        this._telefonoOculto.set(data?.telefonoOculto ?? '');
        this._codigoEnviado.set(!!data?.codigoEnviado);
        this._paso.set('codigo');
      }
    } catch (err) {
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
  }

  async validar(codigo: string): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    try {
      const res: any = await firstValueFrom(this.http.post('mess/api/asistente-auth/validar', { cuit: this._cuit(), codigo }));
      const data = res?.data;
      if (data?.paso === 'autenticar') await this.pedirAutenticacion();
      else if (data?.paso === 'vincular') this._paso.set('vincular');
      else {
        // 'metodo': superó los intentos y el código se anuló
        this._paso.set('metodo');
        this._error.set(data?.mensaje ?? '');
      }
    } catch (err) {
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
  }

  // Devuelve si la cara coincidió; en ese caso la pantalla llama a seguirTrasRostro() al terminar su animación
  async verificarRostro(foto: string): Promise<boolean> {
    this._cargando.set(true);
    this._error.set('');
    this._intentosRestantes.set(null);
    try {
      const res: any = await firstValueFrom(this.http.post('mess/api/asistente-auth/rostro', { foto }));
      const data = res?.data;
      if (data?.paso === 'vincular' || data?.paso === 'autenticar') {
        this.pasoTrasRostro = data.paso;
        return true;
      } else if (data?.paso === 'aviso') {
        this.avisar(data.mensaje, data.otroMetodo);
      } else {
        // 'cuit': la verificación venció y hay que empezar de nuevo
        if (data?.paso === 'cuit') this._paso.set('cuit');
        this._error.set(data?.mensaje ?? '');
        this._intentosRestantes.set(data?.intentosRestantes ?? null);
      }
    } catch (err) {
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
    return false;
  }

  async seguirTrasRostro(): Promise<void> {
    if (this.pasoTrasRostro === 'autenticar') await this.pedirAutenticacion();
    else this._paso.set('vincular');
  }

  // Crea la credencial en el teléfono con su bloqueo de pantalla
  async vincular(): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    try {
      const pedido: any = await firstValueFrom(this.http.get('mess/api/asistente-auth/vincular/opciones'));
      if (!pedido?.data?.opciones) {
        this.terminar(pedido?.data);
        return;
      }
      const respuesta = await startRegistration({ optionsJSON: pedido.data.opciones });
      const res: any = await firstValueFrom(this.http.post('mess/api/asistente-auth/vincular', { respuesta }));
      this.terminar(res?.data);
    } catch (err) {
      this._error.set(this.mensajeVerificacion(err));
    } finally {
      this._cargando.set(false);
    }
  }

  // Confirma con el teléfono vinculado. En el intento automático no se informa la cancelación: algunos
  // navegadores exigen un toque, y queda el botón para hacerlo
  async autenticar(automatico = false): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    try {
      const pedido: any = await firstValueFrom(this.http.get('mess/api/asistente-auth/autenticar/opciones'));
      if (!pedido?.data?.opciones) {
        this.terminar(pedido?.data);
        return;
      }
      const respuesta = await startAuthentication({ optionsJSON: pedido.data.opciones });
      const res: any = await firstValueFrom(this.http.post('mess/api/asistente-auth/autenticar', { respuesta }));
      this.terminar(res?.data);
    } catch (err: any) {
      if (automatico && !(err instanceof HttpErrorResponse)) return;
      // El CUIT se guarda al ingresar: si no está, puede que el vinculado sea otro teléfono
      const otroTelefono = !(err instanceof HttpErrorResponse) && !localStorage.getItem(CLAVE_CUIT)
        ? ' Si ya tenés otro teléfono vinculado, comunicate con soporte.'
        : '';
      this._error.set(this.mensajeVerificacion(err) + otroTelefono);
    } finally {
      this._cargando.set(false);
    }
  }

  volverAMetodo(): void {
    this._error.set('');
    this._paso.set('metodo');
  }

  volver(): void {
    localStorage.removeItem(CLAVE_CUIT);
    this._error.set('');
    this._paso.set('cuit');
  }

  // mess desvincula el teléfono (el próximo ingreso pide validar la identidad) y se olvida a la persona en este
  // dispositivo; al recargar se descarta también la conversación. Si mess no responde, no sale.
  async salir(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('mess/api/asistente-auth/salir', {}));
    } catch (err) {
      alert(`No se pudo salir. ${this.mensajeError(err)}`);
      return;
    }
    localStorage.removeItem(CLAVE_CUIT);
    location.reload();
  }

  // Al llegar a la pantalla se intenta una vez sola; después queda el botón
  private async pedirAutenticacion(): Promise<void> {
    this._paso.set('autenticar');
    await this.autenticar(true);
  }

  // Respuesta de mess al vincular o autenticar
  private terminar(data: any): void {
    if (data?.paso === 'listo') {
      this._nombre.set(data.nombre ?? '');
      this.ingresar();
    } else if (data?.paso === 'aviso') {
      this.avisar(data.mensaje);
    } else {
      // 'cuit': la verificación venció y hay que empezar de nuevo
      this._paso.set('cuit');
      this._error.set(data?.mensaje ?? '');
    }
  }

  private ingresar(): void {
    localStorage.setItem(CLAVE_CUIT, this._cuit());
    this._paso.set('listo');
  }

  private avisar(mensaje: string, otroMetodo = false): void {
    this._mensajeAviso.set(mensaje);
    this._otroMetodo.set(otroMetodo);
    this._paso.set('aviso');
  }

  // Error de mess, o del teléfono al confirmar (cancelado, sin respuesta, etc.): el detalle va a la consola
  private mensajeVerificacion(err: any): string {
    if (err instanceof HttpErrorResponse) return this.mensajeError(err);
    console.error('[acceso] No se completó la verificación con el teléfono', err);
    return 'No se completó la verificación. Probá de nuevo.';
  }

  // mess caído, sin internet o demorado: los errores que responde mess siempre traen msg
  private sinRespuesta(err: any): boolean {
    return err instanceof TimeoutError || (err instanceof HttpErrorResponse && !err.error?.msg);
  }

  // mess devuelve el mensaje en msg, como texto o como lista de textos
  mensajeError(err: any): string {
    const msg = err?.error?.msg;
    const texto = Array.isArray(msg) ? msg.join(' ') : msg;
    return texto ? String(texto) : 'No pudimos conectarnos. Probá de nuevo.';
  }
}
