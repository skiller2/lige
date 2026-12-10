import { NzDrawerPlacement } from 'ng-zorro-antd/drawer';
import { SHARED_IMPORTS } from '@shared';
import { Component, ChangeDetectionStrategy, model, input, computed, inject, signal, output, effect, viewChild } from '@angular/core';
import { NzUploadModule } from 'ng-zorro-antd/upload';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { PersonalSearchComponent } from '../../../shared/personal-search/personal-search.component';
import { CommonModule } from '@angular/common';
import { SearchService } from '../../../services/search.service';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { FileUploadComponent } from "../../../shared/file-upload/file-upload.component"
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { toSignal } from '@angular/core/rxjs-interop';
import { applyEach, disabled, form, FormField, readonly, required, submit } from '@angular/forms/signals';

interface Estudios {
  PersonalEstudioId: number,
  PersonalId: number|null,
  TipoEstudioId: number,
  PersonalEstudioTitulo: string,
  CursoHabilitacionId: number,
  PersonalEstudioOtorgado: string,
  PersonalIdForEdit: number,
  files: any[],
  PersonalEstudioPagina1Id: number
  
}

@Component({
  selector: 'app-estudios-drawer',
  imports: [SHARED_IMPORTS,
    NzUploadModule,
    NzAutocompleteModule,
    PersonalSearchComponent,
    CommonModule,
    FormField,
    FileUploadComponent],
  templateUrl: './estudios-drawer.component.html',
  styleUrl: './estudios-drawer.component.less',
  changeDetection: ChangeDetectionStrategy.OnPush
})

export class EstudiosDrawerComponent {
  ArchivosEstudioAdd: any[] = [];
  tituloDrawer = signal<string>("Nuevo Estudio")
  disabled = input<boolean>(false)
  RefreshEstudio = model<boolean>(false)
  private apiService = inject(ApiService)
  // private notification = inject(NzNotificationService)
  private searchService = inject(SearchService)
  PersonalId = input.required<number>()
  PersonalEstudioId = input.required<number>()
  PersonalIdForEdit = signal(0)
  ArchivoIdForDelete = 0;
  files = signal<any[]>([])
  currentDate = new Date()
  anio = signal(this.currentDate.getFullYear())
  mes = signal(this.currentDate.getMonth() + 1)
  isSaving = model<boolean>(false)
  placement: NzDrawerPlacement = 'left';
  visible = model<boolean>(false)
  onRefreshEstudio = output<void>();
  uploading$ = new BehaviorSubject({ loading: false, event: null });
  auditoriaFilas = signal<any[]>([])

  fileUploadComponent = viewChild.required(FileUploadComponent);
  PersonalEstudioPagina1Id = signal(0)
  optionsNivelEstudio = toSignal(this.searchService.getEstudioSearch(), { initialValue: [] });
  optionsCurso = toSignal(this.searchService.getCursoSearch(), { initialValue: [] });
  private readonly estudioDefault = {
    PersonalEstudioId: 0,
    PersonalId: null,
    TipoEstudioId: NaN,
    PersonalEstudioTitulo: "",
    CursoHabilitacionId: 0,
    PersonalEstudioOtorgado: "",
    PersonalIdForEdit: 0,
    files: [],
    PersonalEstudioPagina1Id: 0
  }

  readonly estudio = signal<Estudios>({...this.estudioDefault});
  readonly formEstudio = form(this.estudio, (p) => {
    disabled(p, () => this.disabled()),
    // En edición no se permite cambiar la persona del estudio
    disabled(p.PersonalId, () => this.PersonalIdForEdit() > 0),
    required(p.PersonalId, { message: 'Persona es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.TipoEstudioId, { message: 'Nivel de Estudio es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.PersonalEstudioOtorgado, { message: 'Fecha Otorgado es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.CursoHabilitacionId, { message: 'Curso es requerido', when: (ctx) => (ctx.state.dirty() || ctx.state.touched()) && (ctx.valueOf(p.TipoEstudioId) == 8), })
    required(p.PersonalEstudioTitulo, { message: 'Título del Certificado es requerido', when: (ctx) => (ctx.state.dirty() || ctx.state.touched()) && (ctx.valueOf(p.TipoEstudioId) != 8), })
    required(p.files, { message: 'Archivo es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
  })

  effect = effect(async () => {
    const visible = this.visible()
    this.ArchivosEstudioAdd = []
    if (visible) {
      if (this.PersonalEstudioId() > 0) {
        let data = await firstValueFrom(this.apiService.getEstudio(this.PersonalId(), this.PersonalEstudioId()));
        
        this.PersonalIdForEdit.set(data.PersonalId)
        
        this.estudio.update(m => ({
          ...m,
          ...data
        }))
        setTimeout(() => { this.formEstudio().reset() }, 400);

        if (this.disabled()) {
          this.tituloDrawer.set('Consultar Estudio ')
        } else {
          this.tituloDrawer.set('Editar Estudio')
        }
      }
    } else {
      this.PersonalIdForEdit.set(0)
      this.tituloDrawer.set(' Nuevo Estudio ')
      this.estudio.update(m => ({
        ...m,
        ...this.estudioDefault
      }))
      setTimeout(() => { this.formEstudio().reset() }, 400);
    }
  })

  async save() {
    await submit(this.formEstudio, async (form) => {
      this.isSaving.set(true)
      let value = {...form().value()};
      try {
        value.PersonalIdForEdit = this.PersonalIdForEdit()
        const res = await firstValueFrom(this.apiService.setEstudio(value))
        if (res.data?.list?.PersonalId > 0) {
          this.PersonalIdForEdit.set(res.data?.list?.PersonalId)
          this.PersonalEstudioPagina1Id.set(res.data?.list?.PersonalEstudioPagina1Id)

          this.estudio.update(m => ({
            ...m,
            PersonalEstudioId: res.data?.list?.PersonalEstudioId,
            PersonalEstudioPagina1Id: res.data?.list?.PersonalEstudioPagina1Id,
          }));
          setTimeout(() => { this.formEstudio().reset() }, 400);

          this.tituloDrawer.set('Editar Estudio')
        }
        this.fileUploadComponent().LoadArchivosAnteriores(this.PersonalEstudioPagina1Id())
        this.onRefreshEstudio.emit()
      } catch (e:any) {
        // console.log('fieldErrors: ', e.error?.data?.fieldErrors);
        return this.apiService.formBackendErrors(form, e.error?.data?.fieldErrors);
      } finally {
        this.isSaving.set(false)
      }
      return undefined
    })
  }

  async deleteEstudio() {
    let vals = this.estudio()
    //borra el estudio
    await firstValueFrom(this.apiService.deleteEstudio(vals))

    this.visible.set(false)
    this.onRefreshEstudio.emit()
  }

  // Petición individual al hacer clic: el back valida el grupo gSistemas
  async loadAuditoria() {
    // Se toman los ids del form: después de un alta los inputs del padre siguen en 0
    const PersonalId = this.estudio().PersonalId
    const PersonalEstudioId = this.estudio().PersonalEstudioId
    if (!PersonalId || !PersonalEstudioId){
      this.auditoriaFilas.set([])
      return
    }
    try {
      const res = await firstValueFrom(this.apiService.getEstudioAuditoria(PersonalId, PersonalEstudioId))
      
      if (!res || res.length == 0) {
        this.auditoriaFilas.set([])
        return
      } else {
        this.auditoriaFilas.set([
          { Evento: 'Alta', Usuario: res[0].AudUsuarioIng, Fecha: res[0].AudFechaIng, Ip: res[0].AudIpIng },
          { Evento: 'Última modificación', Usuario: res[0].AudUsuarioMod, Fecha: res[0].AudFechaMod, Ip: res[0].AudIpMod }
        ])
      }
    } catch (e:any) {
      this.auditoriaFilas.set([])
    }
  }
}