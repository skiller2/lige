import { Component, inject, signal, model, effect, computed, ChangeDetectionStrategy, input, resource } from '@angular/core';
import { BehaviorSubject, debounceTime, switchMap, firstValueFrom } from 'rxjs';
import { SHARED_IMPORTS, listOptionsT } from '@shared';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../../services/api.service';
import { SearchService } from '../../../services/search.service';
import { FormArray, FormBuilder, FormGroup } from '@angular/forms';
import { NzUploadModule } from 'ng-zorro-antd/upload';
import { FileUploadComponent } from "../../../shared/file-upload/file-upload.component";
import { NzCheckboxGroupComponent, NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { applyEach, disabled, FieldTree, form, FormField, required, submit, validate, type ValidationError } from '@angular/forms/signals';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AddrSearchComponent } from "../../../shared/addr-search/addr-search";

export interface Telefono {
  PersonalTelefonoId: number;
  TipoTelefonoId: number;
  TelefonoNro: string;
}

export interface Estudio {
  PersonalEstudioId: number;
  TipoEstudioId: number;
  EstadoEstudioId: number;
  EstudioTitulo: string;
  PersonalEstudioOtorgado: string;
  PersonalEstudioVencimiento: string;
  DocTitulo: any[];
  docId: number;
}

export interface Familiar {
  PersonalFamiliaId: number;
  Apellido: string;
  Nombre: string;
  TipoParentescoId: number;
}

export interface Beneficiario {
  Apellido: string;
  Nombre: string;
  TipoDocumentoId: number;
  DocumentoNro: number;
  TipoParentescoId: number;
  Observacion: string;
  Desde: string;
}

export interface Domicilio {
  DomicilioId: number;
  Domicilio: any;
  DomicilioDomLugar: string;
  Piso: string;
  Dpto: string;
}

export interface ParametroPersonalForm {
  Nombre: string; Apellido: string;
  CUIT: number; NroLegajo: number; SucursalId: number;
  FechaNacimiento: string; NacionalidadId: number; Sexo: string; EstadoCivilId: number;
  FotoId: number; Foto: any[] | null,
  docDorsoId: number; docDorso: any[] | null;
  docFrenteId: number; docFrente: any[] | null;
  domicilio: Domicilio;
  LugarNacimiento: string;
  PersonalEmailId: number; Email: string;
  telefonos: Telefono[];
  estudios: Estudio[];
  familiares: Familiar[];
  PersonalSituacionRevistaId: number; SituacionId: number; Motivo: string;
  LeyNro: number;
  habilitacion: any[];
  beneficiarios: Beneficiario[]
  TipoVehiculoId: number; VehiculoMarcaId: number; VehiculoMarcaModeloId: number;
  PersonalVehiculoPatente: string; Cilindrada: string;
  LugarFisicoLegajoId: number;
  LugarFisicoLegajoDesde: string;
  HorasPactadas: number;
  HorasPactadasDesde: string;
}

@Component({
  selector: 'app-personal-form',
  templateUrl: './personal-form.component.html',
  styleUrl: './personal-form.component.less',
  imports: [...SHARED_IMPORTS, CommonModule, NzUploadModule, FileUploadComponent, NzCheckboxModule,
    FormField, FormsModule,
    AddrSearchComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})

export class PersonalFormComponent {

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  isLoading = signal(false);
  panelAbiertos = signal<boolean[]>([false, false, false])
  periodo = signal({ anio: 0, mes: 0 })
  enableSelectReset = signal<boolean>(true)
  private lastLugarFisicoLegajoId: number | null | undefined = undefined;
  ubicacionLegajoHistory = signal<any[]>([])
  private horasPactadasCargadas: { Horas: number | null, Desde: string } = { Horas: null, Desde: '' }
  horasPactadasHistory = signal<any[]>([])
  personalId = model<number>(0);
  readonly = input<boolean>(false);
  inconsistencia = signal<string>('')
  urlUpload = '/api/personal/upload'
  uploading$ = new BehaviorSubject({ loading: false, event: null })

  optionsParentesco = signal<any[]>([])
  optionsTelefonoTipo = signal<any[]>([])
  optionsEstudioEstado = signal<any[]>([])
  optionsEstudioTipo = signal<any[]>([])
  optionsTipoDocumento = signal<any[]>([])

  //fb = inject(FormBuilder)
  private readonly objTelefono: Telefono = { PersonalTelefonoId: 0, TipoTelefonoId: NaN, TelefonoNro: '' }
  private readonly objEstudio: Estudio = { PersonalEstudioId: 0, TipoEstudioId: NaN, EstadoEstudioId: 0, EstudioTitulo: '', PersonalEstudioOtorgado: '', PersonalEstudioVencimiento: '', DocTitulo: [], docId: 0 }
  private readonly objFamiliar: Familiar = { PersonalFamiliaId: 0, Apellido: '', Nombre: '', TipoParentescoId: NaN }
  private readonly objBeneficiario: Beneficiario = { Apellido: '', Nombre: '', TipoDocumentoId: NaN, DocumentoNro: NaN, TipoParentescoId: 0, Observacion: '', Desde: '' }
  private readonly objDomicilio: Domicilio = { DomicilioId: 0, Domicilio: null, Piso: '', Dpto: '', DomicilioDomLugar: '' }

  private readonly defaultPersonalForm: ParametroPersonalForm = {
    Nombre: '', Apellido: '', CUIT: NaN, NroLegajo: NaN, SucursalId: NaN,
    FechaNacimiento: '', NacionalidadId: NaN, Sexo: '', EstadoCivilId: 0,
    FotoId: 0, Foto: [], docDorsoId: 0, docDorso: [], docFrenteId: 0, docFrente: [],
    domicilio: { ...this.objDomicilio },
    LugarNacimiento: '', //Lugar de nacimiento
    PersonalEmailId: 0, Email: '', //Email
    telefonos: [structuredClone(this.objTelefono)],
    estudios: [structuredClone(this.objEstudio)],
    familiares: [structuredClone(this.objFamiliar)],
    beneficiarios: [structuredClone(this.objBeneficiario)],
    PersonalSituacionRevistaId: 0, SituacionId: NaN, Motivo: '', //Situacion de Revista
    LeyNro: NaN,
    habilitacion: [],
    TipoVehiculoId: 3, VehiculoMarcaId: 0, VehiculoMarcaModeloId: 0,
    PersonalVehiculoPatente: '', Cilindrada: '',
    LugarFisicoLegajoId: NaN,
    LugarFisicoLegajoDesde: '',
    HorasPactadas: NaN,
    HorasPactadasDesde: '',
  }

  readonly parametroPersonal = signal<ParametroPersonalForm>(this.defaultPersonalForm);

  readonly formParametroPersonal = form(this.parametroPersonal, (p) => {
    disabled(p, () => this.readonly())
    required(p.Nombre, { message: 'Nombre es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.Apellido, { message: 'Apellido es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.CUIT, { message: 'CUIT es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.SucursalId, { message: 'Sucursal es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.NacionalidadId, { message: 'Nacionalidad es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    required(p.Email, { message: 'Email es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    // Solo en el alta: al editar, el back no la exige
    required(p.SituacionId, { message: 'Situacion de Revista es requerido', when: (ctx) => !this.personalId() && (ctx.state.dirty() || ctx.state.touched()), })
    required(p.LugarNacimiento, { message: 'Lugar de Nacimiento es requerido', when: (ctx) => ctx.state.dirty() || ctx.state.touched(), })
    // Telefonos
    applyEach(p.telefonos, (telefonoPath) => {
      required(telefonoPath.TipoTelefonoId, { message: 'Tipo es requerido', when: (ctx) => !!(ctx.valueOf(telefonoPath.TelefonoNro)), });
      required(telefonoPath.TelefonoNro, { message: 'Numero Telefono es requerido', when: (ctx) => !!(ctx.valueOf(telefonoPath.TipoTelefonoId)), });
    });
    // Estudios
    applyEach(p.estudios, (estudioPath) => {
      // Mismo criterio que el back: Vencimiento o documento tambien cuentan como fila con datos
      required(estudioPath.EstudioTitulo, { message: 'Titulo es requerido', when: (ctx) => !!(ctx.valueOf(estudioPath.TipoEstudioId) || ctx.valueOf(estudioPath.PersonalEstudioOtorgado) || ctx.valueOf(estudioPath.PersonalEstudioVencimiento) || ctx.valueOf(estudioPath.DocTitulo)?.length), });
      required(estudioPath.TipoEstudioId, { message: 'Tipo es requerido', when: (ctx) => !!(ctx.valueOf(estudioPath.EstudioTitulo) || ctx.valueOf(estudioPath.PersonalEstudioOtorgado) || ctx.valueOf(estudioPath.PersonalEstudioVencimiento) || ctx.valueOf(estudioPath.DocTitulo)?.length), });
      required(estudioPath.PersonalEstudioOtorgado, { message: 'Fecha de Otorgamiento es requerido', when: (ctx) => !!(ctx.valueOf(estudioPath.EstudioTitulo) || ctx.valueOf(estudioPath.TipoEstudioId) || ctx.valueOf(estudioPath.PersonalEstudioVencimiento) || ctx.valueOf(estudioPath.DocTitulo)?.length), });
    });
    // Familiares
    applyEach(p.familiares, (familiarPath) => {
      required(familiarPath.Nombre, { message: 'Nombre es requerido', when: (ctx) => !!(ctx.valueOf(familiarPath.Apellido) || ctx.valueOf(familiarPath.TipoParentescoId)), });
      required(familiarPath.Apellido, { message: 'Apellido es requerido', when: (ctx) => !!(ctx.valueOf(familiarPath.Nombre) || ctx.valueOf(familiarPath.TipoParentescoId)), });
      required(familiarPath.TipoParentescoId, { message: 'Parentesco es requerido', when: (ctx) => !!(ctx.valueOf(familiarPath.Nombre) || ctx.valueOf(familiarPath.Apellido)), });
    });
    // Beneficiario
    applyEach(p.beneficiarios, (beneficiarioPath) => {
      required(beneficiarioPath.Nombre, { message: 'Nombre es requerido', when: (ctx) => !!(ctx.valueOf(beneficiarioPath.Apellido) || ctx.valueOf(beneficiarioPath.TipoDocumentoId) || ctx.valueOf(beneficiarioPath.DocumentoNro)), });
      required(beneficiarioPath.Apellido, { message: 'Apellido es requerido', when: (ctx) => !!(ctx.valueOf(beneficiarioPath.Nombre) || ctx.valueOf(beneficiarioPath.TipoDocumentoId) || ctx.valueOf(beneficiarioPath.DocumentoNro)), });
      required(beneficiarioPath.TipoDocumentoId, { message: 'Tipo Documento es requerido', when: (ctx) => !!(ctx.valueOf(beneficiarioPath.Nombre) || ctx.valueOf(beneficiarioPath.Apellido) || ctx.valueOf(beneficiarioPath.DocumentoNro)), });
      required(beneficiarioPath.DocumentoNro, { message: 'Documento Nro es requerido', when: (ctx) => !!(ctx.valueOf(beneficiarioPath.Nombre) || ctx.valueOf(beneficiarioPath.Apellido) || ctx.valueOf(beneficiarioPath.TipoDocumentoId)), });
    });
    // Legajo Físico
    required(p.LugarFisicoLegajoId, { message: 'Ubicación es requerido', when: (ctx) => !!(ctx.valueOf(p.LugarFisicoLegajoDesde)), });
    required(p.LugarFisicoLegajoDesde, { message: 'Fecha desde es requerido', when: (ctx) => !!(ctx.valueOf(p.LugarFisicoLegajoId)), });
    // Horas Pactadas
    required(p.HorasPactadas, { message: 'Horas Pactadas es requerido', when: (ctx) => !!(ctx.valueOf(p.HorasPactadasDesde)), });
    required(p.HorasPactadasDesde, { message: 'Fecha desde es requerido', when: (ctx) => !!(ctx.valueOf(p.HorasPactadas)), });

    // Largo maximo de la columna (CHAR(5)); validate y no maxLength para mostrar el error en vez de cortar el texto
    validate(p.domicilio.Piso, ({ value }) => (value()?.length ?? 0) > 5 ? { kind: 'maxLength', message: 'Piso: máximo 5 caracteres' } : undefined)
    validate(p.domicilio.Dpto, ({ value }) => (value()?.length ?? 0) > 5 ? { kind: 'maxLength', message: 'Departamento: máximo 5 caracteres' } : undefined)
  })

  optionsSucursal = toSignal(this.searchService.getSucursales(), { initialValue: [] });
  optionsNacionalidad = toSignal(this.searchService.getNacionalidadOptions(), { initialValue: [] });
  optionsSitRevista = toSignal(this.searchService.getSitRevistaOptions(), { initialValue: [] });
  optionsEstadoCivil = toSignal(this.searchService.getEstadoCivilOptions(), { initialValue: [] });
  optionsLugarHabilitacion = toSignal(this.searchService.getLugarHabilitacionOptions(), { initialValue: [] });
  optionsSexo = signal<any[]>([{ value: 'M', label: 'MASCULINO' }, { value: 'F', label: 'FEMENINO' }])
  optionsTipoVehiculo = toSignal(this.searchService.getTiposVehiculoOptions(), { initialValue: [] });
  optionsUbicacionLegajo = toSignal(this.searchService.getUbicacionLegajoOptions(), { initialValue: [] });

  optionsMarcaVehiculo = resource({
    params: () => ({
      // TipoVehiculoId: this.parametroPersonal().TipoVehiculoId,
      TipoVehiculoId: 3,
    }),

    loader: async ({ params }) => {
      if (!params.TipoVehiculoId) {
        return [];
      }
      return await firstValueFrom(this.searchService.getMarcasVehiculo(params.TipoVehiculoId))

    }
  });

  optionsModeloVehiculo = resource({
    params: () => ({
      TipoVehiculoId: 3, // Forzar siempre valor 3
      VehiculoMarcaId: this.parametroPersonal().VehiculoMarcaId,
    }),

    loader: async ({ params }) => {
      if (!params.TipoVehiculoId || !params.VehiculoMarcaId) {
        return [];
      }
      return await firstValueFrom(this.searchService.getModelosVehiculo(params.TipoVehiculoId, params.VehiculoMarcaId))

    }
  });

  effect = effect(() => {
    const currentLugarFisicoLegajoId = this.parametroPersonal().LugarFisicoLegajoId || null
    const previousLugarFisicoLegajoId = this.lastLugarFisicoLegajoId
    this.lastLugarFisicoLegajoId = currentLugarFisicoLegajoId
    if (this.enableSelectReset()) {

      if (
        previousLugarFisicoLegajoId !== undefined &&
        previousLugarFisicoLegajoId !== currentLugarFisicoLegajoId &&
        this.parametroPersonal().LugarFisicoLegajoDesde
      ) {
        this.parametroPersonal.update(m => ({
          ...m,
          LugarFisicoLegajoDesde: '',
        }));
      }

      // Al cambiar las horas cargadas se exige un nuevo Desde
      const horasActuales = this.normalizarHoras(this.parametroPersonal().HorasPactadas)
      if (
        this.horasPactadasCargadas.Horas !== null &&
        horasActuales !== null &&
        horasActuales !== this.horasPactadasCargadas.Horas &&
        this.mismaFecha(this.parametroPersonal().HorasPactadasDesde, this.horasPactadasCargadas.Desde)
      ) {
        this.parametroPersonal.update(m => ({
          ...m,
          HorasPactadasDesde: '',
        }));
      }

    }

  });

  async ngOnInit() {
    let now: Date = new Date()
    this.periodo.set({ anio: now.getFullYear(), mes: now.getMonth() + 1 })

    const optionsTelefonoTipo = await firstValueFrom(this.searchService.getTipoTelefonoOptions())
    const optionsEstudioEstado = await firstValueFrom(this.searchService.getEstadoEstudioOptions())
    const optionsEstudioTipo = await firstValueFrom(this.searchService.getTipoEstudioOptions())
    const optionsParentesco = await firstValueFrom(this.searchService.getTipoParentescoOptions())
    const optionsTipoDocumento = await firstValueFrom(this.searchService.getTipoDocumentoOptions())

    this.optionsTelefonoTipo.set(optionsTelefonoTipo)
    this.optionsEstudioEstado.set(optionsEstudioEstado)
    this.optionsEstudioTipo.set(optionsEstudioTipo)
    this.optionsParentesco.set(optionsParentesco)
    this.optionsTipoDocumento.set(optionsTipoDocumento)
  }

  async load() {
    this.enableSelectReset.set(false)
    if (this.personalId()) {
      let infoPersonal = await firstValueFrom(this.searchService.getPersonalInfoById(this.personalId()))
      // console.log('infoPersonal: ', infoPersonal);
      // Descripción de la inconsistencia para la marca de agua
      this.inconsistencia.set(infoPersonal.Inconsistencia ?? '')
      if (!infoPersonal.telefonos.length) infoPersonal.telefonos = [structuredClone(this.objTelefono)]
      if (!infoPersonal.estudios.length) infoPersonal.estudios = [structuredClone(this.objEstudio)]
      if (!infoPersonal.familiares.length) infoPersonal.familiares = [structuredClone(this.objFamiliar)]
      if (!infoPersonal.beneficiarios.length) infoPersonal.beneficiarios = [structuredClone(this.objBeneficiario)]

      this.parametroPersonal.update(m => ({
        ...m,
        ...infoPersonal,
        domicilio: { ...this.objDomicilio, ...infoPersonal.domicilio },
        TipoVehiculoId: 3 // Forzar siempre valor 3
      }))

      this.lastLugarFisicoLegajoId = infoPersonal.LugarFisicoLegajoId || null;
      this.horasPactadasCargadas = { Horas: this.normalizarHoras(infoPersonal.HorasPactadas), Desde: infoPersonal.HorasPactadasDesde || '' }

      setTimeout(() => {
        this.formParametroPersonal().reset()
        this.lastLugarFisicoLegajoId = this.parametroPersonal().LugarFisicoLegajoId || null;
        this.enableSelectReset.set(true)
      }, 100);
      return;
    }

    this.horasPactadasCargadas = { Horas: null, Desde: '' }
    this.enableSelectReset.set(true)
  }

  async save() {
    await submit(this.formParametroPersonal, async (form) => {
      this.isLoading.set(true)
      const values: any = { ...form().value() }
      try {
        // Asegurar que LugarFisicoLegajoId sea un valor simple o null
        if (Array.isArray(values.LugarFisicoLegajoId)) {
          values.LugarFisicoLegajoId = values.LugarFisicoLegajoId[0] || null;
        }


        if (this.personalId()) {
          await firstValueFrom(this.apiService.updatePersonal(this.personalId(), values))
        } else {
          const res = await firstValueFrom(this.apiService.addPersonal(values))
          this.personalId.set(res.data.PersonalId)
        }

        this.load()
        // this.formParametroPersonal().reset()
      } catch (e: any) {
        return this.apiService.formBackendErrors(form, e.error?.data?.fieldErrors);
      } finally {
        this.isLoading.set(false)
      }
      return undefined
    })
  }

  async loadUbicacionLegajoHistory() {
    const history = await firstValueFrom(this.searchService.getHistoriaUbicacionLegajoPersona(this.personalId()))
    this.ubicacionLegajoHistory.set(history)
  }

  async loadHorasPactadasHistory() {
    const history = await firstValueFrom(this.searchService.getHistoriaHorasPactadasPersona(this.personalId()))
    this.horasPactadasHistory.set(history)
  }

  private normalizarHoras(valor: any): number | null {
    return (valor === null || valor === undefined || valor === '' || Number.isNaN(Number(valor))) ? null : Number(valor)
  }

  private mismaFecha(a: any, b: any): boolean {
    if (!a || !b) return false
    return new Date(a).toDateString() === new Date(b).toDateString()
  }

  addTelefono(e?: MouseEvent): void {
    e?.preventDefault();

    const newTelefono = structuredClone(this.objTelefono)

    this.parametroPersonal.update(m => ({
      ...m,
      telefonos: [...m.telefonos, newTelefono],
    }));
  }

  addEstudio(e?: MouseEvent): void {
    e?.preventDefault();

    const newEstudio = structuredClone(this.objEstudio)

    this.parametroPersonal.update(m => ({
      ...m,
      estudios: [...m.estudios, newEstudio],
    }));
  }

  addFamiliar(e?: MouseEvent): void {
    e?.preventDefault();

    const newFamiliar = structuredClone(this.objFamiliar)

    this.parametroPersonal.update(m => ({
      ...m,
      familiares: [...m.familiares, newFamiliar],
    }));
  }

  addBeneficiario(e?: MouseEvent): void {
    e?.preventDefault();

    const newBeneficiario = structuredClone(this.objBeneficiario)

    this.parametroPersonal.update(m => ({
      ...m,
      beneficiarios: [...m.beneficiarios, newBeneficiario],
    }));
  }

  removeTelefono(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.parametroPersonal.update(m => ({
      ...m,
      telefonos: m.telefonos.filter((_, i) => i !== index),
    }));

    if (this.parametroPersonal().telefonos.length == 0) {
      this.addTelefono(undefined)
    }
    // Cambio por codigo: sin esto no se habilita Guardar
    this.formParametroPersonal().markAsDirty()
  }

  removeEstudio(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.parametroPersonal.update(m => ({
      ...m,
      estudios: m.estudios.filter((_, i) => i !== index),
    }));

    if (this.parametroPersonal().estudios.length == 0) {
      this.addEstudio(undefined)
    }
    // Cambio por codigo: sin esto no se habilita Guardar
    this.formParametroPersonal().markAsDirty()
  }

  removeFamiliar(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.parametroPersonal.update(m => ({
      ...m,
      familiares: m.familiares.filter((_, i) => i !== index),
    }));

    if (this.parametroPersonal().familiares.length == 0) {
      this.addFamiliar(undefined)
    }
    // Cambio por codigo: sin esto no se habilita Guardar
    this.formParametroPersonal().markAsDirty()
  }

  removeBeneficiario(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.parametroPersonal.update(m => ({
      ...m,
      beneficiarios: m.beneficiarios.filter((_, i) => i !== index),
    }));

    if (this.parametroPersonal().beneficiarios.length == 0) {
      this.addBeneficiario(undefined)
    }
    // Cambio por codigo: sin esto no se habilita Guardar
    this.formParametroPersonal().markAsDirty()
  }

  async newRecord() {
    if (!this.formParametroPersonal().dirty()) {
      this.personalId.set(0)
    }
  }

}
