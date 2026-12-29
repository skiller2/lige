import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { SHARED_IMPORTS } from '@shared';
import { MarkdownModule } from 'ngx-markdown';

// Mensajes de una conversación con la IA. Lo usan las solapas Chat y Conversaciones
@Component({
  selector: 'app-chat-historial',
  imports: [CommonModule, SHARED_IMPORTS, MarkdownModule],
  templateUrl: './chat-historial.html',
  styleUrl: './chat-historial.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChatHistorialComponent {
  msgs = input<any[]>([])
  showTools = input(false)

  readonly chatMessages = viewChild<ElementRef<HTMLDivElement>>('chatMessages')

  constructor() {
    // Con cada mensaje nuevo se baja hasta el final
    effect(() => {
      if (!this.msgs().length) return
      requestAnimationFrame(() => {
        const scrollContainer = this.chatMessages()?.nativeElement.parentElement
        if (scrollContainer)
          scrollContainer.scrollTop = scrollContainer.scrollHeight
      })
    })
  }

  toJsonString(value: unknown): string {
    if (typeof value !== 'string') return JSON.stringify(value, null, 2)
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value
    }
  }
}
