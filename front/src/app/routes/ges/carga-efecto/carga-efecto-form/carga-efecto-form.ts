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
  ObjetivoId = input<number|null>(0);
  isLoading = signal(false)

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  
  private readonly efectoDefault:Efecto = {
    EfectoId: NaN,
    EfectoDescripcion: "",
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
  
  async ngOnInit() {}
  
  async onEfectoChange(event: any) {
    const efectoId = event?.EfectoId ? Number(event.EfectoId) : null;
    if (!efectoId) return
    this.isLoading.set(true)

    const atributosId = await firstValueFrom(this.apiService.getAtributosByEfecto(efectoId))

    if (atributosId.length) {
      let structuredAtributos: EfectoAtributo[] = []
      for (let index = 0; index < atributosId.length; index++) {
        const newAtributo = structuredClone(this.atributoDefault)
        newAtributo.EfectoAtributoAtributoId = atributosId[index]
        structuredAtributos.push(newAtributo)
      }
      this.efecto.update(m => ({
        ...m,
        atributos: structuredAtributos,
      }));
    }else{
      this.efecto.update(m => ({
        ...m,
        atributos: [],
      }));
    }
    
    this.isLoading.set(false)
  }

  /// Escuche el 1° Atributo
  onChangeEfectoIndividual = effect(async () => {
    const valorId = this.efecto().atributos[0]?.EfectoAtributoValorId
    
    if (!valorId) return
    this.isLoading.set(true)

    console.log('valorId: ', valorId);
    // const atributosId = await firstValueFrom(this.apiService.getEfectoIndividualByValorId(valorId))

    this.isLoading.set(false)
  })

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

    // if (this.efecto().atributos.length == 0) {
    //   this.addAtributo(undefined)
    // }

  }

  async save(): Promise<void> {
    await submit(this.formEfecto, async (form) => {
      this.isLoading.set(true)
      let value = {...form().value(), ObjetivoId: this.ObjetivoId()};
      try {
        
      } catch (error) {
        
      } finally {
        this.isLoading.set(false)
      }
    });
  }
}