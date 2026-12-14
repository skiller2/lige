import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal, viewChild } from '@angular/core';
import { SHARED_IMPORTS } from '@shared';
import { NzDrawerPlacement } from 'ng-zorro-antd/drawer';
import { OrdenVentaFormComponent } from '../orden-venta-form/orden-venta-form';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { DecimalPipe } from '@angular/common';

@Component({
  selector: 'app-orden-venta-drawer',
  standalone: true,
  imports: [SHARED_IMPORTS, OrdenVentaFormComponent, DecimalPipe],
  templateUrl: './orden-venta-drawer.html'
})
export class OrdenVentaDrawerComponent {
  anio = input<number>(0)
  mes = input<number>(0)
  ClienteId = input<number>(0)
  ClienteElementoDependienteId = input<number>(0)
  ordenVentaChange = output<number>()
  visible = model<boolean>(false)
  placement: NzDrawerPlacement = 'right';
  cabecera = signal<any>({})
  ordenVentaSeleccionada = signal<number>(0)

  porcentajeHoras = computed(() => {
    const c = this.cabecera()
    const ordenEnOV = (c.TotalHoraA ?? 0) + (c.TotalHoraB ?? 0)
    return (c.totalHoras)? ordenEnOV * 100 / c.totalHoras:0
  })

  private apiService = inject(ApiService)
  private ordenVentaForm = viewChild.required<OrdenVentaFormComponent>('ordenVentaForm')


  private effecto = effect(async () => {
    const anio = this.anio()
    const mes = this.mes()
    const ClienteId = this.ClienteId()
    const ClienteElementoDependienteId = this.ClienteElementoDependienteId()
    const visible = this.visible()
    this.cabecera.set({})
    if (ClienteId > 0 && ClienteElementoDependienteId > 0 && anio > 0 && mes > 0 && visible) {
      await this.getCabecera(ClienteId, ClienteElementoDependienteId, anio, mes)


      if (this.ordenVentaSeleccionada() <= 0) {
        if (this.cabecera().Ordenes?.length)
          this.ordenVentaSeleccionada.set(this.cabecera().Ordenes[0].NroOrdenVenta)
        else if (this.cabecera().NroOrdenVentaBase > 0)
          this.ordenVentaSeleccionada.set(-1) //Fuerzo Alta Nueva.  Si -2 entonces al entrar y salir graba orden desde plantilla
        else
          this.ordenVentaSeleccionada.set(-1) //Fuerzo Alta Nueva.
      }
    }
  })

  private cambioPerObj = effect(() => {
    const anio = this.anio()
    const mes = this.mes()
    const ClienteId = this.ClienteId()
    const ClienteElementoDependienteId = this.ClienteElementoDependienteId()

    if (anio && mes && ClienteId && ClienteElementoDependienteId) {
      this.ordenVentaSeleccionada.set(0)
    }
  });

  titulo = input<string>('N/D')
  TotalHorasReales = input<number>(0)
  // No hay botón de guardar: al cerrar se graba lo pendiente. Si no se pudo grabar (detalle
  // incompleto o error) el drawer queda abierto con los errores a la vista.
  async cerrar() {
    try {
      await this.ordenVentaForm().save()
      this.visible.set(false)
    } catch (e) { }
  }

  ordenVentaGuardada(NroOrdenVenta: number) {

    this.getCabecera(this.ClienteId(), this.ClienteElementoDependienteId(), this.anio(), this.mes())

    if (this.ordenVentaSeleccionada()!=NroOrdenVenta)
      this.ordenVentaSeleccionada.set(NroOrdenVenta)

    this.ordenVentaChange.emit(NroOrdenVenta)
  }


  async getCabecera(ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number) {
    try {
      const cabecera = await firstValueFrom(this.apiService.getOrdenVentaCabecera(ClienteId, ClienteElementoDependienteId, anio, mes))
      this.cabecera.set(cabecera ?? {})
    } catch {
      this.cabecera.set({})
    }
  }

  async cambioEstado(EstadoOrdenVentaCodigo:string){
    const NroOrdenVenta = this.ordenVentaSeleccionada()
    await this.ordenVentaForm().save()
    await firstValueFrom(this.apiService.setOrdenVentaEstado(NroOrdenVenta,EstadoOrdenVentaCodigo,this.ClienteId(),this.ClienteElementoDependienteId()))

    const anio = this.anio()
    const mes = this.mes()
    const ClienteId = this.ClienteId()
    const ClienteElementoDependienteId = this.ClienteElementoDependienteId()
    const visible = this.visible()
    if (ClienteId > 0 && ClienteElementoDependienteId > 0 && anio > 0 && mes > 0 && visible)
      await this.getCabecera(ClienteId, ClienteElementoDependienteId, anio, mes)
      this.ordenVentaSeleccionada.set(0)
      setTimeout(() => { this.ordenVentaSeleccionada.set(NroOrdenVenta) }, 1);
  }

}
