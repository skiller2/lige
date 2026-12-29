import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { SettingsService } from '@delon/theme';
import { SHARED_IMPORTS } from '@shared';
import { exhaustMap, firstValueFrom, timer } from 'rxjs';
import { ApiService } from '../../../../services/api.service';
import { PersonalSearchComponent } from '../../../../shared/personal-search/personal-search.component';
import { ChatHistorialComponent } from '../chat-historial/chat-historial';

interface Conversacion {
  chatId: string;
  PersonalId: number | null;
  ApellidoNombre: string | null;
  origen: string | null;
}

interface Origen {
  value: string;
  label: string;
  color: string;
  cantidad: number;
}

@Component({
  selector: 'app-conversaciones',
  imports: [CommonModule, SHARED_IMPORTS, PersonalSearchComponent, ChatHistorialComponent],
  templateUrl: './conversaciones.html',
  styleUrl: './conversaciones.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ConversacionesComponent {
  private apiService = inject(ApiService)
  private settingsService = inject(SettingsService)
  private params = toSignal(inject(ActivatedRoute).params)

  conversaciones = signal<Conversacion[]>([])
  cargando = signal(false)
  filtroPersonalId = signal<number | null>(null)
  filtroOrigen = signal('TODAS')

  // Los orígenes y la cantidad de conversaciones de cada uno vienen de mess
  origenes = signal<Origen[]>([])

  filtradas = computed(() => {
    const PersonalId = Number(this.filtroPersonalId()) || 0
    const origen = this.filtroOrigen()
    return this.conversaciones().filter(c => (!PersonalId || c.PersonalId === PersonalId) && (origen === 'TODAS' || c.origen === origen))
  })

  elegida = signal<Conversacion | null>(null)
  private chatId = computed(() => this.elegida()?.chatId)
  segundos = signal(3)
  showTools = signal(false)
  msgs = signal<any[]>([])
  private inicio: number | null = null

  // La solapa queda creada al cambiar a otra: solo se consulta mientras está a la vista
  private visible = computed(() => this.params()?.['tab'] === 'conversaciones')

  constructor() {
    // Al entrar a la solapa se colapsa el menú principal y se cargan las conversaciones activas
    effect(() => {
      if (!this.visible()) return
      untracked(() => {
        this.settingsService.setLayout('collapsed', true)
        this.cargarConversaciones()
      })
    })

    effect(onCleanup => {
      const chatId = this.chatId()
      const segundos = Math.max(1, Number(this.segundos()) || 3)
      if (!chatId || !this.visible()) return

      // exhaustMap: no se vuelve a consultar hasta tener la respuesta anterior
      const consulta = timer(0, segundos * 1000).pipe(
        exhaustMap(() => this.apiService.getChatBotConversacionMensajes(chatId, this.msgs().at(-1)?.id ?? -1, this.inicio))
      ).subscribe(resp => this.agregarMensajes(resp))
      onCleanup(() => consulta.unsubscribe())
    })
  }

  async cargarConversaciones() {
    this.cargando.set(true)
    try {
      const { conversaciones, origenes } = await firstValueFrom(this.apiService.getChatBotConversaciones())
      this.conversaciones.set(conversaciones)
      this.origenes.set(origenes)
      // Sin conversaciones solo queda el aviso: se deja de consultar la que estaba elegida
      if (!conversaciones.length) this.elegida.set(null)
    } catch {
      // El error ya se muestra en la notificación
    } finally {
      this.cargando.set(false)
    }
  }

  // Cada clic en la grilla vuelve a buscar las conversaciones activas
  seleccionar(conversacion: Conversacion) {
    if (conversacion.chatId !== this.chatId()) {
      this.msgs.set([])
      this.inicio = null
      this.elegida.set(conversacion)
    }
    this.cargarConversaciones()
  }

  origen(conversacion: Conversacion) {
    return this.origenes().find(o => o.value === conversacion.origen) ?? { label: 'Sin dato', color: 'default' }
  }

  private agregarMensajes(resp: any) {
    if (!resp?.mensajes?.length) return
    this.inicio = resp.inicio
    this.msgs.update(list => resp.reiniciada ? resp.mensajes : [...list, ...resp.mensajes])
  }
}
