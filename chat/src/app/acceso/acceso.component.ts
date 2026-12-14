import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';

import { AccesoService } from './acceso.service';

@Component({
  selector: 'chat-acceso',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzIconModule],
  templateUrl: './acceso.component.html',
  styleUrl: './acceso.component.less'
})
export class AccesoComponent {
  readonly acceso = inject(AccesoService);

  readonly cuit = signal('');
  readonly codigo = signal('');
  readonly puedeContinuar = computed(() => this.cuit().trim().length > 0 && !this.acceso.cargando());
  readonly puedeValidar = computed(() => this.codigo().trim().length > 0 && !this.acceso.cargando());

  alEscribirCuit(evento: Event): void {
    this.cuit.set((evento.target as HTMLInputElement).value);
  }

  alEscribirCodigo(evento: Event): void {
    this.codigo.set((evento.target as HTMLInputElement).value);
  }

  alContinuar(evento: Event): void {
    evento.preventDefault();
    if (!this.puedeContinuar()) return;
    this.codigo.set('');
    this.acceso.identificar(this.cuit());
  }

  alValidar(evento: Event): void {
    evento.preventDefault();
    if (!this.puedeValidar()) return;
    this.acceso.validar(this.codigo());
  }
}
