import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';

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

  readonly texto = signal('');
  readonly puedeEnviar = computed(() => this.texto().trim().length > 0);

  readonly submenu = signal<AccionRapida | null>(null);
  readonly accionesVisibles = computed(() => this.submenu()?.acciones ?? this.chat.accionesRapidas);
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');

  constructor() {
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

  private scrollAlFondo(): void {
    requestAnimationFrame(() => {
      const contenedor = this.lista()?.nativeElement;
      if (contenedor)
        contenedor.scrollTop = contenedor.scrollHeight;
    });
  }
}
