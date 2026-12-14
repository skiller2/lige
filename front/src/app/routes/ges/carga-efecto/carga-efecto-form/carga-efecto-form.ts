import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation, inject, viewChild, ChangeDetectionStrategy, signal, model, input, output, Signal, effect, computed } from '@angular/core';
import { AngularUtilService } from 'angular-slickgrid';
import { SHARED_IMPORTS } from '@shared';
import { ApiService } from '../../../../services/api.service';
import { firstValueFrom, Observable } from 'rxjs';
import { SearchService } from '../../../../services/search.service';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { applyEach, disabled, form, FormField, readonly, required, submit } from '@angular/forms/signals';
import { EfectoSearchComponent } from "../../../../shared/efecto-search/efecto-search"
import { Atributo, AtributoIngreso, EfectoAtributo, EfectoFormulario, EfectoIndividualAtributo, Rubro, Subrubro, UnidadMedida, Valor } from '../../../../shared/schemas/efecto.schemas';
import { AtributoSearchComponent } from '../../../../shared/atributo-search/atributo-search';
import { ValorSearchComponent } from '../../../../shared/valor-search/valor-search';

// interface AtributoEfecto {
//   EfectoEfectoIndividualAtributoIngresoId: number | null;
//   EfectoAtributoAtributoIngresoId: number | null;
//   EfectoAtributoIngresoValor: string;
// }

interface Efecto {
  EfectoId: number | null;
  EfectoDescripcion: string;
  RubroId: number | null;
  SubrubroId: number | null;
  EfectoUnidadMedidaPrincipalId: number | null;
  EfectoStockMinimo: number | null;
  EfectoEfectoIndividualDescripcion: string;
  atributos: EfectoAtributo[];
}

@Component({
    selector: 'app-carga-efecto-form',
    templateUrl: './carga-efecto-form.html',
    styleUrl: './carga-efecto-form.less',
    encapsulation: ViewEncapsulation.None,
    providers: [AngularUtilService],
    imports: [
        SHARED_IMPORTS,
        CommonModule,
        NzAutocompleteModule,
        NzSelectModule,
        FormField,
        EfectoSearchComponent,
        AtributoSearchComponent,
        ValorSearchComponent
    ],
    standalone: true,
})


export class CargaEfectoFormComponent {
  onAddorUpdate = output<number | null>()
  crudAccion = input<string>('');
  isLoading = signal(false)

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  
  private readonly efectoDefault:Efecto = {
    EfectoId: NaN,
    EfectoDescripcion: "",
    RubroId: null,
    SubrubroId: null,
    EfectoUnidadMedidaPrincipalId: null,
    EfectoStockMinimo: null,
    EfectoEfectoIndividualDescripcion: "",
    atributos: []
  }

  private readonly atributoDefault:EfectoAtributo = {
    EfectoAtributoId: 0,
    EfectoAtributoAtributoId: null,
    EfectoAtributoValorId: NaN
  }

  readonly efecto = signal<Efecto>({...this.efectoDefault});
  readonly formEfecto = form(this.efecto, (p) => {
    disabled(p, () => this.crudAccion() === 'R');
  })

  readonly rubros = toSignal(this.searchService.getRubros(), { initialValue: [] });
  // Catálogos de las filas de atributo/valor: se cargan una sola vez acá y se pasan a los selects de
  // cada fila. Los valores vienen todos, con su AtributoId, y valor-search filtra por el atributo de
  // su fila; igual que subrubro con rubro.
  readonly atributos = toSignal(this.searchService.getAtributos(), { initialValue: [] });
  readonly valores = toSignal(this.searchService.getValores(), { initialValue: [] });
  readonly unidadesMedida = toSignal(this.searchService.getUnidadesMedida(), { initialValue: [] as UnidadMedida[] });
  
  async ngOnInit() {
    this.efecto().atributos
  }
  
  onEfectoBuscadoChange(event: any): void {
    const efectoId = event?.EfectoId ? Number(event.EfectoId) : null;
    // this.efectoBuscado.set(efectoId ? { EfectoId: efectoId, EfectoEfectoIndividualId: null, EfectoDescripcion: event?.fullName ?? '' } : null);
  }

  addAtributo(e?: MouseEvent): void {
    e?.preventDefault();

    const newAtributo = structuredClone(this.atributoDefault)

    this.efecto.update(m => ({
      ...m,
      atributos: [...m.atributos, newAtributo],
    }));
  }

  removeAtributo(index: number, e: MouseEvent): void {
    e.preventDefault();

    if (this.efecto().atributos[index].EfectoAtributoId) {
      this.formEfecto().markAsDirty()
    }

    this.efecto.update(m => ({
      ...m,
      atributos: m.atributos.filter((_, i) => i !== index),
    }));

    if (this.efecto().atributos.length == 0) {
      this.addAtributo(undefined)
    }

  }

  async save(): Promise<void> {

  }
}