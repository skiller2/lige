import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';

import { AccesoService } from '../acceso/acceso.service';
import { AccionRapida } from './chat.models';
import { ChatService } from './chat.service';

@Component({
  selector: 'chat-conversacion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzIconModule],
  templateUrl: './conversacion.component.html',
  styleUrl: './conversacion.component.less'
})
export class ConversacionComponent {
  readonly chat = inject(ChatService);
  private readonly acceso = inject(AccesoService);

  readonly texto = signal('');
  readonly ocupado = computed(() => this.chat.escribiendo() || this.chat.cargando());
  readonly puedeEnviar = computed(() => this.texto().trim().length > 0 && !this.ocupado());

  readonly submenu = signal<AccionRapida | null>(null);
  readonly accionesVisibles = computed(() => this.submenu()?.acciones ?? this.chat.accionesRapidas);
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');

  constructor() {
    this.chat.abrir();
    effect(() => {
      this.chat.mensajes();
      this.chat.escribiendo();
      this.scrollAlFondo();
    });
  }

  alEscribir(evento: Event): void {
    this.texto.set((evento.target as HTMLInputElement).value);
  }

  elegirAccion(accion: AccionRapida): void {
    if (accion.acciones?.length) {
      this.submenu.set(accion);
      return;
    }
    this.submenu.set(null);
    this.chat.enviar(accion.mensaje ?? accion.etiqueta);
  }

  alEnviar(evento: Event): void {
    evento.preventDefault();
    if (!this.puedeEnviar()) return;
    this.chat.enviar(this.texto());
    this.texto.set('');
  }

  alSalir(): void {
    if (confirm('¿Querés salir? Se va a desvincular este teléfono. Para volver a entrar vas a tener que verificar tu identidad de nuevo, con código de WhatsApp y cara.')) this.acceso.salir();
  }

  private scrollAlFondo(): void {
    requestAnimationFrame(() => {
      const contenedor = this.lista()?.nativeElement;
      if (contenedor)
        contenedor.scrollTop = contenedor.scrollHeight;
    });
  }
}
