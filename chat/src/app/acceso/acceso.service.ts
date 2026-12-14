import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type PasoAcceso = 'cuit' | 'codigo' | 'listo';

// Ingreso a la PWA: CUIT y, si hace falta, código enviado por WhatsApp (mess /api/asistente-auth)
@Injectable({ providedIn: 'root' })
export class AccesoService {
  private readonly http = inject(HttpClient);

  private readonly _paso = signal<PasoAcceso>('cuit');
  readonly paso = this._paso.asReadonly();

  private readonly _cuit = signal('');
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
      this._paso.set(data?.requiereCodigo ? 'codigo' : 'listo');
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
      const res: any = await firstValueFrom(this.http.post('/mess/api/asistente-auth/validar', { cuit: this._cuit(), codigo }));
      this._nombre.set(res?.data?.nombre ?? this._nombre());
      this._paso.set('listo');
    } catch (err) {
      this._error.set(this.mensajeError(err));
    } finally {
      this._cargando.set(false);
    }
  }

  volver(): void {
    this._error.set('');
    this._paso.set('cuit');
  }

  // mess devuelve el mensaje en msg, como texto o como lista de textos
  private mensajeError(err: any): string {
    const msg = err?.error?.msg;
    const texto = Array.isArray(msg) ? msg.join(' ') : msg;
    return texto ? String(texto) : 'No pudimos conectarnos. Probá de nuevo.';
  }
}
