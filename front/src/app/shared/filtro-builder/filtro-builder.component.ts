import {
  Component,
  ElementRef,
  EventEmitter,
  Output,
  effect,
  forwardRef,
  inject,
  input,
  model,
  output,
  signal,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Filtro, Options, Selections } from '../schemas/filtro';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { SearchService } from '../../services/search.service';
import { SettingsService } from '@delon/theme';
import { BehaviorSubject, firstValueFrom, map } from 'rxjs';
import { SHARED_IMPORTS } from '@shared';
import { FechaSearchComponent } from '../fecha-search/fecha-search.component';
import { TipoMovimientoSearchComponent } from '../tipo-movimiento-search/tipo-movimiento-search.component';
import { ObjetivoSearchComponent } from '../objetivo-search/objetivo-search.component';
import { ClienteSearchComponent } from '../cliente-search/cliente-search.component';
import { EfectoSearchComponent } from '../efecto-search/efecto-search';
import { TipoAsociadoCategoriaSearchComponent } from '../tipo-asociado-categoria-search/tipo-asociado-categoria-search';
import { TipoAsociadoSearchComponent } from '../tipo-asociado-search/tipo-asociado-search';
import { PersonalSearchComponent } from '../personal-search/personal-search.component';
import { GrupoActividadSearchComponent } from '../grupo-actividad-search/grupo-actividad-search.component';
import { RequirenteSearchComponent } from '../requirente-search/requirente-search.component';
import { DescripcionProductoSearchComponent } from "../../shared/descripcion-producto-search/descripcion-producto-search.component"
import { AdministradorSearchComponent } from "../../shared/administrador-search/administrador-search.component"
import { SeguroSearchComponent } from "../../shared/seguro-search/seguro-search.component"
import { ApiService } from '../../services/api.service';
import { NumberAdvancedSearchComponent } from '../number-advanced-search/number-advanced-search';
import { ColumnComparisonSearchComponent } from '../column-comparison-search/column-comparison-search';
import { PeriodoSearchComponent } from '../periodo-search/periodo-search';
import { AsyncPipe } from '@angular/common';
import { AbstractExpandedDecoder } from '@zxing/library';
import { TipoPersonalActaSearchComponent } from '../tipo-personal-acta-search/tipo-personal-acta-search.component';
import { NzUploadModule } from 'ng-zorro-antd/upload';

type listOptionsT = {
  filtros: any[],
  sort: any,
}


const noop = () => { };

export const CUSTOM_INPUT_CONTROL_VALUE_ACCESSOR: any = {
  provide: NG_VALUE_ACCESSOR,
  useExisting: forwardRef(() => FiltroBuilderComponent),
  multi: true,
};

@Component({
  selector: 'shared-filtro-builder',
  imports: [...SHARED_IMPORTS, CommonModule, FechaSearchComponent, TipoMovimientoSearchComponent,
    ObjetivoSearchComponent, ClienteSearchComponent, PersonalSearchComponent, GrupoActividadSearchComponent, EfectoSearchComponent,
    TipoAsociadoCategoriaSearchComponent, TipoAsociadoSearchComponent, RequirenteSearchComponent, NumberAdvancedSearchComponent, ColumnComparisonSearchComponent, PeriodoSearchComponent,
    TipoPersonalActaSearchComponent, AdministradorSearchComponent, AsyncPipe, NzUploadModule
  ],
  templateUrl: './filtro-builder.component.html',
  styles: [],
  styleUrl: './filtro-builder.component.scss',
  providers: [CUSTOM_INPUT_CONTROL_VALUE_ACCESSOR, DatePipe]
})
export class FiltroBuilderComponent implements ControlValueAccessor {
  readonly startFilters = input<Selections[]>([])
  readonly fieldsToSelect = input<any[]>([])
  readonly keyLocalstorage = input<string>("")

  private cdr = inject(ChangeDetectorRef);
  private searchService = inject(SearchService)
  private settingsService = inject(SettingsService)
  private elRef = inject(ElementRef)
  private datePipe = inject(DatePipe)
  private apiService = inject(ApiService)
  private _options = signal<Options>({
    filtros: [],
    sort: null,
  })

  isFiltroBuilder = signal<boolean>(false);
  listOfSelectedValue = [];
  selections: any = {
    field: { searchComponent: '', name: '', type: '', searchType: '' },
    condition: 'AND',
    operator: '',
    value: null,
    label: '',
    closeable: true,
    originIdx: null,
    inicial: false
  };
  valueExtended = { fullName: '' }

  options = model<Options>({
    filtros: [],
    sort: null
  })

  // listOptions: listOptionsT = {
  //   filtros: [],
  //   sort: null,
  // };

  //conditionsToSelect = ['AND', 'OR'];
  //operatorsToSelect = ['LIKE', '>', '<', '>=', '<=', '!=', '<>', '='];
  @Output() optionsChange = new EventEmitter<Options>();
  formChange$ = new BehaviorSubject('');
  uploading$ = new BehaviorSubject({ loading: false, event: null });

  private loggingEffect = effect(() => {
    if (this.fieldsToSelect() && this.startFilters()) {

      let storedFilters = []
      try {
        const storageKey = this.getUserStorageKey();
        if (storageKey != '')
          storedFilters = JSON.parse(localStorage.getItem(storageKey) || 'null') || []
      } catch (error) { }

      for (const filter of this.startFilters()) {
        // Un filtro inicial que el usuario puede quitar se reemplaza por el que guardó para la misma columna
        const isCloseable = filter.closeable ?? true
        const hasStoredSameColumn = storedFilters.some((stored: any) => stored.index === filter.index)
        if (isCloseable && hasStoredSameColumn) continue
        this.addFilter(filter.index, filter.condition, filter.operator, filter.value, filter.label || '', filter.closeable ?? true, true)
      }
      for (const filter of storedFilters) {
        this.addFilter(filter.index, filter.condition, filter.operador, filter.valor, filter.label || '', filter.closeable, false)
      }
    }
  });

  $optionsEstadoCust = this.searchService.getEstadoCustodia();
  $optionsEstadoPrest = this.searchService.getEstadoPrestamo();
  $optionsEstadoExcepcionAsistencia = this.searchService.getEstadoExcepcionAsistencia();
  $optionsTipoPrest = this.searchService.getTipoPrestamo();
  $optionsSitRevista = this.searchService.getSitRevistaOptions();
  $optionsProducto = this.searchService.getTipoProducto();
  $optionsProductoCodigo = this.searchService.getProductos();
  $optionsTipoDocumento = this.searchService.getDocumentoTipoOptions();
  $optionsNivelEstudio = this.searchService.getEstudioSearch();
  $optionsPersonalSexo = this.searchService.getPersonalSexoOptions();
  $optionsAplicaA = this.searchService.getAplicaAOptions();
  $optionsModalidadCurso = this.searchService.getModalidadCursoSearch();
  $optionsTipoCuenta = this.apiService.getTipoCuenta();
  $optionsTipoNovedad = this.searchService.getTipoNovedad();
  $optionsTipoDescuento = this.searchService.getDecuentosTipoOptions();
  $optionsProcAutoEstado = this.searchService.getProcAutoEstadosOptions();
  $optionsSucursales = this.searchService.getSucursales();
  $optionsDepositos = this.searchService.getDepositos();
  $optionsProveedores = this.searchService.getStockEfectoProveedores();
  $optionsRubros = this.searchService.getRubros();
  $optionsSubrubros = this.searchService.getSubrubros();
  $optionsMetodologias = this.searchService.getMetodologia();
  $optionsProvincias = this.apiService.getProvinciasOptions();
  $optionsLocalidades = this.apiService.getLocalidadesOptions();
  $optionsBarrios = this.apiService.getBarriosOptions();

  $optionsSepaga = this.searchService.getSePaga();
  $optionsInactivo = this.searchService.getInactivo();
  $optionsInactivoBoolean = this.searchService.getInactivoBoolean();
  $optionsActivoBoolean = this.searchService.getBooleanSiNo();
  $optionsExceptuadoBoolean = this.searchService.getBooleanSiNoExcepcion();
  $optionsGrupoActividad = this.searchService.getTipo();
  $optionsComprobanteTipo = this.searchService.getComprobanteTipoSearch();
  $optionsCurso = this.searchService.getCursoSearch();
  $optionsCompaniaSeguro = this.searchService.getCompaniaSeguroSearch();
  $optionsTipoSeguro = this.searchService.getTipoSeguroSearch();
  $optionsCentroCapacitacion = this.searchService.getCentroCapacitacionSearch()
  $optionsLugarHabilitacion = this.searchService.getLugarHabilitacionOptions();
  $optionsHabilitacionClase = this.searchService.getHabilitacionClaseOptions();
  $optionsHabilitacionEstado = this.searchService.getEstadosHabilitaciones();
  $optionsEventoLogClase = this.searchService.getEventoLogClaseOptions();
  $optionsEstadoOrdenVenta = this.searchService.getEstadoOrdenVenta();

  // Opciones fijas para filtrar el tipo de destino de un movimiento de stock.
  // Los value deben coincidir exactamente con el CASE del backend (incluido el acento de 'Depósito').
  optionsDestinoTipo = [
    { value: 'Persona', label: 'Persona' },
    { value: 'Depósito', label: 'Depósito' },
    { value: 'Objetivo', label: 'Objetivo' },
    { value: 'Proveedor', label: 'Proveedor' },
  ];
  ngOnInit(): void {
  }

  handleTagInteraction() {
    this.isFiltroBuilder.set(true)
  }

  verifySelections(): boolean {
    const type = (this.selections.field?.searchType) ? this.selections.field.searchType : (this.selections.field.type) ? this.selections.field.type : 'string'

    if (this.selections.field.searchComponent && this.selections.operator == "")
      this.selections.operator = "="
    let value = String(this.selections.value)
    if (value.startsWith('>=')) {
      this.selections.value = value.substring(2)
      value = this.selections.value
      this.selections.operator = '>='
    }

    if (value.startsWith('<=')) {
      this.selections.value = value.substring(2)
      value = this.selections.value
      this.selections.operator = '<='
    }

    if (value.startsWith('!=') || value.startsWith('<>')) {
      this.selections.value = value.substring(2)
      value = this.selections.value
      this.selections.operator = '<>'
    }

    if (value.startsWith('>')) {
      this.selections.value = value.substring(1)
      value = this.selections.value
      this.selections.operator = '>'
    }

    if (value.startsWith('<')) {
      this.selections.value = value.substring(1)
      value = this.selections.value
      this.selections.operator = '<'
    }

    if (value.startsWith('=')) {
      this.selections.value = value.substring(1)
      value = this.selections.value
      this.selections.operator = '='
    }

    if (this.selections.operator == '') {
      switch (type) {
        case 'date':

          break;
        case 'numberAdvanced':
          break;
        case 'number':
        case 'float':
        case 'boolean':
          this.selections.operator = '='
          break;

        default:
          this.selections.operator = 'LIKE'
          break;
      }
    }
    return (this.selections.field.name && this.selections.condition && this.selections.operator) ? true : false
  }

  handleInputConfirm(filtroOrigen: any = null) {

    if (this.verifySelections()) {

      let value: any

      if (this.selections.field.searchType == 'numberAdvanced') {
        if (this.selections.value && typeof this.selections.value === 'object' && this.selections.value.operator !== undefined && this.selections.value.value !== undefined) {
          this.selections.operator = this.selections.value.operator
          this.selections.value = this.selections.value.value
        }
      }

      if (this.selections.field.searchType == 'columnComparison') {
        const compareFieldLabel = this.selections.field.compareFieldLabel || 'otra columna';
        this.selections.value = compareFieldLabel;
        this.selections.label = compareFieldLabel;
      }

      if ((this.selections.field.type == 'date' || this.selections.field.type == 'dateTime') && this.selections.field.searchComponent != 'inputForNumberAdvancedSearch' && this.selections.value instanceof Date != true) {
        const value = new Date(this.selections.value.value)
        const operator = this.selections.value.operator
        this.selections.value = value
        this.selections.operator = operator
      }

      if (this.selections.value instanceof String || this.selections.value instanceof Array)
        Array.isArray(this.selections.value) ? value = this.selections.value : value = String(this.selections.value).trim().split(/\s+/)
      else
        value = [this.selections.value]


      // Establecer el label apropiado
      if (this.selections.label == "") {
        if (this.valueExtended?.fullName && this.selections.field.searchComponent) {
          this.selections.label = this.valueExtended.fullName;
        } else if (this.selections.value == "" || ((this.selections.value instanceof Date) && isNaN(this.selections.value.getTime()))) {
          this.selections.label = "Vacio";
        } else {
          this.selections.label = (this.selections.value instanceof Date) ? String(this.datePipe.transform(this.selections.value)) : String(this.selections.value);
        }
      }

      // Para EfectoSearch enviamos un unico valor compuesto { EfectoId, EfectoEfectoIndividualId }
      // y filtrosToSql lo traduce a (EfectoId=X AND EfectoEfectoIndividualId=Y/IS NULL).
      if (this.selections.field.searchComponent === 'inputForEfectoSearch') {
        const ext: any = this.valueExtended ?? {};
        const efectoId = Number(ext.EfectoId ?? this.selections.value);
        const indivId = ext.EfectoEfectoIndividualId ?? null;
        value = [{ EfectoId: efectoId, EfectoEfectoIndividualId: indivId }];
      }

      const filtro = {
        index: this.selections.field.id,
        name: this.selections.field.name,
        condition: this.selections.condition,
        operador: this.selections.operator,
        valor: value, //this.selections.value,
        type: this.selections.field.type || 'string',
        label: this.selections.label,
        closeable: this.selections.closeable,
        inicial: (this.selections.inicial == true),
      };

      if (this.selections.originIdx != null)
        this.localoptions.filtros = this.localoptions.filtros.with(this.selections.originIdx, filtro)
      else
        this.localoptions.filtros.push(filtro);

      if (!(this.selections.inicial == true)) {
        this.saveLocalStorage()
      }
      this.options.update(v => ({ ...this.localoptions }))
      this.optionsChange.emit({ ...this.localoptions, filtros: [...this.localoptions.filtros] });
    }
    this.resetSelections();
    this.isFiltroBuilder.set(false)

    let inputSearch: HTMLElement = this.elRef.nativeElement.querySelector('nz-select-clear');
    //    let inputSearch: HTMLElement = document.getElementsByTagName("nz-select-clear")[0] as HTMLElement;

    if (inputSearch)
      inputSearch.click()
  }

  private getUserStorageKey(): string {
    const baseKey = this.keyLocalstorage();
    if (baseKey === '') return '';
    const userId: any = this.settingsService.getUser()
    return userId.PersonalId >= 0 ? `${baseKey}_${userId.PersonalId}` : baseKey;
  }

  saveLocalStorage() {

    const filtrosToSave = this.localoptions.filtros.filter((f: any) => f.inicial == false)

    const storageKey = this.getUserStorageKey();
    if (storageKey != '')
      localStorage.setItem(storageKey, JSON.stringify(filtrosToSave))
  }

  removeFiltro(indexToRemove: number) {
    this.localoptions.filtros.splice(indexToRemove, 1);
    this.options.update(v => ({ ...this.localoptions }))
    this.optionsChange.emit({ ...this.localoptions, filtros: [...this.localoptions.filtros] });
    this.saveLocalStorage()
    
    if (this.selections.originIdx == indexToRemove) {
      this.resetSelections()
    }
  }

  async editFiltro(originIdx: number) {

    const filtro = this.localoptions.filtros[originIdx];
    if (!filtro || !filtro.closeable) return;


    const fieldObj = this.fieldsToSelect().find(f => f.id === filtro.index);

    if (!fieldObj || fieldObj.searchHidden) return;

    // Al editar, conserva la descripción actual; el componente de búsqueda la reemplaza si cambia la selección.
    this.valueExtended = { fullName: filtro.label || '' }

    /*    
    
        // Simplificar obtención de value
        let value = Array.isArray(filtro.valor) && filtro.valor.length === 1 ? filtro.valor[0] : filtro.valor;
    
        // Extraer label de tagName
        let extractedLabel = '';
        const tagName = filtro.tagName;
        if (filtro.operador) {
          const opPattern = new RegExp(`\\s+${filtro.operador}\\s+`);
          const split = tagName.split(opPattern);
          if (split.length > 1) {
            extractedLabel = split[1];
          } else if (split.length === 1) {
            extractedLabel = split[0];
          }
        }
    
        // Si no se pudo extraer, fallback sobre fieldName
        if (!extractedLabel) {
          const fieldName = fieldObj.name;
          const afterField = tagName.slice(tagName.indexOf(fieldName) + fieldName.length).trim();
          const operators = ['LIKE', '>=', '<=', '!=', '<>', '>', '<', '='];
          for (const op of operators) {
            if (afterField.startsWith(op + ' ')) {
              extractedLabel = afterField.substring(op.length + 1).trim();
              break;
            }
          }
          if (!extractedLabel) extractedLabel = afterField.trim();
        }
    
        // Reset valueExtended
        this.valueExtended = { fullName: '' };
    
        // Ajustar valueExtended segun el componente de búsqueda
        let shouldUseExtendedLabel = false;
        switch (fieldObj.searchComponent) {
          case 'inputForPersonalSearch':
            shouldUseExtendedLabel = true;
            try {
              const person = await firstValueFrom(this.searchService.getPersonFromName('PersonalId', value));
              if (person?.length > 0) {
                this.valueExtended = { fullName: person[0].fullName };
                extractedLabel = person[0].fullName;
              }
            } catch (e) {
            }
            break;
          case 'inputForClientSearch':
            shouldUseExtendedLabel = true;
            try {
              const cliente = await firstValueFrom(this.searchService.getClientFromName('ClienteId', value));
              if (cliente?.length > 0) {
                this.valueExtended = { fullName: cliente[0].ClienteDenominacion };
                extractedLabel = cliente[0].ClienteDenominacion;
              }
            } catch (e) {
            }
            break;
          case 'inputForEfectoSearch':
          case 'inputForEfectoIndividualSearch':
          case 'inputForGrupoActividadSearch':
            shouldUseExtendedLabel = true;
            break;
          default:
            if (extractedLabel) this.valueExtended = { fullName: extractedLabel };
            break;
        }
    
        // Fecha y NumberAdvanced: ambos usan {operator, value}
        if (
          ((fieldObj.type === 'date' || fieldObj.type === 'dateTime') && fieldObj.searchComponent === 'inputForFechaSearch') ||
          fieldObj.searchType === 'numberAdvanced'
        ) {
          value = { operator: filtro.operador, value };
        }
    
        // Selects múltiples
        const multiSelects = [
          'inputForSituacionRevistaSearch',
          'inputForTipoDocumentoSearch',
          'inputForLugarHabilitacionSearch',
          'inputForHabilitacionClaseSearch',
          'inputForHabilitacionEstadoSearch'
        ];
        if (multiSelects.includes(fieldObj.searchComponent)) {
          const values = String(value).split(';');
          this.listOfSelectedValue = values.map(v => ({ value: v, label: v })) as any;
        }
    
        // Actualizar selections
        // Resetear label para campos simples (sin searchComponent) y numberAdvanced,
        // para que se recalcule con el nuevo valor en handleInputConfirm()
    */


    //    const shouldResetLabel = shouldUseExtendedLabel || !fieldObj.searchComponent || fieldObj.searchType === 'numberAdvanced';
    this.selections = {
      field: fieldObj,
      condition: filtro.condition || 'AND',
      operator: filtro.operador,
      value: filtro.valor,
      label: '',//filtro.label,
      closeable: filtro.closeable,
      originIdx: originIdx
    };

    this.isFiltroBuilder.set(true)

    setTimeout(() => {
      const input = this.elRef.nativeElement.querySelector('input[nz-input]');
      input?.focus();
    }, 100);
  }

  resetSelections() {
    this.selections = {
      index: { searchComponent: '', name: '', type: '', searchType: '' },
      condition: 'AND',
      operator: '',
      value: null,
      label: '',
      closeable: true,
      originIdx: null,
      inicial: false
    }
    this.valueExtended = { fullName: '' }
  }

  //Control Value Accessor

  //The internal data model

  //Placeholders for the callbacks which are later provided
  //by the Control Value Accessor
  private onTouchedCallback: () => void = noop;
  private onChangeCallback: (_: any) => void = noop;

  //get accessor
  get localoptions(): Options {
    return this._options();
  }

  //set accessor including call the onchange callback
  set localoptions(v: Options) {
    if (v !== this._options()) {
      this._options.set(v);
      this.onChangeCallback(v);
    }
  }

  //Set touched on blur
  onBlur() {
    this.onTouchedCallback();
  }

  //From ControlValueAccessor interface
  writeValue(value: any) {
    if (value !== this._options()) {
      this._options.set(value);
    }
  }

  //From ControlValueAccessor interface
  registerOnChange(fn: any) {
    this.onChangeCallback = fn;
  }

  //From ControlValueAccessor interface
  registerOnTouched(fn: any) {
    this.onTouchedCallback = fn;
  }

  onOptionChange() {
  }

  filterFields(field: any) {
    return !field.searchHidden
  }

  selectedValueSucursal(val: any) {
    if (val) {
      this.selections.value = val.SucursalId;
      this.valueExtended = { fullName: val.SucursalDescripcion };
    }
  }

  selectedValueDeposito(val: any) {
    if (val) {
      this.selections.value = val.DepositoId;
      this.valueExtended = { fullName: val.DepositoNombre };
    }
  }

  selectedValueProveedor(val: any) {
    if (val) {
      this.selections.value = val.ProveedorId;
      this.valueExtended = { fullName: val.ProveedorRazonSocial };
    }
  }

  selectedValueRubro(val: any) {
    if (val) {
      this.selections.value = val.RubroId;
      this.valueExtended = { fullName: val.RubroDescripcion };
    }
  }

  selectedValueSubrubro(val: any) {
    if (val) {
      this.selections.value = val.SubrubroId;
      this.valueExtended = { fullName: val.SubrubroDescripcion };
    }
  }

  selectedValueSePaga(val: any) {
    if (val) {
      this.selections.value = val
    }
  }
  selectedValueInactivo(val: any) {
    if (val !== null && val !== undefined) {
      this.selections.value = val
      this.selections.label = (val == 1 || val == '1' || val === true) ? 'NO' : 'SI'
    }
  }

  // selectedValueExeptuado(val: any) {
  //   if (val !== null && val !== undefined) {
  //     this.selections.value = val
  //     this.selections.label = (val == 1 || val == '1' || val === true) ? 'SI' : 'NO'
  //   }
  // }

  selectedValueActivo(val: any) {
    if (val !== null && val !== undefined) {
      this.selections.value = val
      this.selections.label = (val == 1 || val == '1' || val === true) ? 'SI' : 'NO'
    }
  }

  selectedValueGrupoActividad(val: any) {
    if (val) {
      this.selections.value = val
      //this.valueExtended = { fullName: val.label }
    }
  }

  selectedValueComprobanteTipo(val: any) {
    if (val) {
      this.selections.value = val
      //this.valueExtended = { fullName: val.label }
    }
  }

  async selectedValueNivelEstudio(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.searchService.getEstudioSearchId(val))
      this.selections.label = res[0].TipoEstudioDescripcion
    }
  }

  async selectedValueCurso(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.searchService.getCursoSearchId(val))
      this.selections.label = res[0].CursoHabilitacionDescripcion
    }
  }

  async selectedValueCompaniaSeguro(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.searchService.getCompaniaSeguroId(val))
      this.selections.label = res[0].CompaniaSeguroDescripcion
    }
  }

  async selectedValueTipoSeguro(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.searchService.getTipoSeguroId(val))
      this.selections.label = res[0].TipoSeguroNombre
    }
  }

  async selectedValueTipoCuenta(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.apiService.getTipoCuenta())
      this.selections.label = res[0].detalle
    }
  }

  async selectedValueCentroCapacitacion(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.searchService.getCentroCapacitacionSearchId(val))
      this.selections.label = res[0].CentroCapacitacionRazonSocial
    }
  }

  async selectedValueModalidadCurso(val: any) {

    if (val) {
      this.selections.value = val
      const res = await firstValueFrom(this.searchService.getModalidadCursoSearchId(val))
      this.selections.label = res[0].ModalidadCursoModalidad
    }
  }

  async selectedValueMetodologias(val: any) {
    if (val) {
      this.selections.value = val.metodo + '/' + val.conceptoId
      this.selections.label = val.descripcion
    }
  }

  selectedValueOptions(val: any) {
    if (val) {
      this.selections.value = val.value;
      this.selections.label = val.label;
    }
  }

  selectedValue(val: any) {
    if (val) {
      this.selections.value = val.value;
      this.valueExtended = { fullName: val.label };
    }
  }

  multipleSelectedValue(values: any) {
    if (values.length) {
      let val = values.map((obj: any) => obj.value).join(";");
      let label = values.map((obj: any) => obj.label).join(";");
      this.selections.value = val;
      this.valueExtended = { fullName: label };
      if (typeof values[0].value == 'string') {
        this.selections.operator = 'LIKE'
      }
    }
  }

  selectedValueProducto(val: any) {

    if (val) {
      this.selections.value = val.TipoProductoId;
      this.valueExtended = { fullName: val.TipoProductoDescripcion };
    }
  }

  async addFilter(index: string, condition: string, operator: string, value: any, label: string, closeable: boolean, inicial: boolean) {
    if (!this.fieldsToSelect()) return

    const fieldObj: any = this.fieldsToSelect().filter(x => x.id === index)[0]
    if (!fieldObj)
      return
    //    value = Array.isArray(value) ? value[0] : value

    //TODO revisar que pasa con el resto de los filtros
    if (fieldObj.searchComponent == 'inputForPersonalSearch') {
      const person = await firstValueFrom(this.searchService.getPersonFromName('PersonalId', value))
      label = person[0].fullName
    }

    if (fieldObj.searchComponent == 'inputForClientSearch') {
      const cliente = await firstValueFrom(this.searchService.getClientFromName('ClienteId', value))
      label = cliente[0].ClienteDenominacion
    }

    if (fieldObj.searchComponent == 'inputForObjetivoSearch') {
      const objetivo = await firstValueFrom(this.searchService.ObjetivoInfoFromId(String(value)))
      label = objetivo.fullName
    }

    if (fieldObj.searchComponent == 'inputForProveedorSearch') {
      const proveedores = await firstValueFrom(this.searchService.getStockEfectoProveedores())
      const prov = (proveedores ?? []).find((p: any) => Number(p.ProveedorId) === Number(value))
      if (prov) label = prov.ProveedorRazonSocial
    }

    if (fieldObj.searchComponent == 'inputForDepositoSearch') {
      const depositos = await firstValueFrom(this.searchService.getDepositos())
      const dep = (depositos ?? []).find((d: any) => Number(d.DepositoId) === Number(value))
      if (dep) label = dep.DepositoNombre
    }

    if (fieldObj.searchComponent == 'inputForSucursalSearch') {
      const sucursales = await firstValueFrom(this.searchService.getSucursales())
      const sucursalIds = String(value).split(';')
      label = (sucursales ?? []).filter((sucursal: any) => sucursalIds.includes(String(sucursal.SucursalId))).map((sucursal: any) => sucursal.SucursalDescripcion).join('; ')
    }

    // readaptar componente de busqueda de efecto
    if (fieldObj.searchComponent == 'inputForEfectoSearch') {
      const efecto = await firstValueFrom(this.searchService.getEfectoFromName('StockReal', 'EfectoId', value, false, false, false))
      label = efecto[0].EfectoDescripcion
    }

    if (fieldObj.searchComponent == 'inputForSituacionRevistaSearch') {
      let valueSplit = value.split(";")
      let result = ''
      for (const val of valueSplit) {
        const situacion = await firstValueFrom(this.searchService.getSituacionRevistaSearch('SituacionRevistaId', val))
        if (situacion && situacion.length > 0) result += `${situacion[0].SituacionRevistaDescripcion};`
      }
      label = result
    }

    if (fieldObj.searchComponent == 'inputForTipoAsociadoCategoriaSearch') {
      let valueSplit = value.split(";")
      let result = ''
      for (const val of valueSplit) {
        const res = await firstValueFrom(this.searchService.getTipoAsociadoCategoriaFromName('id', val))
        if (res && res.length > 0) result += `${res[0].Label};`
      }
      label = result
    }

    if (fieldObj.searchComponent == 'inputForGrupoActividadSearch') {
      const grupoActividadIds = String(value).split(';')
      let result = ''
      for (const grupoActividadId of grupoActividadIds) {
        const gruposActividad = await firstValueFrom(this.searchService.getGrupoActividad('GrupoActividadId', grupoActividadId))
        if (gruposActividad.length > 0) result += `${gruposActividad[0].GrupoActividadDetalle}; `
      }
      label = result || 'Vacio'
    }

    if (fieldObj.searchComponent == 'inputForTipoPersonalActaSearch') {
      const options = await firstValueFrom(this.searchService.getTipoPersonalActaOptions())
      const option = (options ?? []).find((tipo: any) => tipo.value === value)
      if (option) label = option.label
    }

    if (fieldObj.searchComponent == 'inputForActivo' || fieldObj.searchComponent == 'inputForExceptuadoSearch') {
      label = value == 1 ? 'SI' : 'NO'
    }


    /*if (fieldObj.searchComponent == 'inputForCursoSearch') {
      const curso = await firstValueFrom(this.searchService.getCursoFromName('CursoHabilitacionId', value))
      label = curso[0].CursoHabilitacionDescripcion
    }*/


    this.selections = { field: fieldObj, condition, operator, value, label, closeable, originIdx: null, inicial }
    this.handleInputConfirm(null)
  }

  async uploadChange(event: any, action: string) {
    switch (event.type) {
      case 'start':
        this.uploading$.next({ loading: true, event })
        break;
      case 'progress':
        //debugger
        break;
      case 'error':
        const Error = event.file.error
        if (Error.error.data?.list) {
        }
        this.uploading$.next({ loading: false, event })
        break;
      case 'success':
        const Response = event.file.response

        if (Response.data.length) {
          try {
            let res: any
            switch (action) {
              case 'searchCUITsFromFile':
                res = await firstValueFrom(this.apiService.getCUITsFromINAESFile({ file: Response.data }))
                const CUITs = res.cuits.join(";")
                this.selections.value = CUITs
                this.selections.label = CUITs
                this.cdr.detectChanges(); //Eliminar linea si 'this.selections' es signal
                break;
              default:
                break;
            }
          } catch (error) { }
        }
        this.uploading$.next({ loading: false, event })
        this.apiService.response(Response)
        // this.handleInputConfirm(null)
        break
      default:
        break;
    }
  }

}

