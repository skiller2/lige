import { NzDrawerPlacement } from 'ng-zorro-antd/drawer';
import { SHARED_IMPORTS } from '@shared';
import { Component, ChangeDetectionStrategy, model, input, inject, signal, output, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../../services/api.service';
import { firstValueFrom } from 'rxjs';
import { NzUploadModule } from 'ng-zorro-antd/upload';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { disabled, form, FormField, submit, required } from '@angular/forms/signals';

export interface InstitucionForm {
  CentroCapacitacionId: number;
  CentroCapacitacionCuit: number;
  CentroCapacitacionRazonSocial: string;
  CentroCapacitacionInactivo: boolean;
}

@Component({
  selector: 'app-instituciones-drawer',
  imports: [
    SHARED_IMPORTS, CommonModule, NzUploadModule, 
    NzAutocompleteModule, FormField, FormsModule
  ],
  templateUrl: './instituciones-drawer.component.html',
  styleUrl: './instituciones-drawer.component.less',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InstitucionesDrawerComponent {
  tituloDrawer = signal<string>("Nueva Institución")
  disabled = input<boolean>(false)
  RefreshCurso = model<boolean>(false)
  private apiService = inject(ApiService)
  CentroCapacitacionId = input.required<number>()
  CentroCapacitacionIdForEdit = signal<number>(0)
  isSaving = model<boolean>(false)
  placement: NzDrawerPlacement = 'left';
  visible = model<boolean>(false)
  onRefreshInstituciones = output<void>();
  auditoriaFilas = signal<any[]>([])

  private readonly defaultInstitucion: InstitucionForm = {
    CentroCapacitacionId: 0,
    CentroCapacitacionCuit: NaN,
    CentroCapacitacionRazonSocial: '',
    CentroCapacitacionInactivo: false
  }

  readonly institucion = signal<InstitucionForm>(this.defaultInstitucion)
  readonly formInstitucion = form(this.institucion, (i) => {
    disabled(i, () => this.disabled()),
    required(i.CentroCapacitacionCuit, { message: 'CUIT es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), }),
    required(i.CentroCapacitacionRazonSocial, { message: 'Razón Social es requerida', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
  })

  effect = effect(async () => {
    const visible = this.visible()
    if (visible) {
      if (this.CentroCapacitacionId() > 0) {
        let vals = await firstValueFrom(this.apiService.getListInstitucionesHistory({ options: { filtros: [], sort: null, extra: null } }, this.CentroCapacitacionId()))
        const institucion = vals.list?.[0]
        if (institucion) {
          this.CentroCapacitacionIdForEdit.set(institucion.CentroCapacitacionId)
          this.institucion.set({
            ...institucion
          })
          setTimeout(() => { this.formInstitucion().reset() }, 400)
          this.tituloDrawer.set(this.disabled() ? 'Consultar Institución' : 'Editar Institución')
        }
      } else {
        this.institucion.set({ ...this.defaultInstitucion })
        this.CentroCapacitacionIdForEdit.set(0)
        this.tituloDrawer.set('Nueva Institución')
        setTimeout(() => { this.formInstitucion().reset() }, 400)
      }
    }
  })

  async save() {
    await submit(this.formInstitucion, async (form) => {
      this.isSaving.set(true)
      const values: InstitucionForm = {
        ...form().value(),
        CentroCapacitacionId: this.CentroCapacitacionId()
      }
      try {
        const res = await firstValueFrom(this.apiService.setInstituciones(values))
        const newCentroCapacitacionId = res.data?.list?.[0]?.CentroCapacitacionId
        if (newCentroCapacitacionId > 0) {
          this.CentroCapacitacionIdForEdit.set(newCentroCapacitacionId)
          this.institucion.update(current => ({
            ...current,
            CentroCapacitacionId: newCentroCapacitacionId
          }))
          this.tituloDrawer.set('Editar Institución')
        }
        // Se limpia el form siempre para evitar un segundo guardado (alta duplicada)
        setTimeout(() => { this.formInstitucion().reset() }, 400)
        this.onRefreshInstituciones.emit()
      } catch (e:any) {
        // El ApiService muestra el error recibido desde el backend.
        return this.apiService.formBackendErrors(form, e.error?.data?.fieldErrors);
      } finally {
        this.isSaving.set(false)
      }
      return undefined
    })
  }

  async deleteInstitucion() {
    this.visible.set(false)
    this.onRefreshInstituciones.emit()
  }

  // Petición individual al hacer clic: el back valida el grupo gSistemas
  async loadAuditoria() {
    // Se limpia para que no se vea la auditoría del descuento abierto antes
    if (!this.CentroCapacitacionId()){
      this.auditoriaFilas.set([])
      return
    } 
    try {
      const res = await firstValueFrom(this.apiService.getInstitucionAuditoria(this.CentroCapacitacionId()))
      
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