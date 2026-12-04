import { NzDrawerPlacement } from 'ng-zorro-antd/drawer';
import { SHARED_IMPORTS } from '@shared';
import { Component, ChangeDetectionStrategy, model, input, inject, signal, output, effect } from '@angular/core';
import { disabled, form, FormField, submit, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SearchService } from '../../services/search.service';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';

type listOptionsT = {
  filtros: any[],
  extra: any,
  sort: any,
}

export interface Option {
  label: string;
  value: string;
}

export interface CursoForm {
  CursoHabilitacionCodigo: string;
  CursoHabilitacionId: number;
  CursoHabilitacionDescripcion: string;
  CursoHabilitacionCantidadHoras: number;
  CursoHabilitacionVigencia: number;
  ModalidadCursoCodigo: string;
  CursoHabilitacionInstructor: string;
  CentroCapacitacionId: number;
  CentroCapacitacionSedeId: number | null;
  CursoHabilitacionIdForEdit: number;
}

@Component({
    selector: 'app-cursos-drawer',
    imports: [...SHARED_IMPORTS, 
      CommonModule,
      NzAutocompleteModule,
      FormField,
    ],
    templateUrl: './cursos-drawer.component.html',
    styleUrl: './cursos-drawer.component.less',
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class CursosDrawerComponent {
  tituloDrawer = signal<string>("Nuevo Curso")
  disabled = input<boolean>(false)
  RefreshCurso = model<boolean>(false)
  private apiService = inject(ApiService)
  private notification = inject(NzNotificationService)
  private searchService= inject(SearchService)


  CursoHabilitacionSelectedId = input.required<number>()
  CursoHabilitacionIdForEdit = signal(0)
  CentroCapacitacionIdSelected = signal(0)
  CentroCapacitacionSedeIdSelected = signal(0)
  isSaving = model<boolean>(false)
  placement: NzDrawerPlacement = 'left';
  visible = model<boolean>(false)
  onRefreshCurso = output<void>();
  auditoriaFilas = signal<any[]>([])

  optionsCentroCapacitacion = toSignal(this.searchService.getCentroCapacitacionSearch(), { initialValue: [] });
  optionsCentroCapacitacionSede = toSignal(this.searchService.getCentroCapacitacionSedeSearch(), { initialValue: [] });
  optionsModalidadCurso = toSignal(this.searchService.getModalidadCursoSearch(), { initialValue: [] });

  private readonly cursoDefault: CursoForm = {
    CursoHabilitacionCodigo: '',
    CursoHabilitacionId: 0,
    CursoHabilitacionDescripcion: '',
    CursoHabilitacionCantidadHoras: 0,
    CursoHabilitacionVigencia: NaN,
    ModalidadCursoCodigo: '',
    CursoHabilitacionInstructor: '',
    CentroCapacitacionId: 0,
    CentroCapacitacionSedeId: 0,
    CursoHabilitacionIdForEdit: 0
  }

  readonly curso = signal<CursoForm>({ ...this.cursoDefault })
  readonly formCurso = form(this.curso, (c) => {
    disabled(c, () => this.disabled()),
    // required(c.CursoHabilitacionCodigo, { message: 'Código es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(c.CursoHabilitacionDescripcion, { message: 'Descripción es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    // required(c.CursoHabilitacionCantidadHoras, { message: 'Cantidad de Horas es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(c.CursoHabilitacionVigencia, { message: 'Vigencia es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(c.ModalidadCursoCodigo, { message: 'Modalidad es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    // required(c.CursoHabilitacionInstructor, { message: 'Instructor es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    // required(c.CentroCapacitacionId, { message: 'Centro de Capacitación es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    // required(c.CentroCapacitacionSedeId, { message: 'Sede del Centro de Capacitación es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
  })

  private readonly listOptions: listOptionsT = {
    filtros: [],
    sort: null,
    extra: null,
  }

  effect = effect(async () => {
    if (!this.visible()) return

    if (this.CursoHabilitacionSelectedId() > 0) {
      const res = await firstValueFrom(this.apiService.getListCursosHistory(
        { options: this.listOptions },
        new Date().getFullYear(),
        new Date().getMonth() + 1,
        this.CursoHabilitacionSelectedId(),
        ''
      ))
      const curso = res.list[0]
      
      this.CursoHabilitacionIdForEdit.set(curso.CursoHabilitacionId)
      this.curso.set({
        ...this.cursoDefault,
        ...curso
      })
      this.formCurso().reset()
      this.tituloDrawer.set(this.disabled() ? 'Consultar Estudio' : 'Editar Estudio')
    } else {
      this.curso.set({ ...this.cursoDefault })
      this.formCurso().reset()
      this.CursoHabilitacionIdForEdit.set(0)
      this.tituloDrawer.set('Nuevo Curso')
    }
  })

  updateValues() {
    this.CentroCapacitacionIdSelected.set(this.curso().CentroCapacitacionId || 0)
    this.curso.update(curso => ({ ...curso, CentroCapacitacionSedeId: null }))
  }

  async save() {
    await submit(this.formCurso, async (form) => {
      this.isSaving.set(true)
      const vals: CursoForm = {
        ...form().value(),
        CursoHabilitacionIdForEdit: this.CursoHabilitacionSelectedId()
      }
      try {
        const res = await firstValueFrom(this.apiService.setCursos(vals))
        const cursoId = res.data?.list[0]?.CursoHabilitacionId
        if (cursoId > 0) {
          this.CursoHabilitacionIdForEdit.set(cursoId)
          this.curso.update(curso => ({
            ...curso,
            CursoHabilitacionId: cursoId,
            CursoHabilitacionIdForEdit: cursoId
          }))
          this.tituloDrawer.set('Editar Estudio')
        }

        this.formCurso().reset()
        this.onRefreshCurso.emit()
      } catch (e:any) {
        return this.apiService.formBackendErrors(form, e.error?.data?.fieldErrors);
      } finally {
        this.isSaving.set(false)
      }
      return undefined
    })
  }

  async deleteCurso() {
    await firstValueFrom(this.apiService.deleteCurso(this.curso()))
    this.visible.set(false)
    this.onRefreshCurso.emit()
  }
  
  // Petición individual al hacer clic: el back valida el grupo gSistemas
  async loadAuditoria() {
    // Se limpia para que no se vea la auditoría del descuento abierto antes
    if (!this.CursoHabilitacionSelectedId()){
      this.auditoriaFilas.set([])
      return
    } 
    try {
      const res = await firstValueFrom(this.apiService.getCursoAuditoria(this.CursoHabilitacionSelectedId()))
      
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