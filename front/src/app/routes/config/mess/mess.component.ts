import { CommonModule } from '@angular/common';
import { Component, ElementRef, inject, model, signal, viewChild, OnDestroy, OnInit } from '@angular/core';
import { applyEach, disabled, form, FormField, minLength, required, submit, validate } from '@angular/forms/signals';

import { SHARED_IMPORTS } from '@shared';
import { NzAffixModule } from 'ng-zorro-antd/affix';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzUploadModule } from 'ng-zorro-antd/upload';
import { NzCodeEditorModule } from 'ng-zorro-antd/code-editor';
import { firstValueFrom, interval, Subscription } from 'rxjs';
import { ApiService } from '../../../../app/services/api.service';
import { PersonalSearchComponent } from '../../../shared/personal-search/personal-search.component';

import { MarkdownModule } from 'ngx-markdown';
import { FormsModule } from '@angular/forms';

interface ChatBotPromptForm {
  ChatBotPromptCodigo: string;
  Descripcion: string;
  Tipo: string;
  Prompt: string;
  IaTools: string;
  BasePrompt: boolean;
  Activo: boolean;
  EsNuevo: boolean;
}

interface AgentsFormModel {
  agents: ChatBotPromptForm[];
}

@Component({
  selector: 'app-mess',
  imports: [NzModalModule,
    CommonModule,
    SHARED_IMPORTS,
    NzAffixModule,
    NzUploadModule,
    PersonalSearchComponent,
    MarkdownModule,
    FormsModule,
    FormField,
    NzCodeEditorModule
  ],
  templateUrl: './mess.component.html',
  styleUrl: './mess.component.scss'
})
export class MessComponent implements OnInit, OnDestroy {
  private apiService = inject(ApiService)

  messInfo = signal({ 'msg': 'descansando' })
  ultimoDeposito = signal({ 'msg': 'descansando' })
  imagenUrl = signal('')
  ms = signal(0)
  mensaje = model('')
  destino = model('')
  iaPromptHash = signal('')
  iaToolsHash = signal('')
  showTools = signal<boolean>(false);
  chatId = signal('');
  enviandoUbicacion = signal(false)
  personalId = signal<number | null>(null)
  msgs = signal<any[]>([])
  agentsLoading = signal(false)
  panelAbierto = signal<number | null>(null)
  deletedAgentCodes = signal<string[]>([])
  readonly chatMessages = viewChild<ElementRef<HTMLDivElement>>('chatMessages')
  
  private pollingSubscription: Subscription | null = null;

  readonly agentsModel = signal<AgentsFormModel>({ agents: [] })

  readonly agentsForm = form(this.agentsModel, p => {
    applyEach(p.agents, agent => {
      disabled(agent.ChatBotPromptCodigo, ctx => !ctx.valueOf(agent.EsNuevo))
      required(agent.ChatBotPromptCodigo, { message: 'El código es obligatorio' })
      required(agent.Tipo, { message: 'El tipo es obligatorio' })
      required(agent.Prompt, { message: 'El prompt es obligatorio' })
      required(agent.IaTools, { message: 'IA Tools es obligatorio' })
      // Igual que valida mess: tiene que ser un arreglo JSON
      validate(agent.IaTools, ctx => {
        const valor = String(ctx.value() ?? '').trim()
        if (!valor) return undefined
        try {
          if (!Array.isArray(JSON.parse(valor)))
            return { kind: 'json', message: 'IA Tools debe ser un arreglo JSON' }
          return undefined
        } catch (e) {
          return { kind: 'json', message: `JSON inválido: ${e instanceof Error ? e.message : String(e)}` }
        }
      })
    })
  })


  toggleShowTools(ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.showTools.set(!!input.checked);
  }


  async getMessInfo() {
    try {
      this.messInfo.set(await firstValueFrom(this.apiService.getMessInfo()))
    } catch (e) {
      this.messInfo.set({ 'msg': 'error' })
    }
  }

  msChange(result: number): void {
    this.ms.set(result)
  }

  async setMs() {
    try {
      await firstValueFrom(this.apiService.setChatBotDelay(this.ms()))
    } catch (e) {
      this.ultimoDeposito.set({ 'msg': 'error' })
    }
  }

  async enviaMensaje() {
    await firstValueFrom(this.apiService.sendMessage(this.destino(), this.mensaje()))

  }

  chatform = form(signal({
    usermsg: '',
  }), (f) => {
    required(f.usermsg)
    minLength(f.usermsg,1)
  })


  async enviaChatAgent(event: any) {
    event.preventDefault();
    await submit(this.chatform, async () => {
      localStorage.setItem('chatId', this.chatId())

      try {
        const resp: any = await firstValueFrom(this.apiService.sendChatMessageAgent(
          this.chatform.usermsg().value(),
          this.chatId()
        ))


        
        this.msgs.update(list => [...list, ...resp.response]);
        this.scrollChatToBottom()
//        form.usermsg().setControlValue('')
        this.chatform().reset({ usermsg: '' })
        
      } catch (e: any) {
        // Ante un error, mess devuelve los logs en data.logs
        const logs = e?.error?.data?.logs
        if (Array.isArray(logs)) {
          this.msgs.update(list => [...list, ...logs])
          this.scrollChatToBottom()
        }
      }
      return undefined; // success
    })

  }


  // Simula el mensaje de ubicación de WhatsApp con la posición del navegador
  async enviaUbicacion() {
    if (!navigator.geolocation) return
    this.enviandoUbicacion.set(true)
    try {
      const location = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 }))
      localStorage.setItem('chatId', this.chatId())
      const resp: any = await firstValueFrom(this.apiService.sendChatMessageAgent(
        `Ubicación compartida: ${location.coords.latitude}, ${location.coords.longitude}`,
        this.chatId(),
        { location: { latitude: location.coords.latitude, longitude: location.coords.longitude } }
      ))
      this.msgs.update(list => [...list, ...resp.response])
      this.scrollChatToBottom()
    } catch (e: any) {
      const logs = e?.error?.data?.logs
      if (Array.isArray(logs)) {
        this.msgs.update(list => [...list, ...logs])
        this.scrollChatToBottom()
      }
    } finally {
      this.enviandoUbicacion.set(false)
    }
  }

  private scrollChatToBottom() {
    requestAnimationFrame(() => {
      const scrollContainer = this.chatMessages()?.nativeElement.parentElement
      if (scrollContainer)
        scrollContainer.scrollTop = scrollContainer.scrollHeight
    })
  }

  async reiniciaChat() {
    await firstValueFrom(this.apiService.reiniciaChat(this.chatId()))
    this.msgs.set([])
  }



  async ngOnInit() {
    const chatId = localStorage.getItem('chatId')
    if (chatId) {
      this.chatId.set(chatId)
    }

    try {
      this.ms.set(await firstValueFrom(this.apiService.getChatBotDelay()))
      this.getMessInfo()
      //setInterval(() => { this.imagenUrl.set(`./mess/api/chatbot/qr/${imagenCount++}`) }, 3000)
    } catch (error) {}

    await this.loadAgents()
    this.startPolling()
  }

  ngOnDestroy() {
    this.stopPolling()
  }

  private startPolling() {
    if (this.pollingSubscription) {
      this.stopPolling()
    }
    this.pollingSubscription = interval(3000).subscribe(() => {
      const currentChatId = this.chatId()
      if (currentChatId) {
        this.apiService.getChatBotMsgs(currentChatId).subscribe({
          next: (msgs: any) => {

            if (Array.isArray(msgs.response) && msgs.response.length > 0) {
              this.msgs.update(list => [...list, ...msgs.response]);
              this.scrollChatToBottom()
            }
          },
          error: (err) => console.error('Error polling chat messages:', err)
        })
      }
    })
  }

  private stopPolling() {
    if (this.pollingSubscription) {
      this.pollingSubscription.unsubscribe()
      this.pollingSubscription = null
    }
  }

  private setAgentsForm(data: any) {
    const agents = (data?.agents ?? []).map((agent: any): ChatBotPromptForm => ({
      ChatBotPromptCodigo: agent.ChatBotPromptCodigo ?? '',
      Descripcion: agent.Descripcion ?? '',
      Tipo: agent.Tipo ?? '',
      Prompt: agent.Prompt ?? '',
      IaTools: this.toJsonString(agent.IaTools ?? '', true),
      BasePrompt: !!agent.BasePrompt,
      Activo: !!agent.Activo,
      EsNuevo: false
    }))

    this.agentsForm().reset({ agents })
    this.iaPromptHash.set(data?.iaPromptHash ?? '')
    this.iaToolsHash.set(data?.iaToolsHash ?? '')
    this.deletedAgentCodes.set([])
    this.panelAbierto.set(null)
  }

  async loadAgents() {
    this.agentsLoading.set(true)
    try {
      const data = await firstValueFrom(this.apiService.getChatBotAgents())
      this.setAgentsForm(data)
    } finally {
      this.agentsLoading.set(false)
    }
  }

  agentTitle(index: number): string {
    const agent = this.agentsModel().agents[index]
    if (agent?.EsNuevo && !agent?.ChatBotPromptCodigo) return 'Nuevo agente'
    const tipo = agent?.Tipo || 'Sin tipo'
    return `${agent?.ChatBotPromptCodigo || 'Sin código'} - ${tipo}`
  }

  addAgent(event: Event) {
    event.preventDefault()
    event.stopPropagation()
    const agent: ChatBotPromptForm = {
      ChatBotPromptCodigo: '',
      Descripcion: '',
      Tipo: '',
      Prompt: '',
      IaTools: '',
      BasePrompt: false,
      Activo: true,
      EsNuevo: true
    }

    this.agentsModel.update(model => ({ ...model, agents: [...model.agents, agent] }))
    this.agentsForm().markAsDirty()
    this.panelAbierto.set(this.agentsModel().agents.length - 1)
  }

  removeAgent(index: number, event: Event) {
    event.preventDefault()
    event.stopPropagation()

    const agent = this.agentsModel().agents[index]
    if (!agent) return
    if (!agent.EsNuevo && ['BMA', 'LP'].includes(agent.ChatBotPromptCodigo.trim())) return

    if (!agent.EsNuevo && agent.ChatBotPromptCodigo) {
      this.deletedAgentCodes.update(codes =>
        codes.includes(agent.ChatBotPromptCodigo) ? codes : [...codes, agent.ChatBotPromptCodigo]
      )
    }

    this.agentsModel.update(model => ({
      ...model,
      agents: model.agents.filter((_, i) => i !== index)
    }))
    this.agentsForm().markAsDirty()
    const agentsLength = this.agentsModel().agents.length
    this.panelAbierto.set(agentsLength > 0 ? Math.min(index, agentsLength - 1) : null)
  }

  async setAgents(event: Event) {
    event.preventDefault()
    await submit(this.agentsForm, async form => {
      // Se graba compacto: mess compara el texto exacto para decidir si reinicia los chats
      const agents = form().value().agents.map(agent => ({ ...agent, IaTools: JSON.stringify(JSON.parse(agent.IaTools)) }))
      const currentCodes = new Set(agents.map(agent => agent.ChatBotPromptCodigo))
      const deletedCodes = this.deletedAgentCodes().filter(code => !currentCodes.has(code))
      const data = await firstValueFrom(this.apiService.setChatBotAgents(agents, deletedCodes, this.iaPromptHash(), this.iaToolsHash()))
      this.setAgentsForm(data)
      return undefined
    })
  }

  trackByMsgId(index: number, msg: any): any {
    return msg.id ?? index;
  }

  async changePersona(PersonalId: number) {
    this.personalId.set(PersonalId || null)
    if (!PersonalId) {
      this.chatId.set('')
      return
    }
    const res = await firstValueFrom(this.apiService.getAccesoBot(PersonalId))

    if (res?.Telefono) {
      this.chatId.set(res.Telefono)
      localStorage.setItem('chatId', this.chatId())
    } else {
      this.chatId.set('')
    }

  }


  toJsonString(value: unknown, pretty: boolean): string {
    if (typeof value === 'string') {
      // Si ya viene como string, lo usamos tal cual (no asumimos que sea JSON válido)
      try {
        // Si es JSON válido y queremos pretty, reindentamos
        const parsed = JSON.parse(value);
        return pretty ? JSON.stringify(parsed, null, 2) : JSON.stringify(parsed);
      } catch {
        // No es JSON válido: devolvemos el string crudo
        return value;
      }
    } else {
      // Objeto/array: serializamos
      return pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value);
    }
  }


}
