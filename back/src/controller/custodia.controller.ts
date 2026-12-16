import type { NextFunction, Response } from "express";
import { BaseController, ClientException } from "./base.controller.ts";
import { getConnection } from "../data-source.ts";
import { filtrosToSql, isOptions, orderToSQL } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Options } from "../schemas/filtro.ts";
import type { QueryRunner } from "typeorm";
import { AsistenciaController } from "./asistencia.controller.ts";
import { AccesoBotController } from "../acceso-bot/acceso-bot.controller.ts";
import { logger } from "../logger/logger.ts";
import { domicilioController } from "./controller.module.ts";

const columnsObjCustodia: any[] = [
    {
        id: 'id', name: 'Codigo', field: 'id',
        fieldName: "obj.CustodiaCodigo",
        sortable: true,
        type: 'number',
        minWidth: 100,
        searchType: "number",
    },
    {
        id: 'responsable', name: 'Responsable', field: 'Responsable.fullName',
        fieldName: "obj.ResponsableId",
        sortable: true,
        type: 'string',
        formatter: 'complexObject',
        params: {
            complexFieldLabel: 'Responsable.fullName',
        },
        searchComponent: "inputForPersonalSearch",
        searchType: "number",
        // maxWidth: 170,
        minWidth: 100,
    },
    {
        id: 'ClienteId', name: 'Cliente', field: 'Cliente.fullName',
        fieldName: "obj.ClienteId",
        sortable: true,
        type: 'string',
        formatter: 'complexObject',
        params: {
            complexFieldLabel: 'Cliente.fullName',
        },
        searchComponent: "inputForClientSearch",
        searchType: "number",
        // maxWidth: 170,
        minWidth: 100,
        hidden: false,
        searchHidden: false
    },
    {
        name: "CUIT Cliente",
        type: "string",
        id: "ClienteFacturacionCUIT",
        field: "ClienteFacturacionCUIT",
        fieldName: "fac.ClienteFacturacionCUIT",
        sortable: true,
        hidden: true,
        searchHidden: false,
        minWidth: 100,
        maxWidth: 100
    },
    {
        id: 'DescripcionRequirente', name: 'Solicitado por', field: 'DescripcionRequirente',
        fieldName: "obj.DescripcionRequirente",
        sortable: true,
        type: 'string',
        ponent: "inputForRequirenteSearch",
        searchType: "string",
        minWidth: 110,
        hidden: true,
        searchHidden: false

    },
    {
        id: 'Descripcion', name: 'Descripcion', field: 'Descripcion',
        fieldName: "obj.Descripcion",
        sortable: true,
        type: 'text',
        // maxWidth: 300,
        minWidth: 230,
        hidden: true,
        searchHidden: false
    },

    {
        id: 'FechaInicio', name: 'Fecha Inicio', field: 'FechaInicio',
        fieldName: "obj.FechaInicio",
        type: 'date',
        // maxWidth: 150,
        minWidth: 90,
        searchComponent: "inputForFechaSearch",
        searchType: "date",
        sortable: true,
        searchHidden: false,
        hidden: false,
    },
    {
        id: 'HoraInicio', name: 'Hora Inicio', field: 'HoraInicio',
        type: 'string',
        searchType: "string",
        sortable: true,
        searchHidden: true,
        hidden: false,
        minWidth: 70,
    },
    {
        id: 'Origen', name: 'Origen', field: 'Origen',
        fieldName: "obj.Origen",
        sortable: true,
        type: 'string',
        // maxWidth: 180,
        minWidth: 140,
    },
    {
        // Sale del JSON de la dirección: no se filtra ni ordena
        id: 'ComplementoOrigen', name: 'Complemento Origen', field: 'ComplementoOrigen',
        sortable: false,
        type: 'string',
        searchHidden: true,
        minWidth: 100,
        hidden: true,
    },
    {
        id: 'Destino', name: 'Destino', field: 'Destino',
        fieldName: "obj.Destino",
        sortable: true,
        type: 'string',
        // maxWidth: 180,
        minWidth: 140,
    },
    {
        // Sale del JSON de la dirección: no se filtra ni ordena
        id: 'ComplementoDestino', name: 'Complemento Destino', field: 'ComplementoDestino',
        sortable: false,
        type: 'string',
        searchHidden: true,
        minWidth: 100,
        hidden: true,
    },
    {
        id: 'FechaFin', name: 'Fecha Fin', field: 'FechaFin',
        fieldName: "obj.FechaFin",
        type: 'date',
        searchComponent: "inputForFechaSearch",
        searchType: "date",
        sortable: true,
        searchHidden: false,
        //        hidden: true,
        minWidth: 90,
    },
    {
        id: 'HoraFin', name: 'Hora Fin', field: 'HoraFin',
        type: 'string',
        searchType: "string",
        sortable: true,
        searchHidden: true,
        hidden: false,
        minWidth: 70,
    },
    {
        id: 'DescripcionFacturacion', name: 'Desp/Oper/Ref', field: 'DescripcionFacturacion',
        fieldName: "obj.DescripcionFacturacion",
        sortable: true,
        type: 'string',
        // maxWidth: 180,
        // minWidth: 50,
        hidden: true,
    },

    {
        id: 'CantidadModulos', name: 'Cant. módulos', field: 'CantidadModulos',
        fieldName: "obj.CantidadModulos",
        sortable: true,
        type: 'number',
        //maxWidth: 110,
        minWidth: 60,
        searchType: "number",
    },
    {
        id: 'ImporteModulo', name: 'Importe módulo', field: 'ImporteModulo',
        fieldName: "obj.ImporteModulo",
        sortable: true,
        type: 'currency',
        //maxWidth: 110,
        minWidth: 80,
        searchType: "float",
    },
    {
        id: 'CantidadHorasExcedente', name: 'Horas excedentes', field: 'CantidadHorasExcedente',
        fieldName: "obj.CantidadHorasExcedente",
        sortable: true,
        type: 'float',
        //maxWidth: 110,
        minWidth: 60,
        searchType: "float",
    },
    {
        id: 'ImporteHorasExcedente', name: 'Importe hora excedente', field: 'ImporteHorasExcedente',
        fieldName: "obj.ImporteHorasExcedente",
        sortable: true,
        type: 'currency',
        //maxWidth: 110,
        minWidth: 80,
        searchType: "number",
    },
    {
        id: 'CantidadKmExcedente', name: 'Km excedentes', field: 'CantidadKmExcedente',
        fieldName: "obj.CantidadKmExcedente",
        sortable: true,
        type: 'float',
        //maxWidth: 110,
        minWidth: 60,
        searchType: "float",
    },
    {
        id: 'ImporteKmExcedente', name: 'Importe km excedente', field: 'ImporteKmExcedente',
        fieldName: "obj.ImporteKmExcedente",
        sortable: true,
        type: 'currency',
        //maxWidth: 110,
        minWidth: 80,
        searchType: "float",
    },
    {
        id: 'ImportePeaje', name: 'Importe Peaje', field: 'ImportePeaje',
        fieldName: "obj.ImportePeaje",
        sortable: true,
        type: 'currency',
        //maxWidth: 110,
        minWidth: 80,
        searchType: "float",
    },
    {
        id: 'ImporteFactura', name: 'Importe a Facturar', field: 'ImporteFactura',
        fieldName: "obj.ImporteFactura",
        sortable: true,
        type: 'currency',
        //maxWidth: 110,
        minWidth: 110,
        searchType: "float",
    },
    {
        id: "diferencia", name: "Diferencia", field: "diferencia",
        type: "float",
        sortable: true,
        hidden: false,
        searchHidden: true,
        minWidth: 110,
    },
    {
        id: 'FechaLiquidacion', name: 'Fecha Liquidacion', field: 'FechaLiquidacion',
        fieldName: "obj.FechaLiquidacion",
        type: 'date',
        searchComponent: "inputForFechaSearch",
        searchType: "date",
        sortable: true,
        searchHidden: false,
        hidden: false,
        minWidth: 110,
    },
    {
        id: 'Estado', name: 'Estado', field: 'Estado.label',
        fieldName: "obj.EstadoCodigo",
        sortable: true,
        type: 'string',
        formatter: 'complexObject',
        params: {
            complexFieldLabel: 'Estado.label',
        },
        searchComponent: "inputForEstadoCustSearch",
        searchType: "number",
        //maxWidth: 110,
        minWidth: 100,
    },
    {
        id: "ApellidoNombre", name: "Apellido Nombre", field: "ApellidoNombre",
        type: "string",
        fieldName: "percus.PersonalId",
        searchComponent: "inputForPersonalSearch",
        searchType: "number",
        sortable: true,
        hidden: true,
        searchHidden: false
    },
    {
        id: "Patente", name: "Patente", field: "Patente",
        type: "string",
        fieldName: "regveh.Patente",
        // searchComponent:"inputForPatenteSearch",
        searchType: "string",
        sortable: true,
        hidden: true,
        searchHidden: false,
    },
    {
        id: "NumeroFactura", name: "Número Factura", field: "NumeroFactura",
        type: "number",
        fieldName: "obj.NumeroFactura",
        searchType: "number",
        sortable: true,
        hidden: true,
        searchHidden: false,
        minWidth: 100,
    },
]

const columnsObjCustodiaHistory: any[] = [
    {
        id: 'id', name: 'id', field: 'id',
        // fieldName: "",
        type: 'string',
        searchType: "string",
        sortable: true,
        hidden: true,
        searchHidden: true
    },
    {
        id: 'usuario_ing', name: 'Usuario Ing', field: 'usuario_ing',
        fieldName: "obj.usuario_ing",
        type: 'string',
        searchType: "string",
        sortable: true,
        hidden: false,
        searchHidden: false
    },
    {
        id: 'fecha_ing', name: 'Fecha Ing', field: 'fecha_ing',
        fieldName: "obj.fecha_ing",
        type: 'dateTime',
        searchType: "date",
        sortable: true,
        hidden: false,
        searchHidden: false
    },
    {
        id: 'usuario_mod', name: 'Usuario Mod', field: 'usuario_mod',
        fieldName: "obj.usuario_mod",
        type: 'string',
        searchType: "string",
        sortable: true,
        hidden: false,
        searchHidden: false
    },
    {
        id: 'fecha_mod', name: 'Fecha Mod', field: 'fecha_mod',
        fieldName: "obj.fecha_mod",
        type: 'dateTime',
        searchType: "date",
        sortable: true,
        hidden: false,
        searchHidden: false
    },
]

const columnsPersonalCustodia: any[] = [
    {
        id: 'id', name: 'id', field: 'id',
        // fieldName: "",
        type: 'string',
        searchType: "string",
        sortable: true,
        hidden: true,
        searchHidden: true
    },
    {
        id: "ApellidoNombre",
        name: "Apellido Nombre",
        field: "ApellidoNombre",
        type: "string",
        fieldName: "per.PersonalId",
        searchComponent: "inputForPersonalSearch",
        searchType: "number",
        sortable: true,
        searchHidden: false,
        hidden: false,
    },
    {
        id: "ApellidoNombreResponsable",
        name: "Responsable",
        field: "ApellidoNombreResponsable",
        type: "string",
        fieldName: "perres.PersonalId",
        searchComponent: "inputForPersonalSearch",
        searchType: "number",
        sortable: true,
        searchHidden: false,
        hidden: false,
    },

    {
        id: 'CustodiaCodigo', name: 'Codigo', field: 'CustodiaCodigo',
        fieldName: "obj.CustodiaCodigo",
        type: 'number',
        searchType: "number",
        sortable: true,
        searchHidden: false,
        hidden: false,
    },
    {
        id: 'cliente', name: 'Cliente', field: 'Cliente.fullName',
        fieldName: "cli.ClienteId",
        type: 'string',
        formatter: 'complexObject',
        params: {
            complexFieldLabel: 'Cliente.fullName',
        },
        searchComponent: "inputForClientSearch",
        searchType: "number",
        sortable: true,
        searchHidden: false,
        hidden: false,
        minWidth: 100,
    },
    {
        id: 'FechaInicio', name: 'Fecha Inicio', field: 'FechaInicio',
        fieldName: "obj.FechaInicio",
        type: 'date',
        searchComponent: "inputForFechaSearch",
        searchType: "date",
        sortable: true,
        searchHidden: false,
        hidden: false,
        maxWidth: 120,
    },
    {
        id: 'FechaFin', name: 'Fecha Fin', field: 'FechaFin',
        fieldName: "obj.FechaFin",
        type: 'date',
        searchComponent: "inputForFechaSearch",
        searchType: "date",
        sortable: true,
        searchHidden: false,
        hidden: false,
        maxWidth: 120,
    },
    {
        id: 'FechaLiquidacion', name: 'Fecha Liquidacion', field: 'FechaLiquidacion',
        fieldName: "obj.FechaLiquidacion",
        type: 'date',
        searchComponent: "inputForFechaSearch",
        searchType: "date",
        sortable: true,
        searchHidden: false,
        hidden: false,
        maxWidth: 120,
    },
    {
        id: 'EstadoCodigo', name: 'Estado', field: 'EstadoCodigo',
        fieldName: "obj.EstadoCodigo",
        type: 'string',
        formatter: 'complexObject',
        params: {
            complexFieldLabel: 'Estado.label',
        },
        searchComponent: "inputForEstadoCustSearch",
        searchType: "number",
        sortable: true,
        searchHidden: false,
        hidden: false,
    },
    {
        id: 'categoria', name: 'Categoria', field: 'categoria',
        // fieldName: "obj.objetivo_custodia_id",
        type: 'string',
        searchType: "string",
        sortable: true,
        searchHidden: true,
        hidden: false,
    },
    {
        id: 'tipo_importe', name: 'Tipo de Importe', field: 'tipo_importe',
        // fieldName: "obj.objetivo_custodia_id",
        type: 'string',
        searchType: "string",
        sortable: true,
        searchHidden: true,
        hidden: false,
    },
    {
        id: 'Horas', name: 'Horas', field: 'Horas',
        // fieldName: "obj.impo_facturar",
        type: 'number',
        searchType: "float",
        sortable: true,
        searchHidden: true,
        hidden: false,
    },
    {
        id: 'ImporteSumaFija', name: 'Suma Fija', field: 'ImporteSumaFija',
        // fieldName: "obj.impo_facturar",
        type: 'currency',
        searchType: "float",
        sortable: true,
        searchHidden: true,
        hidden: false,
    },
    {
        id: 'Importe', name: 'Importe', field: 'Importe',
        // fieldName: "obj.impo_facturar",
        type: 'currency',
        searchType: "float",
        sortable: true,
        searchHidden: true,
        hidden: false,
    },
]

const estados: any[] = [
    { value: 0, label: 'Pendiente' },
    { value: 1, label: 'Finalizado' },
    { value: 2, label: 'Cancelado' },
    { value: 3, label: 'A facturar' },
    { value: 4, label: 'Facturado' },
    { value: 5, label: 'No facturable' }
]// value = tipo , label = descripcion

export class CustodiaController extends BaseController {
    /*
        static async listCustodiasPendientes(anio: number, mes: number) {
            const queryRunner = await getConnection(res.locals.userName);
            return queryRunner.query(`SELECT c.fecha_inicio, c.responsable_id, p.PersonalId, CONCAT (TRIM(p.PersonalApellido),', ',TRIM(p.PersonalNombre)) ResponsableDetalle
                FROM lige.dbo.objetivocustodia c 
                JOIN Personal p ON p.PersonalId = c.responsable_id 
                WHERE c.fecha_liquidacion IS NULL AND c.estado = 0
            `, [anio, mes])
        }
    */
    static async listCustodiasPendientesLiqui(anio: number, mes: number, diascorrimiento: number = 3, queryRunner: QueryRunner) {
        diascorrimiento = diascorrimiento * -1
        //New Table
        return queryRunner.query(`SELECT obj.CustodiaCodigo, obj.ResponsableId, obj.ClienteId, obj.FechaInicio,
            obj.Origen, obj.FechaFin, obj.Destino, obj.EstadoCodigo, TRIM(cli.ClienteDenominacion) ClienteDenominacion,
            CONCAT(TRIM(per.PersonalApellido),', ', TRIM(per.PersonalNombre)) ResponsableDetalle, obj.ImporteFactura,
            obj.FechaLiquidacion,1, DATEADD(DAY,@0,EOMONTH(DATEFROMPARTS(@1,@2,1))) FechaLimite
            FROM Custodia obj
            JOIN Personal per ON per.PersonalId = obj.ResponsableId
            JOIN Cliente cli ON cli.ClienteId = obj.ClienteId
            
            WHERE obj.FechaLiquidacion IS NULL AND obj.EstadoCodigo <>2 
            AND obj.FechaInicio <= DATEADD(DAY,@0,EOMONTH(DATEFROMPARTS(@1,@2,1))) AND obj.FechaInicio >= DATEADD(DAY,@0,DATEFROMPARTS(@1,@2,1))
        `, [diascorrimiento, anio, mes])
    }

    async addObjetivoCustodiaQuery(queryRunner: any, objetivoCustodia: any, usuario: any, ip: any) {
        const CustodiaCodigo = objetivoCustodia.id
        const ResponsableId = objetivoCustodia.ResponsableId
        const ClienteId = objetivoCustodia.ClienteId
        const DescripcionRequirente = objetivoCustodia.DescripcionRequirente ? objetivoCustodia.DescripcionRequirente : null
        const Descripcion = objetivoCustodia.Descripcion ? objetivoCustodia.Descripcion : null
        const FechaInicio = new Date(objetivoCustodia.FechaInicio)
        // const Origen = objetivoCustodia.Origen
        const Origen = objetivoCustodia.direccionOrigen.display_name
        const OrigenJson = JSON.stringify({ ...objetivoCustodia.direccionOrigen, complemento: objetivoCustodia.complementoOrigen ?? '' })
        const FechaFin = objetivoCustodia.FechaFin ? new Date(objetivoCustodia.FechaFin) : null
        // const Destino = objetivoCustodia.Destino ? objetivoCustodia.Destino : null
        const Destino = objetivoCustodia.direccionDestino ? objetivoCustodia.direccionDestino.display_name : null
        const DestinoJson = objetivoCustodia.direccionDestino ? JSON.stringify({ ...objetivoCustodia.direccionDestino, complemento: objetivoCustodia.complementoDestino ?? '' }) : null
        const CantidadModulos = objetivoCustodia.CantidadModulos ? objetivoCustodia.CantidadModulos : null
        const ImporteModulo = objetivoCustodia.ImporteModulo ? objetivoCustodia.ImporteModulo : null
        const CantidadHorasExcedente = objetivoCustodia.CantidadHorasExcedente ? objetivoCustodia.CantidadHorasExcedente : null
        const ImporteHorasExcedente = objetivoCustodia.ImporteHorasExcedente ? objetivoCustodia.ImporteHorasExcedente : null
        const CantidadKmExcedente = objetivoCustodia.CantidadKmExcedente ? objetivoCustodia.CantidadKmExcedente : null
        const ImporteKmExcedente = objetivoCustodia.ImporteKmExcedente ? objetivoCustodia.ImporteKmExcedente : null
        const ImportePeaje = objetivoCustodia.ImportePeaje ? objetivoCustodia.ImportePeaje : null
        const ImporteFactura = Number(CantidadModulos) * Number(ImporteModulo) + Number(CantidadHorasExcedente) * Number(ImporteHorasExcedente) + Number(CantidadKmExcedente) * Number(ImporteKmExcedente) + Number(ImportePeaje)
        const NumeroFactura = objetivoCustodia.NumeroFactura ? objetivoCustodia.NumeroFactura : null
        const DescripcionFacturacion = objetivoCustodia.DescripcionFacturacion ? objetivoCustodia.DescripcionFacturacion : null
        const EstadoCodigo = objetivoCustodia.EstadoCodigo ? objetivoCustodia.EstadoCodigo : 0
        const fechaActual = objetivoCustodia.fechaActual ? objetivoCustodia.fechaActual : new Date()
        const fechaLiquidacionLast = new Date(objetivoCustodia.anio, objetivoCustodia.mes, 0, 20, 59, 59, 999)
        const fechaLiquidacionNew = (fechaActual > fechaLiquidacionLast) ? fechaLiquidacionLast : fechaActual

        const periodo = await queryRunner.query(`
            SELECT TOP 1 *, CAST (EOMONTH(CONCAT(anio,'-',mes,'-',1)) AS DATETIME)+'23:59:59' AS FechaCierre FROM lige.dbo.liqmaperiodo WHERE ind_recibos_generados = 1 ORDER BY anio DESC, mes DESC
        `)

        if (new Date(periodo[0].FechaCierre) > fechaLiquidacionNew && this.valByEstado(EstadoCodigo))
            throw new ClientException(`No se puede cerrar la custodia en el período ${objetivoCustodia.mes}/${objetivoCustodia.anio}`)


        const FechaLiquidacion = (this.valByEstado(EstadoCodigo)) ? fechaLiquidacionNew : null

        //NEW TABLE
        return queryRunner.query(`
            INSERT Custodia(CustodiaCodigo, ResponsableId, ClienteId, DescripcionRequirente,
                Descripcion, FechaInicio, Origen, FechaFin, Destino, CantidadModulos, ImporteModulo, CantidadHorasExcedente,
                ImporteHorasExcedente, CantidadKmExcedente, ImporteKmExcedente, ImportePeaje, ImporteFactura, DescripcionFacturacion, NumeroFactura, EstadoCodigo,
                FechaLiquidacion, AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudIpMod, AudFechaMod
                , OrigenJson, DestinoJson
                )
            VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16, @17, @18, @19, @20, @21, @22, @23, @21, @22, @23, @24, @25)`,
            [CustodiaCodigo, ResponsableId, ClienteId, DescripcionRequirente, Descripcion, FechaInicio, Origen,
                FechaFin, Destino, CantidadModulos, ImporteModulo, CantidadHorasExcedente, ImporteHorasExcedente,
                CantidadKmExcedente, ImporteKmExcedente, ImportePeaje, ImporteFactura, DescripcionFacturacion, NumeroFactura, EstadoCodigo,
                FechaLiquidacion, usuario, ip, fechaActual
                ,OrigenJson, DestinoJson
            ]
        )
    }

    async addRegistroPersonalCustodiaQuery(queryRunner: any, CustodiaCodigo: number, infoPersonal: any, usuario: any, ip: any) {
        const PersonalId = infoPersonal.PersonalId
        const Importe = infoPersonal.Importe ? infoPersonal.Importe : null
        const HorasTrabajadas = infoPersonal.HorasTrabajadas ? infoPersonal.HorasTrabajadas : null
        const ImporteSumaFija = infoPersonal.ImporteSumaFija ? infoPersonal.ImporteSumaFija : null
        const fechaActual = new Date()

        //NEW TABLE
        return await queryRunner.query(`
            INSERT PersonalCustodia(
                PersonalId, CustodiaCodigo, Importe, HorasTrabajadas, ImporteSumaFija,
                AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudIpMod, AudFechaMod
            ) VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @5, @6, @7)`,
            [PersonalId, CustodiaCodigo, Importe, HorasTrabajadas, ImporteSumaFija, usuario, ip, fechaActual]
        )
    }

    async addRegistroVehiculoCustodiaQuery(queryRunner: any, CustodiaCodigo: number, infoVehiculo: any, usuario: any, ip: any) {
        const Patente = String(infoVehiculo.Patente)
        const PersonalId = infoVehiculo.PersonalId
        const ImporteVehiculo = infoVehiculo.ImporteVehiculo ? infoVehiculo.ImporteVehiculo : null
        const PeajeVehiculo = infoVehiculo.PeajeVehiculo ? infoVehiculo.PeajeVehiculo : null
        const fechaActual = new Date()

        //NEW TABLE
        return await queryRunner.query(`
            INSERT VehiculoCustodia(
                Patente, CustodiaCodigo, PersonalId, ImporteVehiculo, PeajeVehiculo, 
                AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudIpMod, AudFechaMod
            ) VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @5, @6, @7)`,
            [Patente.toUpperCase(), CustodiaCodigo, PersonalId, Number(ImporteVehiculo), Number(PeajeVehiculo), usuario, ip, fechaActual]
        )
    }

    async listObjetivoCustodiaByResponsableQuery(queryRunner: any, filterSql: any, orderBy: any, periodo: Date, ResponsableId?: number) {
        let year = 0
        let month = 0
        let condition = ''
        if (periodo) {
            condition = `(obj.FechaLiquidacion IS NULL AND obj.EstadoCodigo IN (0)) OR (DATEPART(YEAR,obj.FechaLiquidacion)=@0 AND  DATEPART(MONTH, obj.FechaLiquidacion)=@1)`
            year = periodo.getFullYear()
            month = periodo.getMonth() + 1
        } else condition = `1=1`
        let search = ''

        if (ResponsableId === undefined) search = `1=1`
        else search = `obj.ResponsableId IN (${ResponsableId})`

        // agregar una variante de que si es jerarquico o responsable de un grupo, triga las custodias que son de su grupo. Pero solo puede ver

        //NEW TABLE
        return await queryRunner.query(`
           SELECT DISTINCT 
                obj.CustodiaCodigo AS id, obj.ResponsableId, obj.ClienteId,
                obj.DescripcionRequirente,
                obj.Descripcion,
                obj.FechaInicio,
                FORMAT(obj.FechaInicio, 'HH:mm') AS HoraInicio,
                obj.Origen,
                obj.FechaFin,
                FORMAT(obj.FechaFin, 'HH:mm') AS HoraFin,
                obj.Destino,
                obj.OrigenJson,
                obj.DestinoJson,
                obj.EstadoCodigo,
                TRIM(cli.ClienteDenominacion) AS Cliente,
                CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre)) AS Responsable,
                obj.ImporteFactura,
                obj.DescripcionFacturacion,
                obj.FechaLiquidacion,
                obj.ImportePeaje,
                obj.ImporteKmExcedente,
                obj.CantidadKmExcedente,
                obj.ImporteHorasExcedente,
                obj.CantidadHorasExcedente,
                obj.ImporteModulo,
                obj.CantidadModulos,
                obj.NumeroFactura,
                IIF(
                    obj.ImporteFactura > 0,
                    100 - (ISNULL(regveh.COSTO,0) + ISNULL(regper.COSTO,0)) * 100 / obj.ImporteFactura,
                    0
                ) AS diferencia,
                regper.HorasTrabajadas,
                fac.ClienteFacturacionCUIT,
            1
            FROM Custodia obj
            JOIN Personal per 
                ON per.PersonalId = obj.ResponsableId
            JOIN Cliente cli 
                ON cli.ClienteId = obj.ClienteId
            LEFT JOIN (
                SELECT 
                    regveh.CustodiaCodigo,
                    SUM(ISNULL(regveh.ImporteVehiculo,0) + ISNULL(regveh.PeajeVehiculo,0)) AS COSTO
                FROM VehiculoCustodia regveh
                GROUP BY regveh.CustodiaCodigo
            ) regveh 
                ON regveh.CustodiaCodigo = obj.CustodiaCodigo
            LEFT JOIN (
                SELECT 
                    regper.CustodiaCodigo,
                    SUM(ISNULL(regper.Importe,0)) AS COSTO,
                    SUM(ISNULL(regper.HorasTrabajadas,0)) AS HorasTrabajadas
                FROM PersonalCustodia regper
                GROUP BY regper.CustodiaCodigo
            ) regper 
                ON regper.CustodiaCodigo = obj.CustodiaCodigo
            LEFT JOIN PersonalCustodia percus 
                ON percus.CustodiaCodigo = obj.CustodiaCodigo
            LEFT JOIN ClienteFacturacion fac ON fac.ClienteId = cli.ClienteId AND fac.ClienteFacturacionId= (SELECT MAX(facmax.ClienteFacturacionId) FROM ClienteFacturacion facmax WHERE facmax.ClienteId = cli.ClienteId)

            WHERE (${condition})
            AND (${search}) AND (${filterSql}) 
            ${orderBy}`, [year, month])
    }


    getPreviousMonthYear(year: number, month: number): { year: number, month: number } {
        if (month === 1) {
            return { year: year - 1, month: 12 };
        } else {
            return { year: year, month: month - 1 };
        }
    }


    async updateObjetivoCustodiaQuery(queryRunner: any, objetivoCustodia: any, usuario: any, ip: any) {
        const CustodiaCodigo = objetivoCustodia.CustodiaCodigo
        const ClienteId = objetivoCustodia.ClienteId
        const DescripcionRequirente = objetivoCustodia.DescripcionRequirente ? objetivoCustodia.DescripcionRequirente : null
        const Descripcion = objetivoCustodia.Descripcion ? objetivoCustodia.Descripcion : null
        const FechaInicio = new Date(objetivoCustodia.FechaInicio)
        // const Origen = objetivoCustodia.Origen
        const Origen = objetivoCustodia.direccionOrigen.display_name
        const OrigenJson = JSON.stringify({ ...objetivoCustodia.direccionOrigen, complemento: objetivoCustodia.complementoOrigen ?? '' })
        const FechaFin = objetivoCustodia.FechaFin ? new Date(objetivoCustodia.FechaFin) : null
        // const Destino = objetivoCustodia.Destino
        const Destino = objetivoCustodia.direccionDestino? objetivoCustodia.direccionDestino.display_name : null
        const DestinoJson = objetivoCustodia.direccionDestino? JSON.stringify({ ...objetivoCustodia.direccionDestino, complemento: objetivoCustodia.complementoDestino ?? '' }) : null
        const CantidadModulos = Number(objetivoCustodia.CantidadModulos) ? Number(objetivoCustodia.CantidadModulos) : null
        const ImporteModulo = Number(objetivoCustodia.ImporteModulo) ? Number(objetivoCustodia.ImporteModulo) : null
        const CantidadHorasExcedente = Number(objetivoCustodia.CantidadHorasExcedente) ? Number(objetivoCustodia.CantidadHorasExcedente) : null
        const ImporteHorasExcedente = Number(objetivoCustodia.ImporteHorasExcedente) ? Number(objetivoCustodia.ImporteHorasExcedente) : null
        const CantidadKmExcedente = Number(objetivoCustodia.CantidadKmExcedente) ? Number(objetivoCustodia.CantidadKmExcedente) : null
        const ImporteKmExcedente = Number(objetivoCustodia.ImporteKmExcedente) ? Number(objetivoCustodia.ImporteKmExcedente) : null
        const ImportePeaje = Number(objetivoCustodia.ImportePeaje) ? Number(objetivoCustodia.ImportePeaje) : null
        const ImporteFactura = Number(CantidadModulos) * Number(ImporteModulo) + Number(CantidadHorasExcedente) * Number(ImporteHorasExcedente) + Number(CantidadKmExcedente) * Number(ImporteKmExcedente) + Number(ImportePeaje)
        const NumeroFactura = objetivoCustodia.NumeroFactura ? objetivoCustodia.NumeroFactura : null
        const DescripcionFacturacion = objetivoCustodia.DescripcionFacturacion ? objetivoCustodia.DescripcionFacturacion : null
        const EstadoCodigo = objetivoCustodia.EstadoCodigo ? objetivoCustodia.EstadoCodigo : 0
        const fechaActual = objetivoCustodia.fechaActual ? objetivoCustodia.fechaActual : new Date()
        const fechaLiquidacionLast = new Date(objetivoCustodia.anio, objetivoCustodia.mes, 0, 20, 59, 59, 999)
        const fechaLiquidacionNew = (fechaActual > fechaLiquidacionLast) ? fechaLiquidacionLast : fechaActual
        let FechaLiquidacion = (!objetivoCustodia.FechaLiquidacion && (EstadoCodigo == 1 || EstadoCodigo == 3 || EstadoCodigo == 4 || EstadoCodigo == 5)) ? fechaLiquidacionNew : objetivoCustodia.FechaLiquidacion

        if (EstadoCodigo != 1 && EstadoCodigo != 3 && EstadoCodigo != 4 && EstadoCodigo != 5)
            FechaLiquidacion = null

        const periodo = await queryRunner.query(`
            SELECT TOP 1 *, CAST (EOMONTH(CONCAT(anio,'-',mes,'-',1)) AS DATETIME)+'23:59:59' AS FechaCierre FROM lige.dbo.liqmaperiodo WHERE ind_recibos_generados = 1 ORDER BY anio DESC, mes DESC
        `)

        if (new Date(periodo[0].FechaCierre) > fechaLiquidacionNew && (EstadoCodigo == 1 || EstadoCodigo == 3 || EstadoCodigo == 4 || EstadoCodigo == 5) && objetivoCustodia.FechaLiquidacion == null)
            throw new ClientException(`No se puede cerrar la custodia en el período ${objetivoCustodia.mes}/${objetivoCustodia.anio}`)

        //NEW TABLE
        return queryRunner.query(`
            UPDATE Custodia
            SET 
                ClienteId = @1,
                DescripcionRequirente = @2,
                Descripcion = @3,
                FechaInicio = @4,
                Origen = @5,
                FechaFin = @6,
                Destino = @7,
                CantidadModulos = @8,
                ImporteModulo = @9,
                CantidadHorasExcedente = @10,
                ImporteHorasExcedente = @11,
                CantidadKmExcedente = @12,
                ImporteKmExcedente = @13,
                ImportePeaje = @14,
                ImporteFactura = @15,
                DescripcionFacturacion = @16,
                NumeroFactura = @17,
                EstadoCodigo = @18,
                FechaLiquidacion = @19,
                AudUsuarioMod = @20,
                AudIpMod = @21,
                AudFechaMod = @22
                , OrigenJson = @23, DestinoJson = @24
            WHERE CustodiaCodigo = @0`,
            [CustodiaCodigo, ClienteId, DescripcionRequirente, Descripcion, FechaInicio, Origen, FechaFin, Destino,
                CantidadModulos, ImporteModulo, CantidadHorasExcedente, ImporteHorasExcedente, CantidadKmExcedente, ImporteKmExcedente,
                ImportePeaje, ImporteFactura, DescripcionFacturacion, NumeroFactura, EstadoCodigo, FechaLiquidacion, usuario, ip, fechaActual
                , OrigenJson, DestinoJson
            ]
        )
    }

    async updateRegistroPersonalCustodiaQuery(queryRunner: any, infoPersonal: any, usuario: any, ip: any) {
        const PersonalId = infoPersonal.PersonalId
        const CustodiaCodigo = infoPersonal.CustodiaCodigo
        const Importe = infoPersonal.Importe ? infoPersonal.Importe : null
        const HorasTrabajadas = infoPersonal.HorasTrabajadas ? infoPersonal.HorasTrabajadas : null
        const ImporteSumaFija = infoPersonal.ImporteSumaFija ? infoPersonal.ImporteSumaFija : null
        const fechaActual = new Date()

        //NEW TABLE
        return await queryRunner.query(`
            UPDATE PersonalCustodia
            SET 
                PersonalId = @1,
                Importe = @2,
                HorasTrabajadas = @6,
                ImporteSumaFija = @7,
                AudUsuarioMod = @3,
                AudIpMod = @4,
                AudFechaMod = @5
            WHERE CustodiaCodigo = @0`,
            [CustodiaCodigo, PersonalId, Importe, usuario, ip, fechaActual, HorasTrabajadas, ImporteSumaFija]
        )
    }

    async updateRegistroVehiculoCustodiaQuery(queryRunner: any, infoVehiculo: any, usuario: any, ip: any) {
        const CustodiaCodigo = infoVehiculo.CustodiaCodigo
        const Patente = infoVehiculo.Patente
        const PersonalId = infoVehiculo.PersonalId
        const ImporteVehiculo = infoVehiculo.ImporteVehiculo ? infoVehiculo.ImporteVehiculo : null
        const PeajeVehiculo = infoVehiculo.PeajeVehiculo ? infoVehiculo.PeajeVehiculo : null
        const fechaActual = new Date()

        //NEW TABLE
        return await queryRunner.query(`
            UPDATE VehiculoCustodia
            SET 
                Patente = @1,
                PersonalId = @2,
                ImporteVehiculo = @3,
                PeajeVehiculo = @4,
                AudUsuarioMod = @5,
                AudIpMod = @6,
                AudFechaMod = @7
            WHERE CustodiaCodigo = @0`,
            [CustodiaCodigo, Patente, PersonalId, ImporteVehiculo, PeajeVehiculo, usuario, ip, fechaActual]
        )

    }

    async getObjetivoCustodiaQuery(queryRunner: any, CustodiaCodigo: any) {
        //NEW TABLE
        const result = await queryRunner.query(`
        SELECT 
            obj.CustodiaCodigo,
            obj.ResponsableId,
            CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre)) AS Responsable,
            obj.ClienteId,
            obj.DescripcionRequirente,
            obj.Descripcion,
            obj.FechaInicio,
            obj.Origen,
            obj.FechaFin,
            obj.Destino,
            obj.CantidadModulos,
            obj.ImporteModulo ,
            obj.CantidadHorasExcedente ,
            obj.ImporteHorasExcedente ,
            obj.CantidadKmExcedente ,
            obj.DescripcionFacturacion ,
            obj.ImporteKmExcedente ,
            obj.ImportePeaje ,
            obj.ImporteFactura ,
            obj.EstadoCodigo ,
            obj.NumeroFactura ,
            obj.FechaLiquidacion,
            obj.AudUsuarioIng ,
            obj.AudIpIng ,
            obj.AudFechaIng ,
            obj.AudUsuarioMod ,
            obj.AudIpMod ,
            obj.AudFechaMod 
            , obj.OrigenJson, obj.DestinoJson
        FROM Custodia obj
        INNER JOIN Cliente cli 
            ON cli.ClienteId = obj.ClienteId
        INNER JOIN Personal per 
            ON per.PersonalId = obj.ResponsableId
        WHERE obj.CustodiaCodigo = @0`,
            [CustodiaCodigo])

        if (result[0].OrigenJson) {
            try {
                const parse = JSON.parse(result[0].OrigenJson);
                if (parse !== null && typeof parse === 'object' && !Array.isArray(parse)) {
                    result[0].direccionOrigen = parse;
                    result[0].complementoOrigen = parse?.complemento ?? '';
                }
            } catch (error) {}
        } else {
            result[0].direccionOrigen = {
            source: 'manual',
            lat : '',
            lon : '',
            street: '',
            housenumber: '',
            postcode: '',
            iso3166_2 : '',
            state: '',
            county: '',
            suburb: '',
            display_name: result[0].Origen,
            // IDs ya guardados, para que no se pierdan al volver a guardar
            ProvinciaId: null,
            LocalidadId: null,
            BarrioId: null,
            }
        }

        if (result[0].DestinoJson) {
            try {
                const parse = JSON.parse(result[0].DestinoJson);
                if (parse !== null && typeof parse === 'object' && !Array.isArray(parse)) {
                    result[0].direccionDestino = parse;
                    result[0].complementoDestino = parse?.complemento ?? '';
                }
            } catch (error) {}
        } else if (result[0].Destino) {
            result[0].direccionDestino = {
            source: 'manual',
            lat : '',
            lon : '',
            street: '',
            housenumber: '',
            postcode: '',
            iso3166_2 : '',
            state: '',
            county: '',
            suburb: '',
            display_name: result[0].Destino,
            // IDs ya guardados, para que no se pierdan al volver a guardar
            ProvinciaId: null,
            LocalidadId: null,
            BarrioId: null,
            }
        }

        return result
    }

    async getRegPersonalObjCustodiaQuery(queryRunner: any, CustodiaCodigo: any) {
        //NEW TABLE
        return await queryRunner.query(`
        SELECT 
            reg.PersonalId ,
            reg.Importe ,
            reg.ImporteSumaFija ,
            reg.HorasTrabajadas 
        FROM PersonalCustodia reg
        INNER JOIN Personal per 
            ON per.PersonalId = reg.PersonalId
        WHERE reg.CustodiaCodigo = @0`,
            [CustodiaCodigo])
    }

    async getRegVehiculoObjCustodiaQuery(queryRunner: any, CustodiaCodigo: any) {
        //NEW TABLE
        return await queryRunner.query(`
        SELECT 
            reg.Patente,
            reg.ImporteVehiculo ,
            reg.PeajeVehiculo ,
            reg.PersonalId
        FROM VehiculoCustodia reg
        INNER JOIN Personal per 
            ON per.PersonalId = reg.PersonalId
        WHERE reg.CustodiaCodigo = @0`,
            [CustodiaCodigo])
    }

    async deleteRegPersonalObjCustodiaQuery(queryRunner: any, custodiaId: any, personalId: any) {
        //NEW TABLE
        return await queryRunner.query(`
        DELETE PersonalCustodia 
        WHERE CustodiaCodigo = @0
        AND PersonalId = @1`,
            [custodiaId, personalId])
    }

    async deleteRegVehiculoObjCustodiaQuery(queryRunner: any, custodiaId: any, patente: any) {
        //NEW TABLE
        return await queryRunner.query(`
        DELETE FROM VehiculoCustodia
        WHERE CustodiaCodigo = @0 AND Patente = @1`,
            [custodiaId, patente])

    }

    async validPersona(PersonalId: number, fechaDesde: Date, queryRunner: QueryRunner, usuario: string, ip: string) {
        let errores: string[] = []
        fechaDesde.setHours(0, 0, 0, 0)
        const sitrev = await queryRunner.query(`SELECT per.PersonalId, CONCAT(TRIM(per.PersonalApellido),' ',TRIM(per.PersonalNombre)) ApellidoNombre, ps.PersonalSituacionRevistaSituacionId, ps.PersonalSituacionRevistaDesde, ps.PersonalSituacionRevistaHasta, sit.SituacionRevistaDescripcion
            FROM Personal per
            LEFT JOIN PersonalSituacionRevista ps  ON ps.PersonalId = per.PersonalId AND ps.PersonalSituacionRevistaDesde <= @1  AND @1 <= ISNULL(ps.PersonalSituacionRevistaHasta,'9999-12-31')
            LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = ps.PersonalSituacionRevistaSituacionId
            WHERE per.PersonalId =@0`,
            [PersonalId, fechaDesde])
        if (sitrev.length == 0) {
            errores.push(`No se encontró la persona con PersonalId: ${PersonalId}`)
        } else {
            if (![2, 12, 11, 20].includes(sitrev[0].PersonalSituacionRevistaSituacionId))
                errores.push(`${sitrev[0].ApellidoNombre} (${PersonalId}) se encuentra en situación de revista ${(sitrev[0].SituacionRevistaDescripcion) ? sitrev[0].SituacionRevistaDescripcion : 'no registrada'} al ${this.dateOutputFormat(fechaDesde)}`)
        }

        const anio = fechaDesde.getFullYear()
        const mes = fechaDesde.getMonth() + 1
        const asistenciaController = new AsistenciaController()
        const categorias = await asistenciaController.getCategoriasPorPersonaQuery(anio, mes, PersonalId, 1, queryRunner);

        const categoria = categorias.filter((cat: any) => cat.TipoAsociadoId == 2 && new Date(cat.PersonalCategoriaDesde) <= fechaDesde && (cat.PersonalCategoriaHasta == null || new Date(cat.PersonalCategoriaHasta) >= fechaDesde)) //CUSTODIA
        if (categoria.length == 0)
            errores.push(`${sitrev[0].ApellidoNombre} (${PersonalId}) no tiene categoría de custodia vigente al ${this.dateOutputFormat(fechaDesde)}`)

        if (categoria.length > 1)
            errores.push(`${sitrev[0].ApellidoNombre} (${PersonalId}) posee mas de una categoría vigente al ${this.dateOutputFormat(fechaDesde)}`)

        if (categoria.length == 1 && !(Number(categoria[0].ValorLiquidacionHoraNormal) > 0))
            errores.push(`${sitrev[0].ApellidoNombre} (${PersonalId}) no tiene cargado importe en la categoria ${categoria[0].CategoriaPersonalDescripcion} vigente al ${this.dateOutputFormat(fechaDesde)}`)

        const perUltRecibo = await queryRunner.query(`SELECT TOP 1 *, EOMONTH(DATEFROMPARTS(anio, mes, 1)) AS FechaCierre FROM lige.dbo.liqmaperiodo WHERE ind_recibos_generados = 1 ORDER BY anio DESC, mes DESC `)
        const perAntUltimo = this.getPreviousMonthYear(perUltRecibo[0].anio, perUltRecibo[0].mes)
        const bot = await AccesoBotController.getBotStatus(perAntUltimo.year, perAntUltimo.month, queryRunner, [PersonalId])

        if (bot[0].visto != 1 && bot[0].doc_id > 0) {

            if (bot[0].registrado == 0) {
                errores.push(`${sitrev[0].ApellidoNombre} no se encuentra registro en el Bot`)
            } else {

                errores.push(`${sitrev[0].ApellidoNombre} el recibo del mes ${perAntUltimo.month}/${perAntUltimo.year} no ha sido visto por la persona`)

                // const sendit = await AccesoBotController.enqueBotMsg(PersonalId, `Recuerde descargar el recibo ${perUltRecibo[0].mes}/${perUltRecibo[0].anio}, se encuentra disponible`, `RECIBO${bot[0].doc_id}`, usuario, ip)
                // if (sendit) errores.push(`${sitrev[0].ApellidoNombre} Se envió notificación recordando que descargue el recibo`)
            }

        }

        return errores
    };


    async addObjetivoCustodia(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        const fieldErrors: { fieldTree: string, kind: string, message: string }[] = []
        const errorCampo = (fieldTree: string, message: string) => fieldErrors.push({ fieldTree, kind: 'server', message })

        try {
            await queryRunner.startTransaction()

            const usuario = res.locals.userName
            const ip = this.getRemoteAddress(req)
            // const ResponsableId = 699
            const ResponsableId = res.locals.PersonalId

            const responsableQuery = await queryRunner.query(`
                SELECT per.PersonalId, CONCAT(TRIM(per.PersonalApellido),', ', TRIM(per.PersonalNombre)) AS ApellidoNombre
                FROM Personal per WHERE per.PersonalId = @0
            `, [ResponsableId])

            if (responsableQuery.length != 1)
                throw new ClientException(`No se a encontrado al personal responsable.`)


            const responsable = responsableQuery[0].ApellidoNombre

            // Igual que la edición masiva: solo Liquidaciones puede grabar una custodia en Facturado
            if (req.body.EstadoCodigo == 4 && !(await this.hasGroup(req, 'Liquidaciones')))
                errorCampo('EstadoCodigo', `Solo el grupo 'Liquidaciones' puede grabar estado Facturado.`)

            // Sin los datos básicos no se puede insertar la cabecera: se corta acá
            // El alta no tiene registro grabado en la base
            fieldErrors.push(...this.valCustodiaForm(req.body, queryRunner, null))
            if (fieldErrors.length)
                throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

            // const newCustodiaCodigo = await BaseController.getProxNumero(queryRunner, `objetivocustodia`, usuario, ip)
            const newCustodiaCodigo = await BaseController.getProxNumero(queryRunner, `Custodia`, usuario, ip)

            const FechaLiquidacion = (this.valByEstado(req.body.EstadoCodigo)) ? new Date() : null

            const fechaActual = new Date()
            const objetivoCustodia = { ...req.body, ResponsableId, id: newCustodiaCodigo, fechaActual }


            const periodo = await queryRunner.query(`
                SELECT TOP 1 *, CAST (EOMONTH(CONCAT(anio,'-',mes,'-',1)) AS DATETIME)+'23:59:59' AS FechaCierre
                FROM lige.dbo.liqmaperiodo WHERE ind_recibos_generados = 1 ORDER BY anio DESC, mes DESC
            `)

            if (new Date(objetivoCustodia.FechaInicio) <= new Date(periodo[0].FechaCierre))
                errorCampo('FechaInicio', `La Fecha inicio de la custodia no puede estar comprendida en un período ya cerrado`)

            if (new Date(objetivoCustodia.FechaInicio).getFullYear() != objetivoCustodia.anio || new Date(objetivoCustodia.FechaInicio).getMonth() + 1 != objetivoCustodia.mes)
                errorCampo('FechaInicio', `La Fecha inicio debe pertenecer al período seleccionado ${objetivoCustodia.mes}/${objetivoCustodia.anio}`)

            await this.addObjetivoCustodiaQuery(queryRunner, objetivoCustodia, usuario, ip)

            const dupPersonal = new Set()
            objetivoCustodia.personal.forEach((obj: any, index: number) => {
                if (!obj.PersonalId) return
                if (dupPersonal.has(obj.PersonalId))
                    errorCampo(`personal[${index}].PersonalId`, `Personal duplicado`)
                dupPersonal.add(obj.PersonalId)
            })

            //NEW TABLE
            await queryRunner.query(`DELETE FROM PersonalCustodia WHERE CustodiaCodigo = @0`, [newCustodiaCodigo])

            let errorCantPersonal: boolean = true
            for (const [index, obj] of objetivoCustodia.personal.entries()) {
                if (!obj.PersonalId) continue
                errorCantPersonal = false
                //Validaciones para FechaLiquidacion
                if (FechaLiquidacion && !obj.HorasTrabajadas) {
                    errorCampo(`personal[${index}].HorasTrabajadas`, `El campo Horas de Personal NO puede estar vacío.`)
                    continue
                }
                if (FechaLiquidacion && !obj.Importe) {
                    errorCampo(`personal[${index}].HorasTrabajadas`, `El Importe de Personal NO puede estar vacío.`)
                    continue
                }

                // Cancelado (2): no se valida a la persona (situación de revista, categoría ni recibo visto)
                if (objetivoCustodia.EstadoCodigo != 2) {
                    const erroresPersona = await this.validPersona(obj.PersonalId, new Date(objetivoCustodia.FechaInicio), queryRunner, usuario, ip);
                    for (const mensaje of erroresPersona)
                        errorCampo(`personal[${index}].PersonalId`, mensaje)
                }

                await this.addRegistroPersonalCustodiaQuery(queryRunner, newCustodiaCodigo, obj, usuario, ip)
            }

            const dupPatente = new Set()
            objetivoCustodia.vehiculos.forEach((obj: any, index: number) => {
                if (!obj.Patente) return
                if (dupPatente.has(obj.Patente))
                    errorCampo(`vehiculos[${index}].Patente`, `Vehículo duplicado`)
                dupPatente.add(obj.Patente)
            })

            //NEW  TABLE
            await queryRunner.query(`DELETE VehiculoCustodia WHERE CustodiaCodigo = @0`, [newCustodiaCodigo])

            let errorCantVehiculo: boolean = true
            for (const [index, obj] of objetivoCustodia.vehiculos.entries()) {
                if (!obj.Patente) continue
                if (obj.Patente.length < 6) {
                    errorCampo(`vehiculos[${index}].Patente`, `La patente no puede tener menos de 6 caracteres.`)
                    continue
                }
                errorCantVehiculo = false
                if (FechaLiquidacion && !obj.ImporteVehiculo) {
                    errorCampo(`vehiculos[${index}].ImporteVehiculo`, `El Importe del vehículo ${obj.Patente} NO puede estar vacío.`)
                    continue
                }
                if (!obj.PersonalId) {
                    errorCampo(`vehiculos[${index}].PersonalId`, `Debe completar el campo Dueño del vehículo ${obj.Patente}`)
                    continue
                }

                await this.addRegistroVehiculoCustodiaQuery(queryRunner, newCustodiaCodigo, obj, usuario, ip)
            }

            if (errorCantVehiculo)
                errorCampo(`vehiculos[0].Patente`, `Debe haber al menos un vehículo por custodia.`)

            if (errorCantPersonal)
                errorCampo(`personal[0].PersonalId`, `Debe haber al menos una persona por custodia.`)

            if (fieldErrors.length)
                throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

            await queryRunner.commitTransaction()
            return this.jsonRes({ custodiaId: newCustodiaCodigo, responsable, AudUsuarioIng: usuario, AudFechaIng: fechaActual }, res, 'Carga Exitosa');
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async listObjetivoCustodiaByResponsable(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            await queryRunner.startTransaction()
            // const ResponsableId = 699
            const ResponsableId = res.locals.PersonalId
            const periodo: Date = req.body.periodo ? new Date(req.body.periodo) : null
            const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };

            const filterSql = filtrosToSql(options.filtros, columnsObjCustodia);
            const orderBy = orderToSQL(options.sort)

            let result: any
            if (await this.hasGroup(req, 'Liquidaciones') || await this.hasGroup(req, 'Liquidaciones Consultas') || await this.hasGroup(req, 'mCustodias')) {
                result = await this.listObjetivoCustodiaByResponsableQuery(queryRunner, filterSql, orderBy, periodo)
            } else {
                result = await this.listObjetivoCustodiaByResponsableQuery(queryRunner, filterSql, orderBy, periodo, ResponsableId)
            }

            let list = result.map((obj: any) => {
                // Los JSON solo se usan para sacar el complemento: no se envían al front
                const { OrigenJson, DestinoJson, ...custodia } = obj
                let ComplementoOrigen = ''
                let ComplementoDestino = ''
                try { ComplementoOrigen = JSON.parse(OrigenJson)?.complemento ?? '' } catch (error) {}
                try { ComplementoDestino = JSON.parse(DestinoJson)?.complemento ?? '' } catch (error) {}

                return {
                    ...custodia,
                    ComplementoOrigen,
                    ComplementoDestino,
                    Responsable: { id: obj.ResponsableId, fullName: obj.Responsable },
                    Cliente: { id: obj.ClienteId, fullName: obj.Cliente },
                    FechaFin: obj.FechaFin ? obj.FechaFin : null,
                    HoraFin: obj.HoraFin ? obj.HoraFin : '',
                    Estado: estados[obj.EstadoCodigo],
                }
            })

            await queryRunner.commitTransaction()
            return this.jsonRes(list, res)
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async infoObjCustodia(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            await queryRunner.startTransaction()
            const CustodiaCodigo = req.params.id
            let infoCustodia = await this.getObjetivoCustodiaQuery(queryRunner, CustodiaCodigo)
            let listPersonal = await this.getRegPersonalObjCustodiaQuery(queryRunner, CustodiaCodigo)
            let listVehiculo = await this.getRegVehiculoObjCustodiaQuery(queryRunner, CustodiaCodigo)

            infoCustodia = infoCustodia[0]
            // delete infoCustodia.id
            delete infoCustodia.ResponsableId
            // delete infoCustodia.EstadoCodigo

            infoCustodia.personal = listPersonal
            infoCustodia.vehiculos = listVehiculo

            await queryRunner.commitTransaction()
            return this.jsonRes(infoCustodia, res)
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async updateObjetivoCustodia(req: any, res: Response, next: NextFunction) {
        const usuario = res.locals.userName
        const queryRunner = await getConnection(usuario);
        const fieldErrors: { fieldTree: string, kind: string, message: string }[] = []
        const errorCampo = (fieldTree: string, message: string) => fieldErrors.push({ fieldTree, kind: 'server', message })

        try {
            await queryRunner.startTransaction()
            const ip = this.getRemoteAddress(req)
            // const ResponsableId = 699
            const ResponsableId = res.locals.PersonalId
            const CustodiaCodigo = req.params.id
            const objetivoCustodia = { ...req.body }

            let infoCustodia = await this.getObjetivoCustodiaQuery(queryRunner, CustodiaCodigo)
            infoCustodia = infoCustodia[0]
            if (!infoCustodia)
                throw new ClientException(`No se encontró la custodia ${CustodiaCodigo}.`)

            const errorEstadoPagada = await this.valEstadoCustodiaPagada(queryRunner, infoCustodia, objetivoCustodia.EstadoCodigo)
            if (errorEstadoPagada.valEstado) {
                errorCampo('EstadoCodigo', errorEstadoPagada.message)
            }

            // Período sin recibos generados: volver a Pendiente deja la custodia sin liquidar
            if (objetivoCustodia.EstadoCodigo == 0) {
                infoCustodia.FechaLiquidacion = null
            }

            if (!(await this.hasGroup(req, 'Liquidaciones')) && !(await this.hasGroup(req, 'mCustodias')) && ResponsableId != infoCustodia.ResponsableId) {
                throw new ClientException(`Únicamente puede modificar el registro ${infoCustodia.Responsable} o pertenecer al grupo 'Liquidaciones' o 'mCustodias'.`)
            }

            if (infoCustodia.EstadoCodigo == 4 && !(await this.hasGroup(req, 'gSistemas')))
                throw new ClientException(`No se puede modificar una custodia facturada. Solo el grupo 'gSistemas' puede hacerlo.`)

            // Igual que la edición masiva: solo Liquidaciones puede pasar una custodia a Facturado
            if (objetivoCustodia.EstadoCodigo == 4 && infoCustodia.EstadoCodigo != 4 && !(await this.hasGroup(req, 'Liquidaciones')))
                errorCampo('EstadoCodigo', `Solo el grupo 'Liquidaciones' puede grabar estado Facturado.`)

            // infoCustodia: la custodia grabada en la base, para saber el estado anterior
            fieldErrors.push(...this.valCustodiaForm(objetivoCustodia, queryRunner, infoCustodia))
            if (fieldErrors.length)
                throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

            let listPersonal = await this.getRegPersonalObjCustodiaQuery(queryRunner, CustodiaCodigo)
            let listVehiculo = await this.getRegVehiculoObjCustodiaQuery(queryRunner, CustodiaCodigo)

            const dupPersonal = new Set()
            objetivoCustodia.personal.forEach((obj: any, index: number) => {
                if (!obj.PersonalId) return
                if (dupPersonal.has(obj.PersonalId))
                    errorCampo(`personal[${index}].PersonalId`, `Personal duplicado`)
                dupPersonal.add(obj.PersonalId)
            })

            // guardo registro pasado
            const newCustodiaCambiosCodigo = await BaseController.getProxNumero(queryRunner, `CustodiaCambios`, usuario, ip)
            await queryRunner.query(`
            INSERT INTO CustodiaCambios(CustodiaCambiosCodigo,CustodiaCodigo, ResponsableId, ClienteId, DescripcionRequirente,
                Descripcion, FechaInicio, Origen, FechaFin, Destino, CantidadModulos, ImporteModulo, CantidadHorasExcedente,
                ImporteHorasExcedente, CantidadKmExcedente, ImporteKmExcedente, ImportePeaje, ImporteFactura, DescripcionFacturacion, NumeroFactura, EstadoCodigo,
                FechaLiquidacion, AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudIpMod, AudFechaMod,
                PersonalCustodia, VehiculoCustodia)
            VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16, @17, @18, @19, @20, @21, @22, @23, @24, @25, @26, @27, @28, @29)`,
                [newCustodiaCambiosCodigo, infoCustodia.CustodiaCodigo, infoCustodia.ResponsableId, infoCustodia.ClienteId, infoCustodia.DescripcionRequirente,
                    infoCustodia.Descripcion, infoCustodia.FechaInicio, infoCustodia.direccionOrigen.display_name, infoCustodia.FechaFin, (infoCustodia.direccionDestino?.display_name || null), infoCustodia.CantidadModulos, infoCustodia.ImporteModulo, infoCustodia.CantidadHorasExcedente,
                    infoCustodia.ImporteHorasExcedente, infoCustodia.CantidadKmExcedente, infoCustodia.ImporteKmExcedente, infoCustodia.ImportePeaje, infoCustodia.ImporteFactura, infoCustodia.DescripcionFacturacion, infoCustodia.NumeroFactura, infoCustodia.EstadoCodigo,
                    infoCustodia.FechaLiquidacion, infoCustodia.AudUsuarioIng, infoCustodia.AudIpIng, infoCustodia.AudFechaIng, infoCustodia.AudUsuarioMod, infoCustodia.AudIpMod, infoCustodia.AudFechaMod,
                    JSON.stringify(listPersonal), JSON.stringify(listVehiculo)])


            //NEW TABLE
            await queryRunner.query(`DELETE FROM PersonalCustodia WHERE CustodiaCodigo = @0`, [CustodiaCodigo])
            // Al pasar a un estado de cierre sin liquidar, los importes son obligatorios
            const cierraSinLiquidar = this.valByEstado(objetivoCustodia.EstadoCodigo) && !infoCustodia.FechaLiquidacion
            const fechaLiquidada = infoCustodia.FechaLiquidacion ? this.dateOutputFormat(infoCustodia.FechaLiquidacion) : ''

            let errorCantPersonal: boolean = true
            for (const [index, obj] of objetivoCustodia.personal.entries()) {
                if (!obj.PersonalId) continue
                errorCantPersonal = false
                if (infoCustodia.FechaLiquidacion && !this.comparePersonal(obj, listPersonal)) {
                    errorCampo(`personal[${index}].PersonalId`, `NO se pueden modificar los campos del Personal. La custodia fue liquidada el día ${fechaLiquidada}.`)
                    continue
                }
                if (cierraSinLiquidar && !obj.HorasTrabajadas) {
                    errorCampo(`personal[${index}].HorasTrabajadas`, `El campo Horas de Personal NO puede estar vacío.`)
                    continue
                }
                if (cierraSinLiquidar && !obj.Importe) {
                    errorCampo(`personal[${index}].HorasTrabajadas`, `El Importe de Personal NO puede estar vacío.`)
                    continue
                }

                // Cancelado (2): no se valida a la persona (situación de revista, categoría ni recibo visto)
                if (objetivoCustodia.EstadoCodigo != 2) {
                    const erroresPersona = await this.validPersona(obj.PersonalId, new Date(objetivoCustodia.FechaInicio), queryRunner, usuario, ip);
                    for (const mensaje of erroresPersona)
                        errorCampo(`personal[${index}].PersonalId`, mensaje)
                }

                await this.addRegistroPersonalCustodiaQuery(queryRunner, CustodiaCodigo, obj, usuario, ip)
            }

            const dupPatente = new Set()
            objetivoCustodia.vehiculos.forEach((obj: any, index: number) => {
                if (!obj.Patente) return
                if (dupPatente.has(obj.Patente))
                    errorCampo(`vehiculos[${index}].Patente`, `Vehículo duplicado`)
                dupPatente.add(obj.Patente)
            })

            //NEW  TABLE
            await queryRunner.query(`DELETE VehiculoCustodia WHERE CustodiaCodigo = @0`, [CustodiaCodigo])
            let errorCantVehiculo: boolean = true
            for (const [index, obj] of objetivoCustodia.vehiculos.entries()) {
                if (!obj.Patente) continue
                errorCantVehiculo = false
                if (obj.Patente.length < 6) {
                    errorCampo(`vehiculos[${index}].Patente`, `La patente no puede tener menos de 6 caracteres.`)
                    continue
                }
                if (infoCustodia.FechaLiquidacion && !this.compareVehiculo(obj, listVehiculo)) {
                    errorCampo(`vehiculos[${index}].Patente`, `NO se pueden modificar los campos de la Patente ${obj.Patente}. La custodia fue liquidada el día ${fechaLiquidada}.`)
                    continue
                }
                if (cierraSinLiquidar && !obj.ImporteVehiculo) {
                    errorCampo(`vehiculos[${index}].ImporteVehiculo`, `El Importe de la Patente ${obj.Patente} NO puede estar vacío.`)
                    continue
                }
                if (!obj.PersonalId) {
                    errorCampo(`vehiculos[${index}].PersonalId`, `El campo Dueño de la Patente ${obj.Patente} NO puede estar vacío.`)
                    continue
                }

                await this.addRegistroVehiculoCustodiaQuery(queryRunner, CustodiaCodigo, obj, usuario, ip)
            }

            if (errorCantVehiculo)
                errorCampo(`vehiculos[0].Patente`, `Debe haber por lo menos un vehículo (Patente y Dueño) por custodia.`)

            if (errorCantPersonal)
                errorCampo(`personal[0].PersonalId`, `Debe haber por lo menos una persona por custodia.`)

            if (fieldErrors.length)
                throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

            objetivoCustodia.FechaLiquidacion = infoCustodia.FechaLiquidacion
            objetivoCustodia.CustodiaCodigo = CustodiaCodigo
            objetivoCustodia.fechaActual = new Date()
            await this.updateObjetivoCustodiaQuery(queryRunner, objetivoCustodia, usuario, ip)

            await queryRunner.commitTransaction()
            return this.jsonRes({ AudUsuarioMod: usuario, AudFechaMod: objetivoCustodia.fechaActual }, res, 'Carga Exitosa');
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async getGridCustodiaColumns(req: any, res: Response, next: NextFunction) {
        return this.jsonRes(columnsObjCustodia, res)
    }

    async getGridPersonalColumns(req: any, res: Response, next: NextFunction) {
        return this.jsonRes(columnsPersonalCustodia, res)
    }

    async getGridCustodiaHistoryColumns(req: any, res: Response, next: NextFunction) {
        return this.jsonRes(columnsObjCustodiaHistory, res)
    }

    async getEstados(req: any, res: Response, next: NextFunction) {
        return this.jsonRes(estados, res)
    }

    // Devuelve los errores por campo; fieldTree es la ruta del campo en el form del front
    // infoCustodia: custodia grabada en la base antes del cambio (null en el alta)
    valCustodiaForm(custodiaForm: any, queryRunner: any, infoCustodia: any) {
        let errores: { fieldTree: string, kind: string, message: string }[] = []
        const errorCampo = (fieldTree: string, message: string) => errores.push({ fieldTree, kind: 'server', message })

        // Alta: no hay registro grabado, se toma como si viniera de Pendiente (0)
        const estadoAnterior = infoCustodia ? infoCustodia.EstadoCodigo : 0
        const estadoNuevo = custodiaForm.EstadoCodigo
        // Se valida la dirección completa si estaba en Pendiente (0) y pasa a un estado que no es Pendiente (0) ni Cancelado (2)
        const validarDireccionCompleta = estadoAnterior == 0 && estadoNuevo != 0 && estadoNuevo != 2

        if (!Number.isInteger(custodiaForm.EstadoCodigo))
            errorCampo('EstadoCodigo', `El campo Estado NO puede estar vacío`)
        if (!custodiaForm.ClienteId)
            errorCampo('ClienteId', `El campo Cliente NO puede estar vacío`)
        if (!custodiaForm.FechaInicio)
            errorCampo('FechaInicio', `El campo Fecha Inicial NO puede estar vacío`)
        if (!custodiaForm.direccionOrigen) {
            errorCampo('direccionOrigen', `El campo Origen NO puede estar vacío`)
        } else if (validarDireccionCompleta) {
            const res = domicilioController.valObjDomicilio(custodiaForm.direccionOrigen)
            if (res instanceof ClientException)
                errorCampo('direccionOrigen', res.messageArr.join(' '))
        }

        // Pares Cantidad/Importe: se marca el que falta
        const pares = [
            ['CantidadModulos', 'ImporteModulo', 'Modulos'],
            ['CantidadHorasExcedente', 'ImporteHorasExcedente', 'Horas Excedentes'],
            ['CantidadKmExcedente', 'ImporteKmExcedente', 'Km Excedentes'],
        ]
        for (const [cantidad, importe, nombre] of pares) {
            if (!custodiaForm[cantidad] && custodiaForm[importe])
                errorCampo(cantidad, `Los campos pares Cant. e Importe de ${nombre} deben llenarse al mismo tiempo.`)
            if (custodiaForm[cantidad] && !custodiaForm[importe])
                errorCampo(importe, `Los campos pares Cant. e Importe de ${nombre} deben llenarse al mismo tiempo.`)
        }
        //En caso de FINALIZAR custodia verificar los campos
        /*
                switch (custodiaForm.estado) {
                    case 0:
                    break;
                    case 0:
                    break;
                    case 0:
                    break;
                    case 0:
                    break;
                }
        */
        if (this.valByEstado(custodiaForm.EstadoCodigo)) {
            // El Importe a Facturar es calculado: no tiene campo propio en el form
            if (!custodiaForm.ImporteFactura && custodiaForm.EstadoCodigo != 5)
                errorCampo('ImporteFactura', `El Importe a Facturar NO puede estar vacío para el estado seleccionado.`)
            if (!custodiaForm.FechaFin)
                errorCampo('FechaFin', `El campo Fecha Final NO puede estar vacío para el estado seleccionado.`)
            if (!custodiaForm.direccionDestino){
                errorCampo('direccionDestino', `El campo Destino NO puede estar vacío para el estado seleccionado.`)
            } else if (validarDireccionCompleta) {
                const res = domicilioController.valObjDomicilio(custodiaForm.direccionDestino)
                if (res instanceof ClientException)
                    errorCampo('direccionDestino', res.messageArr.join(' '))
            }
            if (custodiaForm.EstadoCodigo == 4 && !custodiaForm.NumeroFactura)
                errorCampo('NumeroFactura', `El campo Num de Factura NO puede estar vacío.`)
        }

        if (custodiaForm.FechaFin && custodiaForm.FechaFin <= custodiaForm.FechaInicio)
            errorCampo('FechaFin', `La Fecha Final no puede ser menor o igual a la Fecha Inicial.`)

        return errores
    }

    async searchPatente(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            await queryRunner.startTransaction()
            const patente = req.body.Patente
            //NEW TABLE
            const list = await queryRunner.query(`
                SELECT reg.Patente, reg.PersonalId
                FROM VehiculoCustodia reg
                WHERE reg.Patente LIKE @0`, [`%${patente}%`])
            await queryRunner.commitTransaction()
            return this.jsonRes(list, res);
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async getPersonalByPatente(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            await queryRunner.startTransaction()
            const patente = req.body.patente

            //NEW TABLE
            const list = await queryRunner.query(`
                SELECT TOP 1 reg.Patente, reg.PersonalId
                FROM VehiculoCustodia reg
                WHERE reg.Patente = @0
                ORDER BY AudFechaIng DESC`,
                [patente])

            await queryRunner.commitTransaction()
            return this.jsonRes(list, res);
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async getRequirenteByCliente(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            await queryRunner.startTransaction()
            const ClienteId = req.body.ClienteId

            //NEW TABLE
            const list = await queryRunner.query(`
                SELECT DISTINCT obj.DescripcionRequirente
                FROM Custodia obj
                WHERE obj.ClienteId = @0`,
                [ClienteId])

            await queryRunner.commitTransaction()
            return this.jsonRes(list, res);
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async searchRequirente(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            await queryRunner.startTransaction()
            const { value } = req.body;

            //NEW TABLE
            const list = await queryRunner.query(`
                SELECT DISTINCT obj.DescripcionRequirente fullName
                FROM Custodia obj
                WHERE obj.DescripcionRequirente LIKE @0`, [`%${value}%`])

            await queryRunner.commitTransaction()
            return this.jsonRes(list, res);
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    async setEstados(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            const usuario = res.locals.userName
            const ip = this.getRemoteAddress(req)
            // const ResponsableId = 699
            const ResponsableId = res.locals.PersonalId
            await queryRunner.startTransaction()
            // Período de la grilla: define en qué período se liquidan las custodias que se cierran
            const anio = Number(req.body.anio)
            const mes = Number(req.body.mes)
            if (!anio || !mes)
                throw new ClientException(`Debe indicar el período.`)

            // Un elemento por cliente: el front lo arma como "clientes", de ahí el fieldTree de los errores
            const forms: any[] = Array.isArray(req.body.clientes) ? req.body.clientes : []
            const fieldErrors: { fieldTree: string, kind: string, message: string }[] = []
            const errorCampo = (fieldTree: string, message: string) => fieldErrors.push({ fieldTree, kind: 'server', message })

            const authEditLiquidaciones: boolean = await this.hasGroup(req, 'Liquidaciones')
            const authModuleEdit: boolean = await this.hasGroup(req, 'mCustodias')
            const fullEdit: boolean = await this.hasGroup(req, 'gSistemas')

            for (const [index, form] of forms.entries()) {
                const ids: number[] = form.custodiasIds
                const EstadoCodigo: number = form.EstadoCodigo
                const NumeroFactura: number = form.NumeroFactura
                const campoEstado = `clientes[${index}].EstadoCodigo`

                if (EstadoCodigo == 4 && !NumeroFactura) {
                    errorCampo(`clientes[${index}].NumeroFactura`, `El Número de Factura es inválido.`)
                    continue
                }

                // Custodias del cliente ya pagadas, agrupadas por período de liquidación (MM/AAAA)
                const pagadasPorPeriodo: Record<string, number[]> = {}

                for (const id of ids) {
                    let infoCustodia = await this.getObjetivoCustodiaQuery(queryRunner, id)
                    infoCustodia = infoCustodia[0]

                    if (!infoCustodia) {
                        errorCampo(campoEstado, `Codigo ${id}: No se encontró la custodia.`)
                        continue
                    }

                    if (!authEditLiquidaciones && !authModuleEdit && infoCustodia.ResponsableId != ResponsableId) {
                        errorCampo(campoEstado, `Codigo ${id}: Solo el responsable, los usuarios con grupo 'mCustodias' o 'Liquidaciones' pueden modificar la custodia.`)
                        continue
                    }

                    if (!authEditLiquidaciones && EstadoCodigo == 4) {
                        errorCampo(campoEstado, `Codigo ${id}: Solo el grupo 'Liquidaciones' puede grabar estado Facturado.`)
                        continue
                    }
                    // Se juntan por período para dar un solo mensaje con todos los códigos
                    const errorEstadoPagada = await this.valEstadoCustodiaPagada(queryRunner, infoCustodia, EstadoCodigo)
                    if (errorEstadoPagada.valEstado) {
                        pagadasPorPeriodo[errorEstadoPagada.periodo] = [...(pagadasPorPeriodo[errorEstadoPagada.periodo] ?? []), id]
                        continue
                    }

                    //Validaciones
                    if (infoCustodia.EstadoCodigo == 4 && EstadoCodigo != infoCustodia.EstadoCodigo) {
                        if (!fullEdit) {
                            errorCampo(campoEstado, `Codigo ${id}: No se puede modificar una custodia en estado "Facturado". Solo el grupo 'gSistemas' puede hacerlo.`)
                            continue
                        }
                    }

                    let msgError: string = ''
                    if (this.valByEstado(EstadoCodigo)) {
                        let listPersonal = await this.getRegPersonalObjCustodiaQuery(queryRunner, id)
                        let listVehiculo = await this.getRegVehiculoObjCustodiaQuery(queryRunner, id)
                        for (const personal of listPersonal) {
                            if (!personal.Importe) {
                                msgError += `Revisar el Importe del personal. `
                                break
                            }
                        }
                        for (const vehiculo of listVehiculo) {
                            if (!vehiculo.ImporteVehiculo) {
                                msgError += (`Revisar el Importe del vehiculo.`)
                                break
                            }
                        }
                    }
                    if (msgError.length) {
                        errorCampo(campoEstado, `Codigo ${id}: ${msgError}`)
                        continue
                    }

                    // Copia de la custodia grabada en la base, antes de pisar el estado con el nuevo
                    const infoCustodiaGrabada = { ...infoCustodia }
                    infoCustodia.EstadoCodigo = EstadoCodigo
                    if (EstadoCodigo == 4)
                        infoCustodia.NumeroFactura = NumeroFactura
                    // Los errores de la custodia completa se marcan en el Estado del cliente
                    const erroresForm = this.valCustodiaForm(infoCustodia, queryRunner, infoCustodiaGrabada)
                    if (erroresForm.length) {
                        errorCampo(campoEstado, `Codigo ${id}: ${erroresForm.map(e => e.message).join(', ')}`)
                        continue
                    }

                    // Igual que el form individual: con el período se calcula FechaLiquidacion y se controla que no esté cerrado
                    infoCustodia.anio = anio
                    infoCustodia.mes = mes
                    infoCustodia.fechaActual = new Date()
                    try {
                        await this.updateObjetivoCustodiaQuery(queryRunner, infoCustodia, usuario, ip)
                    } catch (error) {
                        // El rechazo por período cerrado se marca en el cliente; el resto de los errores corta
                        if (!(error instanceof ClientException)) throw error
                        errorCampo(campoEstado, `Codigo ${id}: ${error.message}`)
                    }
                }

                for (const [periodo, codigos] of Object.entries(pagadasPorPeriodo))
                    errorCampo(campoEstado, `Las siguientes custodias fueron liquidadas en el período ${periodo}, que ya tiene los recibos generados, por lo que no pueden pasar a Pendiente ni Cancelado: ${codigos.join(', ')}.`)

            }

            if (fieldErrors.length)
                throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

            await queryRunner.commitTransaction()
            return this.jsonRes({}, res, 'Carga Exitosa');
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    static async listPersonalCustodiaQuery(options: any, queryRunner: QueryRunner, anio: number, mes: number, ResponsableId?: number) {
        const filterSql = filtrosToSql(options.filtros, columnsPersonalCustodia);
        const orderBy = orderToSQL(options.sort)

        let search = ''
        if (ResponsableId == 0) {
            search = `1=1`
        } else {
            search = `obj.ResponsableId IN (${ResponsableId})`
        }

        //NEW TABLE
        return queryRunner.query(`
            SELECT 
                per.PersonalId,
                CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre)) AS ApellidoNombre,
                CONCAT(TRIM(perres.PersonalApellido), ', ', TRIM(perres.PersonalNombre)) AS ApellidoNombreResponsable,
                obj.CustodiaCodigo,
                obj.ClienteId,
                TRIM(cli.ClienteDenominacion) AS Cliente,
                obj.FechaInicio,
                obj.FechaFin,
                obj.EstadoCodigo,
                obj.FechaLiquidacion,
                regp.ImporteSumaFija,
                regp.Importe,
                regp.HorasTrabajadas AS Horas, 
                'Personal' AS tipo_importe, 
                catdes.CategoriaPersonalDescripcion AS categoria,
                '' AS patente
            FROM dbo.Personal AS per
            INNER JOIN PersonalCustodia regp 
                ON per.PersonalId = regp.PersonalId
            INNER JOIN Custodia obj 
                ON regp.CustodiaCodigo = obj.CustodiaCodigo
            INNER JOIN Cliente cli 
                ON cli.ClienteId = obj.ClienteId
            INNER JOIN Personal perres 
                ON perres.PersonalId = obj.ResponsableId
            LEFT JOIN PersonalCategoria cat 
                ON cat.PersonalCategoriaPersonalId = per.PersonalId
                AND cat.PersonalCategoriaTipoAsociadoId = 2
                AND cat.PersonalCategoriaDesde <= obj.FechaInicio
                AND ISNULL(cat.PersonalCategoriaHasta,'9999-12-31') >= obj.FechaInicio
            LEFT JOIN CategoriaPersonal catdes 
                ON catdes.TipoAsociadoId = cat.PersonalCategoriaTipoAsociadoId
                AND catdes.CategoriaPersonalId = cat.PersonalCategoriaCategoriaPersonalId
            WHERE DATEPART(YEAR,obj.FechaLiquidacion) = @0
            AND DATEPART(MONTH,obj.FechaLiquidacion) = @1
            AND (${search}) 
            AND (${filterSql}) 
            ${orderBy}

            UNION ALL

            SELECT 
                per.PersonalId,
                CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre)) AS ApellidoNombre,
                CONCAT(TRIM(perres.PersonalApellido), ', ', TRIM(perres.PersonalNombre)) AS ApellidoNombreResponsable,
                obj.CustodiaCodigo ,
                obj.ClienteId ,
                TRIM(cli.ClienteDenominacion) AS Cliente,
                obj.FechaInicio ,
                obj.FechaFin ,
                obj.EstadoCodigo ,
                obj.FechaLiquidacion ,
                0 AS ImporteSumaFija,
                (ISNULL(regv.ImporteVehiculo,0) + ISNULL(regv.PeajeVehiculo,0)) AS Importe,
                0 AS Horas,
                'Vehiculo' AS tipo_importe,
                catdes.CategoriaPersonalDescripcion AS categoria,
                regv.Patente
            FROM dbo.Personal AS per
            INNER JOIN VehiculoCustodia regv 
                ON per.PersonalId = regv.PersonalId
            INNER JOIN Custodia obj 
                ON regv.CustodiaCodigo = obj.CustodiaCodigo
            INNER JOIN Cliente cli 
                ON cli.ClienteId = obj.ClienteId
            INNER JOIN Personal perres 
                ON perres.PersonalId = obj.ResponsableId
            LEFT JOIN PersonalCategoria cat 
                ON cat.PersonalCategoriaPersonalId = per.PersonalId
                AND cat.PersonalCategoriaTipoAsociadoId = 2
                AND cat.PersonalCategoriaDesde <= obj.FechaInicio
                AND ISNULL(cat.PersonalCategoriaHasta,'9999-12-31') >= obj.FechaInicio
            LEFT JOIN CategoriaPersonal catdes 
                ON catdes.TipoAsociadoId = cat.PersonalCategoriaTipoAsociadoId
                AND catdes.CategoriaPersonalId = cat.PersonalCategoriaCategoriaPersonalId
            WHERE DATEPART(YEAR,obj.FechaLiquidacion) = @0
            AND DATEPART(MONTH,obj.FechaLiquidacion) = @1
            AND (${search}) 
            AND (${filterSql}) 
            ${orderBy}

            UNION ALL

            SELECT 
                per.PersonalId,
                CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre)) AS ApellidoNombre,
                CONCAT(TRIM(perres.PersonalApellido), ', ', TRIM(perres.PersonalNombre)) AS ApellidoNombreResponsable,
                obj.CustodiaCodigo ,
                obj.ClienteId ,
                TRIM(cli.ClienteDenominacion) AS Cliente,
                obj.FechaInicio ,
                obj.FechaFin ,
                obj.EstadoCodigo ,
                obj.FechaLiquidacion ,
                0 AS ImporteSumaFija,
                ROUND(CONVERT(FLOAT,obj.ImporteFactura * (IIF(obj.ClienteId=798,1,3.5)) / 100), 2) AS Importe,
                0 AS Horas,
                'Jefe Área' AS tipo_importe,
                catdes.CategoriaPersonalDescripcion AS categoria,
                '' AS patente
            FROM Custodia obj
            INNER JOIN Personal AS per 
                ON per.PersonalId = obj.ResponsableId
            INNER JOIN Cliente cli 
                ON cli.ClienteId = obj.ClienteId
            INNER JOIN Personal perres 
                ON perres.PersonalId = obj.ResponsableId
            LEFT JOIN PersonalCategoria cat 
                ON cat.PersonalCategoriaPersonalId = per.PersonalId
                AND cat.PersonalCategoriaTipoAsociadoId = 2
                AND cat.PersonalCategoriaDesde <= obj.FechaInicio
                AND ISNULL(cat.PersonalCategoriaHasta,'9999-12-31') >= obj.FechaInicio
            LEFT JOIN CategoriaPersonal catdes 
                ON catdes.TipoAsociadoId = cat.PersonalCategoriaTipoAsociadoId
                AND catdes.CategoriaPersonalId = cat.PersonalCategoriaCategoriaPersonalId
            WHERE DATEPART(YEAR,obj.FechaLiquidacion) = @0
            AND DATEPART(MONTH,obj.FechaLiquidacion) = @1
            AND (${search}) AND (${filterSql}) 
            ${orderBy}            
            `, [anio, mes]
        )
    }

    async listPersonalCustodia(req: any, res: Response, next: NextFunction) {
        const queryRunner = await getConnection(res.locals.userName);
        try {
            const responsableId = res.locals.PersonalId
            const periodo: Date = new Date(req.body.periodo)
            const anio = periodo.getFullYear()
            const mes = periodo.getMonth() + 1
            const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };

            let result: any
            if (await this.hasGroup(req, 'Liquidaciones') || await this.hasGroup(req, 'mCustodias') || await this.hasGroup(req, 'Liquidaciones Consultas')) {
                result = await CustodiaController.listPersonalCustodiaQuery(options, queryRunner, anio, mes, 0)
            } else {
                result = await CustodiaController.listPersonalCustodiaQuery(options, queryRunner, anio, mes, responsableId)
            }

            let list = result.map((obj: any, index: number) => {
                obj.id = index + 1
                obj.Estado = estados[obj.EstadoCodigo]
                obj.Cliente = { id: obj.ClienteId, fullName: obj.Cliente }
                delete obj.ClienteId
                return obj
            })

            return this.jsonRes(list, res)
        } catch (error) {
            await this.rollbackTransaction(queryRunner)
            return next(error)
        } finally {
            await queryRunner.release()
        }
    }

    // Liquidada en un período con recibos generados = ya pagada: solo puede pasar a Finalizado (1), A facturar (3), Facturado (4) o No facturable (5)
    async valEstadoCustodiaPagada(queryRunner: any, infoCustodia: any, EstadoCodigo: number): Promise<{ valEstado: boolean, message: string, periodo: string }> {
        if (!infoCustodia.FechaLiquidacion || EstadoCodigo == infoCustodia.EstadoCodigo || [1, 3, 4, 5].includes(Number(EstadoCodigo)))
            return { valEstado: false, message: '', periodo: '' }

        // Período de la FechaLiquidacion (con DATEPART, igual que la grilla): sin registro o con ind_recibos_generados = 0, los recibos no se generaron
        const periodo = await queryRunner.query(`
            SELECT per.anio, per.mes, per.ind_recibos_generados
            FROM Custodia cus
            JOIN lige.dbo.liqmaperiodo per ON per.anio = DATEPART(YEAR, cus.FechaLiquidacion) AND per.mes = DATEPART(MONTH, cus.FechaLiquidacion)
            WHERE cus.CustodiaCodigo = @0
        `, [infoCustodia.CustodiaCodigo])
        if (periodo[0]?.ind_recibos_generados != 1)
            return { valEstado: false, message: '', periodo: '' }

        // periodo (MM/AAAA) le permite a la edición masiva agrupar las custodias en un solo mensaje
        const periodoTexto = `${String(periodo[0].mes).padStart(2, '0')}/${periodo[0].anio}`
        return {
            valEstado: true,
            message: `La custodia fue liquidada en el período ${periodoTexto}, que ya tiene los recibos generados, por lo que no puede pasar a Pendiente ni Cancelado.`,
            periodo: periodoTexto
        }
    }

    //Devuelve TRUE si el estado es
    //[{ value: 1, label: 'Finalizado' },{ value: 3, label: 'A facturar' },{ value: 4, label: 'Facturado' },]

    valByEstado(estado: any): boolean {
        switch (typeof estado) {
            case 'string':
                if (estado == 'Finalizado' || estado == 'A facturar' || estado == 'Facturado')
                    return true
                else
                    return false
            case 'number':
                if (estado == 1 || estado == 3 || estado == 4 || estado == 5)
                    return true
                else
                    return false
            default:
                return false
        }
    }

    comparePersonal(per: any, list: any[]): boolean {
        const result: any = list.find((obj: any) => (obj.PersonalId == per.PersonalId && obj.HorasTrabajadas == per.HorasTrabajadas && obj.ImporteSumaFija == per.ImporteSumaFija))
        return result ? true : false
    }

    compareVehiculo(veh: any, list: any[]): boolean {
        let result: any = list.find((obj: any) => (obj.Patente == veh.Patente && obj.ImporteVehiculo == veh.ImporteVehiculo && obj.PersonalId == veh.PersonalId && obj.PeajeVehiculo == veh.PeajeVehiculo))
        return result ? true : false
    }

}
