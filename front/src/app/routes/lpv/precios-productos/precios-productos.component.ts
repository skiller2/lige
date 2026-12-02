import { CommonModule } from '@angular/common';
import { AngularGridInstance, AngularUtilService, Column, Formatters, Editors, GridOption, SlickGrid, OnEventArgs, SlickGlobalEditorLock, EditCommand, DateEditor, VanillaCalendarOption } from 'angular-slickgrid';
import { Calendar } from 'vanilla-calendar-pro';
import { SHARED_IMPORTS, listOptionsT } from '@shared';
import { ApiService } from '../../../../app/services/api.service';
import { ExcelExportService } from '@slickgrid-universal/excel-export';
import { CustomInputEditor } from '../../../shared/custom-grid-editor/custom-grid-editor.component';
import { RowDetailViewComponent } from '../../../../app/shared/row-detail-view/row-detail-view.component';
import { BehaviorSubject, catchError, debounceTime, firstValueFrom, map, of, switchMap, tap, timer } from 'rxjs';
import { SearchService } from '../../../../app/services/search.service';
import { FiltroBuilderComponent } from '../../../shared/filtro-builder/filtro-builder.component';
import { columnTotal, totalRecords } from "../../../shared/custom-search/custom-search"
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { SelectSearchComponent } from "../../../shared/select-search/select-search.component"
import { Component, signal, inject, computed, resource, viewChild } from '@angular/core';
import { EditorClienteComponent } from '../../../shared/editor-cliente/editor-cliente';
import { ProductosImportacionMasivaComponent } from '../productos-importacion-masiva/productos-importacion-masiva';
import { Selections } from '../../../shared/schemas/filtro';
import { PeriodoSelectComponent } from '../../../shared/periodo-select/periodo-select.component';
import { toSignal } from '@angular/core/rxjs-interop';
import { CustomFloatEditor } from '../../../shared/custom-float-grid-editor/custom-float-grid-editor.component';
import { ProductosComponent } from '../productos/productos';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-precios-productos',
  providers: [AngularUtilService],
  imports: [
    ...SHARED_IMPORTS,
    CommonModule,
    FiltroBuilderComponent,
    ProductosImportacionMasivaComponent,
    ProductosComponent
  ],
  templateUrl: './precios-productos.component.html',
  styleUrl: './precios-productos.component.less'
})
export class PreciosProductosComponent {


  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  private angularUtilService = inject(AngularUtilService)
  private readonly messageSrv = inject(NzMessageService);
  private notification = inject(NzNotificationService)
  private route = inject(ActivatedRoute);
  tab = toSignal(this.route.paramMap.pipe(map(p => p.get('tab') ?? '')), { initialValue: '' })
  // Solapa Productos: sus botones se muestran en la fila de arriba, en el lugar de los de precios
  productos = viewChild(ProductosComponent)
  columnDefinitions: Column[] = []
  itemAddActive = false
  precioVentaId = signal<{ codigo: string }[]>([])
  periodo = signal(new Date())
  anio = computed(() => this.periodo() ? this.periodo().getFullYear() : 0)
  mes = computed(() => this.periodo() ? this.periodo().getMonth() + 1 : 0)
  listOptions = signal<listOptionsT>({
    filtros: [],
    sort: null,
  })
  startFilters: Selections[] = []
  selectedRows = signal<number[]>([])
  loadingDel = signal(false)

  complexityLevelList = [true, false];
  angularGridEdit!: AngularGridInstance;
  gridOptionsEdit!: GridOption;

  tipoProducto = []
  detailViewRowCount = 1
  excelExportService = new ExcelExportService()
  rowLocked: boolean = false;

  refreshList() {
    this.gridData.reload()
  }

  columns = toSignal(
    this.apiService.getCols('/api/productos/cols-precios').pipe(
      switchMap(async (cols) => {
        const productos = await firstValueFrom(this.searchService.getProductos());
        return { cols, productos }
      }),
      map((data) => {
        let mapped = data.cols.map((col: Column) => {
          switch (col.id) {
            case 'ProductoCodigo':
              col.editor = {
                model: CustomInputEditor,
                collection: [],
                params: {
                  component: SelectSearchComponent,
                },
                alwaysSaveOnEnterKey: true,
                required: true
              }
              col.params = {
                collection: data.productos,
              }

              break
            case 'Cliente':
              col.editor = {
                model: CustomInputEditor,
                collection: [],
                params: {
                  component: EditorClienteComponent,
                },
                alwaysSaveOnEnterKey: true
              }
              col.params = {
                complexFieldLabel: 'Cliente.fullName',
              }
              // Ordena por Razón Social; los vacíos quedan siempre al final
              col.sortComparer = (a: any, b: any, dir: number = 1) => {
                if (!a?.fullName) return b?.fullName ? 1 : 0
                if (!b?.fullName) return -1
                return dir * a.fullName.localeCompare(b.fullName)
              }

              break
            case 'PeriodoDesdeAplica':
              col.formatter = Formatters['date']

              if (col.editor) {
                col.editor.onInstantiated = (instance: any) => {
                  const cal = instance as Calendar
                  const inputEl: HTMLInputElement = instance?.context.inputElement

                  cal.set({
                    type: 'month',
                  })

                  cal.onClickMonth =
                    (cal: Calendar, event) => {
                      const mm = String(cal.context.selectedMonth + 1).padStart(2, '0');
                      inputEl.value = `${cal.context.selectedYear}-${mm}-1`;
                      cal.hide()
                    }
                }
              }
              col.params = { dateFormat: 'MM/YYYY' }

              break
            case 'Importe':
              col.editor = {
                model: CustomFloatEditor,
                decimal: 2,
                minValue: 0,
                maxValue: 10000000,
                alwaysSaveOnEnterKey: true,
                required: true
              }
              break
            default:
              break;
          }
          return col
        });
        return mapped
      }))
    , { initialValue: [] as Column[] }
  )

  gridData = resource({
    params: () => ({ options: this.listOptions(), periodo: this.periodo() }),
    loader: async () => {
      const response = await firstValueFrom(this.searchService.getListaPrecioProductos({ options: this.listOptions(), anio: this.anio(), mes: this.mes() }));

      //Crea una fila vacia al final de la lista
      // El id de las filas es el ProductoPrecioId: la fila nueva usa el mayor + 1 para no repetirlo
      const newId = Math.max(0, ...response.list.map((r: any) => Number(r.id) || 0)) + 1
      response.list.push(
        {
          id: newId.toString(),
          ProductoPrecioId: null,
          ClienteFacturacionCUIT: null,
          Cliente: {},
          ProductoCodigo: '',
          Importe: null,
          PeriodoDesdeAplica: new Date(this.anio(), this.mes() - 1, 1, 0, 0, 0, 0),
        }
      )

      return response.list;
    },
    defaultValue: []
  });

  async ngOnInit() {

    this.gridOptionsEdit = this.apiService.getDefaultGridOptions('.gridContainer2', this.detailViewRowCount, this.excelExportService, this.angularUtilService, this, RowDetailViewComponent)

    this.gridOptionsEdit.enableRowDetailView = this.apiService.isMobile()
    this.gridOptionsEdit.showFooterRow = true
    this.gridOptionsEdit.createFooterRow = true
    this.gridOptionsEdit.editable = true
    this.gridOptionsEdit.autoEdit = true
    this.gridOptionsEdit.forceFitColumns = true
    // this.gridOptionsEdit.enableCheckboxSelector = true

    const dateToday = new Date();

    this.startFilters = [
      { index: 'desde', condition: 'AND', operator: '<=', value: dateToday, closeable: true },
      { index: 'hasta', condition: 'AND', operator: '>=', value: dateToday, closeable: true }]

    this.gridOptionsEdit.editCommandHandler = async (row: any, column: any, editCommand: EditCommand) => {
      //            let undoCommandArr:EditCommand[]=[]
      this.angularGridEdit.dataView.getItemMetadata = this.updateItemMetadata(this.angularGridEdit.dataView.getItemMetadata)
      this.angularGridEdit.slickGrid.invalidate();

      //Solo deja editar el importe de los productos ya creados
      if (row.ProductoPrecioId && column.id != 'Importe' && column.id != 'PeriodoDesdeAplica' && SlickGlobalEditorLock.cancelCurrentEdit()) {
        editCommand.undo();
        return
      }

      //Intento grabar si tiene error hago undo
      try {

        if (JSON.stringify(editCommand.serializedValue) === JSON.stringify(editCommand.prevSerializedValue)) return

        editCommand.execute()
        while (this.rowLocked) await firstValueFrom(timer(100));
        row = this.angularGridEdit.dataView.getItemById(row.id)

        const emptyRows = this.angularGridEdit.dataView.getItems().filter(item => {
          const rowComplete = !!item?.ProductoCodigo?.length
            && !!item?.PeriodoDesdeAplica
          // && item?.Importe != null

          return !item?.ProductoPrecioId && !rowComplete
        })

        if (emptyRows.length === 0) {
          this.addNewItem()
        } else if (emptyRows.length > 1) {
          emptyRows.slice(0, -1).forEach((item: any) => this.angularGridEdit.gridService.deleteItemById(item.id))
        }

        const rowComplete = !!row?.ProductoCodigo?.length && !!row?.PeriodoDesdeAplica && row?.Importe != null

        if (!rowComplete)
          return

        if (!row.dbid)
          this.rowLocked = true

        const response: any = await firstValueFrom(this.apiService.onchangecellPrecioProducto(row))

        if (response?.data?.action === 'I' && !row.ProductoPrecioId) {
          // Nuevo registro - asignar ProductoPrecioId desde backend
          row.ProductoPrecioId = response.data.ProductoPrecioId
          this.angularGridEdit.gridService.updateItemById(row.id, row)
        }

        this.angularGridEdit.slickGrid.setSelectedRows([])
        this.angularGridEdit.slickGrid.invalidate()
        
        // Recargar datos del servidor para sincronizar cambios
        this.gridData.reload()

        this.rowLocked = false
      } catch (e: any) {
        //Si tiene ProductoPrecioId volver a colocar el valor anterior, si no marcar en rojo el registro

        if (row.ProductoPrecioId) {
          const item = this.angularGridEdit.dataView.getItemById(row.id)
          if (editCommand && SlickGlobalEditorLock.cancelCurrentEdit()) {
            const fld = editCommand.editor.args.column.field
            editCommand.undo();
            item[fld] = editCommand.editor.args.item[fld]
          }
          this.angularGridEdit.gridService.updateItemById(row.id, item)
          this.messageSrv.error(e?.error?.message || 'Error al actualizar el registro')
        } else {
          //marcar el row en rojo - es un nuevo registro con error

          this.angularGridEdit.slickGrid.setSelectedRows([]);
          this.angularGridEdit.slickGrid.render();
          this.messageSrv.error(e?.error?.message || 'Error al crear el registro')
        }

        this.rowLocked = false
      }
    }
  }

  async addNewItem() {
    const newItem1 = this.createNewItem(1);
    this.angularGridEdit.gridService.addItem(newItem1, { position: 'bottom', highlightRow: false, scrollRowIntoView: false, triggerEvent: false })
    // this.angularGridEdit.slickGrid.setSelectedRows([this.angularGridEdit.dataView.getItems().length - 1]);

  }

  async selectNewItemRow() {
    const newRowIndex = this.angularGridEdit.dataView.getItems().length - 1
    if (newRowIndex < 0) return

    this.angularGridEdit.slickGrid.setSelectedRows([newRowIndex]);
    this.angularGridEdit.slickGrid.scrollRowIntoView(newRowIndex, false)
    this.angularGridEdit.slickGrid.setActiveCell(newRowIndex, 1)
    this.angularGridEdit.slickGrid.editActiveCell()
  }

  async deleteItem() {
    this.loadingDel.set(true)
    const registros = this.angularGridEdit.dataView.getAllSelectedItems().filter(
      (pro: any) => { return pro.ProductoPrecioId ? true : false }
    ).map((pro: any) => {
      return {
        ProductoPrecioId: pro.ProductoPrecioId,
      }
    })
    try {
      await firstValueFrom(this.apiService.deleteProductos({ list: registros, length: registros.length }))
      this.angularGridEdit.slickGrid.setSelectedRows([]);
      this.gridData.reload()
    } catch (error) {

    }
    this.loadingDel.set(false)
  }

  createNewItem(incrementIdByHowMany: number = 1) {
    const dataset = this.angularGridEdit.dataView.getItems();
    let highestId = 0;
    dataset.forEach((item: any) => {
      if (item.id > highestId) {
        highestId = item.id;
      }
    });
    const newId: number = Number(highestId) + incrementIdByHowMany;

    return {
      id: newId.toString(),
      ProductoPrecioId: null,
      ClienteFacturacionCUIT: null,
      Cliente: {},
      ProductoCodigo: '',
      Importe: null,
      PeriodoDesdeAplica: new Date(this.anio(), this.mes() - 1, 1, 0, 0, 0, 0),
    };
  }

  async angularGridReadyEdit(angularGrid: any) {
    this.angularGridEdit = angularGrid.detail
    this.angularGridEdit.dataView.onRowsChanged.subscribe((e, arg) => {
      totalRecords(this.angularGridEdit)
    })

    if (this.apiService.isMobile())
      this.angularGridEdit.gridService.hideColumnByIds([])

  }

  handleSelectedRowsChanged(e: any): void {
    const rows = e.detail.args.rows
    this.selectedRows.set(rows)
  }

  //Actualiza el CSS de las filas de la grilla
  updateItemMetadata(previousItemMetadata: any) {
    return (rowNumber: number) => {
      const item = this.angularGridEdit.dataView.getItem(rowNumber);
      let meta = {
        cssClasses: ''
      };
      if (typeof previousItemMetadata === 'object') {
        meta = previousItemMetadata(rowNumber);
      }

      const rowComplete = !!item?.ProductoCodigo?.length
        && !!item?.PeriodoDesdeAplica
        && item?.Importe != null

        const hasInput =  !!item?.ProductoCodigo?.length || item?.Importe != null

      if (!rowComplete && hasInput) {
        meta.cssClasses = 'element-add-no-complete'
      }
      else
        meta.cssClasses = ''

      return meta;
    };
  }

  handleOnBeforeEditCell(e: Event) {
    const { column, item, grid } = (<CustomEvent>e).detail.args

    if (!item.ProductoPrecioId)
      return true

    if (column.id == 'Importe' || column.id == 'PeriodoDesdeAplica') {
      if (!item.Cliente?.id) {
        // La grilla dispara onBeforeEditCell varias veces por clic: con nzKey se muestra un solo aviso
        this.notification.warning('Advertencia', 'No se puede modificar un registro cuyo Cliente está vacío', { nzKey: 'precio-sin-cliente' })
        e.stopImmediatePropagation();
        return false;
      }
      return true
    }

    e.stopImmediatePropagation();
    return false;
  }
}
