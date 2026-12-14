import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation, inject, viewChild, effect, ChangeDetectionStrategy, signal, model, Input, input, output, } from '@angular/core';
import { AngularUtilService } from 'angular-slickgrid';
import { SHARED_IMPORTS, listOptionsT } from '@shared';
import { firstValueFrom, map, switchMap, startWith, Observable, of, filter, merge } from 'rxjs';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { Router } from '@angular/router';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { toSignal } from '@angular/core/rxjs-interop';
import { applyEach, disabled, form, FormField, readonly, required, submit, validate } from '@angular/forms/signals';

import { ApiService } from '../../../services/api.service';
import { SearchService } from '../../../services/search.service';
import { TableObjetivoDocumentoComponent } from '../../../routes/ges/table-objetivo-documentos/table-objetivo-documentos';
import { DetallePersonaComponent } from '../detalle-persona/detalle-persona.component';
import { PersonalSearchComponent } from '../../../shared/personal-search/personal-search.component';
import { GrupoActividadSearchComponent } from '../../../shared/grupo-actividad-search/grupo-actividad-search.component';
import { ClienteSearchComponent } from '../../../shared/cliente-search/cliente-search.component';
import { FileUploadComponent } from "../../../shared/file-upload/file-upload.component";
import { AddrSearchComponent } from "../../../shared/addr-search/addr-search";

export interface CoordinadorCuenta {
  ObjetivoId: number,
  PersonalId: number|null,
  ObjetivoPersonalJerarquicoId: number,
  ObjetivoPersonalJerarquicoComision: string,
  ObjetivoPersonalJerarquicoDescuentos: boolean,
  ObjetivoPersonalJerarquicoSeDescuentaTelefono: boolean,
  DescuentoRetiros: boolean,
}

export interface Actividad {
  GrupoActividadObjetivoId: number,
  GrupoActividadId: number,
  GrupoActividadOriginal: number,
  GrupoActividadObjetivoDesde: Date | null,
  GrupoActividadObjetivoDesdeOriginal: string
}

export interface Objetivo {
  id: number,
  ClienteId: number|null,
  clienteOld: number,
  ClienteElementoDependienteId: number,
  ObjetivoId: number,
  Descripcion: string,
  SucursalId: number,
  CoberturaServicio: string,
  ContratoFechaDesde: string,
  ContratoFechaHasta: string,
  ContratoId: number,
  ClienteElementoDependienteContratoUltNro: number,
  RubroUltNro: number,
  DomicilioId: number, DomicilioDomLugar: string, Domicilio: any,
  // DomicilioDomCalle: string, DomicilioDomNro: number, DomicilioCodigoPostal: number, 
  // DomicilioProvinciaId: number, DomicilioLocalidadId: number, DomicilioBarrioId: number,
  infoCoordinadorCuenta: CoordinadorCuenta[],
  rubrosCliente: any[],
  docsRequerido: any[],
  infoActividad: Actividad[],
  descuentoCoordinador: number[],
  descuentoLince: number[],
  descuentoCliente: number[],
  estado: number,
  files: any[],
  codigo: string,
  DireccionModificada: boolean,
  FechaModificada: boolean,
  ContratoFechaDesdeOLD: string,
  ContratoFechaHastaOLD: string,
  GrupoActividadId: number,
  habilitacion: any[],
  GrupoActividadJerarquicoPersonalId: number,
}

@Component({
  selector: 'app-objetivos-form',
  templateUrl: './objetivos-form.component.html',
  styleUrl: './objetivos-form.component.less',
  encapsulation: ViewEncapsulation.None,
  providers: [AngularUtilService],
  imports: [
    SHARED_IMPORTS,
    CommonModule,
    NzAutocompleteModule,
    NzSelectModule,
    NzCheckboxModule,
    PersonalSearchComponent,
    ClienteSearchComponent,
    FileUploadComponent,
    GrupoActividadSearchComponent,
    DetallePersonaComponent,
    TableObjetivoDocumentoComponent,
    AddrSearchComponent,
    FormField
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})


export class ObjetivosFormComponent {
  
  ObjetivoId = input(0)
  ClienteId = input(0)
  ClienteElementoDependienteId = input(0)
  readonly = input<boolean>(false)
  pristineChange = output<boolean>()
  onAddorUpdate = output()
  mostrarDocs = model<boolean>(false)
  addNew = model()
  direccion = signal<any | null>({})
  isLoading = signal(false)
  visibleDrawer = signal(false)
  periodo = signal({ year: 0, month: 0 })
  selectedValueProvincia = null
  files = []

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  private router = inject(Router);
  private readonly coordinadorCuentaDefault: CoordinadorCuenta = {
    ObjetivoId: 0,
    PersonalId: null,
    ObjetivoPersonalJerarquicoId: 0,
    ObjetivoPersonalJerarquicoComision: '',
    ObjetivoPersonalJerarquicoDescuentos: false,
    ObjetivoPersonalJerarquicoSeDescuentaTelefono: false,
    DescuentoRetiros: false,
  }
  private readonly actividadDefault: Actividad = {
    GrupoActividadObjetivoId: 0,
    GrupoActividadId: 0,
    GrupoActividadOriginal: 0,
    GrupoActividadObjetivoDesde: null,
    GrupoActividadObjetivoDesdeOriginal: ''
  }
  private readonly objetivoDefault: Objetivo = {
    id: 0,
    ClienteId: null,
    clienteOld: 0,
    ClienteElementoDependienteId: 0,
    ObjetivoId: 0,
    Descripcion: "",
    SucursalId: NaN,
    CoberturaServicio: "",
    ContratoFechaDesde: "",
    ContratoFechaHasta: "",
    ContratoId: 0,
    ClienteElementoDependienteContratoUltNro: 0,
    RubroUltNro: 0,
    DomicilioId: 0, DomicilioDomLugar: '', Domicilio: null,
    // DomicilioDomCalle: "", DomicilioDomNro: NaN, DomicilioCodigoPostal: NaN, 
    // DomicilioProvinciaId: 0, DomicilioLocalidadId: 0, DomicilioBarrioId: 0,
    infoCoordinadorCuenta: [structuredClone(this.coordinadorCuentaDefault)],
    rubrosCliente: [],
    docsRequerido: [],
    infoActividad: [structuredClone(this.actividadDefault)],
    descuentoCoordinador: [],
    descuentoLince: [],
    descuentoCliente: [],
    estado: 0,
    files: [],
    codigo: "",
    DireccionModificada: false,
    FechaModificada: false,
    ContratoFechaDesdeOLD: "",
    ContratoFechaHastaOLD: "",
    GrupoActividadId: 0,
    habilitacion: [],
    GrupoActividadJerarquicoPersonalId: 0,
  }

  readonly objetivo = signal<Objetivo>(this.objetivoDefault);
  readonly formObjetivo = form(this.objetivo, (p) => {
    disabled(p, () => this.readonly()),
    readonly(p.codigo, () => true),
    applyEach(p.infoActividad, (infoActividad) => {
      disabled(infoActividad.GrupoActividadId, () => (this.ObjetivoId() ? true : false))
    });
    required(p.ClienteId, { message: 'Cliente es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.Descripcion, { message: 'Descripcion es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.SucursalId, { message: 'Sucursal es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.ContratoFechaDesde, { message: 'Contrato Desde es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.Domicilio, { message: 'Dirección es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    validate(p.rubrosCliente, (ctx) =>
      (ctx.state.dirty() || ctx.state.touched()) && !ctx.value()?.length
        ? { kind: 'required', message: 'Rubro es requerido' }
        : undefined)
    validate(p.docsRequerido, (ctx) =>
      (ctx.state.dirty() || ctx.state.touched()) && !ctx.value()?.length
        ? { kind: 'required', message: 'Tipo es requerido' }
        : undefined)
    validate(p.habilitacion, (ctx) =>
      (ctx.state.dirty() || ctx.state.touched()) && !ctx.value()?.length
        ? { kind: 'required', message: 'Habilitaciones es requerido' }
        : undefined)
    // required(p.habilitacion, { message: 'Habilitaciones es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    applyEach(p.infoCoordinadorCuenta, (coordinadorCuentaPath) => {
      required(coordinadorCuentaPath.PersonalId, 
        { message: 'Persona es requerido', when: (ctx) => !!(
          ctx.valueOf(coordinadorCuentaPath.ObjetivoPersonalJerarquicoComision) || 
          ctx.valueOf(coordinadorCuentaPath.ObjetivoPersonalJerarquicoDescuentos) || 
          ctx.valueOf(coordinadorCuentaPath.ObjetivoPersonalJerarquicoSeDescuentaTelefono) || 
          ctx.valueOf(coordinadorCuentaPath.DescuentoRetiros)), });
      required(coordinadorCuentaPath.ObjetivoPersonalJerarquicoComision, 
        { message: 'Comision es requerido', when: (ctx) => !!(
          ctx.valueOf(coordinadorCuentaPath.ObjetivoPersonalJerarquicoDescuentos) ||
          ctx.valueOf(coordinadorCuentaPath.ObjetivoPersonalJerarquicoSeDescuentaTelefono) || 
          ctx.valueOf(coordinadorCuentaPath.DescuentoRetiros)), });
    });
  })

  childDocsGrid = viewChild.required<TableObjetivoDocumentoComponent>('docsGrid')

  optionsProvincia = toSignal(this.searchService.getProvincia(), { initialValue: [] });
  optionsLocalidad = toSignal(this.searchService.getLocalidad(), { initialValue: [] });
  optionsBarrio = toSignal(this.searchService.getBarrio(), { initialValue: [] });
  optionsDecuentosTipo = toSignal(this.searchService.getDecuentosTipoOptions(), { initialValue: [] });
  sucursales = toSignal(this.searchService.getSucursales(), { initialValue: [] });
  optionsDocumentoTipo = toSignal(this.searchService.getDocumentoTipoOptions(), { initialValue: [] });
  optionsLugarHabilitacion = toSignal(this.searchService.getLugarHabilitacionOptions(), { initialValue: [] });
  optionsRubroCliente = toSignal(this.searchService.getRubroClienteOptions(), { initialValue: [] });

  effect = effect(() => {
    const pristine = !this.formObjetivo().dirty()
    this.pristineChange.emit(pristine)
  })

  onChangePeriodo = effect(() => {
    const dirtyContratoFechaDesde = this.formObjetivo.ContratoFechaDesde().dirty()
    const dirtyContratoFechaHasta = this.formObjetivo.ContratoFechaHasta().dirty()
    if (dirtyContratoFechaDesde || dirtyContratoFechaHasta) {
      this.objetivo.update(m => ({
        ...m,
        FechaModificada: true
      }));
    }
  })

  onChangeDireccion = effect(() => {
    // const dirtyDomicilioDomCalle = this.formObjetivo.DomicilioDomCalle().dirty()
    // const dirtyDomicilioDomNro = this.formObjetivo.DomicilioDomNro().dirty()
    const dirtyDomicilioDomLugar = this.formObjetivo.DomicilioDomLugar().dirty()
    // Cambio de direccion desde el buscador (addr-search)
    const dirtyDomicilio = this.formObjetivo.Domicilio().dirty()
    // const dirtyDomicilioCodigoPostal = this.formObjetivo.DomicilioCodigoPostal().dirty()
    // const dirtyDomicilioProvinciaId = this.formObjetivo.DomicilioProvinciaId().dirty()
    // const dirtyDomicilioLocalidadId = this.formObjetivo.DomicilioLocalidadId().dirty()
    // const dirtyDomicilioBarrioId = this.formObjetivo.DomicilioBarrioId().dirty()

    if (dirtyDomicilioDomLugar || dirtyDomicilio) {
      this.objetivo.update(m => ({
        ...m,
        DireccionModificada: true
      }));
    }
  })

  async ngOnInit() {}

  resetForm() {
    this.objetivo.update(m => ({
      ...this.objetivoDefault
    }))
    this.formObjetivo().reset()
  }

  async newRecord() {
    if (!this.formObjetivo().dirty()) {

      this.formObjetivo().reset()
    }
  }

  async viewRecord() {
    if (this.ObjetivoId())
      await this.load()
  }

  async load() {

    let infoObjetivo = await firstValueFrom(this.searchService.getInfoObj(this.ObjetivoId(), this.ClienteId(), this.ClienteElementoDependienteId()))
    // console.log('infoObjetivo: ', infoObjetivo);

    if (!infoObjetivo.infoCoordinadorCuenta.length) {
      infoObjetivo.infoCoordinadorCuenta = [{ ...this.coordinadorCuentaDefault }]
    }
    if (!infoObjetivo.infoActividad?.length || !infoObjetivo.infoActividad[0]) {
      infoObjetivo.infoActividad = [{ ...this.actividadDefault }]
    }

    this.objetivo.update(m => ({
      ...m,
      ...infoObjetivo,
      DireccionModificada: false,
      FechaModificada: false,
      ContratoFechaDesdeOLD: infoObjetivo.ContratoFechaDesde,
      ContratoFechaHastaOLD: infoObjetivo.ContratoFechaHasta,
      codigo: `${infoObjetivo.ClienteId}/${infoObjetivo.ClienteElementoDependienteId}`,
      GrupoActividadId: infoObjetivo.infoActividad[0].GrupoActividadId,
      clienteOld: this.ClienteId(),
      GrupoActividadJerarquicoPersonalId: infoObjetivo.infoActividadJerarquico?.[0]?.GrupoActividadJerarquicoPersonalId ?? 0
    }));
    setTimeout(() => { this.formObjetivo().reset() }, 400);
    
  }

  async save() {
    await submit(this.formObjetivo, async (form) => {
      this.isLoading.set(true)
      let value = form().value();
      try {
        if (value.id) { //UPDATE
          let CordinadorCuenta = value.infoCoordinadorCuenta

          if (CordinadorCuenta.length === 1 && !CordinadorCuenta[0]?.ObjetivoId && String(CordinadorCuenta[0]?.PersonalId) === '')
            value.infoCoordinadorCuenta = []


          let result = await firstValueFrom(this.apiService.updateObjetivo(value, this.objetivo().id))
          //this.formObj.reset(result.data)

          this.objetivo.update(m => ({
            ...m,
            infoCoordinadorCuenta: result.data.infoCoordinadorCuenta?.length ? result.data.infoCoordinadorCuenta : [{ ...this.coordinadorCuentaDefault }],
            infoActividad: result.data.infoActividad,
            codigo: `${result.data.ClienteId}/${result.data.ClienteElementoDependienteId}`,
            clienteOld: result.data.ClienteId,
            DomicilioId: result.data.DomicilioId
          }));

        } else { //INSERT (nuevo registro)

          let result = await firstValueFrom(this.apiService.addObjetivo(value))
          const infoObjetivo = result.data
          if (!infoObjetivo.infoCoordinadorCuenta.length) {
            infoObjetivo.infoCoordinadorCuenta = [{ ...this.coordinadorCuentaDefault }]
          }
          if (!infoObjetivo.infoActividad?.length || !infoObjetivo.infoActividad[0]) {
            infoObjetivo.infoActividad = [{ ...this.actividadDefault }]
          }

          this.objetivo.update(m => ({
            ...m,
            ...infoObjetivo,
            DireccionModificada: false,
            FechaModificada: false,
            ContratoFechaDesdeOLD: infoObjetivo.ContratoFechaDesde,
            ContratoFechaHastaOLD: infoObjetivo.ContratoFechaHasta,
            codigo: `${infoObjetivo.ClienteId}/${infoObjetivo.ClienteElementoDependienteId}`,
            GrupoActividadId: infoObjetivo.infoActividad[0].GrupoActividadId,
            clienteOld: infoObjetivo.ClienteId,
            GrupoActividadJerarquicoPersonalId: infoObjetivo.infoActividadJerarquico?.[0]?.GrupoActividadJerarquicoPersonalId ?? 0
          }));

        }

        if (this.mostrarDocs()) {
          this.childDocsGrid().refreshGrid()
        }

        this.onAddorUpdate.emit()
      } catch (e:any) {
        return this.apiService.formBackendErrors(form, e.error?.data?.fieldErrors);
      } finally {
        this.isLoading.set(false)
      }
      return undefined
    })
  }

  addCoordinadorCuenta(e?: MouseEvent): void {
    e?.preventDefault();

    const newCoordinadorCuenta = structuredClone(this.coordinadorCuentaDefault)

    this.objetivo.update(m => ({
      ...m,
      infoCoordinadorCuenta: [...m.infoCoordinadorCuenta, newCoordinadorCuenta],
    }));
  }

  removeCordinadorCuenta(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.objetivo.update(m => ({
      ...m,
      infoCoordinadorCuenta: m.infoCoordinadorCuenta.filter((_, i) => i !== index),
    }));

    if (this.objetivo().infoCoordinadorCuenta.length == 0) {
      this.addCoordinadorCuenta(undefined)
    }
  }

  async deleteObjetivo() {
    const form = this.formObjetivo().value()
    // Solo los ids que usa el back: el form completo en la URL excede el largo permitido
    const params = { ObjetivoId: form.ObjetivoId, ClienteId: form.ClienteId, ClienteElementoDependienteId: form.ClienteElementoDependienteId }
    try {
      await firstValueFrom(this.apiService.deleteObjetivos(params));
      this.onAddorUpdate.emit();
      this.router.navigate(['/ges', 'objetivos', 'listado']);
    } catch (error) {
    }
  }

  closeDrawer(): void {
    this.visibleDrawer.set(false)
  }

}
