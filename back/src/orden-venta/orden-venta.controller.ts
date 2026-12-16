import { BaseController, ClientException } from "../controller/base.controller.ts";
import { getConnection } from "../data-source.ts";
import { AsistenciaController } from "../controller/asistencia.controller.ts";
import { filtrosToSql, isOptions, orderToSQL } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Options, Selections } from "../schemas/filtro.ts";
import type { NextFunction, Request, Response } from "express";
import type { QueryRunner } from "typeorm";
import { ParametrosVentaController } from "../parametro-venta/parametro-venta.controller.ts";


const ESTADO_ORDEN_VENTA_INICIAL = 'PEN';

// Estado de la orden con comprobante emitido
const ESTADO_ORDEN_VENTA_FACTURADA = 'FAC';

// Estado con el que quedan las órdenes anuladas desde la grilla
const ESTADO_ORDEN_VENTA_CANCELADA = 'CAN';

// A Facturar
const ESTADO_ORDEN_VENTA_A_FACTURAR = 'AFA';

const TIPO_IMPORTE_LISTA_PRECIO = 'LP';

// Comprobante se relaciona con la orden por NroOrdenVenta, y una orden puede tener más de uno.
// El tipo lo elige la pantalla contra ComprobanteTipo.
// Tipo 'Factura' de ComprobanteTipo: tenerlo cargado es lo que deja facturada a la orden
const TIPO_COMPROBANTE_FACTURA = 'FAC';

// El estado de la grilla es el que la orden tiene guardado en EstadoOrdenVentaCodigo, que es lo
// que graban tanto el detalle como la edición masiva. Deducirlo de los comprobantes dejaba la
// columna pegada en 'Facturado' aunque se lo cambiara a mano.
const sqlEstadoOrden = `TRIM(ISNULL(est.Descripcion,''))`;

const cargado = (valor: any) => valor != null && String(valor).trim() !== '';

// Estados (por descripción de EstadoOrdenVenta) en los que la orden ya no se puede modificar
const ESTADOS_ORDEN_VENTA_NO_MODIFICABLES = ['A FACTURAR', 'FACTURADO'];


// Horas 'A'/'B': importe de ObjetivoImporteVenta del mismo Anio/Mes
const PRODUCTO_HORAS_A = 'SSF';
const PRODUCTO_HORAS_B = 'SSFB';

// Hasta cuántos períodos hacia atrás se busca la orden con la que se inicializa una nueva. Se
// toma la más reciente de la ventana: un objetivo puede no tener orden todos los meses.
const MESES_ORDEN_BASE = 6;

// Columnas de la grilla de órdenes de venta (cabecera), usadas por la pantalla Órdenes de Venta
const columnasGrillaOrdenes: any[] = [
  {
    id: "id",
    name: "id",
    field: "id",
    fieldName: "id",
    type: "number",
    sortable: false,
    hidden: true,
    searchHidden: true
  },
  {
    id: "NroOrdenVenta",
    name: "Número",
    field: "NroOrdenVenta",
    fieldName: "ord.NroOrdenVenta",
    type: "number",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
    maxWidth: 110
  },
  {
    id: "Fecha",
    name: "Fecha",
    field: "Fecha",
    fieldName: "ord.AudFechaIng",
    type: "date",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    id: "PeriodoAnio",
    name: "Año",
    field: "PeriodoAnio",
    fieldName: "ord.PeriodoAnio",
    type: "number",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
    maxWidth: 90
  },
  {
    id: "PeriodoMes",
    name: "Mes",
    field: "PeriodoMes",
    fieldName: "ord.PeriodoMes",
    type: "number",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
    maxWidth: 90
  },
  // Muestra la denominación y filtra por id, igual que Sucursal
  {
    id: "ClienteId",
    name: "Cliente",
    field: "Cliente",
    fieldName: "ord.ClienteId",
    type: "string",
    searchComponent: "inputForClientSearch",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    id: "ObjetivoId",
    name: "Objetivo",
    field: "Objetivo",
    fieldName: "obj.ObjetivoId",
    type: "string",
    searchComponent: "inputForObjetivoSearch",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    id: "DescripcionFacturacion",
    name: "Referencia Facturación",
    field: "DescripcionFacturacion",
    fieldName: "ord.DescripcionFacturacion",
    type: "string",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    id: "Detalle",
    name: "Detalle",
    field: "Detalle",
    fieldName: "det.Detalle",
    type: "string",
    sortable: true,
    hidden: false,
    searchHidden: true,
    editable: false,
    minWidth: 320
  },
  {
    id: "SucursalId",
    name: "Sucursal",
    field: "SucursalDescripcion",
    fieldName: "suc.SucursalId",
    type: "string",
    searchComponent: "inputForSucursalSearch",
    sortable: true,
    hidden: true,
    searchHidden: false,
    maxWidth: 160
  },

  {
    id: "GrupoActividadId",
    name: "Grupo Actividad",
    field: "GrupoActividadDetalle",
    fieldName: "gaobj.GrupoActividadId",
    type: "string",
    searchComponent: "inputForGrupoActividadSearch",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    id: "GrupoActividadNumero",
    name: "Grupo Actividad Número",
    field: "GrupoActividadNumero",
    fieldName: "ga.GrupoActividadNumero",
    type: "string",
    sortable: true,
    hidden: true,
    searchHidden: true
  },
  // El id lo usa el filtro por defecto del front (index 'EstadoOrdenVentaCodigo')
  {
    id: "EstadoOrdenVentaCodigo",
    name: "Estado",
    field: "Estado",
    fieldName: "ord.EstadoOrdenVentaCodigo",
    type: "string",
    searchComponent: "inputForEstadoOrdenVentaSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
    maxWidth: 140
  },
  {
    id: "CantidadHoras",
    name: "Cantidad Horas (A + B)",
    field: "CantidadHoras",
    fieldName: "horas.CantidadHoras",
    type: "number",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: true,
    searchHidden: false,
    editable: false,
    maxWidth: 140
  },
  {
    id: "ImporteTotalAFacturar",
    name: "Importe Total",
    field: "ImporteTotalAFacturar",
    fieldName: "ord.ImporteTotalAFacturar",
    type: "currency",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
    maxWidth: 160
  },

  // Comprobantes de la orden; el total resta las notas de crédito por Signo
  {
    id: "Comprobantes",
    name: "Comprobantes",
    field: "Comprobantes",
    fieldName: "comov.Comprobantes",
    type: "string",
    sortable: true,
    hidden: false,
    searchHidden: false,
    editable: false
  },
  {
    id: "TotalFacturado",
    name: "Total Facturado",
    field: "TotalFacturado",
    fieldName: "comov.TotalFacturado",
    type: "currency",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
    editable: false,
    maxWidth: 160
  },
  {
    name: "Asistencia",
    type: "string",
    id: "EstadoAsistencia",
    field: "EstadoAsistencia",
    fieldName: "IIF((objm.ObjetivoAsistenciaAnoMesHasta IS NULL),'Pendiente','Cerrado')",
    searchType: "string",
    sortable: true,
    hidden: false,
    editable: false,
    maxWidth: 140

  },
  {
    id: "DiferenciaHoras",
    name: "Diferencia Horas",
    field: "DiferenciaHoras",
    fieldName: "DiferenciaHoras",
    type: "number",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    hidden: false,
    searchHidden: false,
  },

];

export class OrdenVentaController extends BaseController {

  async getGridColsOrdenes(req: Request, res: Response) {
    this.jsonRes(columnasGrillaOrdenes, res);
  }

  async getGridFilters(req: Request, res: Response) {
    const startFilters: Selections[] = [];
    const grupoActividad = Array.isArray(res.locals.GrupoActividad)
      ? res.locals.GrupoActividad.map((grupo: any) => grupo.GrupoActividadNumero).join(';')
      : '';

    if (grupoActividad) {
      startFilters.push({
        index: 'GrupoActividadNumero',
        condition: 'AND',
        operator: '=',
        value: grupoActividad,
        closeable: Boolean(res.locals.hasGroup),
        label: '',
        originIdx: null
      });
    }

    return this.jsonRes(startFilters, res);
  }

  // Listado de cabeceras de órdenes de venta. El objetivo no está en OrdenVenta: se resuelve por
  // cliente/elemento dependiente, la misma relación que usa getOrdenVentaPeriodo.
  async getListOrdenesVenta(req: Request, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };
      const filterSql = filtrosToSql(options.filtros, columnasGrillaOrdenes);
      const orderBy = orderToSQL(options.sort);

      const lista = await queryRunner.query(`
        SELECT
          ord.NroOrdenVenta AS id,
          ord.NroOrdenVenta,
         CONVERT(varchar(10), ord.AudFechaIng, 23) AS Fecha,
          ord.PeriodoAnio,
          ord.PeriodoMes,
          ord.ClienteId,
          ord.ClienteElementoDependienteId,
          TRIM(ISNULL(cli.ClienteDenominacion,'')) AS Cliente,
          obj.ObjetivoId,
          CONCAT(ord.ClienteId,'/',ord.ClienteElementoDependienteId,' ',TRIM(eledep.ClienteElementoDependienteDescripcion)) AS Objetivo,
          ord.DescripcionFacturacion,
          ord.EstadoOrdenVentaCodigo,
          ${sqlEstadoOrden} AS Estado,
          ISNULL(ord.ImporteTotalAFacturar,0) AS ImporteTotalAFacturar,
          ord.Redondeo,
          comov.Comprobantes, comov.TotalFacturado,
          det.Detalle,
          horas.CantidadHoras,
          IIF((objm.ObjetivoAsistenciaAnoMesHasta IS NULL),'Pendiente','Cerrado') AS EstadoAsistencia,
          ga.GrupoActividadNumero, gaobj.GrupoActividadId,
          TRIM(ga.GrupoActividadDetalle) AS GrupoActividadDetalle,
          suc.SucursalId,
          TRIM(suc.SucursalDescripcion) AS SucursalDescripcion,
          ho.DiferenciaHoras

        FROM OrdenVenta ord
        LEFT JOIN Cliente cli ON cli.ClienteId = ord.ClienteId
        LEFT JOIN ClienteElementoDependiente eledep ON eledep.ClienteId = ord.ClienteId AND isnull(eledep.ClienteElementoDependienteId,0) = isnull(ord.ClienteElementoDependienteId,0)
        LEFT JOIN Sucursal suc ON suc.SucursalId = ISNULL(ISNULL(eledep.ClienteElementoDependienteSucursalId,cli.ClienteSucursalId),1)
        LEFT JOIN EstadoOrdenVenta est ON est.EstadoOrdenVentaCod = ord.EstadoOrdenVentaCodigo
        LEFT JOIN Objetivo obj ON obj.ClienteId = eledep.ClienteId and obj.ClienteElementoDependienteId = isnull(eledep.ClienteElementoDependienteId,0)
        OUTER APPLY (
          SELECT TOP 1 gap.GrupoActividadId
          FROM GrupoActividadObjetivo gap
          WHERE gap.GrupoActividadObjetivoObjetivoId = obj.ObjetivoId
            AND gap.GrupoActividadObjetivoDesde <= EOMONTH(DATEFROMPARTS(ord.PeriodoAnio, ord.PeriodoMes, 1))
            AND ISNULL(gap.GrupoActividadObjetivoHasta, '9999-12-31') >= DATEFROMPARTS(ord.PeriodoAnio, ord.PeriodoMes, 1)
          ORDER BY gap.GrupoActividadObjetivoDesde DESC,
            ISNULL(gap.GrupoActividadObjetivoHasta, '9999-12-31') DESC, gap.GrupoActividadId DESC
        ) gaobj
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId = gaobj.GrupoActividadId
        LEFT JOIN ObjetivoAsistenciaAno obja ON obja.ObjetivoId = obj.ObjetivoId AND obja.ObjetivoAsistenciaAnoAno = ord.PeriodoAnio
        LEFT JOIN ObjetivoAsistenciaAnoMes objm ON objm.ObjetivoAsistenciaAnoId  = obja.ObjetivoAsistenciaAnoId AND  objm.ObjetivoId = obja.ObjetivoId AND objm.ObjetivoAsistenciaAnoMesMes = ord.PeriodoMes
        LEFT JOIN HorasObjetivo ho ON ho.Anio = ord.PeriodoAnio AND ho.Mes = ord.PeriodoMes AND ho.ClienteId = ord.ClienteId  AND ho.ClienteElementoDependienteId=ord.ClienteElementoDependienteId 
        -- Comprobantes de la orden, solo si está facturada; las notas de crédito tienen Signo -1 y restan
        OUTER APPLY (
          SELECT STRING_AGG(CONCAT(TRIM(com.ComprobanteTipoCodigo),' Nro:',TRIM(com.ComprobanteNro),' ($',FORMAT(com.ImporteTotal,'N2','es-AR'),')'), '; ') AS Comprobantes,
            SUM(com.ImporteTotal * tip.Signo) AS TotalFacturado
          FROM Comprobante com
          LEFT JOIN ComprobanteTipo tip ON tip.ComprobanteTipoCodigo = com.ComprobanteTipoCodigo
          WHERE com.NroOrdenVenta = ord.NroOrdenVenta AND ord.EstadoOrdenVentaCodigo = @0
        ) comov
        OUTER APPLY (
          SELECT (
            SELECT TRIM(ISNULL(prod.Nombre, item.ProductoCodigo)) AS Producto,
              item.Cantidad,
              ISNULL(item.Cantidad,0) * ISNULL(item.ImporteUnitario,0) * (1 - ISNULL(item.Bonificacion,0) / 100.0) AS Total
            FROM ItemOrdenVenta item
            LEFT JOIN Producto prod ON prod.ProductoCodigo = item.ProductoCodigo
            WHERE item.NroOrdenVenta = ord.NroOrdenVenta
            ORDER BY item.ItemOrdenVentaCodigo
            FOR JSON PATH
          ) AS Detalle
        ) det
        -- Total de horas de la orden: suma de cantidades de los productos SSF y SSFB
        OUTER APPLY (
          SELECT ISNULL(SUM(itemhs.Cantidad),0) AS CantidadHoras
          FROM ItemOrdenVenta itemhs
          WHERE itemhs.NroOrdenVenta = ord.NroOrdenVenta
            AND itemhs.ProductoCodigo IN (@1, @2)
        ) horas

        WHERE (1=1)
        AND (${filterSql})
        ${orderBy ? orderBy : 'ORDER BY ord.PeriodoAnio DESC, ord.PeriodoMes DESC, ord.NroOrdenVenta DESC'}
      `, [ESTADO_ORDEN_VENTA_FACTURADA, PRODUCTO_HORAS_A, PRODUCTO_HORAS_B]);

      this.jsonRes({ total: lista.length, list: lista }, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  // Última orden de venta del objetivo dentro de los MESES_ORDEN_BASE períodos anteriores al
  // recibido, o undefined si en toda la ventana no hay ninguna. Es el modelo con el que se
  // inicializa una orden que todavía no existe.
  static async getOrdenVentaBase(queryRunner: any, ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number) {
    // Extremos de la ventana: desde MESES_ORDEN_BASE períodos atrás hasta el anterior al pedido
    const hasta = OrdenVentaController.sumarMeses(anio, mes, -1);
    const desde = OrdenVentaController.sumarMeses(anio, mes, -MESES_ORDEN_BASE);

    const ordenventabase = await queryRunner.query(`
      SELECT TOP 1
        ord.NroOrdenVenta, ord.ClienteId, ord.ClienteElementoDependienteId,
        ord.PeriodoAnio, ord.PeriodoMes, ord.EstadoOrdenVentaCodigo, ord.ImporteTotalAFacturar
      FROM OrdenVenta ord 
      WHERE ord.ClienteId = @5 AND ord.ClienteElementoDependienteId=@6 
        AND (ord.PeriodoAnio > @1 OR (ord.PeriodoAnio = @1 AND ord.PeriodoMes >= @2))
        AND (ord.PeriodoAnio < @3 OR (ord.PeriodoAnio = @3 AND ord.PeriodoMes <= @4))
      ORDER BY ord.PeriodoAnio DESC, ord.PeriodoMes DESC, ord.NroOrdenVenta ASC
    `, [null, desde.anio, desde.mes, hasta.anio, hasta.mes, ClienteId, ClienteElementoDependienteId]);


    return ordenventabase[0]?.NroOrdenVenta;
  }

  // Período desplazado en meses, con el año corregido cuando la cuenta lo cruza
  private static sumarMeses(anio: number, mes: number, meses: number) {
    const corrido = anio * 12 + (mes - 1) + meses;
    return { anio: Math.floor(corrido / 12), mes: (corrido % 12) + 1 };
  }

  // Órdenes de venta del objetivo en el período, de la más nueva a la más vieja. Un período puede
  // tener más de una: desde la carga de asistencia se da de alta otra sin pisar la que ya está.
  private static async getOrdenesVentaPeriodo(queryRunner: any, ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number) {
    return await queryRunner.query(`
      SELECT
        ord.NroOrdenVenta, ord.ClienteId, ord.ClienteElementoDependienteId,
        ord.PeriodoAnio, ord.PeriodoMes, ord.EstadoOrdenVentaCodigo, ord.ImporteTotalAFacturar,
        est.Descripcion AS EstadoOrdenVenta
      FROM OrdenVenta ord
      LEFT JOIN EstadoOrdenVenta est ON est.EstadoOrdenVentaCod = ord.EstadoOrdenVentaCodigo
      WHERE  ord.PeriodoAnio = @1 AND ord.PeriodoMes = @2 AND ord.ClienteId = @3 AND ord.ClienteElementoDependienteId=@4
      ORDER BY ord.NroOrdenVenta DESC
    `, [null, anio, mes, ClienteId, ClienteElementoDependienteId]);
  }

  // Una orden del período: la pedida por número, o la última si no se pide ninguna. Undefined si
  // el período no tiene órdenes, o si la pedida no es de este objetivo y período.
  private static async getOrdenVentaPeriodo(queryRunner: any, ClienteId: number, ClienteElementoDependienteId: number, anio: number, mes: number, NroOrdenVenta = 0) {
    const ordenes = await OrdenVentaController.getOrdenesVentaPeriodo(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes);

    return NroOrdenVenta
      ? ordenes.find((orden: any) => Number(orden.NroOrdenVenta) === Number(NroOrdenVenta))
      : ordenes[0];
  }


  async getOrdenVentaQuery(queryRunner: QueryRunner, NroOrdenVenta: number) {
    const ordenDs = await queryRunner.query(`SELECT ord.NroOrdenVenta, ord.ClienteId, ord.ClienteElementoDependienteId,
        ord.PeriodoAnio,ord.PeriodoMes, ord.EstadoOrdenVentaCodigo, ord.Observaciones, ord.DescripcionFacturacion, ord.Redondeo, est.Descripcion, obj.ObjetivoId
        FROM OrdenVenta ord
        JOIN Objetivo obj ON obj.ClienteId=ord.ClienteId AND obj.ClienteElementoDependienteId=ord.ClienteElementoDependienteId
        JOIN EstadoOrdenVenta est ON est.EstadoOrdenVentaCod = ord.EstadoOrdenVentaCodigo
        WHERE ord.NroOrdenVenta =@0
        `, [NroOrdenVenta])
    if (ordenDs.length == 0)
      throw new ClientException(`Orden de Venta ${NroOrdenVenta} no encontrada`)



    // ImporteVigente: horas 'A'/'B' del Anio/Mes exacto, el resto el último precio de lista del período
    const itemsTmp = await queryRunner.query(`SELECT item.NroOrdenVenta, item.ItemOrdenVentaCodigo, item.ProductoCodigo, item.TextoFactura, item.TipoCantidad, item.Cantidad, item.TipoImporte, item.ImporteUnitario, item.CantidadEnFactura, item.Bonificacion,
          IIF(item.ProductoCodigo IN (@1, @2), hs.ImporteHora, pre.Importe) AS ImporteVigente
          FROM ItemOrdenVenta item
          JOIN OrdenVenta ord ON ord.NroOrdenVenta = item.NroOrdenVenta
          -- Precio del cliente; si no tiene, el precio general del producto (ClienteId NULL)
          OUTER APPLY (
            SELECT TOP 1 pp.Importe
            FROM ProductoPrecio pp
            WHERE pp.ProductoCodigo = item.ProductoCodigo
              AND (pp.ClienteId = ord.ClienteId OR pp.ClienteId IS NULL)
              AND pp.PeriodoDesdeAplica <= EOMONTH(DATEFROMPARTS(ord.PeriodoAnio, ord.PeriodoMes, 1))
            ORDER BY IIF(pp.ClienteId IS NULL, 1, 0), pp.PeriodoDesdeAplica DESC
          ) pre
          OUTER APPLY (
            SELECT TOP 1 IIF(item.ProductoCodigo = @1, oiv.ImporteHoraA, oiv.ImporteHoraB) AS ImporteHora
            FROM ObjetivoImporteVenta oiv
            WHERE oiv.ClienteId = ord.ClienteId
              AND oiv.ClienteElementoDependienteId = ord.ClienteElementoDependienteId
              AND oiv.Anio = ord.PeriodoAnio AND oiv.Mes = ord.PeriodoMes
          ) hs
          WHERE item.NroOrdenVenta =@0
          ORDER BY item.ItemOrdenVentaCodigo
        `, [NroOrdenVenta, PRODUCTO_HORAS_A, PRODUCTO_HORAS_B])

    // Valores numéricos como número, igual que parametro-venta: como texto la máscara del front toma el punto decimal como separador de miles
    const items = itemsTmp.map(item => ({
      ...item,
      Cantidad: item.Cantidad ?? '',
      CantidadEnFactura: item.CantidadEnFactura ?? '',
      Bonificacion: item.Bonificacion ?? '',
    }));

    const comprobantes = await queryRunner.query(`SELECT com.NroOrdenVenta, com.ComprobanteNro, com.ComprobanteTipoCodigo, com.ImporteTotal
          FROM Comprobante com
          WHERE com.NroOrdenVenta =@0
        `, [NroOrdenVenta])

    ordenDs[0].Redondeo = ordenDs[0].Redondeo ?? ''
    ordenDs[0].items = items
    ordenDs[0].comprobantes = comprobantes
    ordenDs[0].Periodo = new Date(ordenDs[0].PeriodoAnio, ordenDs[0].PeriodoMes - 1, 1)
    return ordenDs[0]
  }

  async getOrdenVenta(req: Request, res: Response, next: NextFunction) {
    const NroOrdenVenta = Number(req.params.NroOrdenVenta) || 0;
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const ordenDs = await this.getOrdenVentaQuery(queryRunner, NroOrdenVenta)
      const ClienteId = ordenDs.ClienteId
      const ClienteElementoDependienteId = ordenDs.ClienteElementoDependienteId
      const anio = ordenDs.PeriodoAnio
      const mes = ordenDs.PeriodoMes
      const gh = await OrdenVentaController.getHorasGenerales(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes)

      ordenDs.TotalHoraA = gh.TotalHoraA,
        ordenDs.TotalHoraB = gh.TotalHoraB,
        ordenDs.totalHorasN = gh.totalHorasN
      ordenDs.totalHoras = gh.totalHoras
      this.jsonRes(ordenDs, res);

    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }
  async getPlantillaOrdenVenta(req: Request, res: Response, next: NextFunction) {
    const ClienteId = Number(req.params.ClienteId) || 0;
    const ClienteElementoDependienteId = Number(req.params.ClienteElementoDependienteId) || 0;
    const anio = Number(req.params.anio) || 0;
    const mes = Number(req.params.mes) || 0;

    const queryRunner = await getConnection(res.locals.userName);

    try {
      const NroOrdenVentaBase = await OrdenVentaController.getOrdenVentaBase(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes);
      if (!NroOrdenVentaBase)
        throw new ClientException('No existe plantilla')
      const ordenDs = await this.getOrdenVentaQuery(queryRunner, NroOrdenVentaBase)
      ordenDs.NroOrdenVenta = 0
      // No hereda estado, comprobantes ni redondeo
      ordenDs.EstadoOrdenVentaCodigo = ESTADO_ORDEN_VENTA_INICIAL
      ordenDs.comprobantes = []
      ordenDs.Redondeo = ''
      ordenDs.PeriodoAnio = anio
      ordenDs.PeriodoMes = mes
      ordenDs.Periodo = new Date(anio, mes - 1, 1)

      // Los ítems se copian tal cual de la plantilla; solo se actualizan los importes al período
      const { ImporteUnitarioA, ImporteUnitarioB } = await this.getImporteHorasAB(ClienteElementoDependienteId, ClienteId, anio, mes, queryRunner)

      for (const item of ordenDs.items) {
        const ProductoCodigo = String(item.ProductoCodigo ?? '').trim()
        if (!ProductoCodigo)
          continue

        switch (ProductoCodigo) {
          case 'SSF':
            item.ImporteUnitario = ImporteUnitarioA
            item.ImporteVigente = ImporteUnitarioA
            break;
          case 'SSFB':
            item.ImporteUnitario = ImporteUnitarioB
            item.ImporteVigente = ImporteUnitarioB
            break;
          default:
            const precio = await ParametrosVentaController.getPrecioListaPreciosQuery(ClienteId, anio, mes, ProductoCodigo, queryRunner);
            if (precio.Importe)
              item.ImporteUnitario = precio.Importe
            item.ImporteVigente = precio.Importe
            break;
        }
      }

      this.jsonRes(ordenDs, res);

    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }


  // El detalle sale de ItemOrdenVenta. Si la orden del período todavía no existe, se inicializa
  // con los ítems de la última orden de los MESES_ORDEN_BASE meses anteriores, revaluados con el
  // precio vigente del período pedido.
  async getListOrdenVenta(req: Request, res: Response, next: NextFunction) {
    const ClienteId = Number(req.body.ClienteId);
    const ClienteElementoDependienteId = Number(req.body.ClienteElementoDependienteId);
    const anio = Number(req.body.anio);
    const mes = Number(req.body.mes);
    // Con más de una orden en el período la pantalla elige cuál ver. Sin número se trae la última.
    const NroOrdenVenta = Number(req.body.NroOrdenVenta) || 0;
    // Con plantilla se ignoran las órdenes del período: el detalle sale de la última orden de
    // los meses anteriores, que es el modelo de una orden nueva
    const plantilla = req.body.Plantilla === true;
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const orden = plantilla
        ? undefined
        : await OrdenVentaController.getOrdenVentaPeriodo(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes, NroOrdenVenta);

      if (NroOrdenVenta && !orden)
        throw new ClientException(`La orden de venta ${NroOrdenVenta} no es del objetivo ${ClienteId}/${ClienteElementoDependienteId} en el período ${mes}/${anio}`);

      // Sin orden propia se copia la última de los meses anteriores: los ítems son nuevos (id 0),
      // pero el detalle se arrastra completo, salvo la cantidad de los productos de horas.
      const ordenBase = orden ?? await OrdenVentaController.getOrdenVentaBase(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes);


      let items: any[] = [];

      if (ordenBase) {
        items = await queryRunner.query(`
          SELECT
            IIF(@1 = 1, 0, item.ItemOrdenVentaCodigo) AS id,
            item.ProductoCodigo,
            prod.Nombre AS Producto,
            item.TipoCantidad,
            IIF(COALESCE(hs.ImporteHora, pre.Importe) IS NULL, 'V', 'LP') AS TipoImporte,
            IIF(COALESCE(hs.ImporteHora, pre.Importe) IS NULL, 0, 1) AS PrecioDeLista,
            IIF(@1 = 1 AND item.ProductoCodigo IN (@6, @7), NULL, item.Cantidad) AS Cantidad,
            item.CantidadEstandar,
            item.Bonificacion,
            COALESCE(hs.ImporteHora, pre.Importe, item.ImporteUnitario) AS ImporteUnitario,
            item.TextoFactura,
            item.CantidadEnFactura,
            ISNULL(IIF(@1 = 1 AND item.ProductoCodigo IN (@6, @7), NULL, item.Cantidad),0)
              * ISNULL(COALESCE(hs.ImporteHora, pre.Importe, item.ImporteUnitario),0)
              * (1 - ISNULL(item.Bonificacion,0) / 100.0) AS ImporteTotal
          FROM ItemOrdenVenta item
          LEFT JOIN Producto prod ON prod.ProductoCodigo = item.ProductoCodigo
          -- Precio del cliente; si no tiene, el precio general del producto (ClienteId NULL)
          OUTER APPLY (
            SELECT TOP 1 pp.Importe
            FROM ProductoPrecio pp
            WHERE pp.ProductoCodigo = item.ProductoCodigo
              AND (pp.ClienteId = @2 OR pp.ClienteId IS NULL)
              AND pp.PeriodoDesdeAplica <= EOMONTH(DATEFROMPARTS(@3,@4,1))
            ORDER BY IIF(pp.ClienteId IS NULL, 1, 0), pp.PeriodoDesdeAplica DESC
          ) pre
          OUTER APPLY (
            SELECT TOP 1
              IIF(item.ProductoCodigo = @6, oiv.ImporteHoraA, oiv.ImporteHoraB) AS ImporteHora
            FROM ObjetivoImporteVenta oiv
            WHERE item.ProductoCodigo IN (@6, @7)
              AND oiv.ClienteId = @2
              AND oiv.ClienteElementoDependienteId = @5
              AND oiv.Anio = @3 AND oiv.Mes = @4
          ) hs
          WHERE item.NroOrdenVenta = @0
          ORDER BY item.ItemOrdenVentaCodigo
        `, [ordenBase.NroOrdenVenta, 0, ordenBase.ClienteId, anio, mes,
        ordenBase.ClienteElementoDependienteId, PRODUCTO_HORAS_A, PRODUCTO_HORAS_B]);
      }

      this.jsonRes(
        {
          total: items.length,
          list: items,
          //esNueva,
          NroOrdenVenta: orden?.NroOrdenVenta ?? null,
          // De dónde salió el detalle, para avisar en pantalla que es una orden inicializada
          //origenAnio: esNueva && ordenBase ? Number(ordenBase.PeriodoAnio) : anio,
          //origenMes: esNueva && ordenBase ? Number(ordenBase.PeriodoMes) : mes,
        },
        res
      );

    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  async getImporteHorasAB(ClienteElementoDependienteId: number, ClienteId: number, anio: number, mes: number, queryRunner: QueryRunner) {
    const ds = await queryRunner.query(
      `SELECT ImporteHoraA, ImporteHoraB, TotalHoraA, TotalHoraB
     FROM ObjetivoImporteVenta
     WHERE ClienteElementoDependienteId = @0
       AND ClienteId = @1
       AND Anio = @2
       AND Mes = @3`,
      [ClienteElementoDependienteId, ClienteId, anio, mes]
    );

    return ds[0]
      ? {
        ImporteUnitarioA: ds[0].ImporteHoraA,
        ImporteUnitarioB: ds[0].ImporteHoraB,
        TotalHoraA: ds[0].TotalHoraA,
        TotalHoraB: ds[0].TotalHoraB,
      }
      : {
        ImporteUnitarioA: 0,
        ImporteUnitarioB: 0,
        TotalHoraA: 0,
        TotalHoraB: 0
      };
  }

  // todo: Validar lo de validarCoincidencia afuera de un if
  // Compara el importe grabado de cada ítem con el vigente; el error marca el input del ítem
  private async validarImportesVigentes(queryRunner: QueryRunner, NroOrdenVenta: number, validarCoincidencia: boolean) {
    const { items } = await this.getOrdenVentaQuery(queryRunner, NroOrdenVenta);

    const fieldErrors: { fieldTree: string, kind: string, message: string }[] = [];
    for (const item of items) {
      // Con bonificación 100 el importe no incide en el total
      if (Number(item.Bonificacion) === 100) continue;
      const fieldTree = `items[${Number(item.ItemOrdenVentaCodigo) - 1}].ImporteUnitario`;
      const producto = String(item.ProductoCodigo ?? '').trim();
      // 0 cuenta como sin valor
      const vigente = Number(item.ImporteVigente) || 0;
      if (!vigente)
        fieldErrors.push({ fieldTree, kind: 'server', message: `Orden ${NroOrdenVenta}, ítem ${item.ItemOrdenVentaCodigo} (${producto}): no tiene importe vigente para el período` });
      if (validarCoincidencia && Math.round(Number(item.ImporteUnitario || 0) * 100) !== Math.round(vigente * 100))
        fieldErrors.push({ fieldTree, kind: 'server', message: `Orden ${NroOrdenVenta}, ítem ${item.ItemOrdenVentaCodigo} (${producto}): importe unitario ${item.ImporteUnitario || 'vacío'} desactualizado, el vigente es ${vigente}` });
    }

    if (fieldErrors.length)
      throw new ClientException(fieldErrors.map(error => error.message), { fieldErrors });
  }

  static async getHorasGenerales(queryRunner: QueryRunner, ClienteId: number, ClienteElementoDependienteId, anio: number, mes: number) {
    const horasA = await queryRunner.query(
      `SELECT SUM(itm.Cantidad) TotalHoraA FROM ItemOrdenVenta itm
          JOIN OrdenVenta ov ON ov.NroOrdenVenta =  itm.NroOrdenVenta
          WHERE itm.ProductoCodigo='SSF' AND ov.EstadoOrdenVentaCodigo <> 'CAN' AND
          ov.ClienteId = @0 AND ov.ClienteElementoDependienteId=@3 AND ov.PeriodoAnio=@1 AND ov.PeriodoMes =@2
       `, [ClienteId, anio, mes, ClienteElementoDependienteId])

    const horasB = await queryRunner.query(
      `SELECT SUM(itm.Cantidad) TotalHoraB FROM ItemOrdenVenta itm
          JOIN OrdenVenta ov ON ov.NroOrdenVenta =  itm.NroOrdenVenta
          WHERE itm.ProductoCodigo='SSFB' AND ov.EstadoOrdenVentaCodigo <> 'CAN' AND
          ov.ClienteId = @0 AND ov.ClienteElementoDependienteId=@3 AND ov.PeriodoAnio=@1 AND ov.PeriodoMes =@2
       `, [ClienteId, anio, mes, ClienteElementoDependienteId])


    const result = await AsistenciaController.getObjetivoAsistencia(anio, mes, [`clidep.ClienteId = ${ClienteId} AND clidep.ClienteElementoDependienteId = ${ClienteElementoDependienteId}`], queryRunner)

    const totalHorasN = result.asistencia.map(row => { return (row.ObjetivoAsistenciaAnoMesPersonalDiasFormaLiquidacionHoras == 'N') ? row.totalhorascalc : 0 }).reduce((prev, curr) => prev + curr, 0)
    const totalHoras = result.asistencia.map(row => row.totalhorascalc).reduce((prev, curr) => prev + curr, 0)

    return {
      TotalHoraA: horasA[0].TotalHoraA ? horasA[0].TotalHoraA : 0,
      TotalHoraB: horasB[0].TotalHoraB ? horasB[0].TotalHoraB : 0,
      totalHorasN: totalHorasN | 0,
      totalHoras: totalHoras | 0
    }
  }

  async getCabecera(req: Request, res: Response, next: NextFunction) {
    const ClienteElementoDependienteId = Number(req.params.ClienteElementoDependienteId);
    const ClienteId = Number(req.params.ClienteId);
    const anio = Number(req.params.anio);
    const mes = Number(req.params.mes);
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const ordenes = await OrdenVentaController.getOrdenesVentaPeriodo(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes);
      const NroOrdenVentaBase = await OrdenVentaController.getOrdenVentaBase(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes);
      const gh = await OrdenVentaController.getHorasGenerales(queryRunner, ClienteId, ClienteElementoDependienteId, anio, mes)

      this.jsonRes(
        {
          Ordenes: ordenes,
          NroOrdenVentaBase: NroOrdenVentaBase,
          TotalHoraA: gh.TotalHoraA,
          TotalHoraB: gh.TotalHoraB,
          totalHorasN: gh.totalHorasN,
          totalHoras: gh.totalHoras
        },
        res
      );

    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  async setOrdenVentaQuery(PeriodoAnio: number, PeriodoMes: number, ClienteId: number, ClienteElementoDependienteId: number, NroOrdenVenta: number, items: any[], comprobantes: any[], Observaciones: string, DescripcionFacturacion: string, Redondeo: number | null, EstadoOrdenVentaCodigo: string, queryRunner: QueryRunner, usuario: string, ip: string, ahora: Date) {
    if (!EstadoOrdenVentaCodigo)
      EstadoOrdenVentaCodigo = ESTADO_ORDEN_VENTA_INICIAL

    let estadoActual = ''
    let guardados: any[] = []
    if (NroOrdenVenta) {
      const ov = await this.getOrdenVentaQuery(queryRunner, NroOrdenVenta)
      estadoActual = String(ov.EstadoOrdenVentaCodigo ?? '').trim()
      guardados = ov.items
    }

    // Con factura queda FAC; si ya estaba en FAC no se cambia el estado sin quitarla
    const conFactura = comprobantes.some((c: any) => String(c.ComprobanteTipoCodigo ?? '').trim().toUpperCase() === TIPO_COMPROBANTE_FACTURA)
    if (conFactura) {
      if (estadoActual == ESTADO_ORDEN_VENTA_FACTURADA && EstadoOrdenVentaCodigo != ESTADO_ORDEN_VENTA_FACTURADA)
        throw new ClientException(`La orden tiene una factura cargada, no puede cambiar el estado a "${EstadoOrdenVentaCodigo}"`)
      EstadoOrdenVentaCodigo = ESTADO_ORDEN_VENTA_FACTURADA
    }

    if (!conFactura && EstadoOrdenVentaCodigo == ESTADO_ORDEN_VENTA_FACTURADA)
      throw new ClientException(`No puede estar el Estado en "Facturado" sin un comprobante de tipo "factura" cargado`)

    // En AFA/FAC solo se graban estado y comprobantes
    const soloEstado = estadoActual == ESTADO_ORDEN_VENTA_A_FACTURAR || estadoActual == ESTADO_ORDEN_VENTA_FACTURADA

    if (soloEstado) {
      await queryRunner.query(`
          UPDATE OrdenVenta SET EstadoOrdenVentaCodigo=@1, AudFechaMod = @2, AudUsuarioMod = @3, AudIpMod = @4
          WHERE NroOrdenVenta = @0
        `, [NroOrdenVenta, EstadoOrdenVentaCodigo, ahora, usuario, ip]);
    } else {
      // TODO: VER DE MEJORAR LOGICA
      // El importe lo resuelve el back: ítem guardado sin cambio de producto conserva el suyo; nuevo, otro producto o a sincronizar, el vigente
      const { ImporteUnitarioA, ImporteUnitarioB } = await this.getImporteHorasAB(ClienteElementoDependienteId, ClienteId, PeriodoAnio, PeriodoMes, queryRunner)
      for (const item of items) {
        const guardado = guardados.find(g => Number(g.ItemOrdenVentaCodigo) === Number(item.ItemOrdenVentaCodigo)
          && String(g.ProductoCodigo ?? '').trim() === String(item.ProductoCodigo ?? '').trim())
        if (guardado && !item.sincronizarImporteUnitario) {
          item.ImporteUnitario = guardado.ImporteUnitario
          continue
        }

        switch (item.ProductoCodigo) {
          case 'SSF':
            item.ImporteUnitario = ImporteUnitarioA
            break;
          case 'SSFB':
            item.ImporteUnitario = ImporteUnitarioB
            break;
          default:
            const precio = await ParametrosVentaController.getPrecioListaPreciosQuery(ClienteId, PeriodoAnio, PeriodoMes, item.ProductoCodigo, queryRunner)
            item.ImporteUnitario = precio.Importe
            break;
        }
      }

      let ImporteTotalAFacturar = 0
      for (const item of items) {
        // La bonificación es un porcentaje que se descuenta del importe del ítem
        ImporteTotalAFacturar += Number(item.Cantidad ?? 0) * Number(item.ImporteUnitario ?? 0) * (1 - (Number(item.Bonificacion) || 0) / 100)
      }
      // El redondeo puede ser negativo, positivo, 0 o null
      ImporteTotalAFacturar += Number(Redondeo) || 0

      if (NroOrdenVenta) {
        await queryRunner.query(`
            UPDATE OrdenVenta SET ImporteTotalAFacturar=@1, EstadoOrdenVentaCodigo=@2, Observaciones=@3,
            AudFechaMod = @4, AudUsuarioMod = @5, AudIpMod = @6, DescripcionFacturacion = @7, Redondeo = @8
            WHERE NroOrdenVenta = @0
          `, [NroOrdenVenta, ImporteTotalAFacturar, EstadoOrdenVentaCodigo, Observaciones, ahora, usuario, ip, DescripcionFacturacion, Redondeo]);

      } else {
        const proximo = await queryRunner.query(
          `SELECT ISNULL(MAX(NroOrdenVenta),0) + 1 AS NroOrdenVenta FROM OrdenVenta WITH (UPDLOCK, HOLDLOCK)`);
        NroOrdenVenta = Number(proximo[0].NroOrdenVenta);

        const generaOrdenVenta = await queryRunner.query(
          `SELECT GeneraOrdenVenta c FROM ClienteElementoDependiente c WHERE c.ClienteId=@0 AND c.ClienteElementoDependienteId=@1`, [ClienteId, ClienteElementoDependienteId]);
        
        if (generaOrdenVenta.length && generaOrdenVenta[0].GeneraOrdenVenta != 1)
          throw new ClientException(`El objetivo ${ClienteId}/${ClienteElementoDependienteId} no permite generar órdenes de venta`);

        await queryRunner.query(`
            INSERT INTO OrdenVenta (
              NroOrdenVenta, ClienteId, ClienteElementoDependienteId, PeriodoMes, PeriodoAnio,
              ImporteTotalAFacturar, EstadoOrdenVentaCodigo, Observaciones,
              UnificacionFactura, GeneracionFacturaReqCliente,
              AudFechaIng, AudFechaMod, AudUsuarioIng, AudUsuarioMod, AudIpIng, AudIpMod, DescripcionFacturacion, Redondeo
            ) VALUES (@0, @1, @2, @3, @4, @5, @6, @7, 0, 0, @8, @8, @9, @9, @10, @10, @11, @12)
          `, [
          NroOrdenVenta, ClienteId, ClienteElementoDependienteId, PeriodoMes, PeriodoAnio,
          ImporteTotalAFacturar, EstadoOrdenVentaCodigo, Observaciones, ahora, usuario, ip, DescripcionFacturacion, Redondeo
        ]);
      }

      await queryRunner.query(`DELETE FROM ItemOrdenVenta WHERE NroOrdenVenta = @0`, [NroOrdenVenta]);

      for (const [indice, item] of items.entries()) {
        const ImporteUnitario = Number(item.ImporteUnitario)

        await queryRunner.query(`
            INSERT INTO ItemOrdenVenta (
              NroOrdenVenta, ItemOrdenVentaCodigo, ProductoCodigo, TextoFactura,
              TipoCantidad, Cantidad, TipoImporte, ImporteUnitario,
              CantidadEstandar, Bonificacion, CantidadEnFactura,
              AudFechaIng, AudFechaMod, AudUsuarioIng, AudUsuarioMod, AudIpIng, AudIpMod
            ) VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @11, @12, @12, @13, @13)
          `, [
          NroOrdenVenta,
          indice + 1,
          item.ProductoCodigo,
          item.TextoFactura ?? null,
          String(item.TipoCantidad).trim(),
          item.Cantidad != null ? Number(item.Cantidad) : null,
          String(item.TipoImporte).trim(),
          ImporteUnitario,
          item.CantidadEstandar != null ? Number(item.CantidadEstandar) : null,
          Number(item.Bonificacion) || 0, // Sin bonificación se guarda 0, no null
          Number(item.CantidadEnFactura) || null, // Vacía o en 0 se guarda null
          ahora, usuario, ip
        ]);
      }
    }

    // AFA/FAC exigen importe vigente; pasar a AFA, que coincida
    if (EstadoOrdenVentaCodigo == ESTADO_ORDEN_VENTA_A_FACTURAR || EstadoOrdenVentaCodigo == ESTADO_ORDEN_VENTA_FACTURADA)
      await this.validarImportesVigentes(queryRunner, NroOrdenVenta, EstadoOrdenVentaCodigo == ESTADO_ORDEN_VENTA_A_FACTURAR && estadoActual != ESTADO_ORDEN_VENTA_A_FACTURAR)

    await queryRunner.query(`DELETE FROM Comprobante WHERE NroOrdenVenta = @0`, [NroOrdenVenta]);

    for (const comprobante of comprobantes) {
      await queryRunner.query(`
            INSERT INTO Comprobante (
              NroOrdenVenta, ComprobanteNro, ComprobanteTipoCodigo, ImporteTotal,
              AudFechaIng, AudFechaMod, AudUsuarioIng, AudUsuarioMod, AudIpIng, AudIpMod
            ) VALUES (@0, @1, @2, @3, @4, @4, @5, @5, @6, @6)
          `, [
        NroOrdenVenta,
        String(comprobante.ComprobanteNro).trim(),
        String(comprobante.ComprobanteTipoCodigo).trim(),
        Number(comprobante.ImporteTotal),
        ahora, usuario, ip
      ]);
    }
    return { NroOrdenVenta, EstadoOrdenVentaCodigo, soloEstado }
  }


  // Alta o modificación de la orden del período, con su detalle completo.
  async setOrdenVenta(req: Request, res: Response, next: NextFunction) {
    const ClienteId = Number(req.body.ClienteId);
    const ClienteElementoDependienteId = Number(req.body.ClienteElementoDependienteId);
    const itemsTmp: any[] = Array.isArray(req.body.items) ? req.body.items : [];
    const Observaciones = req.body.Observaciones ?? null;
    const DescripcionFacturacion = req.body.DescripcionFacturacion ?? null;
    const Redondeo = cargado(req.body.Redondeo) ? Number(req.body.Redondeo) : null;
    let EstadoOrdenVentaCodigo = String(req.body.EstadoOrdenVentaCodigo ?? '').trim();
    const comprobantesTmp = Array.isArray(req.body.comprobantes) ? req.body.comprobantes : [];
    let NroOrdenVenta = req.body.NroOrdenVenta ?? null;
    const queryRunner = await getConnection(res.locals.userName);
    const PeriodoAnio = new Date(req.body.Periodo).getFullYear();
    const PeriodoMes = new Date(req.body.Periodo).getMonth() + 1;

    try {
      const usuario = res.locals.userName;
      const ip = this.getRemoteAddress(req);
      const ahora = new Date();

      const fieldErrors: any[] = [];
      if (!PeriodoAnio)
        fieldErrors.push({ fieldTree: ``, kind: 'server', message: 'El año es obligatorio' })

      if (!PeriodoMes)
        fieldErrors.push({ fieldTree: ``, kind: 'server', message: 'El mes es obligatorio' })

      if (!ClienteId || !ClienteElementoDependienteId)
        fieldErrors.push({ fieldTree: ``, kind: 'server', message: 'El cliente es obligatorio' })

      if (!EstadoOrdenVentaCodigo)
        fieldErrors.push({ fieldTree: ``, kind: 'server', message: 'El estado es obligatorio' })

      if (Redondeo !== null && !Number.isFinite(Redondeo))
        fieldErrors.push({ fieldTree: `Redondeo`, kind: 'server', message: `El redondeo '${req.body.Redondeo}' no es un número válido` })

      // Por ítem, con el índice de la pantalla para marcar el campo
      for (const [indice, item] of itemsTmp.entries()) {
        if (String(item?.ProductoCodigo ?? '').trim() && !(Number(item?.Cantidad) > 0))
          fieldErrors.push({ fieldTree: `items[${indice}].Cantidad`, kind: 'server', message: 'La cantidad debe ser mayor a 0' })
        // Vacía o entre 0 y 100
        const bonificacion = Number(item?.Bonificacion)
        if (cargado(item?.Bonificacion) && !(Number.isFinite(bonificacion) && bonificacion >= 0 && bonificacion <= 100))
          fieldErrors.push({ fieldTree: `items[${indice}].Bonificacion`, kind: 'server', message: 'La bonificación debe estar entre 0 y 100' })
      }

      const items = itemsTmp.filter(item => String(item?.ProductoCodigo ?? '').trim());
      // Con tipo, número o importe el comprobante cuenta como cargado
      const comprobantes = comprobantesTmp.filter(com => String(com?.ComprobanteTipoCodigo ?? '').trim() || String(com?.ComprobanteNro ?? '').trim() || cargado(com?.ImporteTotal));
      if (!items.length)
        fieldErrors.push({ fieldTree: ``, kind: 'server', message: 'La orden de venta debe tener al menos un producto' })

      // Por comprobante, igual que la edición masiva: los tres datos y sin repetir
      const clavesCargadas: string[] = []
      for (const [indice, comprobante] of comprobantesTmp.entries()) {
        const tipo = String(comprobante?.ComprobanteTipoCodigo ?? '').trim()
        const numero = String(comprobante?.ComprobanteNro ?? '').trim()
        if (!tipo && !numero && !cargado(comprobante?.ImporteTotal)) continue
        const campo = `comprobantes[${indice}]`

        if (!tipo)
          fieldErrors.push({ fieldTree: `${campo}.ComprobanteTipoCodigo`, kind: 'server', message: 'El tipo de comprobante es obligatorio' })
        if (!numero)
          fieldErrors.push({ fieldTree: `${campo}.ComprobanteNro`, kind: 'server', message: 'El número de comprobante es obligatorio' })

        if (!cargado(comprobante?.ImporteTotal))
          fieldErrors.push({ fieldTree: `${campo}.ImporteTotal`, kind: 'server', message: 'El importe total es obligatorio' })
        else if (!Number.isFinite(Number(comprobante.ImporteTotal)))
          fieldErrors.push({ fieldTree: `${campo}.ImporteTotal`, kind: 'server', message: `El importe total '${comprobante.ImporteTotal}' no es un número válido` })

        if (tipo && numero) {
          const clave = `${tipo.toUpperCase()}|${numero.toUpperCase()}`
          if (clavesCargadas.includes(clave))
            fieldErrors.push({ fieldTree: `${campo}.ComprobanteNro`, kind: 'server', message: `El comprobante ${tipo} ${numero} está repetido` })
          clavesCargadas.push(clave)
        }
      }

      if (fieldErrors.length > 0)
        throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

      // El permiso se validó con el objetivo del body: en una orden existente tiene que ser el de la orden guardada
      if (NroOrdenVenta) {
        const ordenGuardada = await queryRunner.query(
          `SELECT ClienteId, ClienteElementoDependienteId FROM OrdenVenta WHERE NroOrdenVenta = @0`, [NroOrdenVenta])
        if (!ordenGuardada[0])
          throw new ClientException(`No se encontró la orden de venta ${NroOrdenVenta}`)
        if (ordenGuardada[0].ClienteId != ClienteId || ordenGuardada[0].ClienteElementoDependienteId != ClienteElementoDependienteId)
          throw new ClientException(`La orden de venta ${NroOrdenVenta} no corresponde al objetivo indicado`)
      }

      // Sin Liquidaciones cada comprobante guardado tiene que volver igual: se pueden agregar, no modificar ni quitar
      if (NroOrdenVenta && !await this.hasGroup(req, 'Liquidaciones')) {
        const comprobantesGuardados = await queryRunner.query(
          `SELECT ComprobanteTipoCodigo, ComprobanteNro, ImporteTotal FROM Comprobante WHERE NroOrdenVenta = @0`, [NroOrdenVenta])
        const clave = (c: any) => `${String(c.ComprobanteTipoCodigo ?? '').trim().toUpperCase()}|${String(c.ComprobanteNro ?? '').trim().toUpperCase()}|${Math.round(Number(c.ImporteTotal) * 100)}`
        const enviados = comprobantes.map(clave)
        if (comprobantesGuardados.some((c: any) => !enviados.includes(clave(c))))
          throw new ClientException('Los comprobantes cargados solo los puede modificar o quitar el grupo "Liquidaciones"')
      }

      await queryRunner.startTransaction();



      const ov = await this.setOrdenVentaQuery(PeriodoAnio, PeriodoMes, ClienteId, ClienteElementoDependienteId, NroOrdenVenta, items, comprobantes, Observaciones, DescripcionFacturacion, Redondeo, EstadoOrdenVentaCodigo, queryRunner, usuario, ip, ahora)
      NroOrdenVenta = ov.NroOrdenVenta
      EstadoOrdenVentaCodigo = ov.EstadoOrdenVentaCodigo


      const primerOrdenVenta = await queryRunner.query(`
        SELECT TOP 1 ord.NroOrdenVenta FROM OrdenVenta ord WHERE ord.ClienteId = @3 AND ord.ClienteElementoDependienteId = @4 AND ord.PeriodoAnio=@1 AND ord.PeriodoMes=@2
        ORDER BY ord.NroOrdenVenta
        `, [null, PeriodoAnio, PeriodoMes, ClienteId, ClienteElementoDependienteId])


      // En AFA/FAC no se tocan las horas
      if (!ov.soloEstado && primerOrdenVenta[0] && primerOrdenVenta[0].NroOrdenVenta == NroOrdenVenta) {
        // Carga de asistencia muestra solo el primer ítem de cada producto de horas
        const primerSSF = items.find(item => String(item.ProductoCodigo ?? '').trim().toUpperCase() === 'SSF')
        const primerSSFB = items.find(item => String(item.ProductoCodigo ?? '').trim().toUpperCase() === 'SSFB')

        const asistenciaController = new AsistenciaController()
        await asistenciaController.setHorasFacturacionQuery(PeriodoAnio, PeriodoMes, ClienteId, ClienteElementoDependienteId, Number(primerSSF?.Cantidad ?? 0), Number(primerSSFB?.Cantidad ?? 0), Observaciones, queryRunner, usuario, ip);
      }
      await queryRunner.commitTransaction();

      return this.jsonRes({ NroOrdenVenta, EstadoOrdenVentaCodigo }, res,
        `Orden de venta ${NroOrdenVenta} generada/actualizada`);

    } catch (error) {
      await this.rollbackTransaction(queryRunner);
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  // Precio del producto con el mismo criterio que setOrdenVentaQuery: horas 'A'/'B' desde ObjetivoImporteVenta, el resto de la lista del cliente
  async getPrecioProducto(req: Request, res: Response, next: NextFunction) {
    const ClienteId = Number(req.params.ClienteId);
    const ClienteElementoDependienteId = Number(req.params.ClienteElementoDependienteId);
    const anio = Number(req.params.anio);
    const mes = Number(req.params.mes);
    const ProductoCodigo = String(req.params.ProductoCodigo ?? '');
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const codigo = ProductoCodigo.trim().toUpperCase();
      let ImporteUnitario = null

      if (codigo == PRODUCTO_HORAS_A || codigo == PRODUCTO_HORAS_B) {
        const { ImporteUnitarioA, ImporteUnitarioB } = await this.getImporteHorasAB(ClienteElementoDependienteId, ClienteId, anio, mes, queryRunner)
        ImporteUnitario = codigo == PRODUCTO_HORAS_A ? ImporteUnitarioA : ImporteUnitarioB
      } else {
        const precio = await ParametrosVentaController.getPrecioListaPreciosQuery(ClienteId, anio, mes, ProductoCodigo, queryRunner)
        ImporteUnitario = precio.Importe
      }

      // PrecioDeLista: el importe unitario sale de la lista del cliente y no se edita
      this.jsonRes({ ProductoCodigo, ImporteUnitario, PrecioDeLista: ImporteUnitario == null ? 0 : 1 }, res);

    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  async setOrdenVentaMasiva(req: Request, res: Response, next: NextFunction) {
    const todosLosGrupos: any[] = Array.isArray(req.body?.clientes) ? req.body.clientes : [];

    // La pantalla manda el formulario entero: todos los comprobantes, con sus valores originales.
    // Solo se procesan los que cambiaron; el índice de la lista completa es el de los fieldErrors.
    const todosLosComprobantes: any[] = Array.isArray(req.body?.comprobantes)
      ? req.body.comprobantes : [];
    const comprobantesEditados = todosLosComprobantes.filter(comprobante =>
      String(comprobante?.ComprobanteTipoCodigo ?? '').trim() !== String(comprobante?.ComprobanteTipoCodigoOriginal ?? '').trim() ||
      String(comprobante?.ComprobanteNro ?? '').trim() !== String(comprobante?.ComprobanteNroOriginal ?? '').trim() ||
      Number(comprobante?.ImporteTotal) !== Number(comprobante?.ImporteTotalOriginal));

    const queryRunner = await getConnection(res.locals.userName);

    try {
      const usuario = res.locals.userName;
      const ip = this.getRemoteAddress(req);
      const ahora = new Date();

      if (!todosLosGrupos.length)
        throw new ClientException('No hay órdenes de venta seleccionadas');

      // Un cliente sin estado ni comprobante cargado no tiene nada para aplicar: se ignora, así
      // se puede guardar una edición de comprobantes sin tocar el resto de los clientes
      const grupos = todosLosGrupos.filter(grupo =>
        cargado(grupo?.EstadoOrdenVentaCodigo) ||
        cargado(grupo?.ComprobanteTipoCodigo) ||
        cargado(grupo?.ComprobanteNro) ||
        cargado(grupo?.ImporteTotal));

      if (!grupos.length && !comprobantesEditados.length)
        throw new ClientException('No hay nada para aplicar, cargue el comprobante o el estado');

      // Errores por campo: fieldTree es la ruta en el modelo del formulario (clientes[i].Campo,
      // comprobantes[i].Campo), así la pantalla marca el campo. El índice es el de la lista que
      // mandó la pantalla (todosLosGrupos), no el de los grupos filtrados.
      const fieldErrors: { fieldTree: string, kind: string, message: string }[] = [];
      const errorCampo = (fieldTree: string, message: string) =>
        fieldErrors.push({ fieldTree, kind: 'server', message });

      // Cada grupo tiene que traer sus órdenes, y el comprobante va completo o vacío
      for (const [indice, grupo] of todosLosGrupos.entries()) {
        if (!grupos.includes(grupo)) continue;
        const campo = `clientes[${indice}]`;
        const ordenes: number[] = Array.isArray(grupo?.NroOrdenVentas)
          ? grupo.NroOrdenVentas.map(Number).filter(Number.isFinite) : [];

        if (!ordenes.length)
          errorCampo('', `Cliente ${grupo?.ClienteId}: no tiene órdenes seleccionadas`);

        const tipo = String(grupo?.ComprobanteTipoCodigo ?? '').trim();
        const numero = String(grupo?.ComprobanteNro ?? '').trim();
        const conComprobante = !!tipo || !!numero || cargado(grupo?.ImporteTotal);

        if (conComprobante) {
          if (!tipo) errorCampo(`${campo}.ComprobanteTipoCodigo`, 'El tipo de comprobante es obligatorio');
          if (!numero) errorCampo(`${campo}.ComprobanteNro`, 'El número de comprobante es obligatorio');

          if (!cargado(grupo?.ImporteTotal))
            errorCampo(`${campo}.ImporteTotal`, 'El importe total es obligatorio');
          else if (!Number.isFinite(Number(grupo.ImporteTotal)))
            errorCampo(`${campo}.ImporteTotal`, `El importe total '${grupo.ImporteTotal}' no es un número válido`);
        }

        // Pasar a "Facturado" obliga a cargar el comprobante, con todos sus datos
        if (String(grupo?.EstadoOrdenVentaCodigo ?? '').trim() === ESTADO_ORDEN_VENTA_FACTURADA && !conComprobante)
          errorCampo(`${campo}.EstadoOrdenVentaCodigo`, 'Para pasar a Facturado debe cargar el comprobante (tipo, número e importe total)');
      }
      // Los tres campos del comprobante editado son NOT NULL: van completos o no se manda
      for (const [indice, comprobante] of todosLosComprobantes.entries()) {
        if (!comprobantesEditados.includes(comprobante)) continue;
        const campo = `comprobantes[${indice}]`;

        if (!await this.hasGroup(req, 'Liquidaciones')) {
          errorCampo(`${campo}.ComprobanteNro`, 'Los comprobantes cargados solo los puede modificar o quitar el grupo "Liquidaciones"');
          continue;
        }
        const tipoOriginal = String(comprobante?.ComprobanteTipoCodigoOriginal ?? '').trim();
        const numeroOriginal = String(comprobante?.ComprobanteNroOriginal ?? '').trim();

        if (!tipoOriginal || !numeroOriginal) {
          errorCampo('', `Comprobante ${indice + 1}: no se puede identificar el comprobante a editar`);
          continue;
        }

        if (!String(comprobante?.ComprobanteTipoCodigo ?? '').trim())
          errorCampo(`${campo}.ComprobanteTipoCodigo`, 'El tipo de comprobante es obligatorio');

        if (!String(comprobante?.ComprobanteNro ?? '').trim())
          errorCampo(`${campo}.ComprobanteNro`, 'El número de comprobante es obligatorio');

        if (!cargado(comprobante?.ImporteTotal))
          errorCampo(`${campo}.ImporteTotal`, 'El importe total es obligatorio');
        else if (!Number.isFinite(Number(comprobante.ImporteTotal)))
          errorCampo(`${campo}.ImporteTotal`, `El importe total '${comprobante.ImporteTotal}' no es un número válido`);
      }

      if (fieldErrors.length)
        throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors });

      await queryRunner.startTransaction();

      let actualizadas = 0;

      for (const grupo of grupos) {
        const ClienteId = Number(grupo.ClienteId);
        const ordenes: number[] = grupo.NroOrdenVentas.map(Number).filter(Number.isFinite);
        const tipo = String(grupo?.ComprobanteTipoCodigo ?? '').trim();
        const numero = String(grupo?.ComprobanteNro ?? '').trim();
        const conComprobante = !!tipo && !!numero;
        const estadoElegido = String(grupo?.EstadoOrdenVentaCodigo ?? '').trim();

        for (const NroOrdenVenta of ordenes) {
          const cabecera = await queryRunner.query(`
            SELECT ClienteId, TRIM(EstadoOrdenVentaCodigo) AS EstadoOrdenVentaCodigo FROM OrdenVenta WHERE NroOrdenVenta = @0
          `, [NroOrdenVenta]);

          if (!cabecera[0])
            throw new ClientException(`No se encontró la orden de venta ${NroOrdenVenta}`);

          // La selección viene de la grilla, pero el cliente se revalida contra la orden
          if (Number(cabecera[0].ClienteId) !== ClienteId)
            throw new ClientException(
              `La orden ${NroOrdenVenta} no pertenece al cliente ${ClienteId}`);

          // Los comprobantes de la orden: el nuevo se suma a los que ya tenga
          const comprobantesActuales = await queryRunner.query(`
            SELECT ComprobanteNro, ComprobanteTipoCodigo FROM Comprobante WHERE NroOrdenVenta = @0
          `, [NroOrdenVenta]);

          if (conComprobante) {
            const repetido = comprobantesActuales.some((comprobante: any) =>
              String(comprobante.ComprobanteTipoCodigo ?? '').trim().toUpperCase() === tipo.toUpperCase() &&
              String(comprobante.ComprobanteNro ?? '').trim().toUpperCase() === numero.toUpperCase());

            if (repetido)
              throw new ClientException(
                `La orden ${NroOrdenVenta} ya tiene el comprobante ${tipo} ${numero}`);

            await queryRunner.query(`
              INSERT INTO Comprobante (
                NroOrdenVenta, ComprobanteNro, ComprobanteTipoCodigo, ImporteTotal,
                AudFechaIng, AudFechaMod, AudUsuarioIng, AudUsuarioMod, AudIpIng, AudIpMod
              ) VALUES (@0, @1, @2, @3, @4, @4, @5, @5, @6, @6)
            `, [NroOrdenVenta, numero, tipo, Number(grupo.ImporteTotal), ahora, usuario, ip]);

            comprobantesActuales.push({ ComprobanteNro: numero, ComprobanteTipoCodigo: tipo });
          }

          // Con factura queda FAC, igual que el detalle; sin estado elegido, el actual
          const facturada = comprobantesActuales.some((comprobante: any) =>
            String(comprobante.ComprobanteTipoCodigo ?? '').trim().toUpperCase() === TIPO_COMPROBANTE_FACTURA);

          const estadoActual = cabecera[0].EstadoOrdenVentaCodigo || ESTADO_ORDEN_VENTA_INICIAL;
          if (facturada && estadoActual === ESTADO_ORDEN_VENTA_FACTURADA && estadoElegido && estadoElegido !== ESTADO_ORDEN_VENTA_FACTURADA)
            throw new ClientException(`La orden ${NroOrdenVenta} tiene una factura cargada, no puede cambiar el estado a "${estadoElegido}"`);

          const estadoOrden = facturada ? ESTADO_ORDEN_VENTA_FACTURADA : (estadoElegido || estadoActual);

          if (estadoOrden === ESTADO_ORDEN_VENTA_FACTURADA && !facturada)
            throw new ClientException(`La orden ${NroOrdenVenta} no tiene una factura cargada, no puede quedar en estado Facturado`);

          // AFA/FAC: sin ítems incompletos
          if (estadoOrden === ESTADO_ORDEN_VENTA_FACTURADA || estadoOrden === ESTADO_ORDEN_VENTA_A_FACTURAR) {
            const [detalle] = await queryRunner.query(`
              SELECT COUNT(*) AS Incompletos FROM ItemOrdenVenta
              WHERE NroOrdenVenta = @0 AND (ISNULL(Cantidad,0) = 0 OR (ISNULL(ImporteUnitario,0) = 0 AND ISNULL(Bonificacion,0) <> 100))
            `, [NroOrdenVenta]);

            if (detalle.Incompletos)
              throw new ClientException(`No se puede facturar la orden ${NroOrdenVenta}: hay ítems sin cantidad o sin importe unitario`);

            // Coincidencia solo al pasar a AFA
            await this.validarImportesVigentes(queryRunner, NroOrdenVenta,estadoOrden === ESTADO_ORDEN_VENTA_A_FACTURAR && estadoActual !== ESTADO_ORDEN_VENTA_A_FACTURAR);
          }

          await queryRunner.query(`
            UPDATE OrdenVenta
            SET EstadoOrdenVentaCodigo = @1, AudFechaMod = @2, AudUsuarioMod = @3, AudIpMod = @4
            WHERE NroOrdenVenta = @0
          `, [NroOrdenVenta, estadoOrden, ahora, usuario, ip]);

          actualizadas++;
        }
      }

      // Comprobantes editados: se actualizan en todas las órdenes que lo tengan, no solo en las seleccionadas
      let comprobantes = 0;

      for (const comprobante of comprobantesEditados) {
        const tipoOriginal = String(comprobante.ComprobanteTipoCodigoOriginal).trim();
        const numeroOriginal = String(comprobante.ComprobanteNroOriginal).trim();
        const tipo = String(comprobante.ComprobanteTipoCodigo).trim();
        const numero = String(comprobante.ComprobanteNro).trim();
        const importe = Number(comprobante.ImporteTotal);

        await queryRunner.query(`
          UPDATE Comprobante
          SET ComprobanteTipoCodigo = @2, ComprobanteNro = @3, ImporteTotal = @4,
            AudFechaMod = @5, AudUsuarioMod = @6, AudIpMod = @7
          WHERE ComprobanteTipoCodigo = @0 AND TRIM(ComprobanteNro) = @1
        `, [tipoOriginal, numeroOriginal, tipo, numero, importe, ahora, usuario, ip]);

        comprobantes++;
      }

      // Una orden en FAC no puede quedar sin factura por editar sus comprobantes
      if (comprobantesEditados.length) {
        const editados = comprobantesEditados.flatMap(comprobante =>
          [String(comprobante.ComprobanteTipoCodigo).trim(), String(comprobante.ComprobanteNro).trim()]);
        const condicion = comprobantesEditados
          .map((_, indice) => `(com.ComprobanteTipoCodigo = @${indice * 2 + 2} AND TRIM(com.ComprobanteNro) = @${indice * 2 + 3})`)
          .join(' OR ');

        const sinFactura = await queryRunner.query(`
          SELECT ord.NroOrdenVenta FROM OrdenVenta ord
          WHERE TRIM(ord.EstadoOrdenVentaCodigo) = @0
            AND EXISTS (SELECT 1 FROM Comprobante com WHERE com.NroOrdenVenta = ord.NroOrdenVenta AND (${condicion}))
            AND NOT EXISTS (SELECT 1 FROM Comprobante fac WHERE fac.NroOrdenVenta = ord.NroOrdenVenta AND fac.ComprobanteTipoCodigo = @1)
        `, [ESTADO_ORDEN_VENTA_FACTURADA, TIPO_COMPROBANTE_FACTURA, ...editados]);

        if (sinFactura.length)
          throw new ClientException(sinFactura.map((orden: any) =>
            `No se puede pasar a Facturado la orden ${orden.NroOrdenVenta}, no tiene un comprobante de tipo factura`));
      }

      await queryRunner.commitTransaction();

      const detalle = [
        actualizadas ? `${actualizadas} ${actualizadas === 1 ? 'orden de venta actualizada' : 'órdenes de venta actualizadas'}` : '',
        comprobantes ? `${comprobantes} ${comprobantes === 1 ? 'comprobante actualizado' : 'comprobantes actualizados'}` : ''
      ].filter(Boolean);

      return this.jsonRes({ actualizadas, comprobantes }, res, detalle.join(', '));

    } catch (error) {
      await this.rollbackTransaction(queryRunner);
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  async setOrdenVentaEstado(req: Request, res: Response, next: NextFunction) {
    const EstadoOrdenVentaCodigo = req.body.EstadoOrdenVentaCodigo
    const NroOrdenVenta = req.body.NroOrdenVenta
    const ClienteId = Number(req.body.ClienteId)
    const ClienteElementoDependienteId = Number(req.body.ClienteElementoDependienteId)
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const usuario = res.locals.userName;
      const ip = this.getRemoteAddress(req);
      const ahora = new Date();
      if (!EstadoOrdenVentaCodigo)
        throw new ClientException("Debe seleccionar un estado")
      if (!NroOrdenVenta)
        throw new ClientException("Debe seleccionar una orden de venta")

      const cabecera = await queryRunner.query(`
            SELECT ClienteId, ClienteElementoDependienteId, TRIM(EstadoOrdenVentaCodigo) AS EstadoOrdenVentaCodigo FROM OrdenVenta WHERE NroOrdenVenta = @0
          `, [NroOrdenVenta]);

      if (!cabecera[0])
        throw new ClientException(`No se encontró la orden de venta ${NroOrdenVenta}`);

      // El permiso se validó con el objetivo del body: tiene que ser el de la orden
      if (cabecera[0].ClienteId != ClienteId || cabecera[0].ClienteElementoDependienteId != ClienteElementoDependienteId)
        throw new ClientException(`La orden de venta ${NroOrdenVenta} no corresponde al objetivo indicado`);

      if (cabecera[0].EstadoOrdenVentaCodigo != 'PEN' && cabecera[0].EstadoOrdenVentaCodigo != 'FIN' && cabecera[0].EstadoOrdenVentaCodigo != 'AFA')
        throw new ClientException(`No se puede cambiar el estado de la orden de venta`);

      if (cabecera[0].EstadoOrdenVentaCodigo == EstadoOrdenVentaCodigo)
        throw new ClientException(`La orden ya posee el estado indicado`);


      // Los comprobantes de la orden: el nuevo se suma a los que ya tenga
      const comprobantesActuales = await queryRunner.query(`
        SELECT ComprobanteNro, ComprobanteTipoCodigo FROM Comprobante WHERE NroOrdenVenta = @0
      `, [NroOrdenVenta]);

      if (comprobantesActuales.length)
        throw new ClientException(`Ya tiene comprobantes, no se puede cambiar el estado`);


      // AFA/FAC: sin ítems incompletos
      if (EstadoOrdenVentaCodigo === ESTADO_ORDEN_VENTA_FACTURADA || EstadoOrdenVentaCodigo === ESTADO_ORDEN_VENTA_A_FACTURAR) {
        const [detalle] = await queryRunner.query(`
              SELECT COUNT(*) AS Incompletos FROM ItemOrdenVenta
              WHERE NroOrdenVenta = @0 AND ( 
                ISNULL(Cantidad,0) = 0 OR 
                ISNULL(ImporteUnitario,0) = 0 OR 
                ISNULL(Bonificacion,0) >100 OR 
                ISNULL(Bonificacion,0) <0
              )
            `, [NroOrdenVenta]);

        if (detalle.Incompletos)
          throw new ClientException(`No se puede facturar la orden ${NroOrdenVenta}: hay ítems sin cantidad o sin importe unitario`);

        // Coincidencia solo al pasar a AFA
        await this.validarImportesVigentes(queryRunner, NroOrdenVenta,
          EstadoOrdenVentaCodigo === ESTADO_ORDEN_VENTA_A_FACTURAR);
      }

      await queryRunner.query(`
            UPDATE OrdenVenta
            SET EstadoOrdenVentaCodigo = @1, AudFechaMod = @2, AudUsuarioMod = @3, AudIpMod = @4
            WHERE NroOrdenVenta = @0
          `, [NroOrdenVenta, EstadoOrdenVentaCodigo, ahora, usuario, ip]);

      return this.jsonRes({}, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner);
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  // Anulación de las órdenes tildadas en la grilla: pasan a estado cancelado. El detalle y los
  // comprobantes no se tocan, sólo el estado.
  async anularOrdenesVenta(req: Request, res: Response, next: NextFunction) {
    const NroOrdenVentas: number[] = Array.isArray(req.body?.NroOrdenVentas)
      ? [...new Set(req.body.NroOrdenVentas.map(Number).filter(Number.isFinite))] as number[]
      : [];

    const queryRunner = await getConnection(res.locals.userName);

    try {
      if (!NroOrdenVentas.length)
        throw new ClientException('No hay órdenes de venta seleccionadas');

      // El estado se graba desde una constante, pero tiene que existir en la tabla de códigos
      const estados = await queryRunner.query(`SELECT EstadoOrdenVentaCod FROM EstadoOrdenVenta`);
      const codigos = estados.map((estado: any) => String(estado.EstadoOrdenVentaCod).trim());

      if (!codigos.includes(ESTADO_ORDEN_VENTA_CANCELADA))
        throw new ClientException(
          `El estado '${ESTADO_ORDEN_VENTA_CANCELADA}' no existe en EstadoOrdenVenta. Estados válidos: ${codigos.join(', ')}`);

      const usuario = res.locals.userName;
      const ip = this.getRemoteAddress(req);
      const ahora = new Date();

      // Sin Liquidaciones ni mOrdenVenta solo se anulan órdenes de objetivos del grupo de actividad del usuario
      const hasAuthAll = await this.hasGroup(req, 'Liquidaciones') || await this.hasGroup(req, 'mOrdenVenta');
      const anioActual = ahora.getFullYear();
      const mesActual = ahora.getMonth() + 1;

      await queryRunner.startTransaction();

      let anuladas = 0;

      for (const NroOrdenVenta of NroOrdenVentas) {
        const cabecera = await queryRunner.query(`
          SELECT ord.EstadoOrdenVentaCodigo, obj.ObjetivoId
          FROM OrdenVenta ord
          LEFT JOIN Objetivo obj ON obj.ClienteId = ord.ClienteId AND obj.ClienteElementoDependienteId = ord.ClienteElementoDependienteId
          WHERE ord.NroOrdenVenta = @0
        `, [NroOrdenVenta]);

        if (!cabecera[0])
          throw new ClientException(`No se encontró la orden de venta ${NroOrdenVenta}`);

        if (!hasAuthAll) {
          const esResponsable = await this.hasAuthObjetivo(anioActual, mesActual, res, cabecera[0].ObjetivoId, queryRunner);
          if (!esResponsable)
            throw new ClientException(`No se encuentra como responsable del grupo de actividad del objetivo de la orden ${NroOrdenVenta}`);
        }

        // Una orden facturada no se anula
        if (cabecera[0].EstadoOrdenVentaCodigo === ESTADO_ORDEN_VENTA_FACTURADA)
          throw new ClientException(`La orden ${NroOrdenVenta} está facturada, no se puede anular`);

        await queryRunner.query(`
          UPDATE OrdenVenta
          SET EstadoOrdenVentaCodigo = @1, AudFechaMod = @2, AudUsuarioMod = @3, AudIpMod = @4
          WHERE NroOrdenVenta = @0
        `, [NroOrdenVenta, ESTADO_ORDEN_VENTA_CANCELADA, ahora, usuario, ip]);

        anuladas++;
      }

      await queryRunner.commitTransaction();

      return this.jsonRes({ anuladas }, res,
        `${anuladas} ${anuladas === 1 ? 'orden de venta anulada' : 'órdenes de venta anuladas'}`);

    } catch (error) {
      await this.rollbackTransaction(queryRunner);
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Datos de la edición masiva para las órdenes seleccionadas, con la misma forma que el modelo
   * del formulario (OrdenVentaMasivaForm en el front), así la pantalla lo carga tal cual:
   * - clientes: un grupo por cliente con sus órdenes, objetivos, cantidad e importe (para mostrar)
   *   y los campos que se editan (estado y comprobante nuevo) vacíos.
   * - comprobantes: los que tienen todas sus órdenes dentro de la selección, con el tipo, número
   *   e importe originales aparte de los que se editan (el back los usa para encontrar sus filas).
   */
  async getOrdenVentaMasiva(req: Request, res: Response, next: NextFunction) {
    const NroOrdenVentas: number[] = Array.isArray(req.body?.NroOrdenVentas)
      ? [...new Set(req.body.NroOrdenVentas.map(Number).filter(Number.isFinite))] as number[]
      : []

    const queryRunner = await getConnection(res.locals.userName);

    try {
      if (!NroOrdenVentas.length) return this.jsonRes({ clientes: [], comprobantes: [] }, res);

      const parametros = NroOrdenVentas.map((_, indice) => `@${indice}`).join(',');

      const ordenes = await queryRunner.query(`
        SELECT ord.NroOrdenVenta, ord.ClienteId,
          TRIM(ISNULL(cli.ClienteDenominacion,'')) AS Cliente,
          CONCAT(ord.ClienteId,'/',ord.ClienteElementoDependienteId,' ',TRIM(eledep.ClienteElementoDependienteDescripcion)) AS Objetivo,
          ISNULL(ord.ImporteTotalAFacturar,0) AS ImporteTotalAFacturar
        FROM OrdenVenta ord
        LEFT JOIN Cliente cli ON cli.ClienteId = ord.ClienteId
        LEFT JOIN ClienteElementoDependiente eledep ON eledep.ClienteId = ord.ClienteId AND ISNULL(eledep.ClienteElementoDependienteId,0) = ISNULL(ord.ClienteElementoDependienteId,0)
        WHERE ord.NroOrdenVenta IN (${parametros})
        ORDER BY ord.ClienteId, ord.NroOrdenVenta
      `, NroOrdenVentas);

      const comprobantes = await queryRunner.query(`
        SELECT
          com.ComprobanteTipoCodigo,
          TRIM(com.ComprobanteNro) AS ComprobanteNro,
          MAX(tip.Descripcion) AS ComprobanteTipo,
          MAX(com.ImporteTotal) AS ImporteTotal,
          MIN(ord.ClienteId) AS ClienteId,
          COUNT(*) AS CantidadOrdenes
        FROM Comprobante com
        LEFT JOIN ComprobanteTipo tip ON tip.ComprobanteTipoCodigo = com.ComprobanteTipoCodigo
        LEFT JOIN OrdenVenta ord ON ord.NroOrdenVenta = com.NroOrdenVenta
        WHERE EXISTS (
          SELECT 1 FROM Comprobante sel
          WHERE sel.ComprobanteTipoCodigo = com.ComprobanteTipoCodigo
            AND sel.ComprobanteNro = com.ComprobanteNro
            AND sel.NroOrdenVenta IN (${parametros})
        )
        GROUP BY com.ComprobanteTipoCodigo, com.ComprobanteNro
        -- Todas las órdenes del comprobante están seleccionadas
        HAVING COUNT(*) = SUM(CASE WHEN com.NroOrdenVenta IN (${parametros}) THEN 1 ELSE 0 END)
        ORDER BY com.ComprobanteTipoCodigo, TRIM(com.ComprobanteNro)
      `, NroOrdenVentas);


      // La fecha va al final: los números de orden ocupan @0..@n-1, igual que en las otras consultas
      const facturacion = await queryRunner.query(`
        SELECT DISTINCT
          cli.ClienteId,
          fac.ClienteFacturacionCUIT AS CUIT,
          CONCAT_WS(' ', TRIM(dom.DomicilioDomCalle), TRIM(dom.DomicilioDomNro),
            TRIM(loc.LocalidadDescripcion), TRIM(prov.ProvinciaDescripcion)) AS Domicilio
        FROM Cliente cli
        JOIN OrdenVenta ov ON ov.ClienteId=cli.ClienteId
        LEFT JOIN ClienteFacturacion fac ON fac.ClienteId = cli.ClienteId
          AND fac.ClienteFacturacionDesde <= @${NroOrdenVentas.length}
          AND ISNULL(fac.ClienteFacturacionHasta, '9999-12-31') >= @${NroOrdenVentas.length}
        LEFT JOIN NexoDomicilio nex ON nex.ClienteId = cli.ClienteId AND nex.NexoDomicilioActual = 1 AND nex.ClienteElementoDependienteId IS null
        LEFT JOIN Domicilio dom ON dom.DomicilioId = nex.DomicilioId
        LEFT JOIN Localidad loc ON loc.LocalidadId = dom.DomicilioLocalidadId
          AND loc.ProvinciaId = dom.DomicilioProvinciaId AND loc.PaisId = dom.DomicilioPaisId
        LEFT JOIN Provincia prov ON prov.ProvinciaId = dom.DomicilioProvinciaId AND prov.PaisId = dom.DomicilioPaisId
        WHERE ov.NroOrdenVenta IN (${parametros})
      `, [...NroOrdenVentas, new Date()]);

      // Un grupo por cliente: la edición masiva aplica el mismo estado y comprobante a todas sus órdenes
      const porCliente = new Map<number, any>();
      for (const orden of ordenes) {
        const ClienteId = Number(orden.ClienteId);
        if (!porCliente.has(ClienteId)) {
          const datos = facturacion.find((f: any) => Number(f.ClienteId) === ClienteId);
          porCliente.set(ClienteId, {
            ClienteId,
            Cliente: orden.Cliente,
            CUIT: datos?.CUIT ?? '',
            Domicilio: datos?.Domicilio ?? '',
            NroOrdenVentas: [],
            Objetivos: [],
            Cantidad: 0,
            ImporteTotalOrdenes: 0,
            // Lo que se edita: vacío, se aplica solo lo que se cargue
            EstadoOrdenVentaCodigo: '',
            ComprobanteTipoCodigo: '',
            ComprobanteNro: '',
            ImporteTotal: '',
          });
        }
        const cliente = porCliente.get(ClienteId);
        cliente.NroOrdenVentas.push(Number(orden.NroOrdenVenta));
        cliente.Cantidad++;
        cliente.ImporteTotalOrdenes += Number(orden.ImporteTotalAFacturar);
        const objetivo = String(orden.Objetivo ?? '').trim();
        if (objetivo && !cliente.Objetivos.includes(objetivo)) cliente.Objetivos.push(objetivo);
      }

      this.jsonRes({
        clientes: [...porCliente.values()],
        // Los originales identifican las filas a actualizar; los otros tres son los que se editan
        comprobantes: comprobantes.map((comprobante: any) => ({
          ComprobanteTipoCodigoOriginal: String(comprobante.ComprobanteTipoCodigo ?? '').trim(),
          ComprobanteNroOriginal: String(comprobante.ComprobanteNro ?? '').trim(),
          ImporteTotalOriginal: comprobante.ImporteTotal,
          ComprobanteTipoCodigo: String(comprobante.ComprobanteTipoCodigo ?? '').trim(),
          ComprobanteNro: String(comprobante.ComprobanteNro ?? '').trim(),
          ImporteTotal: comprobante.ImporteTotal == null ? '' : String(comprobante.ImporteTotal),
          ComprobanteTipo: comprobante.ComprobanteTipo,
          ClienteId: comprobante.ClienteId,
          CantidadOrdenes: comprobante.CantidadOrdenes,
        })),
      }, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  // Estados posibles de una orden de venta, para el combo de la edición masiva
  async getEstados(req: Request, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const estados = await queryRunner.query(`
        SELECT EstadoOrdenVentaCod AS value, TRIM(Descripcion) AS label FROM EstadoOrdenVenta
      `);

      this.jsonRes(estados, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  async getOrdenVentaAuditoria(req: Request, res: Response, next: NextFunction) {
    const NroOrdenVenta = Number(req.params.NroOrdenVenta);
    if (!NroOrdenVenta) return this.jsonRes(null, res);

    const queryRunner = await getConnection(res.locals.userName);

    try {
      const auditoria = await queryRunner.query(`
        SELECT ord.NroOrdenVenta,
          ord.AudUsuarioIng, ord.AudFechaIng, ord.AudIpIng,
          ord.AudUsuarioMod, ord.AudFechaMod, ord.AudIpMod
        FROM OrdenVenta ord
        WHERE ord.NroOrdenVenta = @0
      `, [NroOrdenVenta]);




      if (auditoria[0]) {
        const row = auditoria[0]
        const resp = [
          { Evento: 'Alta', Usuario: row.AudUsuarioIng, Fecha: row.AudFechaIng, Ip: row.AudIpIng },
          { Evento: 'Última modificación', Usuario: row.AudUsuarioMod, Fecha: row.AudFechaMod, Ip: row.AudIpMod }
        ]
        this.jsonRes(resp, res);
      } else
        this.jsonRes([], res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }
}
