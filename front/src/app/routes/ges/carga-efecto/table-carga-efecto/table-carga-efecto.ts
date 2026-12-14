import { Component, inject, input, EventEmitter, Output, signal, resource } from '@angular/core';
import { SHARED_IMPORTS, listOptionsT } from '@shared';
import { firstValueFrom, } from 'rxjs';
import { ApiService } from '../../../../services/api.service';
import { NzAffixModule } from 'ng-zorro-antd/affix';
import { Column, AngularGridInstance, AngularUtilService, SlickGrid, GridOption, OnClickEventArgs } from 'angular-slickgrid';
import { ExcelExportService } from '@slickgrid-universal/excel-export';
import { CommonModule } from '@angular/common';
import { SearchService } from '../../../../services/search.service';
import { RowDetailViewComponent } from '../../../../shared/row-detail-view/row-detail-view.component';
import { SettingsService } from '@delon/theme';
import { columnTotal, totalRecords } from '../../../../shared/custom-search/custom-search';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { LoadingService } from '@delon/abc/loading';

@Component({
    selector: 'app-table-carga-efecto',
    imports: [SHARED_IMPORTS,
        CommonModule,
        NzAffixModule,
    ],
    providers: [AngularUtilService],
    templateUrl: './table-carga-efecto.html',
    styleUrl: './table-carga-efecto.less'
})
export class TableCargaEfectoComponent {

  private readonly route = inject(ActivatedRoute);
  private apiService = inject(ApiService)
//   private searchService = inject(SearchService)
//   private settingService = inject(SettingsService)
  private angularUtilService = inject(AngularUtilService)
  private readonly loadingSrv = inject(LoadingService)

  @Output()valueGridEvent = new EventEmitter();

  excelExportService = new ExcelExportService()
  angularGrid!: AngularGridInstance;
  gridObj!: SlickGrid;
  detailViewRowCount = 1
  gridOptions!: GridOption
  gridDataLen = 0
  
  dataAngularGrid:any

  ObjetivoId = input<number|null>(0);

  columns = toSignal(this.apiService.getCols('/api/efecto/cols'), { initialValue: [] as Column[] })
  gridData = resource({
    params: () => ({ ObjetivoId: this.ObjetivoId() }),
    loader: async ({ params }) => {
      let response:any = []
      this.loadingSrv.open({ type: 'spin', text: '' })
      try {
        const res = await firstValueFrom(this.apiService.getListEfectoByObjetivo(params.ObjetivoId));
        // console.log('res: ',res);
        
        response = res;
      } catch (error) {}
      
      this.loadingSrv.close()
      return response || [];
    },
    defaultValue: []
  });

  ngOnInit() {
    this.gridOptions = this.apiService.getDefaultGridOptions('.gridCargaEfecto', this.detailViewRowCount, this.excelExportService, this.angularUtilService, this, RowDetailViewComponent)
    this.gridOptions.enableRowDetailView = this.apiService.isMobile()
    this.gridOptions.showFooterRow = true
    this.gridOptions.createFooterRow = true
  }

  ngOnDestroy() {}

  angularGridReady(angularGrid: any) {
    this.angularGrid = angularGrid.detail
    this.gridObj = angularGrid.detail.slickGrid;

    this.angularGrid.dataView.onRowsChanged.subscribe((e, arg) => {
      totalRecords(this.angularGrid)
    }) 
  }

  handleSelectedRowsChanged(e: any): void {
    // if (e.detail.args.changedSelectedRows.length == 1) {
    //   const rowNum = e.detail.args.changedSelectedRows[0]
    //   const row = this.angularGrid.dataView.getItemByIdx(rowNum)
    //   this.tipoint.set(row?.tipoint)
    //   const id: string = row?.id
    //   const ids: string[] = row?.perdes_id.split('-')
    //   this.descuentoId.set(parseInt(ids[1]))
    //   this.personalId.set(parseInt(ids[2]))
    // } else {
    //   this.descuentoId.set(0)
    //   this.personalId.set(0)
    // }
  }

  exportGrid() {
    this.excelExportService.exportToExcel({
      filename: 'lista-permisocarga',
      format: 'xlsx'
    });
  }

 
}