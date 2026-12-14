import { CommonModule } from '@angular/common';
import { viewChild, Component, effect, ViewEncapsulation, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { BehaviorSubject, Observable, debounceTime, firstValueFrom, forkJoin, map, pairwise, startWith, switchMap, tap, timer } from 'rxjs';
import { SHARED_IMPORTS } from '@shared';
import { SearchService } from '../../../services/search.service';
import { ObjetivoSearchComponent } from '../../../shared/objetivo-search/objetivo-search.component';
import { TableCargaEfectoComponent } from './table-carga-efecto/table-carga-efecto';
import { ViewResponsableComponent } from "../../../shared/view-responsable/view-responsable.component";
import { CargaEfectoFormComponent } from "./carga-efecto-form/carga-efecto-form";

@Component({
  selector: 'app-carga-efecto',
  templateUrl: './carga-efecto.html',
  styleUrls: ['./carga-efecto.less'],
  encapsulation: ViewEncapsulation.None,
  imports: [ ...SHARED_IMPORTS, CommonModule, ObjetivoSearchComponent, 
    ViewResponsableComponent, TableCargaEfectoComponent, CargaEfectoFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CargaEfectoComponent {
  private searchService = inject(SearchService)

  ObjetivoId = signal<number | null>(null);
  reponsable = signal<any | null>(null);
  contrato = signal<any[]>([]);
  periodo = signal<Date>(new Date());

  childEfectoTable = viewChild.required<TableCargaEfectoComponent>('table')

  changeObjetivo = effect(async () => {
    if (this.ObjetivoId()) {
      const res = await firstValueFrom(this.searchService.getObjetivoResponsables(this.ObjetivoId()!, this.periodo().getFullYear(), this.periodo().getMonth() + 1));
      const contratoRes = await firstValueFrom(this.searchService.getObjetivoContratos(this.ObjetivoId()!, this.periodo().getFullYear(), this.periodo().getMonth() + 1));
      
      this.reponsable.set(res);
      this.contrato.set(contratoRes);
    } else {
      this.reponsable.set(null);
      this.contrato.set([]);
    }
  })

  // collapseChange($event: any) {
  //   setTimeout(() => {
  //     this.angularGrid.resizerService.resizeGrid();

  //   }, 500);
  // }
}