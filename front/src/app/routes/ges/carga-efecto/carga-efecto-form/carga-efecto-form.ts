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
  EfectoAtributoId: number;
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
  StockId = signal<number>(0)

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  
  private readonly efectoDefault:Efecto = {
    EfectoId: NaN,
    EfectoAtributoId: NaN,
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

  onAtributoChange(index: number): void {
    this.efecto.update(m => ({
      ...m,
      atributos: m.atributos.map((atributo, i) =>
        i === index ? { ...atributo, EfectoAtributoValorId: NaN } : atributo
      ),
    }));
  }

  // Escuche el 1° Atributo
  onChangeEfectoIndividual = effect(async () => {
    const ValorId = this.efecto().atributos[0]?.EfectoAtributoValorId
    
    if (!ValorId) return
    this.isLoading.set(true)

    const AtributoId = this.efecto().atributos[0]?.EfectoAtributoAtributoId
    const EfectoId = this.efecto().EfectoId
    // console.log('efectoId: ', EfectoId);
    // console.log('atributoId: ', AtributoId);
    // console.log('valorId: ', ValorId);
    let res:any = []
    try {
      res = await firstValueFrom(this.apiService.getEfectosIndividualesByValorId({EfectoId,AtributoId,ValorId}))
      if (res.length) {
        this.StockId.set(res[0].StockId)
        this.efecto.update(m => ({
          ...m,
          EfectoAtributoId: res[0].EfectoEfectoIndividualId
        }));
      } else {
        this.StockId.set(0)
        this.efecto.update(m => ({
          ...m,
          EfectoAtributoId: res[0].EfectoEfectoIndividualId
        }));
      }
    } catch (error) {}
    // console.log('res: ', res);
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
      let values = {...form().value(), ObjetivoId: this.ObjetivoId(), StockId: this.StockId()};
      try {
        await firstValueFrom(this.apiService.addEfectoIndividual(values))
      } catch (error) {
        
      } finally {
        this.isLoading.set(false)
      }
    });
  }

  clearForm(){
    this.formEfecto().reset({...this.efectoDefault})
    this.StockId.set(0)
  }
}