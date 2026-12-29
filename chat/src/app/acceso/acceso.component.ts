import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';

import { AccesoService, MetodoValidacion } from './acceso.service';
import { CamaraRostroComponent } from './camara-rostro.component';

@Component({
  selector: 'chat-acceso',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CamaraRostroComponent, NzIconModule],
  templateUrl: './acceso.component.html',
  styleUrl: './acceso.component.less'
})
export class AccesoComponent {
  readonly acceso = inject(AccesoService);

  readonly cuit = signal(this.acceso.cuit());
  readonly codigo = signal('');
  // El último botón tocado, para mostrar en él que está cargando
  readonly metodo = signal<MetodoValidacion | null>(null);
  readonly puedeContinuar = computed(() => this.cuit().replace(/\D/g, '').length === 11 && !this.acceso.cargando());
  readonly puedeValidar = computed(() => this.codigo().length === 6 && !this.acceso.cargando());

  // Mientras se escribe no se modifica el campo: reescribirlo en cada tecla traba algunos teclados de celular
  alEscribirCuit(evento: Event): void {
    this.cuit.set((evento.target as HTMLInputElement).value);
  }

  // Al salir del campo: 20123456789 -> 20-12345678-9 (solo para mostrarlo: a mess se manda sin guiones)
  alSalirCuit(): void {
    const numeros = this.cuit().replace(/\D/g, '');
    if (numeros.length === 11) this.cuit.set(`${numeros.slice(0, 2)}-${numeros.slice(2, 10)}-${numeros.slice(10)}`);
  }

  alEscribirCodigo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const valor = input.value.replace(/\D/g, '').slice(0, 6);
    if (input.value !== valor) input.value = valor;
    this.codigo.set(valor);
  }

  alContinuar(evento: Event): void {
    evento.preventDefault();
    if (!this.puedeContinuar()) return;
    this.acceso.identificar(this.cuit().replace(/\D/g, ''));
  }

  alElegirMetodo(metodo: MetodoValidacion): void {
    this.codigo.set('');
    this.metodo.set(metodo);
    this.acceso.elegirMetodo(metodo);
  }

  alValidar(evento: Event): void {
    evento.preventDefault();
    if (!this.puedeValidar()) return;
    this.acceso.validar(this.codigo());
  }
}
