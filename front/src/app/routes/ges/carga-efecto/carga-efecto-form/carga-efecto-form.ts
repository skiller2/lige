import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation, inject, resource, signal, input, output, computed } from '@angular/core';
import { AngularUtilService } from 'angular-slickgrid';
import { SHARED_IMPORTS } from '@shared';
import { ApiService } from '../../../../services/api.service';
import { firstValueFrom } from 'rxjs';
import { SearchService } from '../../../../services/search.service';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { toSignal } from '@angular/core/rxjs-interop';
import { disabled, form, FormField, readonly, submit } from '@angular/forms/signals';
import { EfectoSearchComponent } from "../../../../shared/efecto-search/efecto-search"
import { AtributoIngreso } from '../../../../shared/schemas/efecto.schemas';
import { NzNotificationService } from 'ng-zorro-antd/notification';

interface Efecto {
  EfectoId: number | null;
  EfectoAtributoId: number;
  StockId: number;
  Ubicacion: string;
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
  isVisible = signal<boolean>(false)
  private search = signal<number>(0)

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  private notification = inject(NzNotificationService)
  
  private readonly efectoDefault:Efecto = {
    EfectoId: NaN,
    EfectoAtributoId: NaN,
    StockId: NaN,
    Ubicacion: "",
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
    readonly(p.Ubicacion, () => true);
  })

  readonly atributosIngresoCatalogo = toSignal(this.searchService.getAtributosIngreso(), { initialValue: [] as AtributoIngreso[] });
  readonly atributosOpciones = computed(() =>
    this.atributosIngresoCatalogo().map(a => ({
      AtributoIngresoId: Number(a.AtributoIngresoId),
      AtributoIngresoDescripcion: a.AtributoIngresoDescripcion,
    }))
  );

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

    const AtributoId = this.efecto().atributos[0]?.EfectoAtributoAtributoIngresoId
    const EfectoId = this.efecto().EfectoId
    if (!AtributoId || !EfectoId) return
    let number: number = this.search() + 1
    this.search.set(number)
  }

  readonly efectoIndividual = resource({
    params: () => ({ search: this.search() }),
    loader: async ({ params }) => {
      const Valor = this.efecto().atributos[0]?.EfectoAtributoValor
      const AtributoId = this.efecto().atributos[0]?.EfectoAtributoAtributoIngresoId
      const EfectoId = this.efecto().EfectoId
      let response = []
      try {
        response = await firstValueFrom(this.searchService.getEfectosIndividualesByValorId({EfectoId,AtributoId,Valor}));
        if (response.length == 1) this.isVisible.set(true)
      } catch (_e) { }
      return response
    },
    defaultValue: []
  });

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
      const formValue = form().value();
      const values = {
        ...formValue,
        ObjetivoId: this.ObjetivoId(),
      };
      try {
        await firstValueFrom(this.apiService.addEfectoIndividual(values))
      } catch (e:any) {
        // console.log(e);
        const fieldErrors:any = e.error?.data?.fieldErrors;
        let errorMsg: string = ''
        if (fieldErrors) {
          for (let index = fieldErrors.length - 1; index >= 0; index--) {
            const field = fieldErrors[index].fieldTree;

            if (field.startsWith('efectos[0].Cantidad')) {
              fieldErrors[index].fieldTree = 'Cantidad';
            } else if (field.startsWith('efectos[')) {
              errorMsg += fieldErrors[index].message
              fieldErrors.splice(index, 1);
            }
          }
        }

        if (errorMsg.length) this.notification.warning('Advertencia', errorMsg);
        return this.apiService.formBackendErrors(form, fieldErrors);
      } finally {
        this.isLoading.set(false)
      }
      return undefined
    });
  }

  clearForm(){
    this.formEfecto().reset({...this.efectoDefault})
  }

  handleOk(): void {
    this.efecto.update(m => ({
      ...m,
      EfectoAtributoId: this.efectoIndividual.value()[0].EfectoEfectoIndividualId,
      EfectoDescripcion: this.efectoIndividual.value()[0].EfectoEfectoIndividualDescripcion,
      StockId: this.efectoIndividual.value()[0].StockId,
      Ubicacion: `${this.ubicacionLabel(this.efectoIndividual.value()[0])} (${this.efectoIndividual.value()[0].Tipo.toUpperCase()})`,
      Cantidad: this.efectoIndividual.value()[0].StockStock,
      atributos: this.efectoIndividual.value()[0].atributos.map((atr: any) => ({
        EfectoAtributoAtributoIngresoId: atr.EfectoAtributoAtributoIngresoId, 
        EfectoAtributoValor: atr.EfectoAtributoIngresoValor ?? '',
      }))
    }));
    this.isVisible.set(false);
  }

  handleCancel(): void {
    this.isVisible.set(false);
  }

  /** Agrupa las ubicaciones por tipo (depósito / personal / objetivo / proveedor) para el <nz-select>. */
  agrupar(lista: any[]): any[] {
    const grupos: Record<string, any> = {
      deposito:  { tipo: 'deposito',  label: 'Depósito',  items: [] },
      personal:  { tipo: 'personal',  label: 'Personal',  items: [] },
      objetivo:  { tipo: 'objetivo',  label: 'Objetivo',  items: [] },
      proveedor: { tipo: 'proveedor', label: 'Proveedor', items: [] },
    };
    for (const u of lista) grupos[u.Tipo]?.items.push(u);
    return Object.values(grupos).filter(g => g.items.length > 0);
  }

  ubicacionLabel(u: any): string {
    switch (u.Tipo) {
      case 'personal':  return `${u.PersonalApellidoNombre ?? u.PersonalId}`;
      case 'objetivo':  return `${u.ObjetivoDescripcion ?? u.ObjetivoId}`;
      case 'proveedor': return `${u.ProveedorRazonSocial ?? u.ProveedorId}`;
      case 'deposito':  return `${u.DepositoNombre ?? u.DepositoId}`;
      default: return String(u.StockId);
    }
  }
}