import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { AccesoComponent } from './acceso/acceso.component';
import { AccesoService } from './acceso/acceso.service';
import { ConversacionComponent } from './chat/conversacion.component';

@Component({
  selector: 'chat-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AccesoComponent, ConversacionComponent],
  template: `
    @if (acceso.paso() === 'listo') {
      <chat-conversacion />
    } @else {
      <chat-acceso />
    }
  `
})
export class AppComponent {
  readonly acceso = inject(AccesoService);
}
