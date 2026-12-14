import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ConversacionComponent } from './chat/conversacion.component';

@Component({
  selector: 'chat-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConversacionComponent],
  template: `<chat-conversacion />`
})
export class AppComponent {}
