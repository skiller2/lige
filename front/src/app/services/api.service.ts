import { inject, Injectable, Injector, InputSignal, LOCALE_ID } from '@angular/core';
import { _HttpClient } from '@delon/theme';
import { ResponseDescuentos, ResponseJSON } from '../shared/schemas/ResponseJSON';
import { Observable, catchError, defer, filter, map, of, tap, throwError } from 'rxjs';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { formatDate, formatNumber } from '@angular/common';
import { ExternalResource, Formatters, Column, Editors } from '@slickgrid-universal/common';
import { AngularUtilService, Formatter, GridOption } from 'angular-slickgrid';
import { ExcelExportService } from '@slickgrid-universal/excel-export';
import { HttpContext } from '@angular/common/http';
import { ALLOW_ANONYMOUS, DA_SERVICE_TOKEN } from '@delon/auth';
import { DEFAULT_DECIMAL_MARKER, DEFAULT_THOUSAND_SEPARATOR } from '../app.config.defaults';
import { I18NService } from '@core';
import { FieldTree, ValidationError } from '@angular/forms/signals';
import { SILENT_NOTIFICATION_ERROR } from '../../context-tokens';
import { toLogin } from '../core/net/helper';
import { MsgApiModalService } from '../shared/msg-api-modal/msg-api-modal.service';
import { AngularRowDetailView } from '@slickgrid-universal/angular-row-detail-plugin';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private http = inject(_HttpClient)
  private locale = inject(LOCALE_ID)
  private decimal_mark = inject(DEFAULT_DECIMAL_MARKER)
  private thousand_sep = inject(DEFAULT_THOUSAND_SEPARATOR)
  private notification = inject(NzNotificationService);

  processCBUFile(files: never[], fechaDesde: Date, banco_id: number): Observable<unknown> {
    return this.http.post<ResponseJSON<any>>('api/liquidaciones/banco/procesacbu', { files, fechaDesde, banco_id }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }
  addAsistenciaPeriodo(anio: number, mes: number, ObjetivoId: number) {
    return this.http.post<ResponseJSON<any>>('api/asistencia/periodo/inicio', { anio, mes, ObjetivoId }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }
  endAsistenciaPeriodo(anio: number, mes: number, ObjetivoId: number) {
    return this.http.post<ResponseJSON<any>>('api/asistencia/periodo/fin', { anio, mes, ObjetivoId }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  processInsurance(anio: number, mes: number) {
    return this.http.post<ResponseJSON<any>>('api/seguros/updateSeguros', { anio, mes }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }


  getTipoMovimientoById(TipoMovimiento: string) {
    return this.http.get(`/api/liquidaciones/tipo_movimiento_by_id/${TipoMovimiento}`).pipe(
      //      map(res => res.data.list.map((row: { tipo_movimiento_id: any; des_movimiento: any; }) => ( { value: row.tipo_movimiento_id, label: row.des_movimiento } ))),
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getTipoMovimiento(TipoMovimiento: string) {
    return this.http.get(`/api/liquidaciones/tipo_movimiento/${TipoMovimiento}`).pipe(
      //      map(res => res.data.list.map((row: { tipo_movimiento_id: any; des_movimiento: any; }) => ( { value: row.tipo_movimiento_id, label: row.des_movimiento } ))),
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getImportacionesAnteriores(anio: number, mes: number) {
    return this.http.get(`/api/liquidaciones/importaciones_anteriores/${anio}/${mes}`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }



  getArchivosAnteriores(id: number, TipoSearch: string, keyField: string, TableSearch: string) {
    return this.http.get(`/api/file-upload/archivos_anteriores/${id}/${TipoSearch}/${keyField}/${TableSearch}`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getArchivoAnterior(id: number) {
    return this.http.get(`/api/file-upload/archivo_anterior/${id}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getSelectTipoinFile() {
    return this.http.get(`/api/file-upload/select_tipo_in_file`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getOptionsForLicenciaDrawer() {
    return this.http.get(`/api/carga-licencia/sepaga_getOptions`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getImportacionesTelefoniaAnteriores(anio: number, mes: number) {
    return this.http.get(`/api/telefonia/importaciones_anteriores/${anio}/${mes}`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getImportacionesDescuentosAnteriores(anio: number, mes: number) {
    return this.http.get(`/api/gestion-descuentos/importaciones_anteriores/${anio}/${mes}`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getImportacionesImporteVentaVigilanciaAnteriores(anio: number, mes: number, DocumentoTipoCodigo: string) {
    return this.http.get(`/api/importe-venta-vigilancia/importaciones_anteriores/${anio}/${mes}/${DocumentoTipoCodigo}`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getTipoCuenta() {
    return this.http.get(`/api/liquidaciones/tipo_cuenta`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }



  isMobile(): boolean {
    return (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent))
  }

  getDefaultGridOptions(container: string, detailViewRowCount: number, xlsService: ExcelExportService | ExternalResource, utilService: AngularUtilService, parent: any, viewComponent: any): GridOption {
    return {
      asyncEditorLoading: false,
      autoEdit: false,
      autoCommitEdit: false,
      //    presets: { columns: [{ columnId: '', width: 0 }]},
      autoResize: {
        autoHeight: false,
        container,
        rightPadding: 1,    // defaults to 0
        bottomPadding: 45,  // defaults to 20
        //minHeight: 550,     // defaults to 180
        //minWidth: 250,      // defaults to 300
        //sidePadding: 10,
        //bottomPadding: 10
        resizeDetection: 'container',
      },

      enableAutoResize: true,
      forceFitColumns: true, // Las columnas siempre ocupan el ancho del grid
      // gridAutosizeColsMode: GridAutosizeColsMode.fitColsToViewport,

      contextMenu: {
        autoAdjustDrop: true,
        autoAlignSide: true,
        hideCloseButton: true,
        hideClearAllGrouping: false,
        hideCollapseAllGroups: false,
        hideCommandSection: false,
        hideCopyCellValueCommand: false,
        hideExpandAllGroups: false,
        hideExportCsvCommand: false,
        //        hideCommands: [],
        hideExportExcelCommand: false,
        hideExportTextDelimitedCommand: true,
        hideMenuOnScroll: true,
        hideOptionSection: false,
        iconCollapseAllGroupsCommand: 'fa fa-compress mdi mdi-arrow-collapse',
        iconExpandAllGroupsCommand: 'fa fa-expand mdi mdi-arrow-expand',
        iconClearGroupingCommand: 'fa fa-times mdi mdi-close',
        iconCopyCellValueCommand: 'fa fa-clone mdi mdi-content-copy',
        iconExportCsvCommand: 'fa fa-download mdi mdi-download',
        iconExportExcelCommand: 'fa fa-file-excel-o mdi mdi-file-excel-outline',
        iconExportTextDelimitedCommand: 'fa fa-download mdi mdi-download',
        showBulletWhenIconMissing: true,
      },
      headerMenu: {
        autoAlign: true,
        autoAlignOffset: 4,
        minWidth: 140,
        iconClearFilterCommand: 'fa fa-filter mdi mdi mdi-filter-remove-outline',
        iconClearSortCommand: 'fa fa-unsorted mdi mdi-swap-vertical',
        iconFreezeColumns: 'fa fa-thumb-tack mdi mdi-pin-outline',
        iconSortAscCommand: 'fa fa-sort-amount-asc mdi mdi-flip-v mdi-sort-ascending',
        iconSortDescCommand: 'fa fa-sort-amount-desc mdi mdi-flip-v mdi-sort-descending',
        iconColumnHideCommand: 'fa fa-times mdi mdi-close',
        iconColumnResizeByContentCommand: 'fa fa-arrows-h mdi mdi-arrow-expand-horizontal',
        hideColumnResizeByContentCommand: false,
        hideColumnHideCommand: false,
        hideClearFilterCommand: false,
        hideClearSortCommand: false,
        hideFreezeColumnsCommand: true,
        hideSortCommands: false
      },
      gridMenu: {
        iconCssClass: 'fa fa-bars mdi mdi-menu',
        iconClearAllFiltersCommand: 'fa fa-filter mdi mdi-filter-remove-outline',
        iconClearAllSortingCommand: 'fa fa-unsorted mdi mdi-swap-vertical',
        iconClearFrozenColumnsCommand: 'fa fa-times mdi mdi-pin-off-outline',
        iconExportCsvCommand: 'fa fa-download mdi mdi-download',
        iconExportExcelCommand: 'fa fa-file-excel-o mdi mdi-file-excel-outline',
        iconExportTextDelimitedCommand: 'fa fa-download mdi mdi-download',
        iconRefreshDatasetCommand: 'fa fa-refresh mdi mdi-sync',
        iconToggleFilterCommand: 'fa fa-random mdi mdi-flip-vertical',
        iconTogglePreHeaderCommand: 'fa fa-random mdi mdi-flip-vertical',
      },
      rowHeight: 28,
      //    headerRowHeight: 45,
      //    rowHeight: 45, // increase row height so that the ng-select fits in the cell
      //    autoHeight: true,    
      editable: false,
      enableCellMenu: false, // No se usa; activo devuelve el foco a la celda clickeada antes y salta el scroll
      enableCellNavigation: true,
      //    enableAutoResize: true,
      enableColumnPicker: true,
      //enableExcelCopyBuffer: true,
      enableExcelExport: true,
      externalResources: [xlsService as ExternalResource, AngularRowDetailView],

      //enableTranslate: true,
      //i18n: I18NService,


      enableAutoTooltip: true,
      enableFiltering: false,
      //enableRowSelection: true,  //Se elimina en slickgrid 10
      enableSelection: true,   //Proximo cambio
      enableGrouping: true,
      selectionOptions: {   //Se elimina en slickgrid 10
        selectActiveRow: true
      },
      enableRowDetailView: true,
      rowDetailView: {
        // optionally change the column index position of the icon (defaults to 0)
        //columnIndexPosition: 0,

        // We can load the "process" asynchronously in 2 different ways (httpClient OR even Promise)
        process: (item: any) => { return new Promise((resolve) => { setTimeout(() => { resolve(item) }, 0) }) },
        //process: (item:any) => item,
        // process: (item) => this.http.get(`api/item/${item.id}`),

        // load only once and reuse the same item detail without calling process method
        loadOnce: true,

        // limit expanded row to only 1 at a time
        singleRowExpand: false,

        // false by default, clicking anywhere on the row will open the detail view
        // when set to false, only the "+" icon would open the row detail
        // if you use editor or cell navigation you would want this flag set to false (default)
        useRowClick: true,

        // how many grid rows do we want to use for the row detail panel (this is only set once and will be used for all row detail)
        // also note that the detail view adds an extra 1 row for padding purposes
        // so if you choose 4 panelRows, the display will in fact use 5 rows
        panelRows: detailViewRowCount,

        // you can override the logic for showing (or not) the expand icon
        // for example, display the expand icon only on every 2nd row
        // expandableOverride: (row: number, dataContext: any) => (dataContext.rowId % 2 === 1),

        // Preload View Component
        //preloadComponent: RowDetailPreloadComponent,
        //preloadComponent: RowPreloadDetailComponent,

        // View Component to load when row detail data is ready
        viewComponent: viewComponent,

        // Optionally pass your Parent Component reference to your Child Component (row detail component)
        //        parent: parent,

        parentRef: parent
      },

      //    autoFitColumnsOnFirstLoad: true,
      enableAsyncPostRender: true, // for the Angular PostRenderer, don't forget to enable it
      asyncPostRenderDelay: 0,    // also make sure to remove any delay to render it

      params: {
        angularUtilService: utilService // provide the service to all at once (Editor, Filter, AsyncPostRender)
      },
      //showCustomFooter: true, // display some metrics in the bottom custom footer
      customFooterOptions: {
        // optionally display some text on the left footer container
        //leftFooterText: 'Prueba',
        //hideTotalItemCount: true,
        hideLastUpdateTimestamp: true,
        hideRowSelectionCount: true,
        metricTexts: {},
        //rightFooterText:'fin'

      },
      excelExportOptions: {
        exportWithFormatter: true
      },
      formatterOptions: { decimalSeparator: this.decimal_mark as "." | ",", thousandSeparator: this.thousand_sep as "." | "," | "" | " " }
    };




  }

  getPersonaMonotributo(year: number, month: number, personalId: number) {
    if (personalId == 0) return of([])

    return this.http.get<ResponseJSON<any[]>>(`api/personal/monotributo/${personalId}/${year}/${month}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }


  get(url: string) {
    return this.http.get<any>(url).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  customDateTimeFormatter: Formatter<any> = (_row: number, _cell: number, value: any) => {
    //TODO: Debe tomar el dato desde el navegador.
    return formatDate(value, 'dd/MM/yyyy hh:mm', this.locale)
  };

  getCols(url: string) {
    return this.http.get<any>(url).pipe(
      map((res: any) => {
        const mapped = res.data.map((col: any) => {
          col.editor = { model: Editors['text'] }

          if (String(col.formatter) == 'collectionFormatter')
            col.formatter = Formatters['collection']

          if (String(col.formatter) == 'complexObject')
            col.formatter = Formatters['complexObject']

          if (col.type == 'dateTime') {
            // col.formatter = Formatters['dateTimeShortEuro']
            col.formatter = this.customDateTimeFormatter
            col.editor = { model: Editors['date'] }
            col.cssClass = 'text-right'
            //col.params.parseDateAsUtc = true
          } else if (col.type == 'date') {
            col.saveOutputType = 'dateUtc'
            col.formatter = Formatters['dateEuro']
            col.editor = { model: Editors['date'] }
            col.cssClass = 'text-right'
            col.maxWidth = 80
            //col.minWidth = 100
            col.width = 90
          } else if (String(col.type) == 'currency' || String(col.type) == 'money') {
            col.formatter = Formatters['currency']
            col.type = 'float'
            col.params = { ...col.params, maxDecimal: 2, minDecimal: 2 }
            col.cssClass = 'text-right'
            col.editor = { model: Editors['float'], decimal: 2, valueStep: 1, minValue: 0, maxValue: 100000000 }
            col.exportWithFormatter = false
          } else if (String(col.type) == 'float' || String(col.type) == 'decimal') {
            col.formatter = Formatters['decimal'],
              col.params = { ...col.params, maxDecimal: 2, minDecimal: 0 }
            col.editor = { model: Editors['float'], decimal: 2, valueStep: 1, minValue: 0, maxValue: 100000000 }
            col.type = 'float'
            col.cssClass = 'text-right'
            col.exportWithFormatter = false

          } else if (col.type == 'number') {
            col.formatter = Formatters['decimal']
            col.params = { ...col.params, maxDecimal: 4, minDecimal: 0 }
            col.cssClass = col.cssClass ?? 'text-right'
            col.exportWithFormatter = false
          } else if (col.type == 'object')
            col.type = 'object'

          if (col.editable == false) {
            delete col.editor
          }

          return col
        });
        return res.data
      }),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }


  getAdelantos(year: number, month: number, personalID: string) {
    if (!month && !year) {
      return of([]);
    }
    if (personalID == "") personalID = "0"
    return this.http.get<ResponseJSON<any[]>>(`api/adelantos/${personalID}/${year}/${month}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getPersonaResponsables(personalID: number, year: number, month: number) {
    if (!personalID || !month || !year) {
      return of([]);
    }
    return this.http.get<ResponseJSON<any[]>>(`api/personal/responsables/${personalID}/${year}/${month}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getPersonaSitRevista(personalID: number, year: number, month: number) {
    if (!personalID || !month || !year) {
      return of([]);
    }
    return this.http.get<ResponseJSON<any[]>>(`api/personal/sitrevista/${personalID}/${year}/${month}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getValidateCuit(cuit: any) {
    return this.http.get(`/api/acceso-bot/validatecuit/${cuit}`,
      {}, { context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
        map((res: any) => res.data)
      )
  }

  getValidateRecibo(recibo: any, cuit: any) {
    return this.http.get(`/api/acceso-bot/validaterecibo/${recibo}/${cuit}`, {}, { context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: any) => res.data)
    );
  }

  getValidateCBU(cbu: any, cuit: any, encTelNro: any) {
    return this.http.get(`/api/acceso-bot/validatecbu/${cbu}/${cuit}/${encTelNro}`, {}, { context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: any) => res.data)
    )
  }

  getValidateEncoded(encTelNro: any) {
    return this.http.get(`/api/acceso-bot/validateencoded/${encTelNro}`, {}, { context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: any) => res.data)
    )
  }

  sendMessage(dst: string, msg: string) {

    return this.http.post<ResponseJSON<any>>(`mess/api/personal/sendmsg`, { dst, msg }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  sendChatMessageAgent(message: string, chatId: string, data?:any): Observable<unknown> {
    return this.http.post<ResponseJSON<any>>(`mess/api/chatbot/chatagent`, { message, chatId, data }).pipe(
      //tap((res: ResponseJSON<any>) => this.response(res)),
      map((res: any) => res.data)
    )
  }


  getChatBotMsgs(chatId: string): Observable<any> {

    return this.http.get('mess/api/chatbot/chatagent/' + chatId,
      {},{ context: new HttpContext().set(SILENT_NOTIFICATION_ERROR, true) }).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of([]))

    )
  }


  getChatBotConversaciones(): Observable<any> {
    return this.http.get<ResponseJSON<any>>('mess/api/chatbot/conversaciones').pipe(
      map(res => res.data)
    )
  }

  getChatBotConversacionMensajes(chatId: string, ultimoId: number, inicio: number | null): Observable<any> {
    return this.http.get(`mess/api/chatbot/conversaciones/${encodeURIComponent(chatId)}`,
      { ultimoId, inicio: inicio ?? '' }, { context: new HttpContext().set(SILENT_NOTIFICATION_ERROR, true) }).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of(null))
    )
  }

  getChatBotAgents(): Observable<any> {
    return this.http.get<ResponseJSON<any>>('mess/api/chatbot/agents').pipe(
      map(res => res.data)
    )
  }

  setChatBotAgents(agents: any[], deletedCodes: string[], iaPromptHash: string, iaToolsHash: string): Observable<any> {
    return this.http.post<ResponseJSON<any>>('mess/api/chatbot/agents', { agents, deletedCodes, iaPromptHash, iaToolsHash }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
      map(res => res.data)
    )
  }



  reiniciaChat(chatId: string): Observable<unknown> {
    return this.http.post<ResponseJSON<any>>(`mess/api/chatbot/reinicia`, { chatId }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }




  getIdentCode(identData: string, encTelNro: string): Observable<unknown> {
    return this.http.get<ResponseJSON<any>>(`mess/api/personal/ident`, { identData, encTelNro }, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  genIdentCode(data: string): Observable<unknown> {
    return this.http.get<ResponseJSON<any>>(`mess/api/personal/encode`, { data }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }


  getLiquidaciones(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('api/liquidaciones/list', parameter).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getLiquidacionesBanco(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('api/liquidaciones/banco/list', parameter).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getMovimientosBanco(filters: any) {

    const parameter = filters
    return this.http.post<ResponseJSON<any>>('api/liquidaciones/banco/listMovimientos', parameter).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getLiquidacionesBancoAyudaAsistencial(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('api/liquidaciones/banco/listAyudaAsistencial', parameter).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getDescuentosMonotributo(filters: any) {
    const parameter = filters

    return this.http.post<ResponseJSON<any>>('/api/impuestos_afip/list', parameter).pipe(
      map((res: any) => res.data),
      catchError(() => of([]))
    );

  }

  getPersonasResponsable(filters: any) {
    const parameter = filters

    return this.http.post<ResponseJSON<any>>('/api/asistencia/personalxresp/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getPersonasResponsableDesc(filters: any) {
    const parameter = filters

    return this.http.post<ResponseJSON<any>>('/api/asistencia/personalxrespdesc/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }


  getPersonasAdelanto(filters: any) {
    const parameter = filters

    return this.http.post<ResponseJSON<any>>('/api/adelantos/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getPersonalCategoriaPendiente(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/categorias/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }
  getObjetivosPendAsis(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/objetivos-pendasis/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getListObjetivoCarga(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/lista-permisocarga/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getListCargaLicencia(filters: any, anio: any, mes: any) {
    const parameter = { filters, anio, mes }
    return this.http.post<ResponseJSON<any>>('/api/carga-licencia/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getListSeguros(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/seguros/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getListImporteVentaVigilancia(options: any, anio: any, mes: any) {
    const parameter = { options, anio, mes }
    return this.http.post<ResponseJSON<any>>('/api/importe-venta-vigilancia/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }


  getListCargaLicenciaHistory(filters: any, anio: any, mes: any, personalId: any) {

    const parameter = { filters, anio, mes, personalId }
    return this.http.post<ResponseJSON<any>>('/api/carga-licencia/listHistory', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );


  }


  getListListaTablasBloqueadas() {
    return this.http.post<ResponseJSON<any>>('/api/evento-log/listtablasbloqueadas').pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );


  }

  getListCursosHistory(filters: any, anio: any, mes: any, CursoHabilitacionId: any, CentroCapacitacionSedeId: any) {
    const parameter = { filters, anio, mes, CursoHabilitacionId, CentroCapacitacionSedeId }
    return this.http.post<ResponseJSON<any>>('/api/curso/listHistory', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  getListInstitucionesHistory(filters: any, CentroCapacitacionId: any) {

    const parameter = { filters, CentroCapacitacionId }
    return this.http.post<ResponseJSON<any>>('/api/instituciones/listHistory', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );


  }

  getListGrupoActividadGrupos(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/grupo-actividad/listGrupos', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );


  }

  getListCargaContratoHistory(filters: any, anio: any, mes: any, ObjetivoId: any, ClienteElementoDependienteId: any, ClienteId: any) {

    const parameter = { filters, anio, mes, ObjetivoId, ClienteElementoDependienteId, ClienteId }
    return this.http.post<ResponseJSON<any>>('/api/objetivos/listHistoryContrato', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getListCargaGrupoActividadHistory(filters: any, anio: any, mes: any, ObjetivoId: any, ClienteElementoDependienteId: any, ClienteId: any) {

    const parameter = { filters, anio, mes, ObjetivoId, ClienteElementoDependienteId, ClienteId }
    return this.http.post<ResponseJSON<any>>('/api/objetivos/listHistoryGrupoActividad', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  getListCargaDomicilioHistory(filters: any, anio: any, mes: any, ObjetivoId: any, ClienteElementoDependienteId: any, ClienteId: any) {

    const parameter = { filters, anio, mes, ObjetivoId, ClienteElementoDependienteId, ClienteId }
    return this.http.post<ResponseJSON<any>>('/api/objetivos/listHistoryDomicilio', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }


  getListHorasLicencia(filters: any, anio: any, mes: any) {
    const parameter = { filters, anio, mes }
    return this.http.post<ResponseJSON<any>>('/api/carga-licencia/listhoras', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  setchangehours(gridDataInsert: any) {
    return this.http.post<ResponseJSON<any>>('/api/carga-licencia/changehours', gridDataInsert).pipe(
      //tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getDocumentos(options: any) {
    if (!options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro para visualizar los datos.`);
      return of([]);
    }
    const parameter = { options }
    return this.http.post<ResponseJSON<any>>('/api/documento/list', parameter).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  getFacturacion(options: any) {
    const parameter = { options }
    return this.http.post<ResponseJSON<any>>('/api/facturacion/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  setAgregarRegistros(gridDataInsert: any, periodo: any) {
    const parameter = [periodo, gridDataInsert]
    this.notification.success('Respuesta', `Inicio insercion `);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/add', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  addDescuentoCargaManualPersonal(gridDataInsert: any, anio: number, mes: number, descuentoId: number, CuentaTipoCodigo: string) {
    const parameter = { anio, mes, gridDataInsert, descuentoId, CuentaTipoCodigo }
    this.notification.success('Respuesta', `Iniciando proceso `);

    return this.http.post<ResponseJSON<any>>('/api/gestion-descuentos/addDescuentoCargaManualPersonal', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  addDescuentoCargaManualObjetivo(gridDataInsert: any, periodo: any, descuentoId: any) {
    const parameter = [periodo, gridDataInsert, descuentoId]
    this.notification.success('Respuesta', `Iniciando proceso `);

    return this.http.post<ResponseJSON<any>>('/api/gestion-descuentos/addDescuentoCargaManualObjetivo', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setDeleteImportacion(deleteId: any, anio: number, mes: number) {
    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/delete', { deleteId, anio, mes }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }


  setDeleteMovimiento(row: any) {
    const parameter = {
      persona_id: row.persona_id,
      banco_id: row.banco_id,
      envio_nro: row.envio_nro,
      tipocuenta_id: row.tipocuenta_id

    }

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/deleteMovimiento', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setCambiarCategorias(filters: any) {
    const parameter = filters
    this.notification.success('Respuesta', `Inicio cambio de categoría`);

    return this.http.post<ResponseJSON<any>>('/api/categorias/cambiarCategorias', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }



  setmovimientosAutomaticos(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Carga Mov Automatico`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/movimientosAutomaticos', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  setingresoPorAsistencia(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Ingreso por Asistencia`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/ingresoPorAsistencia', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setCompensaGeneralCoordinador(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Compensación`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/compensaGeneralCoordinador', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setingresoPorCustodia(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Ingreso por Custodia`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/ingresoPorCustodia', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  setingresoPorAsistenciaAdministrativosArt42(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Ingreso por Licencias`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/ingresoPorAsistenciaAdministrativosArt42', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setingresosCoordinadorDeCuenta(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Ingreso coordinador de cuenta`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/ingresosCoordinadorDeCuenta', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  generaDescuentoRetiros(anio: number, mes: number) {

    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio Descuento Retiros`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/descuento-retiros', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  setdescuentoPorDeudaAnterior(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio descuentos por deduda anterior`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/descuentoPorDeudaAnterior', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setdescuentos(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio descuentos`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/descuentos', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setmovimientoAcreditacionEnCuenta(anio: number, mes: number) {
    const parameter = { anio, mes }
    this.notification.success('Respuesta', `Inicio movimiento Acreditacion En Cuenta`);

    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/movimientoAcreditacionEnCuenta', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  generaRecibos(anio: number, mes: number, fechaRecibo: Date) {
    const isUnique = false
    const parameter = { anio, mes, isUnique, fechaRecibo }

    this.notification.success('Respuesta', `Inicio generación de recibos`);

    return this.http.post<ResponseJSON<any>>('/api/recibos/generar', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  generaReciboUnico(anio: number, mes: number, personalId: number) {
    let isUnique = true
    const parameter = { anio, mes, personalId:[personalId], isUnique }
    this.notification.success('Respuesta', `Inicio generación de recibo Unico`);

    return this.http.post<ResponseJSON<any>>('/api/recibos/generarunico', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  generaRecibosEspeciales(anio: number, mes: number, fechaRecibo: Date,personalId: number[]) {
    const parameter = { anio, mes, fechaRecibo, personalId }
    this.notification.success('Respuesta', `Inicio generación de recibo Especiales`);

    return this.http.post<ResponseJSON<any>>('/api/recibos/generarespeciales', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  confirmaMovimientosBanco(selectedPeriod: any, banco_id?: number) {
    this.notification.success('Respuesta', `Inicio confirmación de movimientos bancarios`);
    const parameter = { selectedPeriod, banco_id }
    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/confirmaMovimientosBanco', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  getResumenArchivoBanco(parameter: { anio: number, mes: number, options: any, BancoId: number, tabIndex: number }) {
    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/banco/intercambio/resumen', parameter).pipe(
      map((res: ResponseJSON<any>) => res.data)
    )
  }

  eliminaMovimientosBanco(banco_id: number) {
    const parameter = { banco_id }
    return this.http.post<ResponseJSON<any>>('/api/liquidaciones/elimina/banco', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )

  }
  //PRODUCTOS
  onchangecellPrecioProducto(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/productos/changecell', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  deleteProductos(obj: any) {
    return this.http.post<ResponseJSON<any>>(`/api/productos/delete`, obj).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  onchangecellProducto(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/productos/changecell-producto', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  deleteProducto(ProductoCodigo: any) {
    return this.http.delete<ResponseJSON<any>>(`/api/productos/delete-producto/${ProductoCodigo}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  getImportacionesPreciosProductosAnteriores(anio: number, mes: number) {
    return this.http.get(`/api/productos/importaciones_anteriores/${anio}/${mes}`).pipe(
      map((res: any) => res.data.list),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  onchangecellGrupoActividadGrupo(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/grupo-actividad/changecellgrupo', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))

    )

  }


  onchangecellGrupoActividadResponsables(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/grupo-actividad/changecellresponsable', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))

    )

  }

  onchangecellvalorHora(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/valor-hora/changecellvalorHora', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))

    )

  }

  deleteValorHora(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/valor-hora/delete', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  onchangecellGrupoActividadObjetivos(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/grupo-actividad/changecellObjetivos', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))

    )

  }

  onchangecellGrupoActividadPersonal(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/grupo-actividad/changecellPersonal', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))

    )

  }

  onchangecellSede(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/instituciones/setSede', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))

    )

  }

  onchangecellSMVM(params: any) {

    return this.http.post<ResponseJSON<any>>('/api/salario-minimo-vital-movil/onchangecell', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  deleteSMVM(SalarioMinimoVitalMovilId: any) {
    const parameter = { SalarioMinimoVitalMovilId: SalarioMinimoVitalMovilId }
    return this.http.delete<ResponseJSON<any>>(`/api/salario-minimo-vital-movil/delete/${SalarioMinimoVitalMovilId}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  getUltimoPeriodoSMVM() {
    return this.http.get<ResponseJSON<any>>('/api/salario-minimo-vital-movil/ultimo-periodo').pipe(
      map((res: ResponseJSON<any>) => res.data ? new Date(res.data) : null),
      catchError(() => of(null))
    );
  }


  getDescuentoByPeriodo(year: number, month: number, personaIdRel: number): Observable<ResponseDescuentos> {
    const emptyResponse: ResponseDescuentos = { RegistrosConComprobantes: 0, RegistrosSinComprobantes: 0, Registros: [] };
    if (!month || !year) {
      return of(emptyResponse);
    }
    const path = `/api/impuestos_afip/${year}/${month}/${personaIdRel}`;
    return this.http.get<ResponseJSON<ResponseDescuentos>>(path).pipe(
      map((res: any) => res.data),
      catchError(() => of(emptyResponse))
    );
  }

  /** Cuántos monotributos entrarían en la solicitud de pago, para confirmar antes de ejecutarla. */
  previoSolicitudPagoPatagonia(anio: number, mes: number, options: any) {
    const parameter = { anio, mes, options }

    return this.http.post<ResponseJSON<any>>('/api/impuestos_afip/patagonia/solicitud_pago/previo', parameter).pipe(
      map((res: ResponseJSON<any>) => res.data),
    )
  }

  enviarSolicitudPagoPatagonia(anio: number, mes: number, options: any) {
    const parameter = { anio, mes, options }
    this.notification.success('Respuesta', `Inicio solicitud de pago al Banco Patagonia`);

    return this.http.post<ResponseJSON<any>>('/api/impuestos_afip/patagonia/solicitud_pago', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
      map((res: ResponseJSON<any>) => res.data),
    )
  }

  consultarEstadoPagoPatagonia(anio: number, mes: number) {
    const parameter = { anio, mes }

    return this.http.post<ResponseJSON<any>>('/api/impuestos_afip/patagonia/estado_pago', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.responseApiExterna(res)),
      map((res: ResponseJSON<any>) => res.data),
    )
  }

  obtenerComprobanteMonotributo(anio: number, mes: number, PersonalId: number) {
    const parameter = { anio, mes, PersonalId }

    return this.http.post<ResponseJSON<any>>('/api/impuestos_afip/comprobante_monotributo', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
      map((res: ResponseJSON<any>) => res.data),
    )
  }

  /**
   * Procesa un chunk de comprobantes pendientes (como máximo `limite`), sin los PersonalId de
   * `excluir`. No notifica: la pantalla repite la llamada y avisa una sola vez al terminar.
   */
  obtenerComprobantesPendientes(anio: number, mes: number, limite: number, excluir: number[]) {
    const parameter = { anio, mes, limite, excluir }

    return this.http.post<ResponseJSON<any>>('/api/impuestos_afip/comprobantes_pendientes', parameter).pipe(
      map((res: ResponseJSON<any>) => res.data),
    )
  }

  getTelefonos(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/telefonia/list', params).pipe(
      map((res: any) => res.data),
      catchError(() => of([]))
    );
  }

  setImpuestoTelefonia(params: any) {
    return this.http.post<ResponseJSON<any>>(`api/telefonia/set-impuesto`, params)
      .pipe(
        tap((res: ResponseJSON<any>) => this.response(res)),
      );
  }

  getMessInfo() {
    const path = `/mess/api/chatbot/status`;
    return this.http.get(path).pipe(
      map((res: any) => res.data)
    );
  }

  getMessInfoDb() {
    const path = `/mess/api/info/dbstatus`;
    return this.http.get(path).pipe(
      map((res: any) => res.data)
    );
  }

  getChatBotDelay() {
    const path = `/mess/api/chatbot/delay`;
    return this.http.get(path).pipe(
      map((res: any) => res.data)
    );
  }

  setChatBotDelay(ms: number) {
    return this.http.post<ResponseJSON<any>>(`/mess/api/chatbot/delay`, { ms }).pipe(tap((res: ResponseJSON<any>) => this.response(res)));
  }

  addAdelanto(adelanto: { PersonalId: string; monto: number, anio: number, mes: number }) {
    return this.http.post<ResponseJSON<any>>(`api/adelantos`, adelanto).pipe(tap((res: ResponseJSON<any>) => this.response(res)));
  }

  confirmarStockEfecto(payload: any, tipo: string) {// 'I' | 'M' | 'T'
    let url = ''
    switch (tipo) {
      case 'I':
        url = "api/movimiento-stock/confirmarIngreso"
        break;
      case 'M':
        url = "api/movimiento-stock/confirmar"
        break;
      case 'T':
        url = "api/movimiento-stock/confirmarIntermediario"
        break;
      default:
        return of(null);
    }
    return this.http.post<ResponseJSON<any>>(url, payload).pipe(tap((res: ResponseJSON<any>) => this.response(res)));
  }

  // Guardado del form de modificar efecto. La notificación sale sola vía response() (usa res.msg).
  guardarEfectoForm(payload: any) {
    return this.http.post<ResponseJSON<any>>('api/efecto/formulario/modificacion', payload).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  altaEfecto(payload: any) {
    return this.http.post<ResponseJSON<any>>('api/efecto/formulario/altaefecto', payload).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  altaEfectoIndividual(payload: any) {
    return this.http.post<ResponseJSON<any>>('api/efecto/formulario/altaefectoindividual', payload).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  eliminarEfectoForm(payload: any) {
    return this.http.post<ResponseJSON<any>>('api/efecto/formulario/eliminar', payload).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  delAdelanto(adelanto: { PersonalId: string; monto: number, anio: number, mes: number }) {
    return this.http
      .delete<ResponseJSON<any>>(`api/adelantos/${adelanto.PersonalId}`, adelanto)
      .pipe(tap((res: ResponseJSON<any>) => this.response(res)));
  }

  /**
   * Como response(), pero si falló alguna de las llamadas a la API externa que informa
   * data.msgapi no notifica: el interceptor ya muestra el modal con el detalle.
   */
  responseApiExterna(res: ResponseJSON<any>) {
    if (MsgApiModalService.conError(MsgApiModalService.llamadas(res))) return
    this.response(res)
  }

  response(res: ResponseJSON<any>) {
    let tiempoConsido = ''
    if (res.ms)
      tiempoConsido = `<BR> Tiempo consumido ${formatNumber(Number(res.ms) / 1000, this.locale, '1.2-2')} segundos`
    this.notification.success('Respuesta', `${res.msg} ${tiempoConsido}`);
  }

  getHorasFacturacion(anio: number, mes: number, ClienteId: number, ClienteElementoDependienteId: number) {
    const path = `/api/asistencia/horasFacturacion/${anio}/${mes}/${ClienteId}/${ClienteElementoDependienteId}`;
    return this.http.get(path).pipe(
      map((res: any) => res.data)
    );
  }

  setHorasFacturacion(anio: number, mes: number, ObjetivoId: number, TotalHoraA: number, TotalHoraB: number, Observaciones: string) {
    return this.http.post<ResponseJSON<any>>('api/asistencia/horasFacturacion', { anio, mes, ObjetivoId, TotalHoraA, TotalHoraB, Observaciones }).pipe(map(res => res.data))
  }

  addAsistencia(asistencia: any) {
    return this.http.post<ResponseJSON<any>>(`api/asistencia/agregarasistencia`, asistencia).pipe(map(res => res.data));
  }

  eliminaCargaGrilla(anio: number, mes: number, ObjetivoId: number) {
    return this.http.post<ResponseJSON<any>>(`api/asistencia/eliminargrilla`, { anio, mes, ObjetivoId }).pipe(tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  eliminaGrillaPersona(anio: number, mes: number, ObjetivoId: number, PersonalId: number) {
    return this.http.post<ResponseJSON<any>>(`api/asistencia/eliminarpersona`, { anio, mes, ObjetivoId, PersonalId }).pipe(tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  validaGrilla(anio: number, mes: number, ObjetivoId: number) {
    return this.http.post<ResponseJSON<any>>(`api/asistencia/validargrilla`, { anio, mes, ObjetivoId }).pipe(tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  //CONFIGURACIONES
  setRecibo(parameter: any) {
    return this.http.post<ResponseJSON<any>>('/api/recibos/config', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getValuesRecibo(prev: boolean) {
    let parameter = ""
    return this.http.get<ResponseJSON<any>>(`/api/recibos/config/${prev}`, parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    )
  }

  setNovedad(parameter: any) {
    return this.http.post<ResponseJSON<any>>('/api/novedades/config', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getValuesNovedad(prev: boolean) {
    let parameter = ""
    return this.http.get<ResponseJSON<any>>(`/api/novedades/config/${prev}`, parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    )
  }

  setComprobanteStock(parameter: any) {
    return this.http.post<ResponseJSON<any>>('/api/movimiento-stock/config', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getValuesComprobanteStock(prev: boolean) {
    let parameter = ""
    return this.http.get<ResponseJSON<any>>(`/api/movimiento-stock/config/${prev}`, parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    )
  }

  //
  getFacturas(ComprobanteNro: any, FacturacionCodigo: string[]) {

    return this.http.get<ResponseJSON<any>>(`/api/facturacion/facturas/${ComprobanteNro}/${FacturacionCodigo}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),

    )

  }

  saveFacturacion(formValue: any, rowSelected: any) {
    let parameter = [formValue, rowSelected]
    return this.http.post<ResponseJSON<any>>('/api/facturacion/save', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getLicenciaAuditoria(PersonalId: number, PersonalLicenciaId: number) {
    if (!PersonalId || !PersonalLicenciaId) return of(null);
    return this.http.get<ResponseJSON<any>>(`/api/carga-licencia/datos-auditoria/${PersonalId}/${PersonalLicenciaId}`).pipe(
      map(res => res.data),
      catchError(() => of(null))
    );
  }

  getLicencia(anio: number, mes: number, PersonalId: number, PersonalLicenciaId: number) {

    return this.http.get<ResponseJSON<any>>(`/api/carga-licencia/${anio}/${mes}/${PersonalId}/${PersonalLicenciaId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),

    )

  }

  getEstudio(PersonalId: number, PersonalEstudioId: number) {

    return this.http.get<ResponseJSON<any>>(`/api/estudio/${PersonalId}/${PersonalEstudioId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),

    )

  }

  getPolizaSeguro(PolizaSeguroNroPoliza: string, PolizaSeguroNroEndoso: string, CompaniaSeguroId: number, TipoSeguroCodigo: string) {

    return this.http.get<ResponseJSON<any>>(`/api/seguros/poliza/${PolizaSeguroNroPoliza}/${PolizaSeguroNroEndoso}/${CompaniaSeguroId}/${TipoSeguroCodigo}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),

    )

  }

  getAccesoBot(PersonalId: number) {

    return this.http.get<ResponseJSON<any>>(`/api/acceso-bot/${PersonalId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),

    )

  }


  getAccesoBotDNI(PersonalId: number) {

    return this.http.get<ResponseJSON<any>>(`/api/acceso-bot/dni/${PersonalId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),

    )

  }

  getUrlTest(url: any): Observable<Blob> {


    return this.http.get(`/api/acceso-bot/downloadImagenDni/${url}`, {
      responseType: 'blob',
    }).pipe(
      tap(() => { }),
      catchError((error) => {
        return throwError(() => new Error("No se pudo descargar el archivo"));
      })
    );
  }

  setLicencia(vals: any) {
    return this.http.post<ResponseJSON<any>>(`/api/carga-licencia`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )

  }

  deleteLicencia(vals: any) {
    return this.http.delete<ResponseJSON<any>>(`/api/carga-licencia`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )

  }

  deleteEstudio(vals: any) {

    return this.http.post<ResponseJSON<any>>(`/api/estudio/delete`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  deleteCurso(vals: any) {
    return this.http.delete<ResponseJSON<any>>(`/api/curso`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  deleteCliente(ClienteId: number) {
    return this.http.delete<ResponseJSON<any>>(`/api/clientes/${ClienteId}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  deleteAccess(PersonalId: any) {
    return this.http.delete<ResponseJSON<any>>(`/api/acceso-bot/${PersonalId}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }



  deleteObjetivos(vals: any) {
    return this.http.delete<ResponseJSON<any>>(`/api/objetivos`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  deleteGrupoActividadGrupo(vals: any) {
    return this.http.delete<ResponseJSON<any>>(`/api/grupo-actividad/grupo`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  deleteSede(CentroCapacitacionId: any, CentroCapacitacionSedeId: any) {
    let vals = [CentroCapacitacionId, CentroCapacitacionSedeId]
    return this.http.delete<ResponseJSON<any>>(`/api/instituciones/deletesede`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  deleteGrupoActividadResponsables(GrupoActividadJerarquicoId: any, GrupoActividadId: any) {

    let vals = [GrupoActividadJerarquicoId, GrupoActividadId]
    return this.http.delete<ResponseJSON<any>>(`/api/grupo-actividad/responsables`, vals).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }


  deleteArchivosEstudios(deleteId: any) {
    const parameter = [deleteId]

    return this.http.delete<ResponseJSON<any>>('/api/estudio/deleteArchivo', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  deleteDocumento(deleteId: number, tableSearch: string) {
    const parameter: any[] = [deleteId, tableSearch]

    return this.http.delete<ResponseJSON<any>>('/api/file-upload/delete', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  setPersonalAndGroupDelete(userId: any, ObjetivoId: any) {
    let parameter = { userId, ObjetivoId }
    return this.http.post<ResponseJSON<any>>('/api/personalobjetivo/setPersonalAndGroupDelete', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }
  setPersonaAndGroup(userId: any, ObjetivoId: any) {
    let parameter = { userId, ObjetivoId }
    return this.http.post<ResponseJSON<any>>('/api/personalobjetivo/setPersonaAndGroup', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  getValuePersona(objetivo: number) {
    return this.http.get<ResponseJSON<any>>(`/api/personalobjetivo/getpersonal/${objetivo}`).pipe(
      map((res: { data: any; }) => res.data.recordsArray),
      catchError(() => of([])),

    )
  }

  getValueObjetivo(user: number) {
    return this.http.get<ResponseJSON<any>>(`/api/personalobjetivo/getObjetivo/${user}`).pipe(
      map((res: { data: any; }) => res.data.recordsArray),
      catchError(() => of([])),

    )
  }

  downloadReciboPrueba(parameter: any) {

    return this.http.post<ResponseJSON<any>>('/api/recibos/prueba', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )

  }

  addObjCustodia(custodia: any) {
    return this.http.post<ResponseJSON<any>>('/api/custodia/add', custodia).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateObjCustodia(custodia: any, custodiaId: any) {
    return this.http.post<ResponseJSON<any>>(`/api/custodia/update/${custodiaId}`, custodia).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  addCliente(cliente: any) {
    return this.http.post<ResponseJSON<any>>('/api/clientes/add', cliente).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  addParametroVenta(parametroVenta: any) {
    return this.http.post<ResponseJSON<any>>('/api/parametros-venta/add', parametroVenta).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateParametroVenta(parametroVenta: any) {
    return this.http.post<ResponseJSON<any>>('/api/parametros-venta/update', parametroVenta).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }



  addObjetivo(objetivo: any) {
    return this.http.post<ResponseJSON<any>>('/api/objetivos/add', objetivo).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  addNovedad(novedad: any) {
    return this.http.post<ResponseJSON<any>>('/api/novedades/add', novedad).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateCliente(cliente: any, ClienteId: any) {
    return this.http.post<ResponseJSON<any>>(`/api/clientes/update/${ClienteId}`, cliente).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateAccess(parameters: any) {
    return this.http.post<ResponseJSON<any>>(`/api/acceso-bot`, parameters).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  addAccessBot(parameters: any) {
    return this.http.post<ResponseJSON<any>>('/api/acceso-bot/add', parameters).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateObjetivo(objetivo: any, ObjetivoId: any) {
    return this.http.post<ResponseJSON<any>>(`/api/objetivos/update/${ObjetivoId}`, objetivo).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateNovedad(novedad: any, NovedadCodigo: any) {
    return this.http.post<ResponseJSON<any>>(`/api/novedades/update/${NovedadCodigo}`, novedad).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  deleteNovedad(NovedadCodigo: any, ObjetivoId: any) {
    const parameter = { NovedadCodigo, ObjetivoId }
    return this.http.delete<ResponseJSON<any>>(`/api/novedades/delete/${NovedadCodigo}`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  ayudaAsistencialRechazar(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/ayuda-asistencial/rechazar`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  ayudaAsistencialAprobar(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/ayuda-asistencial/aprobar`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateRowAyudaAsistencial(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/ayuda-asistencial/updaterow`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  ayudaAsistencialAddCuota(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/ayuda-asistencial/addcuota`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  //addAyudaAsistencial(parameter: any) {
  //  return this.http.post<ResponseJSON<any>>(`api/ayuda-asistencial/addpres`, parameter).pipe(map(res => res.data));
  //}

  addAyudaAsistencial(parameter: any) {
    return this.http.post<ResponseJSON<any>>(`/api/ayuda-asistencial/addpres`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  updateAyudaAsistencial(parameter: any) {
    return this.http.post<ResponseJSON<any>>(`/api/ayuda-asistencial/updpres`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }


  getAyudaAsitencialByPersonalId(Periodo: any, personalId: any, DescuentoId: any) {
    if (personalId == 0) return of([])
    return this.http.post<ResponseJSON<any>>(`api/ayuda-asistencial/personal`, { Periodo, personalId }).pipe(map(res => res.data));
  }

  setEstado(parameter: any) {
    return this.http.post<ResponseJSON<any>>('/api/custodia/setestado', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  addPersonal(parameter: any) {
    return this.http.post<ResponseJSON<any>>('/api/personal/add', parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  updatePersonal(id: number, parameter: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/update/${id}`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  getListaObjetivoCustodia(options: any, periodo: Date) {
    if (!periodo && !options.filtros.length) {
      this.notification.error('Error', `No se encontraron datos porque no ha ingresado un filtro. Por favor, ingrese al menos un filtro o un período.`);
      return of([]);
    }
    return this.http
      .post<ResponseJSON<any>>(`api/custodia/list`, { options, periodo })
      .pipe(
        map(res => res.data),
        catchError(() => of([]))
      );
  }

  setSitRevista(PersonalId: number, values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/setsitrevista/${PersonalId}`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  getResponsablesListByPersonalId(personalId: number) {
    if (!personalId) {
      return of([]);
    }
    return this.http.get<ResponseJSON<any[]>>(`api/personal/responsableslist/${personalId}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  setCategoria(personalId: number, values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/setcategoria/${personalId}`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setGrupoActividadPersonal(PersonalId: number, values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/setgrupactividad/${PersonalId}`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setPersonalBanco(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/cuentas-bancarias/setbanco`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  addDocumento(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/documento/add`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  updateDocumento(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/documento/update`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  addExencion(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/exenciones/add`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  updateExencion(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/exenciones/update`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  getDescuentosPersonal(options: any, anio: number, mes: number) {
    if (!anio && !mes && !options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro o un período.`);
      return of([]);
    }
    return this.http.post<ResponseJSON<any>>(`api/gestion-descuentos/list/personal`, { options, anio, mes })
      .pipe(
        map(res => res.data),
        catchError(() => of([]))
      );
  }

  getDescuentosObjetivos(options: any, anio: number, mes: number) {
    if (!anio && !mes && !options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro o un período.`);
      return of([]);
    } return this.http.post<ResponseJSON<any>>(`api/gestion-descuentos/list/objetivos`, { options, anio, mes })
      .pipe(
        map(res => res.data),
        catchError(() => of([]))
      );
  }

  setValorFacturacion(anio: number, mes: number, ObjetivoId: number, ImporteHoraA: number, ImporteHoraB: number, TotalHoraA: number, TotalHoraB: number, Observaciones: string, ComprobanteNumero: string) {
    return this.http.post<ResponseJSON<any>>('api/importe-venta-vigilancia/valorFacturacion', { anio, mes, ObjetivoId, ImporteHoraA, ImporteHoraB, TotalHoraA, TotalHoraB, Observaciones, ComprobanteNumero }).pipe(map(res => res.data))
  }

  importXLSImporteVenta(files: any, anio: number, mes: number) {
    const parameter = { files, anio, mes }
    return this.http.post<ResponseJSON<any>>(`api/importe-venta-vigilancia/import-xls`, parameter)
      .pipe(
        tap((res: ResponseJSON<any>) => this.response(res)),
      );

  }

  importXLSImporteVentaTelefonia(files: any, anio: number, mes: number, fecha: Date, totaldeclarado: number, simulacion: boolean, PrestadoraValorId: number | null) {
    const parameter = { files, anio, mes, fecha, totaldeclarado, simulacion, PrestadoraValorId }
    return this.http.post<ResponseJSON<any>>(`api/telefonia/import-xls-telefonia`, parameter)
      .pipe(
        tap((res: ResponseJSON<any>) => this.response(res)),
      );
  }

  importXLSImporteVentaDescuentos(files: any, anio: number, mes: number, fecha: Date, DescuentoId: any, tableName: any, CuentaTipoCodigo: string) {
    const parameter = { files, anio, mes, fecha, DescuentoId, tableName, CuentaTipoCodigo }
    return this.http.post<ResponseJSON<any>>(`api/gestion-descuentos/import-xls-descuentos`, parameter)
      .pipe(
        tap((res: ResponseJSON<any>) => this.response(res)),
      );

  }

  importXLSImporteVentaProductoPrecios(files: any, anio: number, mes: number, ProductoCodigo: string) {
    const parameter = { files, anio, mes, ProductoCodigo }
    return this.http.post<ResponseJSON<any>>(`api/productos/import-xls-precios`, parameter)
      .pipe(
        tap((res: ResponseJSON<any>) => this.response(res)),
      );

  }

  getDescuentosPrepaga(options: any, anio: number, mes: number) {
    if (!anio && !mes) return of([]);
    return this.http.post<ResponseJSON<any>>(`api/gestion-descuentos/list/prepaga`, { options, anio, mes })
      .pipe(
        map(res => res.data),
        catchError(() => of([]))
      );
  }

  getDescuentosStock(options: any, anio: number, mes: number) {
    if (!anio && !mes) return of([]);
    return this.http.post<ResponseJSON<any>>(`api/gestion-descuentos/list/prepaga`, { options, anio, mes })
      .pipe(
        map(res => res.data),
        catchError(() => of([]))
      );
  }

  getListEstudios(filters: any) {
    if (!filters.options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro para visualizar los datos.`);
      return of([]);
    }
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/estudio/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  getListAyudaAsistencialCuotas(anio: number, mes: number, filters: any) {
    if ((anio <= 0 || mes <= 0) && !filters.options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro o un período.`);
      return of([]);
    }
    return this.http.post<ResponseJSON<any>>('/api/ayuda-asistencial/cuotas', { filters, anio, mes }).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  getListPolizaSeguro(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/seguros/list-poliza', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  getListPolizaPersonalSeguro(filters: any) {
    if (!filters.options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro para visualizar los datos.`);
      return of([]);
    }
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/seguros/list-personal-seguro', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }


  getListInstituciones(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/instituciones/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }


  setEstudio(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/estudio/setestudio`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setCursos(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/curso/setcurso`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }


  setInstituciones(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/instituciones/setinstitucion`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setPolizaSeguro(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/seguros/setpoliza`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  deletePolizaSeguro(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/seguros/deletepoliza`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setInstitucionesSedes(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/instituciones/setsede`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setListCursos(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/curso/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }


  getListParametrosVenta(filters: any, periodo: any) {

    return this.http.post<ResponseJSON<any>>('/api/parametros-venta/list', { filters, periodo }).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }


  getListPrecioEfectos(filters: any) {

    return this.http.post<ResponseJSON<any>>('/api/precio-efectos/list', { filters }).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }


  modificarValorPrecioEfecto(precio: any) {

    return this.http.post<ResponseJSON<any>>('/api/precio-efectos/modificar-valor', precio);
  }

  getListOrdenesVenta(options: any) {

    return this.http.post<ResponseJSON<any>>('/api/orden-venta/list-ordenes', { options }).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({ total: 0, list: [] }))
    );
  }

  // Con NroOrdenVenta se pide una orden puntual del período; en cero, la última. Con Plantilla
  // se ignoran las órdenes del período y el detalle sale del modelo de los meses anteriores.
  getListOrdenVenta(ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number, NroOrdenVenta = 0, Plantilla = false) {

    return this.http.post<ResponseJSON<any>>('/api/orden-venta/list', { ClienteId, ClienteElementoDependienteId, anio, mes, NroOrdenVenta, Plantilla }).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({ total: 0, list: [] }))
    );
  }

  getOrdenVentaCabecera(ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number) {

    return this.http.get<ResponseJSON<any>>(`/api/orden-venta/cabecera/${ClienteId}/${ClienteElementoDependienteId}/${anio}/${mes}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({}))
    );
  }

  getOrdenVenta(NroOrdenVenta: number) {
    return this.http.get<ResponseJSON<any>>(`/api/orden-venta/${NroOrdenVenta}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({ total: 0, list: [] }))
    );
  }

  getPlantillaOrdenVenta(ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number) {
    return this.http.get<ResponseJSON<any>>(`/api/orden-venta/plantilla/${ClienteId}/${ClienteElementoDependienteId}/${anio}/${mes}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({ total: 0, list: [] }))
    );
  }

  setOrdenVenta(ordenVenta: any) {
    return this.http.post<ResponseJSON<any>>('/api/orden-venta/save', ordenVenta).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setOrdenVentaEstado(NroOrdenVenta:number,EstadoOrdenVentaCodigo:string,ClienteId:number,ClienteElementoDependienteId:number) {
    return this.http.post<ResponseJSON<any>>('/api/orden-venta/estado', {NroOrdenVenta,EstadoOrdenVentaCodigo,ClienteId,ClienteElementoDependienteId}).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  setOrdenVentaMasiva(ordenVentaMasiva: any) {
    return this.http.post<ResponseJSON<any>>('/api/orden-venta/masiva', ordenVentaMasiva).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  // Las órdenes seleccionadas pasan a estado cancelado
  anularOrdenesVenta(NroOrdenVentas: number[]) {

    return this.http.post<ResponseJSON<any>>('/api/orden-venta/anular', { NroOrdenVentas }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  // Registro Asistencia funciona sin login: sus llamadas van con ALLOW_ANONYMOUS, como las de init/ident

  // Configuración del registro de asistencia (ParametroGeneral ROSTR y UBICA)
  getConfiguracionRegistroAsistencia() {
    return this.http.get<ResponseJSON<any>>('/api/registro-asistencia/configuracion', {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: { data: any; }) => res.data)
    );
  }

  // Dónde se registra la asistencia (Objetivo / Custodia)
  getTiposLugarRegistroAsistencia() {
    return this.http.get<ResponseJSON<any>>('/api/registro-asistencia/tipos-lugar', {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: { data: any; }) => res.data),
      // Sin opciones el combo queda vacío: el error se deja en la consola para poder diagnosticarlo
      catchError((error) => {
        console.error('No se pudieron leer los tipos de lugar del registro de asistencia', error)
        return of([])
      })
    );
  }

  // Confirmación de la asistencia de la persona reconocida, con el objetivo o la custodia elegidos
  confirmarRegistroAsistencia(confirmacion: any) {
    return this.http.post<ResponseJSON<any>>('/api/registro-asistencia/confirmar', confirmacion, {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) });
  }

  // Anula (borra) una asistencia recién confirmada
  anularRegistroAsistencia(RegistroAsistenciaCodigo: number) {
    return this.http.post<ResponseJSON<any>>('/api/registro-asistencia/anular', { RegistroAsistenciaCodigo }, {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) });
  }

  // Marcado de asistencia por reconocimiento facial: foto (data URL JPEG) y ubicación del dispositivo
  marcarRegistroAsistencia(marcado: { foto: string, ubicacion: any }) {
    return this.http.post<ResponseJSON<any>>('/api/registro-asistencia/marcar', marcado, {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: { data: any; }) => res.data)
    );
  }

  // Verificación facial del agente de asistencia (mess): valida el enlace (encTelNro) al abrir la pantalla
  getVerificacionAsistencia(encTelNro: string) {
    return this.http.get<ResponseJSON<any>>(`/api/registro-asistencia/verificacion/${encodeURIComponent(encTelNro)}`, {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: { data: any; }) => res.data)
    );
  }

  // Verificación facial del agente de asistencia: foto (data URL JPEG) y ubicación del dispositivo
  verificarRegistroAsistencia(verificacion: { encTelNro: string, foto: string, ubicacion: any }) {
    return this.http.post<ResponseJSON<any>>('/api/registro-asistencia/verificar', verificacion, {}, { observe: 'body', context: new HttpContext().set(ALLOW_ANONYMOUS, true) }).pipe(
      map((res: { data: any; }) => res.data)
    );
  }

  // Consulta de registros de asistencia (con login, a diferencia del marcado)
  getListRegistrosAsistencia(parameters: any) {
    return this.http.post<ResponseJSON<any>>('/api/registro-asistencia/list', parameters).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  // Inicia el cálculo de los vectores faciales de las fotos del personal (Registro Asistencia)
  iniciarCalculoVectoresFaciales() {
    return this.http.post<ResponseJSON<any>>('/api/registro-asistencia/vectores-faciales/calcular', {});
  }

  getListParametrosGenerales(options: any) {

    return this.http.post<ResponseJSON<any>>('/api/parametro-general/list', { options }).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({ total: 0, list: [] }))
    );
  }

  getParametroGeneral(ParametroGeneralCodigo: string) {
    return this.http.get<ResponseJSON<any>>(`/api/parametro-general/${encodeURIComponent(ParametroGeneralCodigo)}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({}))
    );
  }

  // Alta indica si el código es nuevo: el código es la clave y lo carga el usuario
  setParametroGeneral(parametroGeneral: any, Alta: boolean) {
    return this.http.post<ResponseJSON<any>>('/api/parametro-general/save', { ...parametroGeneral, Alta });
  }

  deleteParametroGeneral(ParametroGeneralCodigo: string) {

    return this.http.post<ResponseJSON<any>>('/api/parametro-general/baja', { ParametroGeneralCodigo });
  }

  getPrecioProductoOrdenVenta(ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number, ProductoCodigo: string) {

    return this.http.get<ResponseJSON<any>>(`/api/orden-venta/precio/${ClienteId}/${ClienteElementoDependienteId}/${anio}/${mes}/${ProductoCodigo}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of({ ImporteUnitario: null }))
    );
  }

  // Administradores
  setListAdministradores(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/administradores/list', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  setListAdministradoresClientes(filters: any) {
    const parameter = filters
    return this.http.post<ResponseJSON<any>>('/api/administradores/list-clientes', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  addAdministrador(administrador: any) {
    return this.http.post<ResponseJSON<any>>('/api/administradores/add', administrador).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateAdministrador(administrador: any) {
    return this.http.post<ResponseJSON<any>>('/api/administradores/update', administrador).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  deleteAdministrador(administradorId: number) {
    return this.http.delete<ResponseJSON<any>>(`/api/administradores/delete/${administradorId}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  unsubscribeCBUs(PersonalId: number) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/unsubscribe/cbu`, { PersonalId }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  addDescuento(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/gestion-descuentos/add`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  jobGenCuotasOtroDescuento(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/gestion-descuentos/job-genera-otro-descuento-cuotas`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  jobGenCuotasDescuento(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/gestion-descuentos/job-genera-descuento-cuotas`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateDescuento(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/gestion-descuentos/update`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  cancellationPersonalOtroDescuento(params: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/gestion-descuentos/cancellation/personal/`, params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  cancellationObjetivoDescuento(params: any) {
    return this.http.post<ResponseJSON<any>>(`/api/gestion-descuentos/cancellation/objetivo/`, params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  getDescuentosImportacionDetalle(DocumentoId: number) {
    if (!DocumentoId) {
      return of([]);
    }
    return this.http.get<ResponseJSON<any>>(`api/gestion-descuentos/importacion_detalle/${DocumentoId}`).pipe(
      map((res: { data: any; }) => { return res.data.list }),
      catchError(() => of([]))
    );
  }

  deletedImportDescuento(DocumentoId: number, tableForSearch: string) {
    if (!DocumentoId && !tableForSearch.length) {
      return of(null);
    }
    return this.http.delete<ResponseJSON<any>>(`api/gestion-descuentos/import/${DocumentoId}/${tableForSearch}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  addPersonalActa(personalId: number, acta: any) {
    return this.http.post<ResponseJSON<any>>(`/api/personal/acta/add/${personalId}`, acta).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  getActas(parameters: any) {
    const { options } = parameters
    if (!options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro para visualizar los datos.`);
      return of([]);
    }
    return this.http.post<ResponseJSON<any>>('/api/actas/list', parameters).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );
  }

  addActa(parameters: any) {
    return this.http.post<ResponseJSON<any>>('/api/actas/add', parameters).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateActa(parameters: any) {
    return this.http.post<ResponseJSON<any>>(`/api/actas/edit`, parameters).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  deleteActa(deleteId: number) {
    const parameter = [deleteId]
    return this.http.delete<ResponseJSON<any>>(`/api/actas/delete`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getListEventoLog(options: any) {
    return this.http.post<ResponseJSON<any>>(`api/evento-log/list`, { options }).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  excepcionesAsistenciaAprobar(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/excepciones-asistencia/aprobar`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  excepcionesAsistenciaRechazar(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/excepciones-asistencia/rechazar`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  excepcionesAsistenciaPendiente(parameter: any,) {
    return this.http.post<ResponseJSON<any>>(`/api/excepciones-asistencia/pendiente`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  getProvinciasOptions(): Observable<any> {
    return this.http.get<ResponseJSON<any>>(`api/domicilio/provincias/options`).pipe(
      map(res => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getLocalidadesOptions(): Observable<any> {
    return this.http.get<ResponseJSON<any>>(`api/domicilio/localidades/options`).pipe(
      map(res => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  getBarriosOptions(): Observable<any> {
    return this.http.get<ResponseJSON<any>>(`api/domicilio/barrios/options`).pipe(
      map(res => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  addPersonalHabiltacion(params: any) {
    return this.http.post<ResponseJSON<any>>('api/habilitaciones/add', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updatePersonalHabiltacionesNecesarias(params: any) {
    return this.http.post<ResponseJSON<any>>('api/habilitaciones/necesarias/update', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  addGestionHabilitacion(params: any) {
    return this.http.post<ResponseJSON<any>>('api/habilitaciones/gestion/add', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateGestionHabilitacion(params: any) {
    return this.http.post<ResponseJSON<any>>('api/habilitaciones/gestion/update', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  deleteGestionHabilitacion(PersonalId: any, PersonalHabilitacionId: any, LugarHabilitacionId: any, Codigo: any) {
    const params = { PersonalId, PersonalHabilitacionId, LugarHabilitacionId, Codigo }
    return this.http.delete<ResponseJSON<any>>(`/api/habilitaciones/gestion/delete`, params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateHabilitacionNecesaria(params: any) {
    return this.http.post<ResponseJSON<any>>('api/habilitaciones/necesaria/update', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res.data)),
    )
  }

  // Nuevos métodos para autorizar/rechazar múltiples condiciones de venta
  autorizarParametroVentaMultiple(condiciones: any[]) {
    return this.http.post<ResponseJSON<any>>(`api/parametros-venta/autorizar-multiple`, { condiciones }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of({ status: 'error' }))
    )
  }

  rechazarParametroVentaMultiple(condiciones: any[]) {
    return this.http.post<ResponseJSON<any>>(`api/parametros-venta/rechazar-multiple`, { condiciones }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of({ status: 'error' }))
    )
  }

  updHabilitacionNecesaria(anio: number, mes: number) {
    return this.http
      .post<ResponseJSON<any>>(`api/habilitaciones/update-hab-necesaria`, { anio, mes })
      .pipe(
        tap((res: ResponseJSON<any>) => this.response(res)),

        //catchError(() => of([]))
      );
  }

  getMensajeHoras(tipoHoras: string, ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number): Observable<string> {
    if (!ClienteId || !ClienteElementoDependienteId || !anio || !mes) return of('Debe completar Objetivo y Período');
    return this.http.get<ResponseJSON<any>>(`api/parametros-venta/mensaje-horas/${tipoHoras}/${ClienteId}/${ClienteElementoDependienteId}/${anio}/${mes}`).pipe(
      map((res: ResponseJSON<any>) => res.data.mensaje),
      catchError((err) => {
        return of('Error al cargar el mensaje');
      })
    );
  }

  getObjetivoByCliEle(ClienteId: number, ClienteElementoDependienteId: number): Observable<any> {
    if (!ClienteId || !ClienteElementoDependienteId) return of({});
    return this.http.get<ResponseJSON<any>>(`api/parametros-venta/objetivo/${ClienteId}/${ClienteElementoDependienteId}`).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError((err) => {
        return of({});
      })
    );
  }

  getPrecioListaPrecios(ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number, ProductoCodigo: string): Observable<any> {
    //TODO: Cambiar por ObjetivoId
    if (!ClienteId || !ProductoCodigo) return of(null);
    return this.http.get<ResponseJSON<any>>(`api/parametros-venta/precio-lista/${ClienteId}/${anio}/${mes}/${ProductoCodigo}`).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError((err) => {
        return of(null);
      })
    );
  }

  getAvisos(): Observable<any[]> {
    return this.http.get(`/api/aviso`,
      {}, { context: new HttpContext().set(SILENT_NOTIFICATION_ERROR, true) }).pipe(
        map((res: ResponseJSON<any>) => res.data),
        catchError(() => of([]))
      )


    /*
    return this.http.get<ResponseJSON<any>>('api/aviso',{},{ context: new HttpContext().set(SILENT_NOTIFICATION_ERROR, true) }).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of([]))
    );
    */
  }

  marcarAvisoVisto(AvisoId: number): Observable<any> {
    return this.http.put<ResponseJSON<any>>('api/aviso/marcar-visto', { AvisoId }).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of(null))
    );
  }

  marcarTodosAvisosVistos(): Observable<any> {
    return this.http.put<ResponseJSON<any>>('api/aviso/marcar-todos-vistos', {}).pipe(
      map((res: ResponseJSON<any>) => res.data),
      catchError(() => of(null))
    );
  }

  ocultarAviso(AvisoId: number): Observable<any> {
    return this.http.put<ResponseJSON<any>>('api/aviso/ocultar', { AvisoId }).pipe(
      catchError(() => of(null))
    );
  }

  toSegments(path: string): (string | number)[] {
    return path
      .replace(/\[(\d+)\]/g, '.$1')   // brackets -> dots
      .split('.')
      .filter(Boolean)
      .map(s => (/^\d+$/.test(s) ? +s : s));
  }


  fieldTreeOfPath(
    root: FieldTree<Record<PropertyKey, unknown>>,
    path: string
  ): unknown /* Field */ {
    let node: any = root;
    for (const seg of this.toSegments(path)) {
      node = node?.[seg];
      if (node == null) return null;
    }
    return node;
  }


  formBackendErrors(
    root: any,
    backend: any[]
  ): ValidationError.WithOptionalFieldTree[] {

    if (!backend?.length) return [];
    return (backend ?? []).map((e) => {
      const field =
        e.fieldTree ? this.fieldTreeOfPath(root, e.fieldTree) : undefined;

      return {
        kind: e.kind ?? 'server',
        message: e.message,
        ...(field ? { fieldTree: field as any } : null),
      };
    });
  }
  private readonly tokenService = inject(DA_SERVICE_TOKEN);
  private injector = inject(Injector);

  async fastFetch<T>(url: string): Promise<T> {

    const res = await fetch(url, {
      headers: { token: this.tokenService.get()?.token ?? '' }
    });

    if (!res.ok) {

      if (res.status === 401 || res.status === 403) {
        toLogin(this.injector)
      }

      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    return res.json();
  }



  getValorHoraData(anio: number, mes: number, filters: any) {

    const parameter = { ...filters, anio, mes }

    return this.http.post<ResponseJSON<any>>('/api/valor-hora/data', parameter).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([]))
    );

  }

  aumentarValorHora(params: { anio: number, mes: number, tipo: string, valor: number, tipoAsociadoId: string | number }) {
    return this.http.post<ResponseJSON<any>>('/api/valor-hora/aumentar', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    );
  }

  getCuentasBancarias(filters: any) {

    if (!filters.options.filtros.length || !filters.periodo) {
      this.notification.warning('Advertencia', `Por favor, ingrese el periodo para visualizar los datos y al menos un filtro.`);
      return of([]);
    }
    const parameter = filters
    return this.http.post<ResponseJSON<any>>(`api/cuentas-bancarias/list`, parameter).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  getCuentasPendientesCBU(BancoId: number) {
    if (!BancoId) return of(null);
    return this.http.get<ResponseJSON<any>>(`api/cuentas-bancarias/pendientes/${BancoId}`).pipe(
      map((res: any) => res.data),
      catchError(() => of(null))
    );
  }

  importXLSCuentasBancarias(file: any, periodo: any, BancoId: number) {
    const parameter = { file, periodo, BancoId }
    return this.http.post<ResponseJSON<any>>(`api/cuentas-bancarias/import-xls`, parameter).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  addCuentasPendientes(values: any) {
    return this.http.post<ResponseJSON<any>>(`/api/cuentas-bancarias/add`, values).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  anularCuentasPendientes(cuentas: { PersonalId: number, PersonalBancoId: number }[]) {
    return this.http.post<ResponseJSON<any>>(`/api/cuentas-bancarias/anular-pendientes-masivamente`, { cuentas }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  anularCuentasPendientesPersonal(PersonalId: number) {
    return this.http.post<ResponseJSON<any>>(`/api/cuentas-bancarias/anular-pendientes-personal`, { PersonalId }).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    );
  }

  // INAES
  getINAESAltasBajas(parameters: any) {
    const { options } = parameters
    if (!options.filtros.length) {
      this.notification.warning('Advertencia', `Por favor, ingrese al menos un filtro para visualizar los datos.`);
      return of([]);
    }
    return this.http.post<ResponseJSON<any>>(`api/inaes/altas-bajas/list`, parameters).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  getINAESRecibos(parameters: any) {
    const { periodo } = parameters
    if (!periodo) {
      this.notification.warning('Advertencia', `Por favor, ingrese un periodo`);
      return of([]);
    }
    return this.http.post<ResponseJSON<any>>(`api/inaes/recibos/list`, parameters).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  getCUITsFromINAESFile(parameters: any) {
    return this.http.post<ResponseJSON<any>>(`api/inaes/cuits/from-file`, parameters).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  //Proveedores
  getProveedores(parameters: any) {
    return this.http.post<ResponseJSON<any>>(`api/proveedores/list`, parameters).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  addProveedor(proveedor: any) {
    return this.http.post<ResponseJSON<any>>('/api/proveedores/add', proveedor).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateProveedor(proveedor: any) {
    return this.http.post<ResponseJSON<any>>('/api/proveedores/update', proveedor).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  bajaProveedorInactivo(ProveedorId: number) {
    return this.http.get(`/api/proveedores/baja/${ProveedorId}`).pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    );
  }

  //Depositos
  getDepositos(parameters: any) {
    return this.http.post<ResponseJSON<any>>(`api/depositos/list`, parameters).pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  addDeposito(deposito: any) {
    return this.http.post<ResponseJSON<any>>('/api/depositos/add', deposito).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  updateDeposito(deposito: any) {
    return this.http.post<ResponseJSON<any>>('/api/depositos/update', deposito).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

  // bajaDepositoInactivo(DepositoId: number) {
  //   return this.http.get(`/api/depositos/baja/${DepositoId}`).pipe(
  //     map((res: any) => res.data),
  //     catchError((err, caught) => {

  //       return of([]);
  //     })
  //   );
  // }

  //Tipo Asociado
  getTipoAsociado(){
    return this.http.get<ResponseJSON<any>>('/api/tipo-asociado/options').pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    )
  }
  
  onchangecellTP(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/tipo-asociado/onchangecell', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  deleteTP(TipoAsociadoId: any) {
    const parameter = { TipoAsociadoId: TipoAsociadoId }
    return this.http.delete<ResponseJSON<any>>(`/api/tipo-asociado/delete/${TipoAsociadoId}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  //Categoria Personal
  getInactivoOptionsCP() {
    return this.http.get<ResponseJSON<any>>('/api/categoria-personal/inactivo/options').pipe(
      map((res: any) => res.data),
      catchError((err, caught) => {

        return of([]);
      })
    )
  }
  
  onchangecellCP(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/categoria-personal/onchangecell', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  deleteCP(CategoriaPersonalId: any, TipoAsociadoId:any) {
    return this.http.delete<ResponseJSON<any>>(`/api/categoria-personal/delete/${TipoAsociadoId}/${CategoriaPersonalId}`).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }

  getDescripcionAccionNormalizada(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/novedades/prompt/desc-acci', params).pipe(
      tap((res: ResponseJSON<any>) => this.response(res))
    )
  }
  
  getEstudioAuditoria(PersonalId: number, PersonalEstudioId: number) {
    return this.http.get<ResponseJSON<any>>(`/api/estudio/auditoria/${PersonalId}/${PersonalEstudioId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    )
  }

  getCursoAuditoria(CursoHabilitacionId: number) {
    return this.http.get<ResponseJSON<any>>(`/api/curso/auditoria/${CursoHabilitacionId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    )
  }

  getInstitucionAuditoria(CentroCapacitacionId: number) {
    return this.http.get<ResponseJSON<any>>(`/api/instituciones/auditoria/${CentroCapacitacionId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    )
  }

  getListEfectoByObjetivo(ObjetivoId: number|null) {
    if (!ObjetivoId) {
      this.notification.warning('Advertencia', `Por favor, ingrese un objetivo para visualizar los datos.`);
      return of([]);
    }
    return this.http.get<ResponseJSON<any>>(`/api/carga-efecto/getCargaEfectoObjetivo/${ObjetivoId}`).pipe(
      map((res: { data: any; }) => { return res.data }),
      catchError(() => of([]))
    );
  }

  getAtributosByEfecto(EfectoId: number) {
    if (!EfectoId) return of([]);
    return this.http.get<ResponseJSON<any>>(`api/carga-efecto/parametros/${EfectoId}`).pipe(
      map((res: { data: any; }) => res.data),
      catchError(() => of([])),
    );
  }

  getEfectosIndividualesByValorId(params: any) {
    return this.http.post<ResponseJSON<any>>('/api/carga-efecto/getEfectoIndividual', params)
    .pipe(
      map(res => res.data),
      catchError(() => of([]))
    );
  }

  addEfectoIndividual(form:any){
    return this.http.post<ResponseJSON<any>>('/api/carga-efecto/altaIndividual', form).pipe(
      tap((res: ResponseJSON<any>) => this.response(res)),
    )
  }

}

export function doOnSubscribe<T>(onSubscribe: () => void): (source: Observable<T>) => Observable<T> {
  return function inner(source: Observable<T>): Observable<T> {
    return defer(() => {
      onSubscribe();

      return source;
    });
  };
}
