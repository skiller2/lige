import { ViewEncapsulation, Component, viewChild, inject, signal, model, computed, effect, ChangeDetectionStrategy, resource } from '@angular/core';
import { BehaviorSubject, debounceTime, map, switchMap, firstValueFrom } from 'rxjs';
import { AngularGridInstance, AngularUtilService, Column, GridOption, SlickGrid } from 'angular-slickgrid';
import { columnTotal, totalRecords } from '../../../shared/custom-search/custom-search';
import { ExcelExportService } from '@slickgrid-universal/excel-export';
import { RowDetailViewComponent } from '../../../shared/row-detail-view/row-detail-view.component';
import { SHARED_IMPORTS, listOptionsT } from '@shared';
import { FiltroBuilderComponent } from '../../../shared/filtro-builder/filtro-builder.component';
import { CommonModule } from '@angular/common';
import { ApiService, doOnSubscribe } from '../../../services/api.service';
import { SearchService } from '../../../services/search.service';
import { PersonalSearchComponent } from '../../../shared/personal-search/personal-search.component';
import { PersonalFormComponent } from '../personal-form/personal-form.component';
import { LicenciaHistorialDrawerComponent } from '../licencia-historial-drawer/licencia-historial-drawer.component'
import { PersonalObjetivoDrawerComponent } from '../personal-objetivo-drawer/personal-objetivo-drawer.component'
import { PersonalCustodiasDrawerComponent } from '../personal-custodias-drawer/personal-custodias-drawer.component'
import { PersonalDomicilioDrawerComponent } from '../personal-domicilio-drawer/personal-domicilio-drawer.component'
import { PersonalSituacionRevistaDrawerComponent } from '../personal-situacionrevista-drawer/personal-situacionrevista-drawer.component'
import { PersonalResponsableDrawerComponent } from '../personal-responsable-drawer/personal-responsable-drawer.component'
import { PersonalDocumentosDrawerComponent } from '../personal-documentos-drawer/personal-documentos-drawer.component'
import { PersonalCategoriaDrawerComponent } from '../personal-categoria-drawer/personal-categoria-drawer.component'
import { PersonalBancoDrawerComponent } from '../personal-banco-drawer/personal-banco-drawer.component'
import { PersonalActaDrawerComponent } from '../personal-acta-drawer/personal-acta-drawer.component'
import { DetallePersonaComponent } from "../detalle-persona/detalle-persona.component";
import { PersonalInconsistenciasComponent } from "../personal-inconsistencias/personal-inconsistencias";
import { ActivatedRoute, Router } from '@angular/router';
import { PersonalExencionesDrawerComponent } from '../personal-exenciones-drawer/personal-exenciones-drawer';
import { toSignal } from '@angular/core/rxjs-interop';
// icons
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { TagOutline, ClockCircleOutline, BankOutline, CarOutline, EnvironmentOutline, HomeOutline, EyeOutline, ContainerOutline, FolderViewOutline, StopOutline} from '@ant-design/icons-angular/icons';
import { Selections } from '../../../shared/schemas/filtro';


@Component({
  selector: 'app-personal',
  templateUrl: './personal.component.html',
  styleUrl: './personal.component.less',
  encapsulation: ViewEncapsulation.None,
  imports: [...SHARED_IMPORTS, FiltroBuilderComponent, CommonModule, NzIconModule,
    PersonalFormComponent, LicenciaHistorialDrawerComponent,
    PersonalObjetivoDrawerComponent, PersonalCustodiasDrawerComponent, PersonalDomicilioDrawerComponent,
    PersonalSituacionRevistaDrawerComponent, PersonalResponsableDrawerComponent, PersonalDocumentosDrawerComponent,
    DetallePersonaComponent, PersonalCategoriaDrawerComponent, PersonalBancoDrawerComponent, PersonalActaDrawerComponent,
    PersonalExencionesDrawerComponent, PersonalInconsistenciasComponent
  ],
  providers: [AngularUtilService, ExcelExportService, provideNzIconsPatch([TagOutline, ClockCircleOutline, BankOutline, CarOutline, EnvironmentOutline, HomeOutline, EyeOutline, ContainerOutline, FolderViewOutline, StopOutline])],
  changeDetection: ChangeDetectionStrategy.OnPush
})

export class PersonalComponent {
  public router = inject(Router);
  public route = inject(ActivatedRoute);
  private readonly personalIdsFilter = (this.router.currentNavigation()?.extras.info as { PersonalIds?: string } | undefined)?.PersonalIds

  angularGrid!: AngularGridInstance;
  gridOptions!: GridOption;
  gridDataInsert: any[] = [];
  detailViewRowCount = 1;
  excelExportService = new ExcelExportService();
  // listPersonal$ = new BehaviorSubject('');
  listOptions = signal<listOptionsT>({
    filtros: [],
    sort: null,
  });
  startFilters = signal<Selections[]>([])

  private angularUtilService = inject(AngularUtilService)
  private searchService = inject(SearchService)
  private apiService = inject(ApiService)

  personalId = signal<number>(0)
  incPersonalId = signal<number>(0)
  anio = signal(0)
  mes = signal(0)
  tabIndex = signal<number>(0)
  visibleHistorial = model<boolean>(false)
  visibleObjetivo = model<boolean>(false)
  visibleCustodias = model<boolean>(false)
  visibleDomicilio = model<boolean>(false)
  visibleSitRevista = model<boolean>(false)
  visibleResponsable = model<boolean>(false)
  visibleDocumentos = model<boolean>(false)
  visibleExenciones = model<boolean>(false)
  visibleDetalle = model<boolean>(false)
  visibleCategoria = model<boolean>(false)
  visibleBanco = model<boolean>(false)
  visibleActa = model<boolean>(false)

  childPerFormDrawer = viewChild.required<PersonalFormComponent>('perForm')
  childPerDetalleDrawer = viewChild.required<PersonalFormComponent>('perDetalle')
  childPerDocumentosDrawer = viewChild.required<PersonalDocumentosDrawerComponent>('docDrawer')
  childPerInconsistenciasTable = viewChild.required<PersonalInconsistenciasComponent>('incTable')

  columns = toSignal(this.apiService.getCols('/api/personal/cols').pipe(
    map((cols) => {
      return cols;
    })
  ), { initialValue: [] as Column[] })

  gridData = resource({
    params: () => ({ options: this.listOptions() }),
    loader: async ({ params }) => {
      const res = await firstValueFrom(this.searchService.getPersonalList({ options: params.options })
        .pipe(map(data => { return data })));
      return res;
    },
    defaultValue: []
  });

  readonly queryParams = toSignal(this.route.paramMap);

  queryParamsEffect = effect(() => {
    const params = this.queryParams();
    if (!params || params.keys.length < 1) {
      return;
    }
    if (this.queryParams()?.get('PersonalId')){
      const PersonalId = this.queryParams()?.get('PersonalId')
      this.startFilters.set([{ index:'ApellidoNombre', condition:'AND', operator:'=', value: PersonalId, closeable: true }])
    }
  });

  async ngOnInit() {
    const date: Date = new Date()
    this.anio.set(date.getFullYear())
    this.mes.set(date.getMonth() + 1)
    this.gridOptions = this.apiService.getDefaultGridOptions('.gridContainer', this.detailViewRowCount, this.excelExportService, this.angularUtilService, this, RowDetailViewComponent)
    this.gridOptions.enableRowDetailView = false
    this.gridOptions.enableAutoSizeColumns = true
    this.gridOptions.showFooterRow = true
    this.gridOptions.createFooterRow = true
    this.gridOptions.enableCheckboxSelector = true
    this.gridOptions.forceFitColumns = true

    const PersonalIds = this.personalIdsFilter

    if (PersonalIds) {
      this.startFilters.set([{
        index: 'id',
        condition: 'AND',
        operator: '=',
        value: PersonalIds,
        label: `${PersonalIds.split(';').length} asociados`,
        closeable: true,
      }])
    } else {
      this.startFilters.set([{
        index: 'SituacionRevistaDescripcion',
        condition: 'AND',
        operator: '=',
        value: '2;10;12',
        closeable: true,
      }])
    }
  }

  ngAfterViewInit(): void {}

  async angularGridReady(angularGrid: any) {
    this.angularGrid = angularGrid.detail
    this.angularGrid.dataView.onRowsChanged.subscribe((e, arg) => {
      totalRecords(this.angularGrid)
    })

    if (this.apiService.isMobile())
      this.angularGrid.gridService.hideColumnByIds([])

    this.angularGrid.dataView.getItemMetadata = this.updateItemMetadata(this.angularGrid.dataView.getItemMetadata)
  }

  handleSelectedRowsChanged(e: any): void {
    if (e.detail.args.changedSelectedRows.length == 1) {
      const rowNum = e.detail.args.changedSelectedRows[0]
      const PersonalId = this.angularGrid.dataView.getItemByIdx(rowNum)?.PersonalId
      this.personalId.set(PersonalId)

      if (this.angularGrid.dataView.getItemByIdx(rowNum)?.Inconsistencia == '1') {
        this.incPersonalId.set(PersonalId)
      }else{
        this.incPersonalId.set(0)
      }
    } else {
      this.personalId.set(0)
      this.incPersonalId.set(0)
    }
  }

  openDrawerforConsultHistory(): void {
    this.visibleHistorial.set(true)
  }

  openDrawerforConsultObjective(): void {
    this.visibleObjetivo.set(true)
  }

  openDrawerforConsultCustodias(): void {
    this.visibleCustodias.set(true)
  }

  openDrawerforConsultDomicilio(): void {
    this.visibleDomicilio.set(true)
  }

  openDrawerforConsultSitRevista(): void {
    this.visibleSitRevista.set(true)
  }

  openDrawerforConsultResponsable(): void {
    this.visibleResponsable.set(true)
  }

  openDrawerforConsultDocumentos(): void {
    this.visibleDocumentos.set(true)
    this.childPerDocumentosDrawer().resetFormValues()
  }

  openDrawerforConsultExenciones(): void {
    this.visibleExenciones.set(true)
    this.childPerDocumentosDrawer().resetFormValues()
  }

  openDrawerforConsultCategoria(): void {
    this.visibleCategoria.set(true)
  }

  openDrawerforConsultDetalle(): void {
    this.visibleDetalle.set(true)
  }

  openDrawerforConsultBanco(): void {
    this.visibleBanco.set(true)
  }

  closeDrawerforConsultDetalle(): void {
    this.visibleDetalle.set(false)
  }

  openDrawerforConsultActa(): void {
    this.visibleActa.set(true)
  }

  onTabsetChange(_event: any) {
    switch (_event.index) {
      case 4: //DETALLE
        this.childPerDetalleDrawer().load()
        break
      case 3: //EDIT
        this.childPerFormDrawer().load()
        break;
      case 2:
        break;
      default:
        break;
    }
  }

  refreshGrid(){
    switch (this.tabIndex()) {
      case 1: //DETALLE
        this.gridData.reload()
        break
      case 5: //EDIT
        this.childPerInconsistenciasTable().onAddorUpdate('')
        break;
      default:
        break;
    }
  }

  async showPasswordDerivated() {
    
  }

  updateItemMetadata(previousItemMetadata: any) {
    return (rowNumber: number) => {
      const item = this.angularGrid.dataView.getItem(rowNumber)
      let meta: any = { cssClasses: '', columns: {} }
      if (typeof previousItemMetadata === 'object')
        meta = { columns: {}, ...previousItemMetadata(rowNumber) }
      
      if (item?.Inconsistencia == '1')
        meta.cssClasses = (meta.cssClasses ? meta.cssClasses + ' ' : '') + 'row-error'
      
      return meta
    }
  }

}