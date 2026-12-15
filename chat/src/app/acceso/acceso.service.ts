import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type PasoAcceso = 'inicio' | 'cuit' | 'codigo' | 'listo';

// CUIT del último ingreso en este dispositivo: al abrir la app se vuelve a identificar sin pedirlo
const CLAVE_CUIT = 'asistente-cuit';

// Ingreso a la PWA: CUIT y, si hace falta, código enviado por WhatsApp (mess /api/asistente-auth)
@Injectable({ providedIn: 'root' })
export class AccesoService {
  private readonly http = inject(HttpClient);

  private readonly cuitGuardado = localStorage.getItem(CLAVE_CUIT) ?? '';

  private readonly _paso = signal<PasoAcceso>(this.cuitGuardado ? 'inicio' : 'cuit');
  readonly paso = this._paso.asReadonly();

  private readonly _cuit = signal(this.cuitGuardado);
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

  constructor() {
    // mess decide con PWAWA si entra directo o si hay que pedir un código nuevo
    if (this.cuitGuardado) this.identificar(this.cuitGuardado);
  }

  async identificar(cuit: string): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    try {
      const res: any = await firstValueFrom(this.http.post('/mess/api/asistente-auth/identificar', { cuit }));
      const data = res?.data;
      this._cuit.set(cuit);
      // Viene vacío cuando se pide código: el nombre llega recién al validarlo
      this._nombre.set(data?.nombre ?? '');
      this._telefonoOculto.set(data?.telefonoOculto ?? '');
      this._codigoEnviado.set(!!data?.codigoEnviado);
      if (data?.requiereCodigo) this._paso.set('codigo');
      else this.ingresar();
    } catch (err) {
      this._paso.set('cuit');
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
  }

  async validar(codigo: string): Promise<void> {
    this._cargando.set(true);
    this._error.set('');
    try {
      const res: any = await firstValueFrom(this.http.post('/mess/api/asistente-auth/validar', { cuit: this._cuit(), codigo }));
      this._nombre.set(res?.data?.nombre ?? this._nombre());
      this.ingresar();
    } catch (err) {
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
  }

  volver(): void {
    localStorage.removeItem(CLAVE_CUIT);
    this._error.set('');
    this._paso.set('cuit');
  }

  // Olvida a la persona en este dispositivo; al recargar se descarta también la conversación
  salir(): void {
    localStorage.removeItem(CLAVE_CUIT);
    location.reload();
  }

  private ingresar(): void {
    localStorage.setItem(CLAVE_CUIT, this._cuit());
    this._paso.set('listo');
  }

  // mess devuelve el mensaje en msg, como texto o como lista de textos
  private mensajeError(err: any): string {
    const msg = err?.error?.msg;
    const texto = Array.isArray(msg) ? msg.join(' ') : msg;
    return texto ? String(texto) : 'No pudimos conectarnos. Probá de nuevo.';
  }
}
