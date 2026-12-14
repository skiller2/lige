import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SHARED_IMPORTS } from '@shared';
import { NavigationEnd, Router, isActive } from '@angular/router';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, firstValueFrom, map, startWith } from 'rxjs';
import { TableOrdenVentaComponent } from '../table-orden-venta/table-orden-venta';
import { OrdenVentaFormComponent } from '../orden-venta-form/orden-venta-form';
import { ObjetivoSearchComponent } from '../../../shared/objetivo-search/objetivo-search.component';
import { OrdenVentaMasivaDrawerComponent } from '../orden-venta-masiva-drawer/orden-venta-masiva-drawer';
import { ApiService } from '../../../services/api.service';
import { SettingsService } from '@delon/theme';

@Component({
  selector: 'app-ordenes-venta',
  standalone: true,
  imports: [SHARED_IMPORTS, NzMenuModule, TableOrdenVentaComponent, OrdenVentaFormComponent,
    OrdenVentaMasivaDrawerComponent],
  templateUrl: './ordenes-venta.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdenesVentaComponent {

  private apiService = inject(ApiService)
  private settingsService = inject(SettingsService)
  public router = inject(Router)

  ordenesSeleccionadas = model<any[]>([])
  private currentUrl = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  soloLectura = computed(() => this.currentUrl()==='/ges/ordenes-venta/detalle')
  masivaVisible = signal(false)
  refreshTick = signal(0)
  // Orden abierta en Editar/Detalle, no depende de la selección de la grilla
  ordenAbierta = signal(0)

  async bajaOrdenVenta() {
    if (!this.ordenesSeleccionadas() || this.ordenesSeleccionadas().length == 0) return

    try {
      await firstValueFrom(this.apiService.anularOrdenesVenta(this.ordenesSeleccionadas()))
      this.ordenesSeleccionadas.set([])
      this.refreshTick.update(n => n + 1)
    } finally {
    }
  }

  ordenVentaGuardada() {
    this.refreshTick.update(n => n + 1)
  }

  ngOnInit(): void {
    this.settingsService.setLayout('collapsed', true)

    if (this.currentUrl()!='/ges/ordenes-venta/listado' && this.currentUrl()!='/ges/ordenes-venta/alta')
      this.router.navigateByUrl('ges/ordenes-venta/listado')
  }

}
