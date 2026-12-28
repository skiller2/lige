import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation, inject, viewChild, ChangeDetectionStrategy, signal, model, input, output, Signal, effect, computed } from '@angular/core';
import { AngularUtilService } from 'angular-slickgrid';
import { SHARED_IMPORTS } from '@shared';
import { ApiService } from '../../../../services/api.service';
import { firstValueFrom, Observable } from 'rxjs';
import { SearchService } from '../../../../services/search.service';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { toSignal } from '@angular/core/rxjs-interop';
import { applyEach, disabled, form, FormField, readonly, required, submit } from '@angular/forms/signals';
import { EfectoSearchComponent } from "../../../../shared/efecto-search/efecto-search"
import { AtributoIngreso } from '../../../../shared/schemas/efecto.schemas';
import { NzModalModule } from 'ng-zorro-antd/modal';

interface Efecto {
  EfectoId: number | null;
  EfectoAtributoId: number;
  EfectoDescripcion: string;
  Cantidad: number,
  atributos: Atributo[];
}

interface Atributo {
  EfectoAtributoAtributoIngresoId: number | null,
  EfectoAtributoValor: string,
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
    ],
    standalone: true,
})

export class CargaEfectoFormComponent {
  onAddorUpdate = output<number | null>()
  crudAccion = input<string>('');
  ObjetivoId = input<number|null>(0);
  isLoading = signal(false)
  StockId = signal<number>(0)
  isVisible = signal<boolean>(false)

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  
  private readonly efectoDefault:Efecto = {
    EfectoId: NaN,
    EfectoAtributoId: NaN,
    EfectoDescripcion: "",
    Cantidad: NaN,
    atributos: []
  }

  private readonly atributoDefault:Atributo = {
    EfectoAtributoAtributoIngresoId: NaN,
    EfectoAtributoValor: '',
  }

  readonly efecto = signal<Efecto>({...this.efectoDefault});
  readonly formEfecto = form(this.efecto, (p) => {
    disabled(p, () => this.crudAccion() === 'R');
  })

  readonly atributosIngresoCatalogo = toSignal(this.searchService.getAtributosIngreso(), { initialValue: [] as AtributoIngreso[] });
  readonly atributosOpciones = computed(() =>
    this.atributosIngresoCatalogo().map(a => ({
      AtributoIngresoId: Number(a.AtributoIngresoId),
      AtributoIngresoDescripcion: a.AtributoIngresoDescripcion,
    }))
  );

  // readonly ubicaciones = resource({
  //   params: () => ({ efectoId: this.field().EfectoId().value(), individualId: this.field().EfectoIndividualId().value(), ingreso: this.IndIngresoStock() }),
  //   loader: async ({ params }) =>
  //     params.efectoId
  //       ? (await firstValueFrom(this.search.getEfectoUbicaciones(params.efectoId, params.individualId, params.ingreso))) ?? []
  //       : [],
  // });

  // readonly relaciones = resource({
  //   params: () => ({ efectoId: this.field().EfectoId().value(), individualId: this.field().EfectoIndividualId().value() }),
  //   loader: async ({ params }) =>
  //     params.efectoId
  //       ? (await firstValueFrom(this.search.getEfectoRelaciones(params.efectoId, params.individualId))) ?? []
  //       : [],
  // });

  async ngOnInit() {}
  
  async onEfectoChange(event: any) {
    const efectoId = event?.EfectoId ? Number(event.EfectoId) : null;
    if (!efectoId) return
    this.isLoading.set(true)

    const atributosId = await firstValueFrom(this.apiService.getAtributosByEfecto(efectoId))

    if (atributosId.length) {
      let structuredAtributos: Atributo[] = []
      for (let index = 0; index < atributosId.length; index++) {
        const newAtributo = structuredClone(this.atributoDefault)
        newAtributo.EfectoAtributoAtributoIngresoId = atributosId[index]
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
        i === index ? { ...atributo, EfectoAtributoValor: '' } : atributo
      ),
    }));
  }

  // Escuche el 1° Atributo
  async onValorSearch(index: number) {
    if (index != 0) return
    const Valor = this.efecto().atributos[0]?.EfectoAtributoValor
    
    if (!Valor.length) return
    // this.isLoading.set(true)

    const AtributoId = this.efecto().atributos[0]?.EfectoAtributoAtributoIngresoId
    const EfectoId = this.efecto().EfectoId
    if (!AtributoId || !EfectoId) return

    // console.log('efectoId: ', EfectoId);
    // console.log('atributoId: ', AtributoId);
    // console.log('valor: ', Valor);
    let res:any = []
    try {
      res = await firstValueFrom(this.apiService.getEfectosIndividualesByValorId({EfectoId,AtributoId,Valor}))
      console.log('res: ', res);
      if (res.length) {
        this.isVisible.set(true)
        // this.StockId.set(res[0].StockId)
        // this.efecto.update(m => ({
        //   ...m,
        //   EfectoAtributoId: res[0].EfectoEfectoIndividualId
        // }));

      } else {
        // this.StockId.set(0)
        // this.efecto.update(m => ({
        //   ...m,
        //   EfectoAtributoId: res[0].EfectoEfectoIndividualId
        // }));
      }
    } catch (error) {}
    // this.isLoading.set(false)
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

    if (this.efecto().atributos[index].EfectoAtributoAtributoIngresoId) {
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

  handleOk(): void {
    this.isVisible.set(false);
  }

  handleCancel(): void {
    this.isVisible.set(false);
  }
}