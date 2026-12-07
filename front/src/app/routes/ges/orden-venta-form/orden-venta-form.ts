import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, viewChildren } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SHARED_IMPORTS } from '@shared';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom, map } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { SearchService } from '../../../services/search.service';
import { applyEach, disabled, form, FormField, required, submit, validate } from '@angular/forms/signals';
import { FormsModule } from '@angular/forms';
import { NzCollapsePanelComponent } from 'ng-zorro-antd/collapse';
import { ObjetivoSearchComponent } from '../../../shared/objetivo-search/objetivo-search.component';


// Productos que facturan las horas 'A' y 'B' cargadas en la asistencia
const PRODUCTO_HORAS_A = 'SSF'
const PRODUCTO_HORAS_B = 'SSFB'
const PRODUCTOS_HORAS = [PRODUCTO_HORAS_A, PRODUCTO_HORAS_B]


// En AFA/FAC solo se editan estado y comprobantes
const ESTADOS_NO_MODIFICABLES = ['AFA', 'FAC']

// Cantidades guardadas de los productos de horas, o null si la orden no los incluye
export interface HorasAFacturar {
  A: number | null
  B: number | null
}

export interface Producto {
  ItemOrdenVentaCodigo: number,
  ProductoCodigo: string,
  Producto: string,
  Cantidad: string,
  ImporteUnitario: number | null,
  ImporteVigente: number | null,
  // Pide al back que grabe el importe vigente; si no, conserva el guardado
  sincronizarImporteUnitario: boolean,
  PrecioDeLista: number,
  TextoFactura: string,
  CantidadEnFactura: string,
  Bonificacion: string,
  // Ocultos en la pantalla: van con valor fijo
  TipoCantidad: string,
  TipoImporte: string,
  CantidadEstandar: number
}

export interface Comprobante {
  ComprobanteTipoCodigo: string;
  ComprobanteNro: string;
  ImporteTotal: string;
}

export interface OrdenVentaForm {
  NroOrdenVenta: number;
  Periodo: Date | null,
  ObjetivoId: number,
  ClienteId: number,
  ClienteElementoDependienteId: number,
  EstadoOrdenVentaCodigo: string,
  Observaciones: string;
  DescripcionFacturacion: string;
  Redondeo: string;
  items: Producto[];
  comprobantes: Comprobante[]
}


@Component({
  selector: 'app-orden-venta-form',
  standalone: true,
  imports: [SHARED_IMPORTS, CommonModule, FormField, ObjetivoSearchComponent],
  templateUrl: './orden-venta-form.html',
  styleUrl: './orden-venta-form.less',
})


export class OrdenVentaFormComponent {

  anio = input<number>(0)
  mes = input<number>(0)

  ClienteId = input<number | null>(null)
  ClienteElementoDependienteId = input<number | null>(null)

  soloLectura = input<boolean>(false)
  origenCrud = input<boolean>(false)

  NroOrdenVenta = input<number>(0)


  ordenVentaGuardada = output<number>()

  private apiService = inject(ApiService)
  private searchService = inject(SearchService)
  readonly panels = viewChildren(NzCollapsePanelComponent);

  optionsTipoCantidad = toSignal(this.searchService.getTipoCantidadSearch(), { initialValue: [] })
  optionsTipoImporte = toSignal(this.searchService.getTipoImporteSearch(), { initialValue: [] })
  optionsComprobanteTipo = toSignal(this.searchService.getComprobanteTipoSearch(), { initialValue: [] })
  optionsTipoProducto = toSignal(this.searchService.getTipoProductoSearch(), { initialValue: [] })
  optionsEstado = toSignal(this.searchService.getEstadoOrdenVenta(), { initialValue: [] })

  private readonly defaultProducto: Producto = {
    ItemOrdenVentaCodigo: 0,
    ProductoCodigo: '',
    Cantidad: '',
    CantidadEstandar: 0,
    PrecioDeLista: 0,
    Producto: '',
    TipoImporte: '',
    TipoCantidad: '',
    ImporteUnitario: null,
    ImporteVigente: null,
    sincronizarImporteUnitario: false,
    TextoFactura: '',
    CantidadEnFactura: '',
    Bonificacion: ''
  };

  private readonly defaultComprobante: Comprobante = {
    ComprobanteNro: '',
    ComprobanteTipoCodigo: '',
    ImporteTotal: ''
  };

  private readonly defaultOrdenVenta: OrdenVentaForm = {
    NroOrdenVenta: 0,
    Periodo: new Date(this.anio(), this.mes() - 1, 1),
    ObjetivoId: 0,

    EstadoOrdenVentaCodigo: '',
    ClienteId: Number(this.ClienteId()),
    ClienteElementoDependienteId: Number(this.ClienteElementoDependienteId()),
    Observaciones: '',
    DescripcionFacturacion: '',
    Redondeo: '',
    items: [structuredClone(this.defaultProducto)],
    comprobantes: [structuredClone(this.defaultComprobante)],
  }

  readonly ordenVenta = signal<OrdenVentaForm>(this.defaultOrdenVenta);

  readonly formOrdenVenta = form(this.ordenVenta, (p) => {
    disabled(p, () => { return (this.soloLectura()) })
    //disabled(p, () => {return (this.soloLectura() || (String(p.EstadoOrdenVentaCodigo)=='FAC'))})
    disabled(p.Periodo, ({ valueOf }) => ESTADOS_NO_MODIFICABLES.includes(String(valueOf(p.EstadoOrdenVentaCodigo) ?? '').trim()))
    disabled(p.ObjetivoId, ({ valueOf }) => ESTADOS_NO_MODIFICABLES.includes(String(valueOf(p.EstadoOrdenVentaCodigo) ?? '').trim()))
    disabled(p.Observaciones, ({ valueOf }) => ESTADOS_NO_MODIFICABLES.includes(String(valueOf(p.EstadoOrdenVentaCodigo) ?? '').trim()))
    disabled(p.DescripcionFacturacion, ({ valueOf }) => ESTADOS_NO_MODIFICABLES.includes(String(valueOf(p.EstadoOrdenVentaCodigo) ?? '').trim()))
    disabled(p.Redondeo, ({ valueOf }) => ESTADOS_NO_MODIFICABLES.includes(String(valueOf(p.EstadoOrdenVentaCodigo) ?? '').trim()))
    disabled(p.items, ({ valueOf }) => ESTADOS_NO_MODIFICABLES.includes(String(valueOf(p.EstadoOrdenVentaCodigo) ?? '').trim()))
    required(p.EstadoOrdenVentaCodigo, { message: 'Estado es requerido' })
    applyEach(p.items, (productoPath) => {
      required(productoPath.ProductoCodigo, { message: 'Código de producto es requerido', when: (ctx) => Number(ctx.valueOf(productoPath.Cantidad)) > 0, });
      required(productoPath.Cantidad, { message: 'Cantidad es requerido', when: (ctx) => ctx.valueOf(productoPath.ProductoCodigo) != "", });

      disabled(productoPath.ImporteUnitario)
      // Fuera de la pantalla de órdenes de venta los datos de factura son solo lectura
      //disabled(productoPath.CantidadEnFactura, () => !this.origenCrud())
      //disabled(productoPath.Bonificacion, () => !this.origenCrud())
      // Vacía o entre 0 y 100, igual que valida el back
      validate(productoPath.Bonificacion, (ctx) => {
        const valor = String(ctx.value() ?? '').trim()
        if (!valor) return undefined
        const bonificacion = Number(valor)
        return Number.isFinite(bonificacion) && bonificacion >= 0 && bonificacion <= 100
          ? undefined
          : { kind: 'rango', message: 'La bonificación debe estar entre 0 y 100' }
      });
    });
    // Con "Facturado" los tres datos del comprobante son obligatorios; si no, van los tres juntos
    // o ninguno
    applyEach(p.comprobantes, (comprobantePath) => {
      required(comprobantePath.ComprobanteTipoCodigo, { message: 'Código comprobante requerido', when: (ctx) => ctx.valueOf(comprobantePath.ComprobanteNro) != "" });
      required(comprobantePath.ComprobanteNro, { message: 'Número de comprobante requerido', when: (ctx) => ctx.valueOf(comprobantePath.ComprobanteTipoCodigo) != "" });
      //required(comprobantePath.ImporteTotal, { message: 'Importe total del comprobante requerido', when: (ctx) => ctx.valueOf(comprobantePath.ComprobanteTipoCodigo) != "" || ctx.valueOf(comprobantePath.ComprobanteNro) != "" || this.esFacturado(), });
    });

  })

  titulos = computed(() =>
    this.ordenVenta().items.map(item => {
      // La cantidad en cero es un ítem recién creado, no se muestra
      const cantidad = Number(item?.Cantidad ?? 0) || ''
      return [cantidad, item.ProductoCodigo, this.optionsTipoProducto().find((p: any) => p.ProductoCodigo === item.ProductoCodigo)?.Nombre]
        .map(valor => String(valor ?? '').trim())
        .filter(Boolean)
        .join(' - ')
    })
  )

  importes = computed(() => this.ordenVenta().items.map(item => Number(item.Cantidad) * Number(item.ImporteUnitario) * (1 - (Number(item.Bonificacion) || 0) / 100)))
  // ngx-mask convierte el "-" solo en NaN y al reescribir el input lo borra; se conserva el "-" hasta que se escriba el número
  redondeoOutput = (valor: any) => Number.isNaN(valor) ? '-' : valor

  totalImporteOrdenVenta = computed(() => this.importes().reduce((sum, valor) => sum + valor, 0) + (Number(this.ordenVenta().Redondeo) || 0));

  textFacturaTemplate = 'Opciones: {Producto}; {PeriodoMes}; {PeriodoAnio}; {CantidadHoras}; {ImporteUnitario}; {ImporteTotal}';

  textoFacturaPreview = computed(() => {
    const { Periodo, items } = this.ordenVenta()
    const fecha = Periodo ? new Date(Periodo) : null
    const periodoMes = fecha ? (fecha.getMonth() + 1).toString().padStart(2, '0') : ''
    const periodoAnio = fecha ? fecha.getFullYear().toString() : ''
    const importes = this.importes()

    return items.map((item, i) => {
      const productoCodigo = item.ProductoCodigo || ''
      if (!productoCodigo) return ''

      const productoNombre = this.optionsTipoProducto().find((p: { ProductoCodigo: string; }) => p.ProductoCodigo === productoCodigo)?.Nombre || productoCodigo
      const cantidad = item.Cantidad != null && item.Cantidad !== '' ? String(item.Cantidad) : ''
      const importeUnitario = item.ImporteUnitario != null ? String(item.ImporteUnitario) : ''
      const importeTotal = cantidad && importeUnitario && !isNaN(importes[i]) ? importes[i].toFixed(2) : ''

      const textoFactura = (item.TextoFactura || '').trim() || '{Producto} {PeriodoMes}/{PeriodoAnio}'

      return textoFactura
        .replace(/{Producto}/g, productoNombre)
        .replace(/{PeriodoMes}/g, periodoMes)
        .replace(/{PeriodoAnio}/g, periodoAnio)
        .replace(/{CantidadHoras}/g, cantidad || 'N/A')
        .replace(/{ImporteUnitario}/g, importeUnitario || 'N/A')
        .replace(/{ImporteTotal}/g, importeTotal || 'N/A')
    })
  })

  // Ítems cuyo importe unitario no coincide con el vigente
  desactualizados = computed(() => this.ordenVenta().items.map(item =>
    !!item.ProductoCodigo && Number(item.ImporteVigente) > 0 &&
    Math.round(Number(item.ImporteUnitario || 0) * 100) !== Math.round(Number(item.ImporteVigente) * 100)))

  sincronizarImporte(indice: number, e: MouseEvent): void {
    e.preventDefault();
    this.ordenVenta.update(m => ({
      ...m,
      items: m.items.map((item, i) => i === indice ? { ...item, ImporteUnitario: item.ImporteVigente, sincronizarImporteUnitario: true } : item)
    }));
    // Cambio por código: sin esto el formulario no queda modificado y no se puede guardar
    this.formOrdenVenta().markAsDirty()
  }

  addItem(e?: MouseEvent): void {
    e?.preventDefault();
    const newProducto = structuredClone(this.defaultProducto)
    this.ordenVenta.update(m => ({ ...m, items: [...m.items, newProducto] }));
  }

  /*
  private aplicarPrecioDeLista(item: AbstractControl, importeUnitario: number | null) {
    const precioDeLista = importeUnitario != null

    item.patchValue({
      PrecioDeLista: precioDeLista,
      TipoImporte: precioDeLista ? TIPO_IMPORTE_LISTA_PRECIO : TIPO_IMPORTE_MANUAL,
      ImporteUnitario: precioDeLista ? Number(importeUnitario) : 0
    })
  }
  */


  removeItem(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.ordenVenta.update(m => ({
      ...m,
      items: m.items.filter((_, i) => i !== index),
    }));

    if (this.ordenVenta().items.length == 0) {
      this.addItem(undefined)
    }

    const nextIdx = Math.min(this.panels().length - 1, index)
    setTimeout(() => { this.panels().at(nextIdx)?.active.set(true) }, 100);
  }

  addComprobante(e?: MouseEvent): void {
    e?.preventDefault();
    const newComprobante = structuredClone(this.defaultComprobante)
    this.ordenVenta.update(m => ({
      ...m,
      comprobantes: [...m.comprobantes, newComprobante],
    }));
  }

  removeComprobante(index: number, e: MouseEvent): void {
    e.preventDefault();
    this.ordenVenta.update(m => ({
      ...m,
      comprobantes: m.comprobantes.filter((_, i) => i !== index),
    }));

    if (this.ordenVenta().comprobantes.length == 0) {
      this.addComprobante(undefined)
    }

  }

  // Clave del precio de cada ítem: si cambia el producto, el objetivo o el período, hay que volver a buscarlo
  private clavesPrecio() {
    const { ClienteId, ClienteElementoDependienteId, Periodo, items } = this.ordenVenta()
    const fecha = Periodo ? new Date(Periodo) : null
    return items.map(item => `${ClienteId}|${ClienteElementoDependienteId}|${fecha?.getFullYear()}|${fecha?.getMonth()}|${item.ProductoCodigo}`)
  }

  // Claves con precio ya resuelto (o cargadas de la base): no se vuelven a buscar
  private clavesPrevias: string[] = []

  private cambioProducto = effect(() => {
    const claves = this.clavesPrecio()
    this.ordenVenta().items.forEach((item, i) => {
      if (item.ProductoCodigo && claves[i] !== this.clavesPrevias[i])
        this.aplicarPrecio(i, item.ProductoCodigo, claves[i])
    })
    this.clavesPrevias = claves
  })

  private async aplicarPrecio(indice: number, ProductoCodigo: string, clave: string) {
    const { ClienteId, ClienteElementoDependienteId, Periodo } = this.ordenVenta()
    if (!ClienteId || !Periodo) return
    const fecha = new Date(Periodo)

    const precio = await firstValueFrom(this.apiService.getPrecioProductoOrdenVenta(Number(ClienteId), Number(ClienteElementoDependienteId), fecha.getFullYear(), fecha.getMonth() + 1, ProductoCodigo))
    // Si mientras tanto cambió el producto, el objetivo o el período, el precio ya no corresponde
    if (this.clavesPrecio()[indice] !== clave) return
    this.ordenVenta.update(m => ({
      ...m,
      items: m.items.map((item, i) => i === indice ? { ...item, ImporteUnitario: precio?.ImporteUnitario ?? null, ImporteVigente: precio?.ImporteUnitario ?? null } : item)
    }))
  }

  async load(NroOrdenVenta: number) {
    const ordenVenta = await firstValueFrom(this.apiService.getOrdenVenta(NroOrdenVenta))

    const ordenEnOV = ordenVenta.TotalHoraA  + ordenVenta.TotalHoraB 
    const total = ordenVenta.totalHoras
    this.porcentajeHoras.set(total?ordenEnOV * 100 / total:0)

    this.ordenVenta.update(m => ({ ...m, ...ordenVenta }))
    if (this.ordenVenta().items.length == 0)
      this.addItem()
    if (this.ordenVenta().comprobantes.length == 0)
      this.addComprobante()
    this.clavesPrevias = this.clavesPrecio()

    setTimeout(() => { this.formOrdenVenta().reset() }, 200);   // Hack para resetear el estado de dirty/pristine después de cargar los datos, ya que el form no detecta que se cargaron nuevos datos y queda dirty
  }

  async loadPlantilla() {
    const plantilla = await firstValueFrom(this.apiService.getPlantillaOrdenVenta(Number(this.ClienteId()), Number(this.ClienteElementoDependienteId()), this.anio(), this.mes()))
    this.ordenVenta.update(m => ({ ...m, ...plantilla }))
    if (this.ordenVenta().items.length == 0)
      this.addItem()
    if (this.ordenVenta().comprobantes.length == 0)
      this.addComprobante()
    this.clavesPrevias = this.clavesPrecio()

    //    setTimeout(() => { this.formOrdenVenta().reset() }, 0);   // Hack para resetear el estado de dirty/pristine después de cargar los datos, ya que el form no detecta que se cargaron nuevos datos y queda dirty
  }


  async save(opciones: { silencioso?: boolean } = {}) {
    if (this.soloLectura() || this.formOrdenVenta().submitting() || this.formOrdenVenta().dirty() == false || this.formOrdenVenta().valid() == false) return undefined

    await submit(this.formOrdenVenta, async (form) => {
      try {
        const formValue = form().value();
        const respuesta = await firstValueFrom(this.apiService.setOrdenVenta(formValue))
        await this.load(respuesta.data.NroOrdenVenta)
        this.ordenVentaGuardada.emit(respuesta.data.NroOrdenVenta)
      } catch (e: any) {
        return this.apiService.formBackendErrors(form, e.error?.data?.fieldErrors);
      }
      return undefined

    })
  }

  clearForm(): void {
    const newOrdenVenta = structuredClone(this.defaultOrdenVenta)
    newOrdenVenta.ClienteElementoDependienteId = Number(this.ClienteElementoDependienteId())
    newOrdenVenta.ClienteId = Number(this.ClienteId())
    if (this.anio() > 0 && this.mes() > 0)
      newOrdenVenta.Periodo = new Date(this.anio(), this.mes() - 1, 1)
    else
      newOrdenVenta.Periodo = null
    newOrdenVenta.NroOrdenVenta = 0
    newOrdenVenta.EstadoOrdenVentaCodigo = 'PEN'
    this.ordenVenta.set(newOrdenVenta)
    this.clavesPrevias = this.clavesPrecio()
    this.formOrdenVenta().reset();
  }

  public objetivoChange(obj:any){
    this.ordenVenta.update(m => ({ ...m, ClienteId: obj.clienteId, ClienteElementoDependienteId:obj.ClienteElementoDependienteId }));
  }


  private lastNroOrdenVenta = -5
  private effecto = effect(() => {

    const NroOrdenVenta = this.NroOrdenVenta()
    if (this.lastNroOrdenVenta !== NroOrdenVenta) {
      if (NroOrdenVenta > 0) {
        this.load(NroOrdenVenta);
      } else if (NroOrdenVenta == -2) {
        this.loadPlantilla();
      } else {
        this.clearForm()
      }
      this.lastNroOrdenVenta = NroOrdenVenta
    }
  })

  auditoria = signal<any>(null)
  porcentajeHoras  = signal<number>(0)
  // Se pide al abrir el popover: así muestra la última modificación, aunque se acabe de guardar
  async loadAuditoria() {
    // Se limpia para que no se vea la auditoría de la orden abierta antes
    this.auditoria.set(null)
    if (!this.NroOrdenVenta()) return
    this.auditoria.set(await firstValueFrom(this.searchService.getOrdenVentaAuditoria(this.NroOrdenVenta())))
  }
}
