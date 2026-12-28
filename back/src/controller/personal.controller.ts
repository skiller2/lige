import { BaseController, ClientException } from "./base.controller.ts";
import type { PersonaObj } from "../schemas/personal.schemas.ts";
import { getConnection } from "../data-source.ts";
import type { Response } from "express";
import type { NextFunction } from "express";
import { mkdirSync, renameSync, existsSync } from "node:fs";
import { filtrosToSql, isOptions, orderToSQL, getOptionsSINO } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Options } from "../schemas/filtro.ts";
import { habilitacionesController, domicilioController } from "../controller/controller.module.ts"
import { FileUploadController } from "../controller/file-upload.controller.ts";
import type { QueryRunner } from "typeorm";
import { calcularVectorFacial, insertDocumentoImagenFoto } from "../registro-asistencia/reconocimiento-facial.ts";
import { logger } from "../logger/logger.ts";

const PersonalSexoOptions: any[] = [
  { value: 'M', label: 'Masculino' },
  { value: 'F', label: 'Femenino' },
  { value: null, label: 'Sin asignar' },
]
const columns: any[] = [
  {
    id: "id",
    name: "ID",
    field: "id",
    type: "number",
    fieldName: "per.PersonalId",
    sortable: true,
    searchHidden: true,
    hidden: true,
  },
  // {
  //   id: "PersonalId",
  //   name: "PersonalId",
  //   field: "PersonalId",
  //   type: "number",
  //   fieldName: "per.PersonalId",
  //   sortable: true,
  //   searchHidden: true,
  //   hidden: true,
  // },
  {
    id: "PersonalCUITCUILCUIT",
    name: "CUIT",
    field: "PersonalCUITCUILCUIT",
    type: "string",
    fieldName: "cuit.PersonalCUITCUILCUIT",
    sortable: true,
    searchHidden: false,
    hidden: false,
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
    id: "PersonalEdad",
    name: "Edad",
    field: "PersonalEdad",
    type: "number",
    fieldName: "peredad.PersonalEdad",
    searchType: "numberAdvanced",
    searchComponent: "inputForNumberAdvancedSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
    maxWidth: 80,
  },
  {
    id: "PersonalNroLegajo",
    name: "Nro Asociado",
    field: "PersonalNroLegajo",
    type: "number",
    fieldName: "per.PersonalNroLegajo",
    searchType: "number",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    name: "Sucursal Persona",
    type: "string",
    id: "SucursalDescripcion",
    field: "SucursalDescripcion",
    fieldName: "suc.SucursalId",
    searchComponent: "inputForSucursalSearch",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    id: "GrupoActividadDetalle",
    name: "Grupo Actividad",
    field: "GrupoActividadDetalle",
    type: "string",
    fieldName: "ga.GrupoActividadId",
    searchComponent: 'inputForGrupoActividadSearch',
    searchType: "number",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  // {
  //   name: "Grupo Actividad",
  //   type: "number",
  //   id: "GrupoActividadId",
  //   field: "GrupoActividadId",
  //   fieldName: "ga.GrupoActividadId",
  //   searchComponent: 'inputForGrupoActividadSearch',
  //   sortable: false,
  //   hidden: true,
  //   searchHidden: false
  // },
  // {
  //   id: "SituacionRevistaId",
  //   name: "Situacion Revista",
  //   field: "SituacionRevistaId",
  //   type: "number",
  //   fieldName: "sitrev.PersonalSituacionRevistaSituacionId",
  //   searchComponent: "inputForSituacionRevistaSearch",
  //   searchType: "number",
  //   sortable: true,
  //   searchHidden: false,
  //   hidden: true,
  // },
  {
    id: "SituacionRevistaDescripcion",
    name: "Situación Revista",
    field: "SituacionRevistaDescripcion",
    type: "string",
    fieldName: "sitrev.PersonalSituacionRevistaSituacionId",
    searchComponent: "inputForSituacionRevistaSearch",
    searchType: "number",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "PersonalSituacionRevistaDesde",
    name: "Fecha desde Situación",
    field: "PersonalSituacionRevistaDesde",
    type: "date",
    fieldName: "sitrev.PersonalSituacionRevistaDesde",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "Telefonos",
    name: "Teléfonos",
    field: "Telefonos",
    type: "string",
    fieldName: "tels.Telefonos",
    searchType: "string",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    id: "PersonalFechaIngreso",
    name: "Fecha Ingreso",
    field: "PersonalFechaIngreso",
    type: "date",
    fieldName: "ISNULL(ing.PersonalFechaIngreso,'9999-12-31')",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "PersonalFechaBaja",
    name: "Fecha Baja",
    field: "PersonalFechaBaja",
    type: "date",
    fieldName: "ISNULL(ing.PersonalFechaBaja,'9999-12-31')",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "TipoPersonalActaDescripcion",
    name: "Tipo Acta",
    field: "TipoPersonalActaDescripcion",
    type: "string",
    fieldName: "act.TipoPersonalActaCodigo",
    searchComponent: "inputForTipoPersonalActaSearch",
    searchType: "string",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },

  {
    id: "ActaFechaActa",
    name: "Fecha Acta",
    field: "ActaFechaActa",
    type: "date",
    fieldName: "act.ActaFechaActa",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    name: "Domicilio",
    type: "string",
    id: "domCompleto",
    field: "domCompleto",
    fieldName: "perdom.domCompleto",
    sortable: true,
    hidden: false,
    searchHidden: true,
  },
  // {
  //   name: "Dom. Calle",
  //   type: "string",
  //   id: "domCalleNro",
  //   field: "domCalleNro",
  //   fieldName: "perdom.domCalleNro",
  //   sortable: true,
  //   hidden: true,
  //   searchHidden: false
  // },
  // {
  //   name: "Dom. Código Postal",
  //   type: "string",
  //   id: "DomicilioCodigoPostal",
  //   field: "domCalDomicilioCodigoPostalleNro",
  //   fieldName: "perdom.DomicilioCodigoPostal",
  //   sortable: true,
  //   hidden: true,
  //   searchHidden: false
  // },
  {
    name: "Dom. Provincia",
    type: "number",
    id: "DomicilioProvinciaId",
    field: "DomicilioProvinciaId",
    fieldName: "perdom.DomicilioProvinciaId",
    searchComponent: "inputForProvinciasSearch",
    searchType: "number",
    sortable: true,
    hidden: true,
    searchHidden: false
  },
  {
    name: "Dom. Localidad",
    type: "number",
    id: "DomicilioLocalidadId",
    field: "DomicilioLocalidadId",
    fieldName: "perdom.DomicilioLocalidadId",
    searchComponent: "inputForLocalidadesSearch",
    searchType: "number",
    sortable: true,
    hidden: true,
    searchHidden: false
  },
  {
    name: "Dom. Barrio",
    type: "number",
    id: "DomicilioBarrioId",
    field: "DomicilioBarrioId",
    fieldName: "perdom.DomicilioBarrioId",
    searchComponent: "inputForBarrioSearch",
    searchType: "number",
    sortable: true,
    hidden: true,
    searchHidden: false
  },
  {
    name: "Categoría",
    type: "string",
    id: "CategoriaCod",
    field: "CategoriaCod",
    fieldName: "percat.CategoriaCod",
    searchComponent: "inputForTipoAsociadoCategoriaSearch",
    sortable: true,
    hidden: true,
    searchHidden: false
  },
  // {
  //   name: "Categoría",
  //   type: "string",
  //   id: "PersonalCategoriaCom",
  //   field: "PersonalCategoriaCom",
  //   fieldName: "percat.PersonalCategoriaCom",
  //   sortable: true,
  //   hidden: false,
  //   searchHidden: true,
  //   hidden: true
  // },
  {
    name: "Email",
    type: "string",
    id: "PersonalEmailEmail",
    field: "PersonalEmailEmail",
    fieldName: "email.PersonalEmailEmail",
    sortable: true,
    searchHidden: true,
    hidden: true
  },
  {
    name: "Fecha de Nacimiento",
    type: "date",
    id: "PersonalFechaNacimiento",
    field: "PersonalFechaNacimiento",
    fieldName: "ISNULL(per.PersonalFechaNacimiento,'9999-12-31')",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: true,
    hidden: true
  },
  {
    name: "Identificador Bot",
    type: "string",
    id: "telefono",
    field: "telefono",
    fieldName: "rt.telefono",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    name: "Sexo",
    type: "string",
    id: "PersonalSexo",
    field: "PersonalSexo",
    fieldName: "per.PersonalSexo",
    formatter: 'collectionFormatter',
    params: { collection: PersonalSexoOptions },
    searchComponent: "inputForPersonalSexoSearch",
    searchType: "string",
    sortable: true,
    searchHidden: false,
    hidden: true
  },
  {
    name: "Nacionalidad",
    type: "string",
    id: "NacionalidadDescripcion",
    field: "NacionalidadDescripcion",
    fieldName: "nac.NacionalidadDescripcion",
    searchType: "string",
    sortable: true,
    searchHidden: false,
    hidden: true
  },
  {
    name: "Inconsistencia",
    type: "string",
    id: "Inconsistencia",
    field: "Inconsistencia",
    fieldName: "Inconsistencia",
    searchType: "string",
    formatter: 'collectionFormatter',
    params: { collection: getOptionsSINO },
    exportWithFormatter: true,
    sortable: true,
    searchHidden: true,
    hidden: true
  },
]
const inconsColumns: any[] = [
  {
    id: "id",
    name: "id",
    field: "id",
    type: "number",
    fieldName: "",
    sortable: true,
    searchHidden: true,
    hidden: true,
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
    id: "PersonalCUITCUILCUIT",
    name: "CUIT",
    field: "PersonalCUITCUILCUIT",
    type: "string",
    fieldName: "cuit.PersonalCUITCUILCUIT",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    name: "Sucursal Persona",
    type: "string",
    id: "SucursalDescripcion",
    field: "SucursalDescripcion",
    fieldName: "suc.SucursalId",
    searchComponent: "inputForSucursalSearch",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    name: "Grupo Actividad",
    type: "string",
    id: "GrupoActividadDetalle",
    field: "GrupoActividadDetalle",
    fieldName: "ga.GrupoActividadDetalle",
    sortable: true,
    searchHidden: true
  },
  {
    name: "Grupo Actividad",
    type: "number",
    id: "GrupoActividadId",
    field: "GrupoActividadId",
    fieldName: "ga.GrupoActividadId",
    searchComponent: 'inputForGrupoActividadSearch',
    sortable: false,
    hidden: true,
    searchHidden: false
  },
  {
    id: "SituacionRevistaId",
    name: "Situacion Revista",
    field: "SituacionRevistaId",
    type: "number",
    fieldName: "sitrev.PersonalSituacionRevistaSituacionId",
    searchComponent: "inputForSituacionRevistaSearch",
    searchType: "number",
    sortable: true,
    searchHidden: false,
    hidden: true,
  },
  {
    id: "sitRevCom",
    name: "Situación Revista",
    field: "sitRevCom",
    type: "string",
    fieldName: "sitrev.sitRevCom",
    searchType: "string",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    id: "PersonalSituacionRevistaDesde",
    name: "Fecha desde Situación",
    field: "PersonalSituacionRevistaDesde",
    type: "date",
    fieldName: "sitrev.PersonalSituacionRevistaDesde",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "PersonalFechaIngreso",
    name: "Fecha Ingreso",
    field: "PersonalFechaIngreso",
    type: "date",
    fieldName: "ISNULL(ing.PersonalFechaIngreso,'9999-12-31')",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "PersonalFechaBaja",
    name: "Fecha Baja",
    field: "PersonalFechaBaja",
    type: "date",
    fieldName: "ISNULL(ing.PersonalFechaBaja,'9999-12-31')",
    searchType: "date",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    id: "inconsistencias",
    name: "Inconsistencias",
    field: "inconsistencias",
    type: "string",
    fieldName: "inconsistencias",
    searchType: "string",
    sortable: true,
    searchHidden: false,
    hidden: false,
    minWidth: 200
  },
]

export class PersonalController extends BaseController {
  private listSitRev = process.env.SITREV_AUTOMATIC ? process.env.SITREV_AUTOMATIC : '9,10,16,18,23,28'

  getPersonalSexoOptions(req: any, res: Response, next: NextFunction) {
    try {
      this.jsonRes(PersonalSexoOptions, res)
    } catch (error) {
      return next(error)
    }
  }

  async getPersonalMonotributo(req: any, res: Response, next: NextFunction) {
    const personalId = req.params.personalId;
    const anio = req.params.anio;
    const mes = req.params.mes;
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const result = await queryRunner.query(
        `SELECT
        per.PersonalId PersonalId, cuit2.PersonalCUITCUILCUIT AS CUIT, CONCAT(TRIM(per.PersonalApellido), ',', TRIM(per.PersonalNombre)) ApellidoNombre,
        com.PersonalComprobantePagoAFIPAno,com.PersonalComprobantePagoAFIPMes,com.PersonalComprobantePagoAFIPImporte,
        ga.GrupoActividadId, ga.GrupoActividadNumero, ga.GrupoActividadDetalle, gap.GrupoActividadPersonalDesde,
        1
        FROM Personal per
        JOIN PersonalComprobantePagoAFIP com ON com.PersonalId=per.PersonalId AND com.PersonalComprobantePagoAFIPAno = @1 AND com.PersonalComprobantePagoAFIPMes = @2
        LEFT JOIN PersonalCUITCUIL cuit2 ON cuit2.PersonalId = per.PersonalId AND cuit2.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId)
        LEFT JOIN (
		  		SELECT TOP 1 gap.GrupoActividadId, gap.GrupoActividadPersonalPersonalId PersonalId, gap.GrupoActividadPersonalDesde FROM GrupoActividadPersonal gap WHERE gap.GrupoActividadPersonalPersonalId = @0 AND EOMONTH(DATEFROMPARTS(@1,@2,1)) > gap.GrupoActividadPersonalDesde AND DATEFROMPARTS(@1,@2,1) < ISNULL(gap.GrupoActividadPersonalHasta , '9999-12-31') ORDER BY gap.GrupoActividadPersonalDesde DESC
		    ) gap ON gap.PersonalId = per.PersonalId
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId=gap.GrupoActividadId
        WHERE per.PersonalId = @0`,
        [personalId, anio, mes]
      );

      this.jsonRes(result, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getNameFromIdQuery(queryRunner: any, PersonalId: number) {
    return queryRunner.query(`
      SELECT per.PersonalId personalId, cuit.PersonalCUITCUILCUIT cuit,
      TRIM(per.PersonalNombre) nombre, TRIM(per.PersonalApellido) apellido
      FROM Personal per
      LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId) 
      WHERE per.PersonalId = @0`,
      [PersonalId]
    );
  }

  async getNameFromId(PersonalId, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const result = await this.getNameFromIdQuery(queryRunner, PersonalId)

      const info = result[0];
      this.jsonRes(info, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getPersonalResponsables(req: any, res: Response, next: NextFunction) {
    const personalId = req.params.personalId;
    const anio = req.params.anio;
    const mes = req.params.mes;
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const responsables = await queryRunner.query(
        `SELECT 1 AS ord, gap.GrupoActividadPersonalPersonalId as id, 'Grupo' tipo,
        ga.GrupoActividadId AS id, CONCAT (ga.GrupoActividadNumero, ' ',ga.GrupoActividadDetalle) AS detalle, gap.GrupoActividadPersonalDesde AS desde , gap.GrupoActividadPersonalHasta hasta, '' as Telefonos,
        1  
        FROM GrupoActividadPersonal gap
        JOIN GrupoActividad ga ON ga.GrupoActividadId = gap.GrupoActividadId
        WHERE gap.GrupoActividadPersonalPersonalId=@0 AND EOMONTh(DATEFROMPARTS(@1,@2,1)) > gap.GrupoActividadPersonalDesde AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gap.GrupoActividadPersonalHasta, '9999-12-31')
        AND gap.GrupoActividadPersonalPersonalId = @0
      UNION
        SELECT 3, gap.GrupoActividadPersonalPersonalId, 'Coo. Zona' tipo,
        per.PersonalId, CONCAT(TRIM(per.PersonalApellido),', ',TRIM(per.PersonalNombre)) AS ApellidoNombre, gaj.GrupoActividadJerarquicoDesde AS desde , gaj.GrupoActividadJerarquicoHasta hasta, 
        STRING_AGG(TRIM(tel.PersonalTelefonoNro), ', ') AS Telefonos,
        1    
        FROM GrupoActividadPersonal gap
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId=gap.GrupoActividadId
        LEFT JOIN GrupoActividadJerarquico gaj ON gaj.GrupoActividadId = ga.GrupoActividadId AND EOMONTh(DATEFROMPARTS(@1,@2,1)) >   gaj.GrupoActividadJerarquicoDesde  AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gaj.GrupoActividadJerarquicoHasta,'9999-12-31') AND gaj.GrupoActividadJerarquicoComo = 'J'
        JOIN Personal per ON per.PersonalId = gaj.GrupoActividadJerarquicoPersonalId
        LEFT JOIN PersonalTelefono tel on tel.PersonalId=per.PersonalId and (tel.PersonalTelefonoInactivo is null or tel.PersonalTelefonoInactivo = 0)
        LEFT JOIN TipoTelefono tiptel on tiptel.TipoTelefonoId=tel.TipoTelefonoId
        WHERE gap.GrupoActividadPersonalPersonalId=@0 AND EOMONTh(DATEFROMPARTS(@1,@2,1)) > gap.GrupoActividadPersonalDesde AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gap.GrupoActividadPersonalHasta, '9999-12-31')
        AND gap.GrupoActividadPersonalPersonalId = @0
        GROUP BY gap.GrupoActividadPersonalPersonalId,per.PersonalId, per.PersonalApellido, per.PersonalNombre, gaj.GrupoActividadJerarquicoDesde, gaj.GrupoActividadJerarquicoHasta
      UNION
        SELECT 4, gap.GrupoActividadPersonalPersonalId, 'Administrador' tipo,
        per.PersonalId, CONCAT(TRIM(per.PersonalApellido),', ',TRIM(per.PersonalNombre)) AS ApellidoNombre, gaj.GrupoActividadJerarquicoDesde AS desde , gaj.GrupoActividadJerarquicoHasta hasta,
        STRING_AGG(TRIM(tel.PersonalTelefonoNro), ', ') AS Telefonos,
        1   
        FROM GrupoActividadPersonal gap
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId=gap.GrupoActividadId
        LEFT JOIN GrupoActividadJerarquico gaj ON gaj.GrupoActividadId = ga.GrupoActividadId AND EOMONTh(DATEFROMPARTS(@1,@2,1)) >   gaj.GrupoActividadJerarquicoDesde  AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gaj.GrupoActividadJerarquicoHasta,'9999-12-31') AND gaj.GrupoActividadJerarquicoComo = 'A'
        JOIN Personal per ON per.PersonalId = gaj.GrupoActividadJerarquicoPersonalId
        LEFT JOIN PersonalTelefono tel on tel.PersonalId=per.PersonalId and (tel.PersonalTelefonoInactivo is null or tel.PersonalTelefonoInactivo = 0)
        LEFT JOIN TipoTelefono tiptel on tiptel.TipoTelefonoId=tel.TipoTelefonoId
        WHERE gap.GrupoActividadPersonalPersonalId=@0 AND EOMONTh(DATEFROMPARTS(@1,@2,1)) > gap.GrupoActividadPersonalDesde AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gap.GrupoActividadPersonalHasta, '9999-12-31')
        AND gap.GrupoActividadPersonalPersonalId = @0
        GROUP BY gap.GrupoActividadPersonalPersonalId,per.PersonalId, per.PersonalApellido, per.PersonalNombre, gaj.GrupoActividadJerarquicoDesde, gaj.GrupoActividadJerarquicoHasta

      ORDER BY ord`, [personalId, anio, mes]);
      this.jsonRes(responsables, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getPersonalSitRevista(req: any, res: Response, next: NextFunction) {
    const personalId = req.params.personalId;
    const anio = req.params.anio;
    const mes = req.params.mes;
    const stmactual = new Date()
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const responsables = await queryRunner.query(
        `SELECT DISTINCT sitrev.PersonalSituacionRevistaDesde, sitrev.PersonalSituacionRevistaHasta, sit.*, ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31') hastafull
        FROM Personal per
        JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId AND ((DATEPART(YEAR,sitrev.PersonalSituacionRevistaDesde)=@1 AND  DATEPART(MONTH, sitrev.PersonalSituacionRevistaDesde)=@2) OR (DATEPART(YEAR,sitrev.PersonalSituacionRevistaHasta)=@1 AND  DATEPART(MONTH, sitrev.PersonalSituacionRevistaHasta)=@2) OR (sitrev.PersonalSituacionRevistaDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) AND ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1)))
        LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = sitrev.PersonalSituacionRevistaSituacionId
        WHERE per.PersonalId=@0
        ORDER BY sitrev.PersonalSituacionRevistaDesde, hastafull`, [personalId, anio, mes])

      this.jsonRes(responsables, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getInfo(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const personalId = Number(req.params.personalId);
      const anio = Number(req.params.anio);
      const mes = Number(req.params.mes);

      const rows = await PersonalController.infoPersonalQuery(personalId, anio, mes, queryRunner);
      this.jsonRes(rows[0] ?? null, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release()
    }
  }

  static async infoPersonalQuery(PersonalId: any, anio: number, mes: number, queryRunner: QueryRunner) {
    return queryRunner.query(`
      SELECT TOP 1 per.PersonalId, cuit.PersonalCUITCUILCUIT, docFoto.DocumentoNombreArchivo AS DocumentoImagenFotoBlobNombreArchivo, categ.CategoriaPersonalDescripcion, cat.PersonalCategoriaId,
        TRIM(per.PersonalNombre) PersonalNombre, TRIM(per.PersonalApellido) PersonalApellido, per.PersonalFechaNacimiento, ing.PersonalFechaIngreso, per.PersonalNroLegajo, ing.PersonalFechaBaja,
        ISNULL(docFoto.DocumentoId, 0) PersonalFotoDocumentoId,
        TRIM(CONCAT(
          TRIM(dom.DomicilioDomCalle), ' ',
          TRIM(dom.DomicilioDomNro), ' ',
          TRIM(dom.DomicilioDomPiso), ' ',
          TRIM(dom.DomicilioDomDpto), ' (',
          TRIM(dom.DomicilioCodigoPostal), ') ',
          TRIM(loc.LocalidadDescripcion), ' ',
          IIF((loc.LocalidadDescripcion!=pro.ProvinciaDescripcion),TRIM(pro.ProvinciaDescripcion),''), ' '
        )) AS DomicilioCompleto,
        act.GrupoActividadNumero,
        act.GrupoActividadDetalle,
        suc.SucursalDescripcion
      FROM Personal per
      LEFT JOIN PersonalIngresoEgreso ing ON ing.PersonalId=per.PersonalId
      LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId) 
      LEFT JOIN DocumentoImagenFoto foto ON foto.PersonalId = per.PersonalId AND foto.IndFotoPrincipal = 1
      LEFT JOIN Documento docFoto ON docFoto.DocumentoId = foto.DocumentoId AND docFoto.PersonalId = per.PersonalId
      LEFT JOIN PersonalCategoria cat ON cat.PersonalCategoriaPersonalId = per.PersonalId AND cat.PersonalCategoriaId = per.PersonalCategoriaUltNro
      LEFT JOIN CategoriaPersonal categ ON categ.TipoAsociadoId = cat.PersonalCategoriaTipoAsociadoId AND categ.CategoriaPersonalId = cat.PersonalCategoriaCategoriaPersonalId
      LEFT JOIN NexoDomicilio AS nex ON nex.PersonalId = per.PersonalId AND nex.NexoDomicilioActual = 1
      LEFT JOIN Domicilio AS dom ON dom.DomicilioId = nex.DomicilioId
      
      LEFT JOIN Localidad loc ON loc.LocalidadId  =  dom.DomicilioLocalidadId AND loc.PaisId = dom.DomicilioPaisId AND loc.ProvinciaId = dom.DomicilioProvinciaId
      LEFT JOIN Provincia pro ON pro.ProvinciaId  =  dom.DomicilioProvinciaId AND pro.PaisId = dom.DomicilioPaisId
      LEFT JOIN PersonalSucursalPrincipal sucper ON sucper.PersonalId = per.PersonalId AND sucper.PersonalSucursalPrincipalId = (SELECT MAX(a.PersonalSucursalPrincipalId) PersonalSucursalPrincipalId FROM PersonalSucursalPrincipal a WHERE a.PersonalId = per.PersonalId)
      LEFT JOIN Sucursal suc ON suc.SucursalId=sucper.PersonalSucursalPrincipalSucursalId
      
      LEFT JOIN (SELECT grp.GrupoActividadPersonalPersonalId, MAX(grp.GrupoActividadPersonalDesde) AS GrupoActividadPersonalDesde, MAX(ISNULL(grp.GrupoActividadPersonalHasta,'9999-12-31')) GrupoActividadPersonalHasta FROM GrupoActividadPersonal AS grp WHERE EOMONTH(DATEFROMPARTS(@1,@2,1)) > grp.GrupoActividadPersonalDesde AND DATEFROMPARTS(@1,@2,1) < ISNULL(grp.GrupoActividadPersonalHasta, '9999-12-31') GROUP BY grp.GrupoActividadPersonalPersonalId) as grupodesde ON grupodesde.GrupoActividadPersonalPersonalId = per.PersonalId
      LEFT JOIN GrupoActividadPersonal grupo ON grupo.GrupoActividadPersonalPersonalId = per.PersonalId AND grupo.GrupoActividadPersonalDesde = grupodesde.GrupoActividadPersonalDesde AND ISNULL(grupo.GrupoActividadPersonalHasta,'9999-12-31') = grupodesde.GrupoActividadPersonalHasta 
      LEFT JOIN GrupoActividad act ON act.GrupoActividadId= grupo.GrupoActividadId

      WHERE per.PersonalId = @0`, [PersonalId, anio, mes])
  }

  async getById(PersonalId: string, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    const fechaActual = new Date();
    //    const dia = fechaActual.getDate();
    const mes = fechaActual.getMonth() + 1; // Agrega 1 porque los meses se indexan desde 0 (0 = enero)
    const anio = fechaActual.getFullYear();
    try {
      const mails = await queryRunner.query('SELECT ema.PersonalEmailEmail, ema.PersonalId FROM PersonalEmail ema WHERE ema.PersonalEmailInactivo <> 1 AND ema.PersonalId=@0', [PersonalId])
      const estudios = await queryRunner.query(`SELECT TOP 1 tip.TipoEstudioId, tip.TipoEstudioDescripcion, est.PersonalEstudioTitulo, est.PersonalEstudioOtorgado, est.PersonalEstudioHasta AS PersonalEstudioVencimiento FROM PersonalEstudio est
      JOIN TipoEstudio tip ON tip.TipoEstudioId = est.TipoEstudioId
      WHERE est.PersonalId=@0 AND est.EstadoEstudioId = 2
      ORDER BY tip.TipoEstudioId DESC `, [PersonalId])
      const records: Array<PersonaObj> = await queryRunner.query(
        `SELECT TOP 1 per.PersonalId, cuit.PersonalCUITCUILCUIT, docFoto.DocumentoNombreArchivo AS DocumentoImagenFotoBlobNombreArchivo, categ.CategoriaPersonalDescripcion, cat.PersonalCategoriaId,
        per.PersonalNombre, per.PersonalApellido, per.PersonalFechaNacimiento, ing.PersonalFechaIngreso, per.PersonalNroLegajo, ing.PersonalFechaBaja,
        ISNULL(docFoto.DocumentoId, 0) PersonalFotoDocumentoId,
        TRIM(CONCAT(
          TRIM(dom.DomicilioDomCalle), ' ',
          TRIM(dom.DomicilioDomNro), ' ',
          TRIM(dom.DomicilioDomPiso), ' ',
          TRIM(dom.DomicilioDomDpto), ' (',
          TRIM(dom.DomicilioCodigoPostal), ') ',
          TRIM(loc.LocalidadDescripcion), ' ',
          IIF((loc.LocalidadDescripcion!=pro.ProvinciaDescripcion),TRIM(pro.ProvinciaDescripcion),''), ' '
        )) AS DomicilioCompleto,
        act.GrupoActividadNumero,
        act.GrupoActividadDetalle,
        suc.SucursalDescripcion
        FROM Personal per
        LEFT JOIN PersonalIngresoEgreso ing ON ing.PersonalId=per.PersonalId
        LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId) 
        LEFT JOIN DocumentoImagenFoto foto ON foto.PersonalId = per.PersonalId AND foto.IndFotoPrincipal = 1
        LEFT JOIN Documento docFoto ON docFoto.DocumentoId = foto.DocumentoId AND docFoto.PersonalId = per.PersonalId
        LEFT JOIN PersonalCategoria cat ON cat.PersonalCategoriaPersonalId = per.PersonalId AND cat.PersonalCategoriaId = per.PersonalCategoriaUltNro
        LEFT JOIN CategoriaPersonal categ ON categ.TipoAsociadoId = cat.PersonalCategoriaTipoAsociadoId AND categ.CategoriaPersonalId = cat.PersonalCategoriaCategoriaPersonalId
        LEFT JOIN NexoDomicilio AS nex ON nex.PersonalId = per.PersonalId AND nex.NexoDomicilioActual = 1
		    LEFT JOIN Domicilio AS dom ON dom.DomicilioId = nex.DomicilioId
        
        LEFT JOIN Localidad loc ON loc.LocalidadId  =  dom.DomicilioLocalidadId AND loc.PaisId = dom.DomicilioPaisId AND loc.ProvinciaId = dom.DomicilioProvinciaId
        LEFT JOIN Provincia pro ON pro.ProvinciaId  =  dom.DomicilioProvinciaId AND pro.PaisId = dom.DomicilioPaisId
        LEFT JOIN PersonalSucursalPrincipal sucper ON sucper.PersonalId = per.PersonalId AND sucper.PersonalSucursalPrincipalId = (SELECT MAX(a.PersonalSucursalPrincipalId) PersonalSucursalPrincipalId FROM PersonalSucursalPrincipal a WHERE a.PersonalId = per.PersonalId)
        LEFT JOIN Sucursal suc ON suc.SucursalId=sucper.PersonalSucursalPrincipalSucursalId
        
        LEFT JOIN (SELECT grp.GrupoActividadPersonalPersonalId, MAX(grp.GrupoActividadPersonalDesde) AS GrupoActividadPersonalDesde, MAX(ISNULL(grp.GrupoActividadPersonalHasta,'9999-12-31')) GrupoActividadPersonalHasta FROM GrupoActividadPersonal AS grp WHERE EOMONTH(DATEFROMPARTS(@1,@2,1)) > grp.GrupoActividadPersonalDesde AND DATEFROMPARTS(@1,@2,1) < ISNULL(grp.GrupoActividadPersonalHasta, '9999-12-31') GROUP BY grp.GrupoActividadPersonalPersonalId) as grupodesde ON grupodesde.GrupoActividadPersonalPersonalId = per.PersonalId
        LEFT JOIN GrupoActividadPersonal grupo ON grupo.GrupoActividadPersonalPersonalId = per.PersonalId AND grupo.GrupoActividadPersonalDesde = grupodesde.GrupoActividadPersonalDesde AND ISNULL(grupo.GrupoActividadPersonalHasta,'9999-12-31') = grupodesde.GrupoActividadPersonalHasta 
        LEFT JOIN GrupoActividad act ON act.GrupoActividadId= grupo.GrupoActividadId

        WHERE per.PersonalId = @0`,
        [PersonalId, anio, mes]
      )

      if (records.length == 0) throw new ClientException("No se localizó la persona");

      let FechaHasta = new Date();
      FechaHasta.setFullYear(FechaHasta.getFullYear() + 1);

      const personaData = records[0];
      personaData.NRO_EMPRESA = process.env.NRO_EMPRESA_PBA
        ? process.env.NRO_EMPRESA_PBA
        : "";
      //        personaData.PersonalCUITCUILCUIT = (personaData.PersonalCUITCUILCUIT) ? `${personaData.PersonalCUITCUILCUIT}` : "Sin registrar"
      personaData.PersonalCUITCUILCUIT =
        personaData.PersonalCUITCUILCUIT != null
          ? personaData.PersonalCUITCUILCUIT
          : "";
      personaData.DNI =
        String(personaData.PersonalCUITCUILCUIT).length > 10
          ? String(personaData.PersonalCUITCUILCUIT).substring(2, 10)
          : "";
      personaData.FechaDesde = new Date();
      personaData.FechaHasta = FechaHasta;

      personaData.mails = mails;
      personaData.estudios = (estudios[0]) ? `${String(estudios[0].TipoEstudioDescripcion).trim()} ${String(estudios[0].PersonalEstudioTitulo).trim()}` : 'Sin registro'

      // Inconsistencia actual, con las mismas reglas que la solapa Inconsistencias
      const inconsistencias = await this.inconsistenciasListQuery(queryRunner, '1=1', '', Number(PersonalId))
      personaData.Inconsistencia = inconsistencias[0]?.inconsistencias ?? null

      this.jsonRes(personaData, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getTelefonosPorPersona(PersonalId: string, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const result = await queryRunner.query(
        `SELECT tel.PersonalId, tip.TipoTelefonoDescripcion, tel.PersonalTelefonoNro
        FROM PersonalTelefono tel 
        JOIN TipoTelefono tip ON tip.TipoTelefonoId = tel.TipoTelefonoId
        WHERE (tel.PersonalTelefonoInactivo IS NULL OR tel.PersonalTelefonoInactivo =0) AND tel.PersonalId=@0`,
        [PersonalId]
      );

      this.jsonRes(result, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getCuentasBancoPorPersona(PersonalId: string, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const stmactual = new Date();
      const result = await queryRunner.query(
        `SELECT cue.PersonalId, ban.BancoDescripcion, cue.PersonalBancoCBU, cue.PersonalBancoDesde, cue.PersonalBancoHasta, cue.IndNuevaCuenta
        FROM PersonalBanco cue
        JOIN Banco ban ON ban.BancoId = cue.PersonalBancoBancoId
        WHERE cue.PersonalBancoDesde <= @1 AND ISNULL(cue.PersonalBancoHasta,'9999-12-31')>= @1 AND cue.PersonalId=@0`,
        [PersonalId, stmactual]
      )
      result.map((cuenta: any) => { cuenta.PersonalBancoCBU = (cuenta.PersonalBancoCBU) ? cuenta.PersonalBancoCBU?.slice(0, -6) + 'XXXXXX' : 'No cargado' })
      this.jsonRes(result, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }


  async search(req: any, res: Response, next: NextFunction) {
    const { fieldName, value } = req.body;

    let buscar = false;
    // Los términos del usuario van como parámetros, no interpolados en el SQL.
    const params: any[] = [];
    let query: string = `SELECT per.PersonalId, cuit.PersonalCUITCUILCUIT, CONCAT(TRIM(per.PersonalApellido) , ', ', TRIM(per.PersonalNombre), ' CUIT:' , cuit.PersonalCUITCUILCUIT) fullName, ISNULL(sucper.PersonalSucursalPrincipalSucursalId,1) SucursalId
    FROM dbo.Personal per 
    LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId)
    LEFT JOIN PersonalSucursalPrincipal sucper ON sucper.PersonalId = per.PersonalId AND sucper.PersonalSucursalPrincipalId = (SELECT MAX(a.PersonalSucursalPrincipalId) PersonalSucursalPrincipalId FROM PersonalSucursalPrincipal a WHERE a.PersonalId = per.PersonalId)

    WHERE`;
    switch (fieldName) {
      case "Nombre":
        const valueArray: Array<string> = value.split(/[\s,.]+/);
        valueArray.forEach((element, index) => {
          if (element.trim().length > 1) {
            query += `(per.PersonalNombre LIKE @${params.length} OR per.PersonalApellido LIKE @${params.length}) AND `;
            params.push(`%${element.trim()}%`);
            buscar = true;
          }
        });
        break;
      case "CUIT":
        if (value.trim().length > 1) {
          query += ` (cuit.PersonalCUITCUILCUIT LIKE @${params.length} OR per.PersonalId = @${params.length + 1}) AND `;
          params.push(`%${value.trim()}%`, value.trim());
          buscar = true;
        }
        break;
      case "PersonalId":
        if (value > 0) {
          query += ` per.PersonalId = '${value}' AND `;
          buscar = true;
        }
        break;
      default:
        break;
    }

    if (buscar == false) {
      this.jsonRes({ recordsArray: [] }, res);
      return;
    }

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const records = await queryRunner.query((query += " 1=1"), params);
      this.jsonRes({ recordsArray: records }, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }
  async execProcedure(someParam: number) {
    /*
        const result = await this.connection.query(
          'EXEC procedures.MyProcedure @0', [someParam]
        );
        */
    // ... do something with the result
  }

  async getGridColumns(req: any, res: Response, next: NextFunction) {
    return this.jsonRes(columns, res)
  }

  async getInconsistenciasGridColumns(req: any, res: Response, next: NextFunction) {
    return this.jsonRes(inconsColumns, res)
  }

  private async listPersonalQuery(queryRunner: any, filterSql: any, orderBy: any) {
    const ds= await queryRunner.query(`
    
      SELECT
        ROW_NUMBER() OVER (ORDER BY per.PersonalId, sitrev.PersonalSituacionRevistaSituacionId) AS id,
        -- CONCAT(per.PersonalId,'-',sitrev.PersonalSituacionRevistaSituacionId) id,
        per.PersonalId,
        cuit.PersonalCUITCUILCUIT,
        CONCAT(TRIM(per.PersonalApellido),', ', TRIM(per.PersonalNombre)) AS ApellidoNombre,
        per.PersonalNroLegajo, suc.SucursalId , TRIM(suc.SucursalDescripcion) AS SucursalDescripcion,
        sitrev.PersonalSituacionRevistaSituacionId,
        sitrev.SituacionRevistaDescripcion,
        sitrev.PersonalSituacionRevistaDesde,
        sitrev.sitRevCom,
        ga.GrupoActividadNumero, ga.GrupoActividadId,
        ga.GrupoActividadDetalle,
        ing.PersonalFechaIngreso, ing.PersonalFechaBaja, 
        tels.Telefonos,
        peredad.PersonalEdad,
        perdom.domCompleto,
        perdom.domCalleNro,
        perdom.DomicilioCodigoPostal, perdom.DomicilioPaisId, perdom.DomicilioProvinciaId,perdom.DomicilioLocalidadId,perdom.DomicilioBarrioId,
        percat.PersonalCategoriaCom,percat.CategoriaCod,
        TRIM(email.PersonalEmailEmail) AS PersonalEmailEmail,
        per.PersonalFechaNacimiento,
        rt.telefono,
        act.ActaFechaActa,
        act.TipoPersonalActaDescripcion,
        per.PersonalSexo,
        nac.NacionalidadDescripcion,
        -- Mismas reglas que inconsistenciasListQuery (solapa Inconsistencias): '1' = Si, '0' = No
        CASE
          WHEN (sitrev.PersonalSituacionRevistaSituacionId IN (2,10) AND act.TipoPersonalActaCodigo NOT IN ('ALT','REI'))
            OR (sitrev.PersonalSituacionRevistaSituacionId = 3 AND act.TipoPersonalActaCodigo NOT IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaDesde >= DATEADD(YEAR, -5, GETDATE()))
            OR (ing.PersonalFechaIngreso > act.ActaFechaActa AND act.TipoPersonalActaCodigo IN ('ALT','REI'))
            OR (act.TipoPersonalActaCodigo IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaDesde != act.ActaFechaActa)
            OR (act.TipoPersonalActaCodigo IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaSituacionId != 3)
            OR (act.TipoPersonalActaCodigo IN ('ALT') AND sitrev.PersonalSituacionRevistaSituacionId IN (3,12,15,17,21,27))
            OR (per.PersonalNroLegajo IS NOT NULL AND act.ActaId IS NULL)
            OR (per.PersonalNroLegajo IS NULL AND act.ActaId IS NOT NULL)
            OR (perdom.NexoDomicilioId IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10))
            OR (rt.PersonalId IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10,12) AND sitrev.PersonalSituacionRevistaDesde <= DATEADD(MONTH, -2, GETDATE()))
            OR (ing.PersonalFechaIngreso IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10,12)) THEN '1'
          ELSE '0'
        END AS Inconsistencia,
        1

      FROM Personal per


LEFT JOIN(
    SELECT
        a.PersonalId,
        a.ActaId,
        b.ActaFechaActa,
        b.ActaDescripcion,
        a.TipoPersonalActaCodigo,
        tip.TipoPersonalActaDescripcion
    FROM PersonalActa a
    JOIN Acta b ON b.ActaId = a.ActaId

    JOIN (
        SELECT
            a.PersonalId,
            MAX(b.ActaFechaActa) AS MaxFecha
        FROM PersonalActa a
        JOIN Acta b ON b.ActaId = a.ActaId
        WHERE a.TipoPersonalActaCodigo IN ('ALT','BAJ','REI','BD')
        GROUP BY a.PersonalId
        ) x ON x.PersonalId = a.PersonalId AND x.MaxFecha = b.ActaFechaActa
        JOIN TipoPersonalActa tip ON tip.TipoPersonalActaCodigo = a.TipoPersonalActaCodigo
        WHERE a.TipoPersonalActaCodigo IN ('ALT','BAJ','REI','BD') 
 ) act ON act.PersonalId=per.PersonalId 

      LEFT JOIN (
        SELECT p.PersonalId, p.PersonalSituacionRevistaSituacionId, s.SituacionRevistaDescripcion,p.PersonalSituacionRevistaDesde,
		  CASE 
				WHEN p.PersonalSituacionRevistaId IS NOT NULL THEN  
					CONCAT(TRIM(s.SituacionRevistaDescripcion), ' (Desde: ', 
							FORMAT(p.PersonalSituacionRevistaDesde, 'dd/MM/yyyy'), ' - Hasta: ', 
							CASE WHEN p.PersonalSituacionRevistaHasta IS NULL THEN '' 
								ELSE FORMAT(p.PersonalSituacionRevistaHasta, 'dd/MM/yyyy') 
							END, ')'
					)
				ELSE '' 
			END AS sitRevCom
          FROM PersonalSituacionRevista p
          JOIN SituacionRevista s
          ON p.PersonalSituacionRevistaSituacionId = s.SituacionRevistaId AND p.PersonalSituacionRevistaDesde <= GETDATE() AND ISNULL(p.PersonalSituacionRevistaHasta,'9999-12-31') >= CAST(GETDATE() AS DATE)
			 ) sitrev ON sitrev.PersonalId = per.PersonalId
        LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId) 
        LEFT JOIN PersonalIngresoEgreso ing ON ing.PersonalId=per.PersonalId
        LEFT JOIN PersonalSucursalPrincipal sucper ON sucper.PersonalId = per.PersonalId AND sucper.PersonalSucursalPrincipalId = (SELECT MAX(a.PersonalSucursalPrincipalId) PersonalSucursalPrincipalId FROM PersonalSucursalPrincipal a WHERE a.PersonalId = per.PersonalId)
        LEFT JOIN Sucursal suc ON suc.SucursalId=sucper.PersonalSucursalPrincipalSucursalId

        LEFT JOIN ( SELECT t.PersonalId, STRING_AGG(TRIM(t.PersonalTelefonoNro),', ') Telefonos FROM PersonalTelefono t WHERE t.PersonalTelefonoInactivo =0 OR t.PersonalTelefonoInactivo IS null GROUP BY t.PersonalId
            ) tels ON tels.PersonalId= per.PersonalId

       LEFT JOIN (
					SELECT 
						gap.GrupoActividadPersonalPersonalId,
						ga.GrupoActividadNumero, ga.GrupoActividadId,gap.GrupoActividadPersonalDesde,gap.GrupoActividadPersonalHasta,

						CASE 
							WHEN ga.GrupoActividadId IS NOT NULL THEN  
								CONCAT(TRIM(ga.GrupoActividadDetalle), ' (Desde: ', 
									   FORMAT(gap.GrupoActividadPersonalDesde, 'dd/MM/yyyy'), ' - Hasta: ', 
									   CASE WHEN gap.GrupoActividadPersonalHasta IS NULL THEN 'Actualidad' 
											ELSE FORMAT(gap.GrupoActividadPersonalHasta, 'dd/MM/yyyy') 
									   END, ')'
								)
							ELSE '' 
						END AS GrupoActividadDetalle
					FROM GrupoActividadPersonal gap
					LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId = gap.GrupoActividadId
					WHERE CAST(gap.GrupoActividadPersonalDesde AS DATE) <= CAST(GETDATE() AS DATE)
					  AND ISNULL(gap.GrupoActividadPersonalHasta,'9999-12-31') >= CAST(GETDATE() AS DATE)
				) ga ON ga.GrupoActividadPersonalPersonalId= per.PersonalId


        LEFT JOIN (SELECT per.PersonalId,DATEDIFF(YEAR, per.PersonalFechaNacimiento, GETDATE()) -
          CASE
              WHEN (MONTH(GETDATE()) < MONTH(per.PersonalFechaNacimiento))
                  OR (MONTH(GETDATE()) = MONTH(per.PersonalFechaNacimiento)
                      AND DAY(GETDATE()) < DAY(per.PersonalFechaNacimiento))
              THEN 1
              ELSE 0
          END AS PersonalEdad
          FROM Personal per ) as peredad on  peredad.PersonalId=per.PersonalId

		LEFT JOIN (Select  (TRIM(dom.DomicilioDomCalle) + ' '+ TRIM(dom.DomicilioDomNro)) domCalleNro, per.PersonalId, 
              
        CONCAT_WS(', ', CONCAT_WS(' ',NULLIF(TRIM(dom.DomicilioDomCalle), ''),NULLIF(TRIM(dom.DomicilioDomNro), '')),NULLIF(CONCAT('C', TRIM(dom.DomicilioCodigoPostal)), 'C'),
        NULLIF(TRIM(bar.BarrioDescripcion), ''),NULLIF(TRIM(loc.LocalidadDescripcion), ''),NULLIF(TRIM(prov.ProvinciaDescripcion), ''),NULLIF(TRIM(pais.PaisDescripcion), '')) AS domCompleto

        , dom.DomicilioCodigoPostal, dom.DomicilioPaisId,dom.DomicilioProvinciaId,dom.DomicilioLocalidadId,dom.DomicilioBarrioId
        , nexdom.NexoDomicilioId
      FROM Personal per
      LEFT JOIN NexoDomicilio nexdom ON nexdom.PersonalId = per.PersonalId AND nexdom.NexoDomicilioActual = 1
      LEFT JOIN Domicilio dom ON dom.DomicilioId = nexdom.DomicilioId
      LEFT JOIN Pais pais on pais.PaisId=dom.DomicilioPaisId
      LEFT JOIN Provincia prov on prov.PaisId=pais.PaisId and prov.ProvinciaId=dom.DomicilioProvinciaId
      LEFT JOIN Localidad loc on loc.PaisId=pais.PaisId and loc.ProvinciaId=prov.ProvinciaId  and loc.LocalidadId=dom.DomicilioLocalidadId 
      LEFT JOIN Barrio bar on bar.PaisId=pais.PaisId and prov.ProvinciaId=bar.ProvinciaId and loc.LocalidadId=bar.LocalidadId and dom.DomicilioBarrioId=bar.BarrioId
    ) AS perdom on perdom.PersonalId=per.PersonalId

		LEFT JOIN (
					SELECT per.PersonalId, STRING_AGG(CONCAT(TRIM(tipo.TipoAsociadoDescripcion),' - ',TRIM(catper.CategoriaPersonalDescripcion)), ', ') PersonalCategoriaCom, STRING_AGG(CONCAT(tipo.TipoAsociadoId,'/',percat.PersonalCategoriaCategoriaPersonalId),',') CategoriaCod
					FROM Personal per
					LEFT JOIN PersonalCategoria percat ON percat.PersonalCategoriaPersonalId = per.PersonalId 
					LEFT JOIN TipoAsociado tipo ON tipo.TipoAsociadoId = percat.PersonalCategoriaTipoAsociadoId
					LEFT JOIN CategoriaPersonal catper ON catper.CategoriaPersonalId = percat.PersonalCategoriaCategoriaPersonalId AND catper.TipoAsociadoId = percat.PersonalCategoriaTipoAsociadoId
					WHERE  percat.PersonalCategoriaDesde<=GETDATE() AND ISNULL(percat.PersonalCategoriaHasta,'9999-12-31')>=GETDATE()
					GROUP BY per.PersonalId
					) AS percat on percat.PersonalId= per.PersonalId
		LEFT JOIN PersonalEmail email on email.PersonalId=per.PersonalId and email.PersonalEmailInactivo=0
    LEFT JOIN BotRegTelefonoPersonal rt ON rt.PersonalId = per.PersonalId
    LEFT JOIN Nacionalidad nac on nac.NacionalidadId = per.PersonalNacionalidadId
        WHERE (1=1)
        AND (${filterSql})
        ${orderBy}`)

    return ds
  }

  async getGridList(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      await queryRunner.startTransaction()

      const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };
      const filterSql = filtrosToSql(options.filtros, columns);
      const orderBy = orderToSQL(options.sort)

      const lista: any[] = await this.listPersonalQuery(queryRunner, filterSql, orderBy)

      await queryRunner.commitTransaction()
      this.jsonRes(lista, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async inconsistenciasListQuery(queryRunner: any, filterSql: any, orderBy: any, PersonalId: number | null = null) {
    return await queryRunner.query(`
     SELECT
        ROW_NUMBER() OVER (ORDER BY per.PersonalId) AS id,
        per.PersonalId,
        cuit.PersonalCUITCUILCUIT,
        CONCAT(TRIM(per.PersonalApellido),', ', TRIM(per.PersonalNombre)) AS ApellidoNombre,
        ing.PersonalFechaIngreso, ing.PersonalFechaBaja,
        sitrev.sitRevCom,sitrev.PersonalSituacionRevistaSituacionId,sitrev.PersonalSituacionRevistaDesde,
           ga.GrupoActividadNumero, ga.GrupoActividadId,
        ga.GrupoActividadDetalle, suc.SucursalId , TRIM(suc.SucursalDescripcion) AS SucursalDescripcion,
        CASE
          WHEN (sitrev.PersonalSituacionRevistaSituacionId = 3 AND act.TipoPersonalActaCodigo NOT IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaDesde >= DATEADD(YEAR, -5, GETDATE())) THEN
            'No tiene Acta de BAJA'
          WHEN (sitrev.PersonalSituacionRevistaSituacionId IN (2,10) AND act.TipoPersonalActaCodigo NOT IN ('ALT','REI')) THEN
            'No tiene Acta de ALTA o REINCORPORACIÓN'
          WHEN (ing.PersonalFechaIngreso > act.ActaFechaActa AND act.TipoPersonalActaCodigo IN ('ALT','REI')) THEN
            'Fecha de Ingreso es mayor a la fecha del Acta de ALTA o REINCORPORACIÓN'
          WHEN (act.TipoPersonalActaCodigo IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaDesde != act.ActaFechaActa) THEN
            'Fecha de Baja es diferente a la fecha del Acta de BAJA'
          WHEN (act.TipoPersonalActaCodigo IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaSituacionId != 3) THEN
            'Tiene Acta de BAJA y no Situación de Revista BAJA'
          WHEN (act.TipoPersonalActaCodigo IN ('ALT') AND sitrev.PersonalSituacionRevistaSituacionId IN (3,12,15,17,21,27)) THEN
            'Tiene Acta de ALTA y Situación de Revista en ASOCIADO - EN TRAMITE, BAJA o POSTULANTE *'
          WHEN (per.PersonalNroLegajo IS NOT NULL AND act.ActaId IS NULL) THEN
            'Tiene Nro de Asociado y no tiene Acta cargada'
          WHEN (per.PersonalNroLegajo IS NULL AND act.ActaId IS NOT NULL) THEN
            'No tiene Nro de Asociado y tiene Acta cargada'
          WHEN (perdom.NexoDomicilioId IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10)) THEN
            'No tiene Domicilio cargado y tiene Situación de Revista en ACTIVO o LICENCIA'
          WHEN (bot.PersonalId IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10,12) AND sitrev.PersonalSituacionRevistaDesde <= DATEADD(MONTH, -2, GETDATE())) THEN
            'Tiene mas de 2 meses activo y No se encuentra registrado por el bot'
          WHEN (ing.PersonalFechaIngreso IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10,12)) THEN
            'Se encuentra ACTIVO sin fecha de Ingreso'
          ELSE 'Error al buscar Inconsistencias'
        END AS inconsistencias
      FROM Personal per
      LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId)
      LEFT JOIN PersonalIngresoEgreso ing ON ing.PersonalId = per.PersonalId
      LEFT JOIN BotRegTelefonoPersonal bot ON bot.PersonalId = per.PersonalId
      LEFT JOIN (
        SELECT p.PersonalId, p.PersonalSituacionRevistaSituacionId, s.SituacionRevistaDescripcion, p.PersonalSituacionRevistaDesde,
        CASE 
          WHEN p.PersonalSituacionRevistaId IS NOT NULL THEN  
            CONCAT(
              TRIM(s.SituacionRevistaDescripcion), ' (Desde: ', 
              FORMAT(p.PersonalSituacionRevistaDesde, 'dd/MM/yyyy'), ' - Hasta: ', 
              CASE 
                WHEN p.PersonalSituacionRevistaHasta IS NULL THEN '' 
                ELSE FORMAT(p.PersonalSituacionRevistaHasta, 'dd/MM/yyyy') 
              END,
              ')'
            )
          ELSE '' 
        END AS sitRevCom
        FROM PersonalSituacionRevista p
        JOIN SituacionRevista s ON p.PersonalSituacionRevistaSituacionId = s.SituacionRevistaId AND p.PersonalSituacionRevistaDesde <= GETDATE() AND ISNULL(p.PersonalSituacionRevistaHasta,'9999-12-31') >= CAST(GETDATE() AS DATE)
			) sitrev ON sitrev.PersonalId = per.PersonalId
      LEFT JOIN(
        SELECT
          a.PersonalId,
          a.ActaId,
          b.ActaFechaActa,
          b.ActaDescripcion,
          a.TipoPersonalActaCodigo,
          tip.TipoPersonalActaDescripcion
        FROM PersonalActa a
        JOIN Acta b ON b.ActaId = a.ActaId
        JOIN (
          SELECT
            a.PersonalId,
            MAX(b.ActaFechaActa) AS MaxFecha
          FROM PersonalActa a
          JOIN Acta b ON b.ActaId = a.ActaId
          WHERE a.TipoPersonalActaCodigo IN ('ALT','BAJ','REI','BD')
          GROUP BY a.PersonalId
        ) x ON x.PersonalId = a.PersonalId AND x.MaxFecha = b.ActaFechaActa
        JOIN TipoPersonalActa tip ON tip.TipoPersonalActaCodigo = a.TipoPersonalActaCodigo
        -- Solo actas de alta/baja, igual que listPersonalQuery
        WHERE a.TipoPersonalActaCodigo IN ('ALT','BAJ','REI','BD')
      ) act ON act.PersonalId = per.PersonalId
      LEFT JOIN (
        SELECT 
          nexdom.NexoDomicilioId, nexdom.PersonalId,
          dom.DomicilioCodigoPostal, dom.DomicilioPaisId,dom.DomicilioProvinciaId, dom.DomicilioLocalidadId, dom.DomicilioBarrioId
        FROM NexoDomicilio nexdom
        LEFT JOIN Domicilio dom ON dom.DomicilioId = nexdom.DomicilioId
        WHERE nexdom.NexoDomicilioActual = 1
      ) AS perdom ON perdom.PersonalId = per.PersonalId

      LEFT JOIN (
					SELECT 
						gap.GrupoActividadPersonalPersonalId,
						ga.GrupoActividadNumero, ga.GrupoActividadId,gap.GrupoActividadPersonalDesde,gap.GrupoActividadPersonalHasta,

						CASE 
							WHEN ga.GrupoActividadId IS NOT NULL THEN  
								CONCAT(TRIM(ga.GrupoActividadDetalle), ' (Desde: ', 
									   FORMAT(gap.GrupoActividadPersonalDesde, 'dd/MM/yyyy'), ' - Hasta: ', 
									   CASE WHEN gap.GrupoActividadPersonalHasta IS NULL THEN 'Actualidad' 
											ELSE FORMAT(gap.GrupoActividadPersonalHasta, 'dd/MM/yyyy') 
									   END, ')'
								)
							ELSE '' 
						END AS GrupoActividadDetalle
					FROM GrupoActividadPersonal gap
					LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId = gap.GrupoActividadId
					WHERE CAST(gap.GrupoActividadPersonalDesde AS DATE) <= CAST(GETDATE() AS DATE)
					  AND ISNULL(gap.GrupoActividadPersonalHasta,'9999-12-31') >= CAST(GETDATE() AS DATE)
				) ga ON ga.GrupoActividadPersonalPersonalId= per.PersonalId

        LEFT JOIN PersonalSucursalPrincipal sucper ON sucper.PersonalId = per.PersonalId AND sucper.PersonalSucursalPrincipalId = (SELECT MAX(a.PersonalSucursalPrincipalId) PersonalSucursalPrincipalId FROM PersonalSucursalPrincipal a WHERE a.PersonalId = per.PersonalId)
        LEFT JOIN Sucursal suc ON suc.SucursalId=sucper.PersonalSucursalPrincipalSucursalId

      WHERE ( (sitrev.PersonalSituacionRevistaSituacionId IN (2,10) AND act.TipoPersonalActaCodigo NOT IN ('ALT','REI'))
      OR (sitrev.PersonalSituacionRevistaSituacionId = 3 AND act.TipoPersonalActaCodigo NOT IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaDesde >= DATEADD(YEAR, -5, GETDATE()))
      OR (ing.PersonalFechaIngreso > act.ActaFechaActa AND act.TipoPersonalActaCodigo IN ('ALT','REI'))
      OR (act.TipoPersonalActaCodigo IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaDesde != act.ActaFechaActa)
      OR (act.TipoPersonalActaCodigo IN ('BAJ','BD') AND sitrev.PersonalSituacionRevistaSituacionId != 3)
      OR (act.TipoPersonalActaCodigo IN ('ALT') AND sitrev.PersonalSituacionRevistaSituacionId IN (3,12,15,17,21,27))
      OR (per.PersonalNroLegajo IS NOT NULL AND act.ActaId IS NULL)
      OR (per.PersonalNroLegajo IS NULL AND act.ActaId IS NOT NULL)
      OR (perdom.NexoDomicilioId IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10))
      OR (bot.PersonalId IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10,12) AND sitrev.PersonalSituacionRevistaDesde <= DATEADD(MONTH, -2, GETDATE()))
      OR (ing.PersonalFechaIngreso IS NULL AND sitrev.PersonalSituacionRevistaSituacionId IN (2,10,12)) )
      AND (${filterSql})
      ${PersonalId ? 'AND per.PersonalId = @0' : ''}
      ${orderBy}
    `, [PersonalId])
  }

  async getInconsistenciasGridList(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      await queryRunner.startTransaction()

      const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };
      const filterSql = filtrosToSql(options.filtros, columns);
      const orderBy = orderToSQL(options.sort)

      const lista: any[] = await this.inconsistenciasListQuery(queryRunner, filterSql, orderBy)

      await queryRunner.commitTransaction()
      this.jsonRes(lista, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getListFull(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      await queryRunner.startTransaction()

      const lista: any[] = await queryRunner.query(`SELECT PersonalId, personalApellidoNombre, personalApellidoNombre as label, PersonalId as value FROM personal`)

      await queryRunner.commitTransaction()
      this.jsonRes(lista, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async getSituacionRevistaQuery(queryRunner: any) {
    return await queryRunner.query(`
        SELECT sit.SituacionRevistaId value, TRIM(sit.SituacionRevistaDescripcion) label
        FROM SituacionRevista sit`)
  }

  async getSituacionRevista(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await this.getSituacionRevistaQuery(queryRunner)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getCategoriaPersonalOptions(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT CONCAT(cat.TipoAsociadoId,'/', cat.CategoriaPersonalId) value,
        CONCAT(TRIM(tip.TipoAsociadoDescripcion), ' - ', TRIM(cat.CategoriaPersonalDescripcion)) label
        FROM CategoriaPersonal cat
        JOIN TipoAsociado tip ON tip.TipoAsociadoId = cat.TipoAsociadoId
        WHERE ISNULL(cat.CategoriaPersonalInactivo, 0) = 0
        ORDER BY tip.TipoAsociadoDescripcion, cat.CategoriaPersonalDescripcion`)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async addPersonalQuery(
    queryRunner: any,
    infoPersonal: any,
    usuario: string,
    ip: string
  ) {
    let Nombre: string = infoPersonal.Nombre
    let Apellido: string = infoPersonal.Apellido
    const CUIT: number = infoPersonal.CUIT
    const NroLegajo: number = infoPersonal.NroLegajo
    const SucursalId: number = infoPersonal.SucursalId
    let FechaNacimiento: Date = infoPersonal.FechaNacimiento ? new Date(infoPersonal.FechaNacimiento) : null
    const NacionalidadId: number = infoPersonal.NacionalidadId
    const Sexo: string = infoPersonal.Sexo
    const EstadoCivilId: number = infoPersonal.EstadoCivilId
    const LeyNro: number = infoPersonal.LeyNro
    const LugarNacimiento: string = infoPersonal.LugarNacimiento ? infoPersonal.LugarNacimiento : null

    //Vehiculo
    let TipoVehiculoId = infoPersonal.TipoVehiculoId
    const VehiculoMarcaId = infoPersonal.VehiculoMarcaId
    const VehiculoMarcaModeloId = infoPersonal.VehiculoMarcaModeloId
    const PersonalVehiculoPatente = infoPersonal.PersonalVehiculoPatente
    const Cilindrada = infoPersonal.Cilindrada

    if (TipoVehiculoId && !VehiculoMarcaId && !VehiculoMarcaModeloId) {
      TipoVehiculoId = null
    }

    Nombre = Nombre.toUpperCase()
    Apellido = Apellido.toUpperCase()
    const fullname: string = Apellido + ', ' + Nombre
    const ApellidoNombreDNILegajo = `${Apellido}, ${Nombre} (CUIT ${CUIT} - Leg.:${NroLegajo})`
    let now = new Date()
    now.setHours(0, 0, 0, 0)
    // NroLegajo y CUIT en uso ya se validaron en valPersonalForm

    let newId = await queryRunner.query(`
      INSERT INTO Personal (
        PersonalClasePersonal,
        PersonalNroLegajo,
        PersonalApellido,
        PersonalNombre,
        PersonalApellidoNombre,
        PersonalFechaNacimiento,
        PersonalNacionalidadId,
        PersonalSucursalIngresoSucursalId,
        PersonalSuActualSucursalPrincipalId,
        PersonalApellidoNombreDNILegajo,
        PersonalCUITCUILUltNro,
        PersonalLeyNro,
        EstadoCivilId,
        PersonalSexo,
        LugarNacimiento,
        PersonalAudFechaIng,
        PersonalAudUsuarioIng,
        PersonalAudIpIng,
        PersonalAudFechaMod,
        PersonalAudUsuarioMod,
        PersonalAudIpMod,
        TipoVehiculoId,
        VehiculoMarcaId,
        VehiculoMarcaModeloId,
        PersonalVehiculoPatente,
        Cilindrada
      )
      VALUES (@0,@1,@2,@3,@4,@7,@8,@9,@9,@10,@11,@12,@13,@14,@15
        ,@16,@17,@18,@16,@17,@18,@19,@20,@21,@22,@23)
      
      SELECT MAX(PersonalId) id FROM Personal
      `, [
      'A',
      NroLegajo,
      Apellido,
      Nombre,
      fullname,
      '',
      '',
      FechaNacimiento,
      NacionalidadId,
      SucursalId,
      ApellidoNombreDNILegajo,
      1,
      LeyNro,
      EstadoCivilId,
      Sexo,
      LugarNacimiento,
      now,
      usuario,
      ip,
      TipoVehiculoId,
      VehiculoMarcaId,
      VehiculoMarcaModeloId,
      PersonalVehiculoPatente,
      Cilindrada
    ])

    let PersonalId = newId[0].id
    return PersonalId
  }

  private async addPersonalCUITQuery(queryRunner: any, personaId: any, CUIT: number, now: Date) {
    const PersonalCUITCUIL = await queryRunner.query(`
      SELECT ISNULL(PersonalCUITCUILUltNro, 0) PersonalCUITCUILUltNro
      FROM Personal
      WHERE PersonalId IN (@0)`,
      [personaId]
    )
    const newPersonalCUITCUILId = PersonalCUITCUIL[0].PersonalCUITCUILUltNro + 1
    await queryRunner.query(`
      INSERT INTO PersonalCUITCUIL (
        PersonalId,
        PersonalCUITCUILId,
        PersonalCUITCUILEs,
        PersonalCUITCUILCUIT,
        PersonalCUITCUILDesde
      )
      VALUES (@0, @1, @2, @3, @4)

      UPDATE Personal SET 
      PersonalCUITCUILUltNro = @1
      WHERE PersonalId IN (@0)`,
      [personaId, newPersonalCUITCUILId, 'T', CUIT, now]
    )
  }


  private async addPersonalDocumentoQuery(queryRunner: any, personaId: any, DNI: number) {
    const PersonalDocumento = await queryRunner.query(`
      SELECT ISNULL(PersonalDocumentoUltNro, 0) PersonalDocumentoUltNro
      FROM Personal
      WHERE PersonalId IN (@0)`,
      [personaId]
    )
    const newPersonalDocumentoId = PersonalDocumento[0].PersonalDocumentoUltNro + 1
    await queryRunner.query(`
      INSERT INTO PersonalDocumento (
        PersonalDocumentoId,
        PersonalId,
        TipoDocumentoId,
        PersonalDocumentoNro
      )
      VALUES (@0, @1, @2, @3)
      
      UPDATE Personal SET
      PersonalDocumentoUltNro = @0
      WHERE PersonalId IN (@1)`,
      [newPersonalDocumentoId, personaId, 1, DNI]
    )
  }
  private async updateSucursalPrincipal(queryRunner: any, personaId: any, PersonalSucursalPrincipalSucursalId: number) {
    const actual = new Date()
    actual.setHours(0, 0, 0, 0)
    const res = await queryRunner.query(`
      SELECT TOP 1 PersonalSucursalPrincipalSucursalId
      FROM PersonalSucursalPrincipal
      WHERE PersonalId =@0 ORDER BY PersonalSucursalPrincipalUltimaActualizacion DESC, PersonalSucursalPrincipalId  DESC `,
      [personaId]
    )
    if (res.length == 0 || res[0]?.PersonalSucursalPrincipalSucursalId != PersonalSucursalPrincipalSucursalId) {
      await queryRunner.query(`
      INSERT INTO PersonalSucursalPrincipal (PersonalId, PersonalSucursalPrincipalUltimaActualizacion, PersonalSucursalPrincipalSucursalId)
      VALUES (@0, @1, @2)`,
        [personaId, actual, PersonalSucursalPrincipalSucursalId]
      )
    }
  }

  private async setPersonalUbicacionLegajo(queryRunner: any, PersonalId: number, infoPersonal: any, usuario: string, ip: string) {
    const LugarFisicoLegajoId: number | null = infoPersonal.LugarFisicoLegajoId ? Number(infoPersonal.LugarFisicoLegajoId) : null
    const AudNow = new Date()

    if (!LugarFisicoLegajoId) return

      // La fecha ya viene validada por valPersonalForm
    const nuevaDesde = new Date(infoPersonal.LugarFisicoLegajoDesde)
    nuevaDesde.setHours(0, 0, 0, 0)

    const registrosExistentes = await queryRunner.query(`
      SELECT pul.PersonalUbicacionLegajoId,
        pul.LugarFisicoLegajoId,
        pul.PersonalUbicacionLegajoDesde,
        pul.PersonalUbicacionLegajoHasta,
        TRIM(lfl.LugarFisicoLegajoDescripcion) as LugarFisicoLegajoDescripcion
      FROM PersonalUbicacionLegajo pul
      left join LugarFisicoLegajo lfl on lfl.LugarFisicoLegajoId = pul.LugarFisicoLegajoId
      WHERE pul.PersonalId = @0
      ORDER BY pul.PersonalUbicacionLegajoDesde ASC, pul.PersonalUbicacionLegajoId ASC
    `, [PersonalId])

    if (!registrosExistentes.length) {
      await this.addPersonalUbicacionLegajo(queryRunner, PersonalId, LugarFisicoLegajoId, nuevaDesde, null, usuario, ip, AudNow)
      return
    }

    const registroMismoDesde = registrosExistentes.find((registro: any) => {
      const desde = new Date(registro.PersonalUbicacionLegajoDesde)
      desde.setHours(0, 0, 0, 0)
      return desde.getTime() === nuevaDesde.getTime()
    })

    if (registroMismoDesde) {
      if (Number(registroMismoDesde.LugarFisicoLegajoId) === LugarFisicoLegajoId) {
        return
      }

      await queryRunner.query(`
        UPDATE PersonalUbicacionLegajo SET
          LugarFisicoLegajoId = @2,
          AudUsuarioMod = @3,
          AudIpMod = @4,
          AudFechaMod = @5
        WHERE PersonalId = @0 AND PersonalUbicacionLegajoId = @1
      `, [PersonalId, registroMismoDesde.PersonalUbicacionLegajoId, LugarFisicoLegajoId, usuario, ip, AudNow])
      return
    }

    const pasados = registrosExistentes.filter((registro: any) => {
      const desde = new Date(registro.PersonalUbicacionLegajoDesde)
      desde.setHours(0, 0, 0, 0)
      return desde.getTime() < nuevaDesde.getTime()
    })
    const futuros = registrosExistentes.filter((registro: any) => {
      const desde = new Date(registro.PersonalUbicacionLegajoDesde)
      desde.setHours(0, 0, 0, 0)
      return desde.getTime() > nuevaDesde.getTime()
    })

    const registroAnterior = pasados[pasados.length - 1]
    const registroSiguiente = futuros[0]

    if (registroAnterior) {
      const anteriorHasta = registroAnterior.PersonalUbicacionLegajoHasta ? new Date(registroAnterior.PersonalUbicacionLegajoHasta) : new Date('9999-12-31')
      anteriorHasta.setHours(0, 0, 0, 0)

      if (nuevaDesde.getTime() <= anteriorHasta.getTime()) {
        if (Number(registroAnterior.LugarFisicoLegajoId) === LugarFisicoLegajoId) {
          return
        }

        const nuevoHastaAnterior = new Date(nuevaDesde)
        nuevoHastaAnterior.setDate(nuevoHastaAnterior.getDate() - 1)

        await queryRunner.query(`
          UPDATE PersonalUbicacionLegajo SET
            PersonalUbicacionLegajoHasta = @2,
            AudUsuarioMod = @3,
            AudIpMod = @4,
            AudFechaMod = @5
          WHERE PersonalId = @0 AND PersonalUbicacionLegajoId = @1
        `, [PersonalId, registroAnterior.PersonalUbicacionLegajoId, nuevoHastaAnterior, usuario, ip, AudNow])
      }
    }

    let nuevoHasta: Date | null = null
    if (registroSiguiente) {
      // nuevoHasta = new Date(registroSiguiente.PersonalUbicacionLegajoDesde)
      // nuevoHasta.setHours(0, 0, 0, 0)
      // nuevoHasta.setDate(nuevoHasta.getDate() - 1)
      throw new ClientException(`Existe un registro de ubicacion legajo con fecha desde ${registroSiguiente.PersonalUbicacionLegajoDesde.toLocaleDateString('es-AR')} (${registroSiguiente.LugarFisicoLegajoDescripcion}) el cual es posterior a la fecha desde que se esta ingresando (${nuevaDesde.toLocaleDateString('es-AR')}).`)
    }

    await this.addPersonalUbicacionLegajo(queryRunner, PersonalId, LugarFisicoLegajoId, nuevaDesde, nuevoHasta, usuario, ip, AudNow)
  }

  private async addPersonalUbicacionLegajo(queryRunner: any, PersonalId: number, LugarFisicoLegajoId: number, Desde: Date, Hasta: Date | null, usuario: string, ip: string, AudNow: Date) {
    const PersonalUbicacionLegajo = await queryRunner.query(`
      SELECT ISNULL(PersonalUbicacionLegajoUltNro, 0) + 1 AS newPersonalUbicacionLegajoId
      FROM Personal
      WHERE PersonalId = @0
    `, [PersonalId])

    await queryRunner.query(`
      INSERT INTO PersonalUbicacionLegajo (
        PersonalUbicacionLegajoId,
        PersonalId,
        PersonalUbicacionLegajoDesde,
        PersonalUbicacionLegajoHasta,
        LugarFisicoLegajoId,

        AudUsuarioIng,
        AudIpIng,
        AudFechaIng,
        AudUsuarioMod,
        AudIpMod,
        AudFechaMod
      )
      VALUES (@0, @1, @2, @3, @4
      , @5, @6, @7,@5, @6, @7)

      UPDATE Personal SET
        PersonalUbicacionLegajoUltNro = @0
      WHERE PersonalId = @1
    `, [PersonalUbicacionLegajo[0].newPersonalUbicacionLegajoId, PersonalId, Desde, Hasta, LugarFisicoLegajoId, usuario, ip, AudNow])

  }

  private async setPersonalHorasPactadas(queryRunner: any, PersonalId: number, infoPersonal: any, usuario: string, ip: string) {
    const valorHoras = infoPersonal.HorasPactadas
    // Campo vacío: no se modifica lo registrado
    if (valorHoras === null || valorHoras === undefined || valorHoras === '') return

    // Horas y fecha ya vienen validadas por valPersonalForm
    const Horas = Number(valorHoras)
    const nuevaDesde = new Date(infoPersonal.HorasPactadasDesde)
    nuevaDesde.setHours(0, 0, 0, 0)

    const AudNow = new Date()
    const toTime = (fecha: any) => { const d = new Date(fecha); d.setHours(0, 0, 0, 0); return d.getTime() }

    const registrosExistentes = await queryRunner.query(`
      SELECT PersonalHorasPactadasCodigo, Horas, Desde, Hasta
      FROM PersonalHorasPactadas
      WHERE PersonalId = @0
      ORDER BY Desde ASC, PersonalHorasPactadasCodigo ASC
    `, [PersonalId])

    const registroSiguiente = registrosExistentes.find((registro: any) => toTime(registro.Desde) > nuevaDesde.getTime())
    if (registroSiguiente) {
      throw new ClientException(`Existe un registro de horas pactadas con fecha desde ${new Date(registroSiguiente.Desde).toLocaleDateString('es-AR')} (${registroSiguiente.Horas} hs) el cual es posterior a la fecha desde que se esta ingresando (${nuevaDesde.toLocaleDateString('es-AR')}).`)
    }

    const registroMismoDesde = registrosExistentes.find((registro: any) => toTime(registro.Desde) === nuevaDesde.getTime())
    if (registroMismoDesde) {
      if (Number(registroMismoDesde.Horas) === Horas) return

      await queryRunner.query(`
        UPDATE PersonalHorasPactadas SET
          Horas = @2,
          AudUsuarioMod = @3,
          AudIpMod = @4,
          AudFechaMod = @5
        WHERE PersonalId = @0 AND PersonalHorasPactadasCodigo = @1
      `, [PersonalId, registroMismoDesde.PersonalHorasPactadasCodigo, Horas, usuario, ip, AudNow])
      return
    }

    const registroAnterior = registrosExistentes[registrosExistentes.length - 1]
    if (registroAnterior) {
      const anteriorHasta = registroAnterior.Hasta ? toTime(registroAnterior.Hasta) : toTime('9999-12-31')

      if (nuevaDesde.getTime() <= anteriorHasta) {
        // Mismas horas dentro del período vigente: no se genera un nuevo registro
        if (Number(registroAnterior.Horas) === Horas) return

        const nuevoHastaAnterior = new Date(nuevaDesde)
        nuevoHastaAnterior.setDate(nuevoHastaAnterior.getDate() - 1)

        await queryRunner.query(`
          UPDATE PersonalHorasPactadas SET
            Hasta = @2,
            AudUsuarioMod = @3,
            AudIpMod = @4,
            AudFechaMod = @5
          WHERE PersonalId = @0 AND PersonalHorasPactadasCodigo = @1
        `, [PersonalId, registroAnterior.PersonalHorasPactadasCodigo, nuevoHastaAnterior, usuario, ip, AudNow])
      }
    }

    await this.addPersonalHorasPactadas(queryRunner, PersonalId, Horas, nuevaDesde, null, usuario, ip, AudNow)
  }

  private async addPersonalHorasPactadas(queryRunner: any, PersonalId: number, Horas: number, Desde: Date, Hasta: Date | null, usuario: string, ip: string, AudNow: Date) {
    const PersonalHorasPactadas = await queryRunner.query(`
      SELECT ISNULL(PersonalHorasPactadasUltCodigo, 0) + 1 AS newPersonalHorasPactadasCodigo
      FROM Personal
      WHERE PersonalId = @0
    `, [PersonalId])

    await queryRunner.query(`
      INSERT INTO PersonalHorasPactadas (
        PersonalHorasPactadasCodigo,
        PersonalId,
        Horas,
        Desde,
        Hasta,

        AudUsuarioIng,
        AudIpIng,
        AudFechaIng,
        AudUsuarioMod,
        AudIpMod,
        AudFechaMod
      )
      VALUES (@0, @1, @2, @3, @4
      , @5, @6, @7, @5, @6, @7)

      UPDATE Personal SET
        PersonalHorasPactadasUltCodigo = @0
      WHERE PersonalId = @1
    `, [PersonalHorasPactadas[0].newPersonalHorasPactadasCodigo, PersonalId, Horas, Desde, Hasta, usuario, ip, AudNow])
  }

  async addPersonal(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const CUIT: number = req.body.CUIT
    const SucursalId: number = req.body.SucursalId
    const Email = req.body.Email
    const foto = req.body.Foto
    const docFrente = req.body.docFrente
    const docDorso = req.body.docDorso
    const domicilio = req.body.domicilio
    const telefonos = req.body.telefonos
    const estudios = req.body.estudios
    const familiares = req.body.familiares
    const habilitacion: number[] = (req.body.habilitacion) ? req.body.habilitacion : []
    const beneficiarios = req.body.beneficiarios
    let now = new Date()
    now.setHours(0, 0, 0, 0)

    try {
      await queryRunner.startTransaction()
      const usuario = res.locals.userName
      const usuarioId = await this.getUsuarioId(res, queryRunner)
      const ip = this.getRemoteAddress(req)

      await this.valPersonalForm(queryRunner, req.body, 'I')

      const PersonalId = await this.addPersonalQuery(queryRunner, req.body, usuario, ip)

      if (Number.isNaN(PersonalId)) {
        throw new ClientException('No se pudo generar un identificador.')
      }

      await this.addPersonalCUITQuery(queryRunner, PersonalId, CUIT, now)

      const DNI = parseInt(CUIT.toString().slice(2, -1))
      await this.addPersonalDocumentoQuery(queryRunner, PersonalId, DNI)

      // await this.updatePerDomicilio(queryRunner, PersonalId, domicilio)
      await this.newUpdatePerDomicilio(queryRunner, PersonalId, domicilio)

      await this.updatePersonalEmail(queryRunner, PersonalId, Email)

      await this.addPersonalCambios(queryRunner, PersonalId, req.body, usuario, ip)


      await this.updateSucursalPrincipal(queryRunner, PersonalId, SucursalId)

      await this.setPersonalUbicacionLegajo(queryRunner, PersonalId, req.body, usuario, ip)

      await this.setPersonalHorasPactadas(queryRunner, PersonalId, req.body, usuario, ip)

      //Telefonos
      for (const telefono of telefonos) {
        if (telefono.TelefonoNro) await this.addPersonalTelefono(queryRunner, telefono, PersonalId)
      }

      //Estudios
      for (const estudio of estudios) {
        if (estudio.EstudioTitulo || estudio.TipoEstudioId || estudio.PersonalEstudioOtorgado || estudio.PersonalEstudioVencimiento || (estudio.DocTitulo && estudio.DocTitulo.length))
          await this.addPersonalEstudio(queryRunner, estudio, PersonalId)
      }

      //Familiares
      await this.updatePersonalFamilia(queryRunner, PersonalId, familiares)

      //Beneficiario
      await this.setPersonalSeguroBeneficiario(queryRunner, PersonalId, beneficiarios, usuario, ip)

      //Situacion de Revista
      await this.setSituacionRevistaQuerys(queryRunner, PersonalId, req.body.SituacionId, now, req.body.Motivo)

      //Habilitacion necesaria
      await habilitacionesController.setPersonalHabilitacionNecesaria(queryRunner, PersonalId, habilitacion, usuario, ip)

      if (foto && foto.length) await this.setFoto(queryRunner, PersonalId, foto[0], usuario, ip)

      if (docFrente && docFrente.length) await this.setDocumento(queryRunner, PersonalId, docFrente[0], 12)

      if (docDorso && docDorso.length) await this.setDocumento(queryRunner, PersonalId, docDorso[0], 13)

      await queryRunner.commitTransaction()
      return this.jsonRes({ PersonalId }, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }

  }

  async addPersonalTelefono(queryRunner: any, telefono: any, personalId: any) {
    const tipoTelefonoId = telefono.TipoTelefonoId
    const ultnro = await queryRunner.query(`SELECT PersonalTelefonoUltNro FROM Personal WHERE PersonalId = @0 `, [personalId])
    const PersonalTelefonoId = (ultnro[0]?.PersonalTelefonoUltNro) ? ultnro[0]?.PersonalTelefonoUltNro + 1 : 1
    const telefonoNum = telefono.TelefonoNro.split('').filter(char => !isNaN(Number(char)) && char !== ' ').join('')

    await queryRunner.query(`
      INSERT INTO PersonalTelefono (
        PersonalId,
        PersonalTelefonoId,
        TipoTelefonoId,
        PersonalTelefonoNro
      )
      VALUES (@0,@1,@2,@3)`, [
      personalId, PersonalTelefonoId, tipoTelefonoId, telefonoNum
    ])
    await queryRunner.query(`
      UPDATE Personal SET PersonalTelefonoUltNro = @0 WHERE PersonalId = @1
      `, [PersonalTelefonoId, personalId])
  }

  async addPersonalEstudio(queryRunner: any, estudio: any, personalId: any) {
    const tipoEstudioId = estudio.TipoEstudioId
    // const estadoEstudioId = estudio.EstadoEstudioId
    const estudioTitulo = estudio.EstudioTitulo
    const PersonalEstudioOtorgado = estudio.PersonalEstudioOtorgado ? new Date(estudio.PersonalEstudioOtorgado) : null
    const PersonalEstudioVencimiento = estudio.PersonalEstudioVencimiento ? new Date(estudio.PersonalEstudioVencimiento) : null
    const docTitulo = (estudio.DocTitulo) ? estudio.DocTitulo[0] : null
    const ultnro = await queryRunner.query(`SELECT PersonalEstudioUltNro FROM Personal WHERE PersonalId = @0 `, [personalId])
    const PersonalEstudioId = (ultnro[0]?.PersonalEstudioUltNro) ? ultnro[0]?.PersonalEstudioUltNro + 1 : 1

    if (tipoEstudioId == 8) throw new ClientException('El tipo de estudio "Curso" debe ser registrado en modulo "Estudios".')

    let DocumentoImagenEstudioId = null
    if (docTitulo) {
      const DocumentoImagenEstudio = await queryRunner.query(`
        INSERT INTO DocumentoImagenEstudio (
          PersonalId,
          DocumentoImagenParametroId,
          DocumentoImagenParametroDirectorioId
        )
        VALUES(@0,@1,@2)

        SELECT MAX(DocumentoImagenEstudioId) as DocumentoImagenEstudioId FROM DocumentoImagenEstudio WHERE PersonalId IN (@0)
      `, [personalId, 14, 1])
      DocumentoImagenEstudioId = DocumentoImagenEstudio[0].DocumentoImagenEstudioId
    }

    await queryRunner.query(`
      INSERT INTO PersonalEstudio (
        PersonalId,
        PersonalEstudioId,
        TipoEstudioId,
        EstadoEstudioId,
        PersonalEstudioTitulo,
        PersonalEstudioOtorgado,
        PersonalEstudioPagina1Id,
        PersonalEstudioHasta
      )
      VALUES (@0,@1,@2,@3,@4,@5,@6,@7)`, [
      personalId, PersonalEstudioId, tipoEstudioId, 2, estudioTitulo, PersonalEstudioOtorgado, DocumentoImagenEstudioId, PersonalEstudioVencimiento
    ])

    await queryRunner.query(`
      UPDATE Personal SET PersonalEstudioUltNro = @1 WHERE PersonalId = @0`, [personalId, PersonalEstudioId])

    if (docTitulo) {
      await this.setImagenEstudio(queryRunner, personalId, docTitulo, DocumentoImagenEstudioId)
    }
  }

  async addPersonalFamilia(queryRunner: any, PersonalId: any, familiar: any) {
    const Nombre = familiar.Nombre
    const Apellido = familiar.Apellido
    const TipoParentescoId = familiar.TipoParentescoId
    let PersonalFamiliaId = familiar.PersonalFamiliaId
    if (!PersonalFamiliaId) {
      const Personal = await queryRunner.query(`
        SELECT ISNULL(PersonalFamiliaUltNro, 0)+1 AS UltNro
        FROM Personal
        WHERE PersonalId IN (@0)
        `, [PersonalId])
      PersonalFamiliaId = Personal[0].UltNro
    }

    await queryRunner.query(`
      INSERT INTO PersonalFamilia (
        PersonalId,
        PersonalFamiliaId,
        PersonalFamiliaApellido,
        PersonalFamiliaNombre,
        PersonalFamiliaSexo,
        TipoParentescoId,
        PersonalFamiliaVive
      )
      VALUES (@0, @1, @2, @3, @4, @5, @6)`, [
      PersonalId, PersonalFamiliaId, Apellido, Nombre, 'N', TipoParentescoId, 1
    ])
    await queryRunner.query(`
      UPDATE Personal SET
      PersonalFamiliaUltNro = @1
      WHERE PersonalId IN (@0)
      `, [PersonalId, PersonalFamiliaId])
  }

  private async getNacionalidadListQuery(queryRunner: any) {
    return await queryRunner.query(`
        SELECT nac.NacionalidadId value, TRIM(nac.NacionalidadDescripcion) label
        FROM Nacionalidad nac`)
  }

  async getNacionalidadList(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await this.getNacionalidadListQuery(queryRunner)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  moveFile(dirFile: any, newFilePath: any, newFileName: any) {

    if (!existsSync(newFilePath)) {
      mkdirSync(newFilePath, { recursive: true })
    }

    renameSync(dirFile, `${newFilePath}${newFileName}`)

  }

  // La foto se guarda solo como Documento tipo FOTO (archivo bajo PATH_DOCUMENTS); sus metadatos
  // (vector facial, foto principal) van en DocumentoImagenFoto, vinculados por DocumentoId.
  // Si el archivo reemplaza a una foto existente (file.id es su DocumentoId) se actualiza ese
  // documento y se recalcula el vector; si no, se crea un documento nuevo como foto principal.
  async setFoto(queryRunner: any, personalId: any, file: any, usuario: any, ip: any) {
    if (!file?.tempfilename) return
    await FileUploadController.validarRostroFoto([file])

    const cuit = await queryRunner.query(`
      SELECT TOP 1 PersonalCUITCUILCUIT FROM PersonalCUITCUIL WHERE PersonalId = @0 ORDER BY PersonalCUITCUILId DESC`,
      [personalId])
    const den_documento = cuit[0]?.PersonalCUITCUILCUIT ?? personalId
    const IdsRelacionados = { PersonalId: personalId }
    file.doctipo_id = FileUploadController.DOCUMENTO_TIPO_FOTO
    file.tableForSearch = 'Documento'

    let DocumentoId: number | null = null
    if (file.id && file.update) {
      const anterior = await queryRunner.query(`
        SELECT DocumentoId FROM Documento WHERE DocumentoId = @0 AND PersonalId = @1 AND DocumentoTipoCodigo = @2`,
        [file.id, personalId, FileUploadController.DOCUMENTO_TIPO_FOTO])
      DocumentoId = anterior[0]?.DocumentoId ?? null
    }

    const resDoc = await FileUploadController.handleDOCUploadV2(DocumentoId, new Date(), null, den_documento, null, null, file, usuario, ip, queryRunner, IdsRelacionados)
    await FileUploadController.registrarFotoDocumento(queryRunner, personalId, resDoc.doc_id, true)
  }

  async setDocumento(queryRunner: any, personalId: any, file: any, parametro: number) {
    if (file.tempfilename) {


      const type = file.mimetype.split('/')[1] ? file.mimetype.split('/')[1] : file.TipoArchivo

      // const type = file.TipoArchivo
      //const fieldname = file.fieldname
      const fieldname = file.tempfilename
      // let doc = await queryRunner.query(`
      //   SELECT doc.DocumentoImagenDocumentoId docId, dir.DocumentoImagenParametroDirectorioPath
      //   FROM DocumentoImagenDocumento doc 
      //   JOIN DocumentoImagenParametroDirectorio dir ON dir.DocumentoImagenParametroDirectorioId = doc.DocumentoImagenParametroDirectorioId AND dir.DocumentoImagenParametroId =  doc.DocumentoImagenParametroId
      //   JOIN DocumentoImagenParametro par ON par.DocumentoImagenParametroId = doc.DocumentoImagenParametroId
      //   WHERE doc.PersonalId IN (@0)
      // `, [personalId])
      // if (!doc.length) {
      await queryRunner.query(`
      INSERT INTO DocumentoImagenDocumento (
        PersonalId,
        DocumentoImagenDocumentoBlobTipoArchivo,
        DocumentoImagenParametroId,
        DocumentoImagenParametroDirectorioId
      )
      VALUES(@0,@1,@2,@3)`,
        [personalId, type, parametro, 1]
      )
      let doc = await queryRunner.query(`
      SELECT TOP 1 doc.DocumentoImagenDocumentoId docId, dir.DocumentoImagenParametroDirectorioPath
      FROM DocumentoImagenDocumento doc 
      JOIN DocumentoImagenParametroDirectorio dir ON dir.DocumentoImagenParametroDirectorioId = doc.DocumentoImagenParametroDirectorioId AND dir.DocumentoImagenParametroId = doc.DocumentoImagenParametroId
      JOIN DocumentoImagenParametro par ON par.DocumentoImagenParametroId = doc.DocumentoImagenParametroId
      WHERE doc.PersonalId IN (@0)
      ORDER BY doc.DocumentoImagenDocumentoId DESC
    `, [personalId])
      // }

      const docId = doc[0].docId
      const pathArchivos = (process.env.PATH_ARCHIVOS) ? process.env.PATH_ARCHIVOS : '.'
      const dirFile: string = `${process.env.PATH_DOCUMENTS}/temp/${fieldname}`;
      let newFieldname: string = `${personalId}-${docId}`
      if (parametro == 13) {
        newFieldname += `-DOCUMENDOR`
      } else if (parametro == 12) {
        newFieldname += `-DOCUMENFREN`
      }
      newFieldname += `.${type}`
      const newFilePath: string = `${pathArchivos}/${doc[0].DocumentoImagenParametroDirectorioPath.replaceAll('\\', '/')}`;
      this.moveFile(dirFile, newFilePath, newFieldname);
      await queryRunner.query(`
      UPDATE DocumentoImagenDocumento SET
      DocumentoImagenDocumentoBlobNombreArchivo = @2
      WHERE PersonalId = @0 AND DocumentoImagenDocumentoId = @1
    `, [personalId, docId, newFieldname]
      )

      const PersonalDocumento = await queryRunner.query(`
      SELECT PersonalDocumentoUltNro
      FROM Personal
      WHERE PersonalId IN (@0)`,
        [personalId]
      )
      const PersonalDocumentoUltNro = PersonalDocumento[0].PersonalDocumentoUltNro
      if (parametro == 13) {
        await queryRunner.query(`
        UPDATE PersonalDocumento SET
        PersonalDocumentoDorsoId = @2
        WHERE PersonalId = @0 AND PersonalDocumentoId = @1
      `, [personalId, PersonalDocumentoUltNro, docId]
        )
      } else if (parametro == 12) {
        await queryRunner.query(`
        UPDATE PersonalDocumento SET
        PersonalDocumentoFrenteId = @2
        WHERE PersonalId = @0 AND PersonalDocumentoId = @1
      `, [personalId, PersonalDocumentoUltNro, docId]
        )
      }
    }
  }

  async setImagenEstudio(queryRunner: any, personalId: any, file: any, DocumentoImagenEstudioId: number) {
    if (file.tempfilename) {
      const type = file.mimetype.split('/')[1]
      const fieldname = file.fieldname
      let estudio = await queryRunner.query(`
      SELECT est.DocumentoImagenEstudioId estudioId, dir.DocumentoImagenParametroDirectorioPath
      FROM DocumentoImagenEstudio est 
      JOIN DocumentoImagenParametroDirectorio dir ON dir.DocumentoImagenParametroDirectorioId = est.DocumentoImagenParametroDirectorioId AND dir.DocumentoImagenParametroId =  est.DocumentoImagenParametroId
      JOIN DocumentoImagenParametro par ON par.DocumentoImagenParametroId = est.DocumentoImagenParametroId
      WHERE est.PersonalId IN (@0) AND est.DocumentoImagenEstudioId IN (@1)
      `, [personalId, DocumentoImagenEstudioId])

      const estudioId = DocumentoImagenEstudioId

      const pathArchivos = (process.env.PATH_ARCHIVOS) ? process.env.PATH_ARCHIVOS : '.'

      const dirFile = `${process.env.PATH_DOCUMENTS}/temp/${fieldname}.${type}`;

      const newFieldname = `${personalId}-${estudioId}-CERESTPAG1.${type}`

      const newFilePath = `${pathArchivos}/${estudio[0].DocumentoImagenParametroDirectorioPath.replaceAll('\\', '/')}`;

      this.moveFile(dirFile, newFilePath, newFieldname);


      await queryRunner.query(`
      UPDATE DocumentoImagenEstudio SET
      DocumentoImagenEstudioBlobNombreArchivo = @1,
      DocumentoImagenEstudioBlobTipoArchivo = @2,
      DocumentoImagenParametroId = @3,
      DocumentoImagenParametroDirectorioId = @4
      WHERE PersonalId IN (@0) AND DocumentoImagenEstudioId IN (@5)`,
        [personalId, newFieldname, type, 14, 1, DocumentoImagenEstudioId]
      )
    }
  }

  private async updatePersonalQuerys(queryRunner: any, PersonalId: number, infoPersonal: any, usuario: string, ip: string) {
    let personalRes = await queryRunner.query(`
      SELECT PersonalNroLegajo NroLegajo, TRIM(PersonalApellido) Apellido, TRIM(PersonalNombre) Nombre,
      PersonalFechaNacimiento FechaNacimiento,
      PersonalNacionalidadId NacionalidadId, PersonalSuActualSucursalPrincipalId SucursalId, PersonalLeyNro LeyNro,
      EstadoCivilId, PersonalSexo Sexo, LugarNacimiento,
      TipoVehiculoId, VehiculoMarcaId, VehiculoMarcaModeloId, PersonalVehiculoPatente, Cilindrada
      FROM Personal
      WHERE PersonalId = @0
      `, [PersonalId])
    const personal = personalRes[0]
    let cambio: boolean = false
    for (const key in personal) {
      if (infoPersonal[key] != personal[key]) {
        cambio = true
        break
      }
    }
    if (!cambio) return

    let Nombre: string = infoPersonal.Nombre
    let Apellido: string = infoPersonal.Apellido
    const NacionalidadId: number = infoPersonal.NacionalidadId
    const Sexo: string = infoPersonal.Sexo
    const EstadoCivilId: number = infoPersonal.EstadoCivilId
    const NroLegajo: number = infoPersonal.NroLegajo
    const SucursalId: number = infoPersonal.SucursalId
    let FechaNacimiento: Date = infoPersonal.FechaNacimiento ? new Date(infoPersonal.FechaNacimiento) : null
    const CUIT: number = infoPersonal.CUIT
    const LeyNro: number = infoPersonal.LeyNro
    const LugarNacimiento: string = infoPersonal.LugarNacimiento ? infoPersonal.LugarNacimiento : null

    //Vehiculo
    let TipoVehiculoId = infoPersonal.TipoVehiculoId
    const VehiculoMarcaId = infoPersonal.VehiculoMarcaId
    const VehiculoMarcaModeloId = infoPersonal.VehiculoMarcaModeloId
    const PersonalVehiculoPatente = infoPersonal.PersonalVehiculoPatente
    const Cilindrada = infoPersonal.Cilindrada

    if (TipoVehiculoId && !VehiculoMarcaId && !VehiculoMarcaModeloId) {
      TipoVehiculoId = null
    }

    FechaNacimiento?.setHours(0, 0, 0, 0)
    Nombre = Nombre.toUpperCase()
    Apellido = Apellido.toUpperCase()
    const fullname: string = Apellido + ', ' + Nombre
    const ApellidoNombreDNILegajo = `${Apellido}, ${Nombre} (CUIT ${CUIT} - Leg.:${NroLegajo})`
    const now: Date = new Date()

    await queryRunner.query(`
      UPDATE Personal SET
        PersonalNroLegajo = @1,
        PersonalApellido = @2,
        PersonalNombre = @3,
        PersonalApellidoNombre = @4,
        PersonalFechaNacimiento = @5,
        PersonalNacionalidadId = @6,
        PersonalSuActualSucursalPrincipalId = @7,
        PersonalApellidoNombreDNILegajo = @8,
        PersonalLeyNro = @9,
        EstadoCivilId = @10,
        PersonalSexo = @11,
        LugarNacimiento = @12,
        PersonalAudFechaMod = @13,
        PersonalAudUsuarioMod = @14,
        PersonalAudIpMod = @15,
        TipoVehiculoId = @16,
        VehiculoMarcaId = @17,
        VehiculoMarcaModeloId = @18,
        PersonalVehiculoPatente = @19,
        Cilindrada = @20
      WHERE PersonalId = @0
      `, [PersonalId, NroLegajo, Apellido, Nombre, fullname, FechaNacimiento, NacionalidadId,
      SucursalId, ApellidoNombreDNILegajo, LeyNro, EstadoCivilId, Sexo, LugarNacimiento,
      now, usuario, ip,
      TipoVehiculoId, VehiculoMarcaId, VehiculoMarcaModeloId, PersonalVehiculoPatente, Cilindrada //Vehiculo
    ])
  }

  private async updatePerDomicilio(queryRunner: any, PersonalId: number, infoDomicilio: any) {

    if (infoDomicilio.Calle || infoDomicilio.Nro || infoDomicilio.Piso || infoDomicilio.Dpto ||
      infoDomicilio.CodigoPostal || infoDomicilio.PaisId || infoDomicilio.ProvinciaId || infoDomicilio.LocalidadId) {

      let campos_vacios = []
      if (!infoDomicilio.Calle) campos_vacios.push('- Calle')
      if (!infoDomicilio.Nro) campos_vacios.push('- Nro')

      if (!infoDomicilio.CodigoPostal) campos_vacios.push('- Codigo Postal')
      if (!infoDomicilio.PaisId) campos_vacios.push('- Pais')
      if (!infoDomicilio.ProvinciaId) campos_vacios.push('- Provincia')
      if (!infoDomicilio.LocalidadId) campos_vacios.push('- Localidad')

      if (campos_vacios.length) {
        campos_vacios.unshift('Debe completar los siguientes campos del Domicilio:')
        throw new ClientException(campos_vacios)
      }


      let cambio: boolean = false
      const domicilioRes = await queryRunner.query(`
        SELECT TRIM(dom.DomicilioDomCalle) Calle, TRIM(dom.DomicilioDomNro) Nro, TRIM(dom.DomicilioDomPiso) Piso,
        TRIM(dom.DomicilioDomDpto) Dpto, TRIM(dom.DomicilioCodigoPostal) CodigoPostal, dom.DomicilioPaisId PaisId, dom.DomicilioProvinciaId ProvinciaId,
        dom.DomicilioLocalidadId LocalidadId, dom.DomicilioBarrioId BarrioId
        FROM Domicilio AS dom
        JOIN NexoDomicilio AS nex ON nex.DomicilioId = dom.DomicilioId
        WHERE nex.PersonalId = @0 AND dom.DomicilioId = @1
          `, [PersonalId, infoDomicilio.DomicilioId])

      const domicilio = domicilioRes[0] ? domicilioRes[0] : {}

      if (domicilioRes.length == 0)
        cambio = true

      for (const key in domicilio) {
        if (infoDomicilio[key] != domicilio[key]) {
          cambio = true
          break
        }
      }

      if (cambio) {
        await queryRunner.query(`
          UPDATE NexoDomicilio SET NexoDomicilioActual=0 WHERE PersonalId =@0`, [PersonalId])

        // Validar que BarrioId sea null si es 0 o falsy para evitar violación de FK
        const BarrioId = infoDomicilio.BarrioId ? infoDomicilio.BarrioId : null

        await queryRunner.query(`INSERT INTO Domicilio (
            DomicilioDomCalle, DomicilioDomNro, DomicilioDomPiso, DomicilioDomDpto,
            DomicilioCodigoPostal, DomicilioPaisId, DomicilioProvinciaId, DomicilioLocalidadId, 
            DomicilioBarrioId) 
            VALUES ( @0,@1,@2,@3,@4,@5,@6,@7,@8)`, [
          infoDomicilio.Calle, infoDomicilio.Nro, infoDomicilio.Piso, infoDomicilio.Dpto,
          infoDomicilio.CodigoPostal, 1, infoDomicilio.ProvinciaId, infoDomicilio.LocalidadId,
          BarrioId
        ])
        const resDomicilio = await queryRunner.query(`SELECT IDENT_CURRENT('Domicilio')`)

        const DomicilioId = resDomicilio[0]['']

        await queryRunner.query(`INSERT INTO NexoDomicilio (
            DomicilioId, NexoDomicilioActual, NexoDomicilioComercial, NexoDomicilioOperativo, NexoDomicilioConstituido, NexoDomicilioLegal, PersonalId
            ) 
            VALUES ( @0,@1,@2,@3,@4,@5,@6)`, [
          DomicilioId, 1, 1, 1, 1, 1, PersonalId
        ])
      }

    }
  }
  //Esta funcion esta preparada para cuando se habilite search-addr
  private async newUpdatePerDomicilio(queryRunner: any, PersonalId: number, domicilio: any) {
    const NexoDomicilio = await queryRunner.query(
      `SELECT nex.DomicilioId, nex.NexoDomicilioActual FROM NexoDomicilio AS nex WHERE nex.PersonalId = @0 AND nex.NexoDomicilioActual = 1`,
      [PersonalId]
    )
    let DomicilioId = NexoDomicilio[0] ? NexoDomicilio[0].DomicilioId : 0

    if (DomicilioId) { // UPDATE
      const Domicilio = await queryRunner.query(
        `SELECT dom.DomicilioJson, TRIM(DomicilioDomPiso) DomicilioDomPiso, TRIM(DomicilioDomDpto) DomicilioDomDpto, TRIM(DomicilioDomLugar) DomicilioDomLugar FROM Domicilio AS dom WHERE dom.DomicilioId = @0`,
        [DomicilioId]
      )
      let cambio: boolean = false
      let parse:any = null 
      try {
        parse = JSON.parse(Domicilio[0].DomicilioJson);
      } catch (error) {
        // logger.warn(`DomicilioJson no contiene un JSON válido: ${domicilio[0].DomicilioJson}`);
      }

      if(
        domicilio.DomicilioDomLugar != Domicilio[0].DomicilioDomLugar ||
        domicilio.Dpto != Domicilio[0].DomicilioDomDpto || 
        domicilio.Piso != Domicilio[0].DomicilioDomPiso || 
        // place_id no alcanza para las manuales: se compara tambien display_name
        (parse && (parse.place_id != domicilio.Domicilio?.place_id || parse.display_name != domicilio.Domicilio?.display_name)) ||
        parse == null
      ) cambio = true

      if (!cambio) return

      // Se conserva el historial: los domicilios anteriores dejan de ser el actual
      await queryRunner.query(`UPDATE NexoDomicilio SET NexoDomicilioActual = 0 WHERE PersonalId = @0`, [PersonalId])
    }

    // Alta o cambio: se inserta un domicilio nuevo y se vincula como actual
    domicilio.Domicilio = await domicilioController.normalizeAddress(queryRunner, domicilio.Domicilio)
    DomicilioId = await domicilioController.addDomicilio(queryRunner, domicilio.Domicilio, domicilio.DomicilioDomLugar, domicilio.Dpto, domicilio.Piso)
    await queryRunner.query(
      `INSERT INTO NexoDomicilio (DomicilioId, NexoDomicilioActual, NexoDomicilioComercial, NexoDomicilioOperativo, NexoDomicilioConstituido, NexoDomicilioLegal, PersonalId)
      VALUES ( @0,@1,@2,@3,@4,@5,@6)`,
      [DomicilioId, 1, 1, 1, 1, 1, PersonalId]
    )



  }

  private async updatePersonalTelefono(queryRunner: any, PersonalId: number, infoTelefono: any) {
    const PersonalTelefonoId = infoTelefono.PersonalTelefonoId
    let telefono: any = await queryRunner.query(`
      SELECT TipoTelefonoId, PersonalTelefonoNro TelefonoNro
      FROM PersonalTelefono
      WHERE PersonalId IN (@0) AND PersonalTelefonoId IN (@1)
      `, [PersonalId, PersonalTelefonoId])

    if (!telefono.length)
      return await this.addPersonalTelefono(queryRunner, infoTelefono, PersonalId)

    const lugarTelefonoId = infoTelefono.LugarTelefonoId
    const tipoTelefonoId = infoTelefono.TipoTelefonoId
    const telefonoNum = infoTelefono.TelefonoNro
    await queryRunner.query(`
      UPDATE PersonalTelefono SET
      LugarTelefonoId = @2,
      TipoTelefonoId = @3,
      PersonalTelefonoNro = @4,
      PersonalTelefonoInactivo = null
      WHERE PersonalId IN (@0) AND PersonalTelefonoId IN (@1)
      `, [
      PersonalId, PersonalTelefonoId, lugarTelefonoId, tipoTelefonoId, telefonoNum
    ])
  }

  private async updatePersonalEstudio(queryRunner: any, PersonalId: number, estudios: any[]) {
    let oldStudies = await queryRunner.query(`
      SELECT PersonalEstudioId, PersonalEstudioPagina1Id, TipoEstudioId
      FROM PersonalEstudio
      WHERE PersonalId IN (@0)
      `, [PersonalId])

    const maxPersonalEstudioId = await queryRunner.query(`
      SELECT PersonalEstudioUltNro FROM Personal WHERE PersonalId IN (@0)
    `, [PersonalId])
    let maxId = maxPersonalEstudioId[0]?.PersonalEstudioUltNro || 0

    await queryRunner.query(`
      DELETE FROM PersonalEstudio WHERE PersonalId IN (@0) and TipoEstudioId != 8
      `, [PersonalId])

    for (const infoEstudio of estudios) {
      maxId++

      // Curso y campos obligatorios ya validados en valPersonalForm
      if (infoEstudio.PersonalEstudioId) {
        let find = oldStudies.find((study: any) => { return (study.PersonalEstudioId == infoEstudio.PersonalEstudioId && study.TipoEstudioId != 8) })
        // Si otro usuario lo borro, se guarda igual con los datos del form
        let Pagina1Id = find?.PersonalEstudioPagina1Id ?? null

        if (!Pagina1Id && infoEstudio.DocTitulo && infoEstudio.DocTitulo.length) {
          const DocumentoImagenEstudio = await queryRunner.query(`
            INSERT INTO DocumentoImagenEstudio (
            PersonalId,
            DocumentoImagenParametroId,
            DocumentoImagenParametroDirectorioId
            )
            VALUES(@0,@1,@2)
      
            SELECT MAX(DocumentoImagenEstudioId) as DocumentoImagenEstudioId FROM DocumentoImagenEstudio WHERE PersonalId IN (@0)
          `, [PersonalId, 14, 1])
          Pagina1Id = DocumentoImagenEstudio[0].DocumentoImagenEstudioId
        }

        const fechaOtorgado = infoEstudio.PersonalEstudioOtorgado ? new Date(infoEstudio.PersonalEstudioOtorgado) : null
        const fechaVencimiento = infoEstudio.PersonalEstudioVencimiento ? new Date(infoEstudio.PersonalEstudioVencimiento) : null
        await queryRunner.query(`
          INSERT INTO PersonalEstudio (
            PersonalId,
            PersonalEstudioId,
            TipoEstudioId,
            EstadoEstudioId,
            PersonalEstudioTitulo,
            PersonalEstudioOtorgado,
            PersonalEstudioPagina1Id,
            PersonalEstudioHasta
            
          )
          VALUES (@0,@1,@2,@3,@4,@5,@6,@7)`, [
          PersonalId, maxId, infoEstudio.TipoEstudioId,
          2, infoEstudio.EstudioTitulo, fechaOtorgado,
          Pagina1Id, fechaVencimiento
        ])
        await queryRunner.query(`
         UPDATE Personal SET PersonalEstudioUltNro = @1 WHERE PersonalId = @0`, [PersonalId, maxId])

        if (infoEstudio.DocTitulo && infoEstudio.DocTitulo.length) {
          const docTitulo = infoEstudio.DocTitulo[0]

          if (!docTitulo?.id)
            await this.setImagenEstudio(queryRunner, PersonalId, docTitulo, Pagina1Id)

        }

      } else if (infoEstudio.EstudioTitulo || infoEstudio.TipoEstudioId || infoEstudio.PersonalEstudioOtorgado || infoEstudio.PersonalEstudioVencimiento || infoEstudio.DocTitulo?.length) {
        // Sin return: el loop sigue con los estudios restantes; las filas vacias se saltean
        await this.addPersonalEstudio(queryRunner, infoEstudio, PersonalId)
      }

    }
  }

  async updatePersonalEmail(queryRunner: any, personalId: number, email: string) {
    email = email.toLowerCase()
    const emailRec = await queryRunner.query(`SELECT PersonalEmailEmail FROM PersonalEmail WHERE PersonalId =@0 AND PersonalEmailInactivo =0`, [personalId])

    if (emailRec[0]?.PersonalEmailEmail != email) {
      await queryRunner.query(`UPDATE PersonalEmail SET PersonalEmailInactivo = 1 WHERE PersonalId =@0`, [personalId])
      if (email) {
        const ultnro = await queryRunner.query(`SELECT PersonalEmailUltNro FROM Personal WHERE PersonalId = @0 `, [personalId])
        const PersonalEmailId = (ultnro[0]?.PersonalEmailUltNro) ? ultnro[0]?.PersonalEmailUltNro + 1 : 1

        await queryRunner.query(`
          INSERT INTO PersonalEmail (
          PersonalId,
          PersonalEmailId,
          PersonalEmailEmail,
          PersonalEmailInactivo
          )
          VALUES (@0,@1,@2,@3)`,
          [personalId, PersonalEmailId, email, 0]
        )

        await queryRunner.query(`UPDATE Personal SET PersonalEmailUltNro = @0 WHERE PersonalId = @1`, [PersonalEmailId, personalId])
      }
    }
  }

  async updatePersonalFamilia(queryRunner: any, PersonalId: any, familia: any[]) {
    await queryRunner.query(`DELETE FROM PersonalFamilia WHERE PersonalId IN (@0)`, [PersonalId])
    // Los obligatorios ya se validaron en valPersonalForm
    for (const familiar of familia) {
      if (!familiar.Nombre && !familiar.Apellido && !familiar.TipoParentescoId)
        continue

      await this.addPersonalFamilia(queryRunner, PersonalId, familiar)
    }
  }

  // async updatePersonalSitRevista(queryRunner:any, PersonalId:any, infoSitRevista:any){
  //   const PersonalSituacionRevistaId = infoSitRevista.PersonalSituacionRevistaId
  //   let situacionRevista = await queryRunner.query(`
  //     SELECT PersonalSituacionRevistaSituacionId SituacionId, PersonalSituacionRevistaMotivo Motivo,
  //     PersonalSituacionRevistaDesde Desde
  //     FROM PersonalSituacionRevista
  //     WHERE PersonalId IN (@0) AND PersonalSituacionRevistaId IN (@1)
  //     `,[PersonalId, PersonalSituacionRevistaId])

  //   let cambio:boolean = false
  //   for (const key in situacionRevista) {
  //     if (infoSitRevista[key] != situacionRevista[key]) {
  //       cambio = true
  //       break
  //     }
  //   }

  //   if(!cambio) return
  //   await this.setSituacionRevistaQuerys(queryRunner, PersonalId, infoSitRevista)
  // }

  async updatePersonalCUITQuery(queryRunner: any, personaId: any, CUIT: number, now: Date) {
    const PersonalCUITCUIL = await queryRunner.query(`
      SELECT per.PersonalCUITCUILUltNro, cuit.PersonalCUITCUILDesde
      FROM Personal per
      LEFT JOIN PersonalCUITCUIL cuit ON PersonalCUITCUILId = per.PersonalCUITCUILUltNro
      WHERE per.PersonalId IN (@0)`,
      [personaId]
    )
    const PersonalCUITCUILUltNro = PersonalCUITCUIL[0].PersonalCUITCUILUltNro
    const PersonalCUITCUILDesde = new Date(PersonalCUITCUIL[0].PersonalCUITCUILDesde)
    if (PersonalCUITCUILDesde.getTime() < now.getTime()) {
      const yesterday: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
      yesterday.setHours(0, 0, 0, 0)
      await queryRunner.query(`
        UPDATE PersonalCUITCUIL SET
        PersonalCUITCUILHasta = @2
        WHERE PersonalId = @0 AND PersonalCUITCUILId = @1`,
        [personaId, PersonalCUITCUILUltNro, yesterday]
      )
      await this.addPersonalCUITQuery(queryRunner, personaId, CUIT, now)
    } else if (PersonalCUITCUILDesde.getTime() == now.getTime()) {
      await queryRunner.query(`
        UPDATE PersonalCUITCUIL SET
        PersonalCUITCUILCUIT = @2
        WHERE PersonalId = @0 AND PersonalCUITCUILId = @1`,
        [personaId, PersonalCUITCUILUltNro, CUIT]
      )
    }

  }

  private async updatePersonalDocumentoQuery(queryRunner: any, personaId: any, DNI: number) {
    const PersonalDocumento = await queryRunner.query(`
      SELECT PersonalDocumentoUltNro
      FROM Personal
      WHERE PersonalId IN (@0)`,
      [personaId]
    )
    const PersonalDocumentoId = PersonalDocumento[0].PersonalDocumentoUltNro
    await queryRunner.query(`
      UPDATE PersonalDocumento SET
        PersonalDocumentoNro = @2
      WHERE PersonalDocumentoId IN (@0) AND PersonalId IN (@1)
      `, [PersonalDocumentoId, personaId, DNI]
    )
  }

  async updatePersonal(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const PersonalId: number = Number(req.params.id)
    const CUIT: number = req.body.CUIT
    const Foto = req.body.Foto
    const docFrente = req.body.docFrente
    const docDorso = req.body.docDorso
    const domicilio: any = req.body.domicilio
    const telefonos: any[] = req.body.telefonos
    const estudios: any[] = req.body.estudios
    const familiares: any[] = req.body.familiares
    const beneficiarios: any[] = req.body.beneficiarios
    const SucursalId = req.body.SucursalId
    const habilitacion: number[] = (req.body.habilitacion) ? req.body.habilitacion : []

    let now = new Date()
    now.setHours(0, 0, 0, 0)

    try {
      await queryRunner.startTransaction()
      const usuario = res.locals.userName
      const usuarioId = await this.getUsuarioId(res, queryRunner)
      const ip = this.getRemoteAddress(req)

      await this.valPersonalForm(queryRunner, req.body, 'U', PersonalId)

      await this.addPersonalCambios(queryRunner, PersonalId, req.body, usuario, ip)

      await this.updatePersonalQuerys(queryRunner, PersonalId, req.body, usuario, ip)

      await this.updateSucursalPrincipal(queryRunner, PersonalId, SucursalId)

      await this.setPersonalUbicacionLegajo(queryRunner, PersonalId, req.body, usuario, ip)

      await this.setPersonalHorasPactadas(queryRunner, PersonalId, req.body, usuario, ip)

      const PersonalCUITCUIL = await queryRunner.query(`
        SELECT PersonalCUITCUILCUIT cuit FROM PersonalCUITCUIL WHERE PersonalId = @0 ORDER BY PersonalCUITCUILId DESC`, [PersonalId]
      )
      // El CUIT duplicado ya se valido en valPersonalForm
      if (PersonalCUITCUIL[0]?.cuit != CUIT) {
        await this.updatePersonalCUITQuery(queryRunner, PersonalId, CUIT, now)
        const DNI = parseInt(CUIT.toString().slice(2, -1))
        await this.updatePersonalDocumentoQuery(queryRunner, PersonalId, DNI)
      }
      // await this.updatePerDomicilio(queryRunner, PersonalId, domicilio)
      await this.newUpdatePerDomicilio(queryRunner, PersonalId, domicilio)

      await this.updatePersonalEmail(queryRunner, PersonalId, req.body.Email)
      // await this.updatePersonalSitRevista(queryRunner, PersonalId, req.body)
      //Telefonos
      await queryRunner.query(`UPDATE PersonalTelefono SET PersonalTelefonoInactivo = 1 WHERE PersonalId IN (@0)`, [PersonalId])
      for (const telefono of telefonos) {
        if (telefono.TelefonoNro) await this.updatePersonalTelefono(queryRunner, PersonalId, telefono)
      }
      //Estudios
      await this.updatePersonalEstudio(queryRunner, PersonalId, estudios)

      //Familiares
      await this.updatePersonalFamilia(queryRunner, PersonalId, familiares)

      //Beneficiario
      await this.setPersonalSeguroBeneficiario(queryRunner, PersonalId, beneficiarios, usuario, ip)

      //Habilitacion Necesaria
      await habilitacionesController.setPersonalHabilitacionNecesaria(queryRunner, PersonalId, habilitacion, usuario, ip)


      if (Foto && Foto.length) await this.setFoto(queryRunner, PersonalId, Foto[0], usuario, ip)

      if (docFrente && docFrente.length) await this.setDocumento(queryRunner, PersonalId, docFrente[0], 12)

      if (docDorso && docDorso.length) await this.setDocumento(queryRunner, PersonalId, docDorso[0], 13)

      await queryRunner.commitTransaction()
      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async getFormPersonByIdQuery(queryRunner: any, personalId: any) {
    let data = await queryRunner.query(`
      SELECT per.PersonalId ,TRIM(per.PersonalNombre) Nombre, TRIM(per.PersonalApellido) Apellido, per.PersonalNroLegajo NroLegajo,
      cuit.PersonalCUITCUILCUIT CUIT, per.PersonalFechaNacimiento FechaNacimiento,
      per.PersonalSuActualSucursalPrincipalId SucursalId , TRIM(suc.SucursalDescripcion) AS SucursalDescripcion, nac.NacionalidadId,
      TRIM(nac.NacionalidadDescripcion), per.PersonalSexo Sexo, per.EstadoCivilId, LugarNacimiento,
      email.PersonalEmailEmail Email, email.PersonalEmailId,
      sit.PersonalSituacionRevistaId, TRIM(sit.PersonalSituacionRevistaMotivo) Motivo, sit.PersonalSituacionRevistaSituacionId SituacionId,
      ISNULL(docFoto.DocumentoId, 0) FotoId, ISNULL(doc.PersonalDocumentoFrenteId,0) docFrenteId, ISNULL(doc.PersonalDocumentoDorsoId, 0) docDorsoId,
      per.PersonalLeyNro LeyNro,
      per.TipoVehiculoId, per.VehiculoMarcaId, per.VehiculoMarcaModeloId, TRIM(per.PersonalVehiculoPatente) AS PersonalVehiculoPatente, TRIM(per.Cilindrada) AS Cilindrada,
      ubleg.LugarFisicoLegajoId, ubleg.PersonalUbicacionLegajoDesde LugarFisicoLegajoDesde,
      hpac.Horas HorasPactadas, hpac.Desde HorasPactadasDesde
      FROM Personal per
      LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId) 
      LEFT JOIN Sucursal suc ON suc.SucursalId = per.PersonalSuActualSucursalPrincipalId
      LEFT JOIN DocumentoImagenFoto foto ON foto.PersonalId = per.PersonalId AND foto.IndFotoPrincipal = 1
      LEFT JOIN Documento docFoto ON docFoto.DocumentoId = foto.DocumentoId AND docFoto.PersonalId = per.PersonalId
      LEFT JOIN Nacionalidad nac ON nac.NacionalidadId = per.PersonalNacionalidadId
      LEFT JOIN NexoDomicilio AS nex ON nex.PersonalId = per.PersonalId AND nex.NexoDomicilioActual = 1
      LEFT JOIN Domicilio AS dom ON dom.DomicilioId = nex.DomicilioId
      LEFT JOIN PersonalEmail email ON email.PersonalId = per.PersonalId AND email.PersonalEmailInactivo IN (0)
      LEFT JOIN PersonalSituacionRevista sit ON sit.PersonalId = per.PersonalId AND sit.PersonalSituacionRevistaId = (SELECT MAX (sitmax.PersonalSituacionRevistaId) FROM PersonalSituacionRevista sitmax WHERE sitmax.PersonalId = per.PersonalId AND sitmax.PersonalSituacionRevistaDesde <= @1 AND ISNULL(sitmax.PersonalSituacionRevistaHasta,'9999-12-31') >= @1)
      LEFT JOIN PersonalDocumento doc ON doc.PersonalId = per.PersonalId AND doc.PersonalDocumentoId = (SELECT MAX (docmax.PersonalDocumentoId) FROM PersonalDocumento docmax WHERE docmax.PersonalId = per.PersonalId) 
      LEFT JOIN PersonalUbicacionLegajo ubleg ON ubleg.PersonalId = per.PersonalId AND ubleg.PersonalUbicacionLegajoId = (
        SELECT TOP 1 ubmax.PersonalUbicacionLegajoId
        FROM PersonalUbicacionLegajo ubmax
        WHERE ubmax.PersonalId = per.PersonalId
          AND ubmax.PersonalUbicacionLegajoDesde <= @1
          AND ISNULL(ubmax.PersonalUbicacionLegajoHasta, '9999-12-31') >= @1
        ORDER BY ubmax.PersonalUbicacionLegajoDesde DESC, ubmax.PersonalUbicacionLegajoId DESC
      )
      LEFT JOIN PersonalHorasPactadas hpac ON hpac.PersonalId = per.PersonalId AND hpac.PersonalHorasPactadasCodigo = (
        SELECT TOP 1 hpmax.PersonalHorasPactadasCodigo
        FROM PersonalHorasPactadas hpmax
        WHERE hpmax.PersonalId = per.PersonalId
          AND ISNULL(hpmax.Hasta, '9999-12-31') >= CONVERT(DATE, @1)
        ORDER BY hpmax.Desde DESC, hpmax.PersonalHorasPactadasCodigo DESC
      )
      WHERE per.PersonalId = @0
      `, [personalId, new Date()]
    )
    const persona: any = data[0]
    persona.actas = {
      alta: { fecha: data[0].PersonalFechaActa, numero: data[0].PersonalNroActa },
      baja: { fecha: data[0].PersonalBajaFechaActa, numero: data[0].PersonalBajaNroActa },
      destruccion: { fecha: data[0].PersonalFechaDestruccion, numero: data[0].PersonalDestruccionNroActa }
    }

    return persona
  }

  // private async getFormDocumnetosByPersonalIdQuery(queryRunner:any, personalId:any){
  //   return await queryRunner.query(`
  //       SELECT doc.DocumentoImagenDocumentoBlobNombreArchivo, doc.DocumentoImagenParametroId
  //       FROM DocumentoImagenDocumento doc
  //       WHERE doc.PersonalId = @0
  //     `, [personalId]
  //   )
  // }

  private async getFormDomicilioByPersonalIdQuery(queryRunner: any, personalId: any) {
    // const domicilio = await queryRunner.query(`
    //   SELECT 
    //     dom.DomicilioId,
    //     TRIM(dom.DomicilioDomLugar) DomicilioDomLugar,
    //     TRIM(dom.DomicilioDomPiso) Piso,
    //     TRIM(dom.DomicilioDomDpto) Dpto,
    //     TRIM(dom.DomicilioCompleto) DomicilioCompleto,
    //     dom.DomicilioJson
    //   FROM Domicilio dom
    //   JOIN NexoDomicilio AS nex ON dom.DomicilioId = nex.DomicilioId 
    //   WHERE nex.PersonalId IN (@0) AND nex.NexoDomicilioActual = 1
    //   ORDER BY dom.DomicilioId DESC
    //   `, [personalId]);

    // if (domicilio.length) domicilio[0].Domicilio = null

    // if (domicilio.length && domicilio[0].DomicilioJson) {
    //   try {
    //     const parse = JSON.parse(domicilio[0].DomicilioJson);
    //     if (parse !== null && typeof parse === 'object' && !Array.isArray(parse)) {
    //       domicilio[0].Domicilio = parse;
    //     }
    //   } catch (error) {
    //     // logger.warn(`DomicilioJson no contiene un JSON válido: ${domicilio[0].DomicilioJson}`);
    //   }
    // }

    const domicilio = await domicilioController.getDomicilioById(queryRunner, 'PersonalId', personalId)

    return domicilio.length ? domicilio[0] : null;
  }

  private async getFormTelefonosByPersonalIdQuery(queryRunner: any, personalId: any) {
    return await queryRunner.query(`
        SELECT tel.PersonalTelefonoId, tel.TipoTelefonoId, TRIM(tel.PersonalTelefonoNro) TelefonoNro
        FROM PersonalTelefono tel
        WHERE tel.PersonalId IN (@0) AND tel.PersonalTelefonoInactivo IS NULL
      `, [personalId]
    )
  }

  private async getFormEstudiosByPersonalIdQuery(queryRunner: any, personalId: any) {
    const estudios: any[] = await queryRunner.query(`
        SELECT est.PersonalEstudioId, est.TipoEstudioId, est.EstadoEstudioId,
        TRIM(est.PersonalEstudioTitulo) EstudioTitulo, est.PersonalEstudioOtorgado PersonalEstudioOtorgado, est.PersonalEstudioHasta PersonalEstudioVencimiento,
        est.PersonalEstudioPagina1Id AS docId
        FROM PersonalEstudio est
        WHERE est.PersonalId IN (@0) and est.TipoEstudioId != 8
      `, [personalId]
    )
    return estudios.map((obj) => { return { ...obj, DocTitulo: [] } })
  }

  private async getFormFamiliaresByPersonalIdQuery(queryRunner: any, personalId: any) {
    return await queryRunner.query(`
        SELECT PersonalFamiliaId, TRIM(PersonalFamiliaNombre) AS Nombre,
        TRIM(PersonalFamiliaApellido) Apellido, TipoParentescoId
        FROM PersonalFamilia
        WHERE PersonalId IN (@0)
      `, [personalId]
    )
  }

  private async getFormHabilitacionByPersonalIdQuery(queryRunner: any, personalId: any) {
    const habs = []
    const habilitacionPers = await queryRunner.query(`
        SELECT PersonalHabilitacionNecesariaLugarHabilitacionId
        FROM PersonalHabilitacionNecesaria
        WHERE PersonalId IN (@0)
      `, [personalId]
    )
    for (const hab of habilitacionPers)
      habs.push(hab.PersonalHabilitacionNecesariaLugarHabilitacionId)
    return habs
    /*
    const lugares = await this.getLugarHabilitacionQuery(queryRunner)
    for (const lugar of lugares) {
      const find = lugaresPersona.find((obj:any)=> {return obj.LugarHabilitacionId == lugar.value})
      if (find) lugar.checked = true
      else lugar.checked = false
    }
    return lugares
    */
  }

  private async getFormBeneficiariosByPersonalIdQuery(queryRunner: any, personalId: any) {
    return await queryRunner.query(`
        SELECT TRIM(PersonalBeneficiarioApellido) AS Apellido,
        TRIM(PersonalBeneficiarioNombre) AS Nombre,
        TipoParentescoId, TipoDocumentoId, PersonalBeneficiarioDocumentoNro AS DocumentoNro,
        TRIM(PersonalBeneficiarioObservacion) AS Observacion,
        PersonalBeneficiarioDesde AS Desde
        FROM PersonalBeneficiario
        WHERE PersonalId IN (@0) AND PersonalBeneficiarioInactivo = 0
      `, [personalId]
    )
  }

  async getFormDataById(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName)
    const personalId = req.params.id
    try {
      let data = await this.getFormPersonByIdQuery(queryRunner, personalId)

      const domicilio = await this.getFormDomicilioByPersonalIdQuery(queryRunner, personalId)
      const telefonos = await this.getFormTelefonosByPersonalIdQuery(queryRunner, personalId)
      const estudios = await this.getFormEstudiosByPersonalIdQuery(queryRunner, personalId)
      const familiares = await this.getFormFamiliaresByPersonalIdQuery(queryRunner, personalId)
      const habilitacion = await this.getFormHabilitacionByPersonalIdQuery(queryRunner, personalId)
      const beneficiarios = await this.getFormBeneficiariosByPersonalIdQuery(queryRunner, personalId)

      data.domicilio = domicilio
      data.telefonos = telefonos
      data.estudios = estudios
      data.familiares = familiares
      data.habilitacion = habilitacion
      data.beneficiarios = beneficiarios

      // Inconsistencia actual, con las mismas reglas que la solapa Inconsistencias
      const inconsistencias = await this.inconsistenciasListQuery(queryRunner, '1=1', '', Number(personalId))
      data.Inconsistencia = inconsistencias[0]?.inconsistencias ?? null

      this.jsonRes(data, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getDomicilioByPersonalId(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const PersonalId: number = Number(req.params.id)
    try {
      let domicilios = await queryRunner.query(`
      SELECT dom.DomicilioId, nex.PersonalId , dom.DomicilioDomCalle Calle, dom.DomicilioDomNro Numero, dom.DomicilioDomPiso Piso,
        dom.DomicilioDomDpto Departamento,
		  dom.DomicilioCodigoPostal CodigoPostal,
        IIF(ISNULL(nex.NexoDomicilioActual, 0) = 0, '', 'Actual') Estado,
        pais.PaisId , pais.PaisDescripcion Pais,
        pro.ProvinciaId , pro.ProvinciaDescripcion Provincia,
        loc.LocalidadId , loc.LocalidadDescripcion Localidad,
        bar.BarrioId , bar.BarrioDescripcion Barrio
        FROM Domicilio dom
        JOIN NexoDomicilio AS nex ON nex.DomicilioId = dom.DomicilioId
        LEFT JOIN Pais pais ON pais.PaisId = dom.DomicilioPaisId
        LEFT JOIN Provincia pro ON pro.ProvinciaId = dom.DomicilioProvinciaId AND pro.PaisId = dom.DomicilioPaisId
        LEFT JOIN Localidad loc ON loc.LocalidadId = dom.DomicilioLocalidadId AND loc.ProvinciaId = dom.DomicilioProvinciaId AND loc.PaisId = dom.DomicilioPaisId
        LEFT JOIN Barrio bar ON bar.BarrioId = dom.DomicilioBarrioId AND bar.LocalidadId = dom.DomicilioLocalidadId AND bar.ProvinciaId = dom.DomicilioProvinciaId AND bar.PaisId = dom.DomicilioPaisId
        WHERE nex.PersonalId = @0
        ORDER BY dom.DomicilioId DESC
        `, [PersonalId]
      )

      this.jsonRes(domicilios, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getHistoryPersonalSitRevista(req: any, res: Response, next: NextFunction) {
    const personalId = Number(req.params.personalId);
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const listSitRevista = await queryRunner.query(
        `SELECT sitrev.PersonalSituacionRevistaId,
        TRIM(sit.SituacionRevistaDescripcion) Descripcion, TRIM(sitrev.PersonalSituacionRevistaMotivo) Motivo,
        sitrev.PersonalSituacionRevistaDesde Desde, sitrev.PersonalSituacionRevistaHasta Hasta,
        PersonalSituacionRevistaSituacionId SituacionRevistaId
        FROM PersonalSituacionRevista sitrev 
        LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = sitrev.PersonalSituacionRevistaSituacionId
        WHERE sitrev.PersonalId IN (@0)
        ORDER BY sitrev.PersonalSituacionRevistaDesde DESC
        `, [personalId])

      this.jsonRes(listSitRevista, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getSituacionRevistaInvalidos(req: any, res: Response, next: NextFunction) {
    try {
      const recordSet = this.listSitRev.split(',').map((item: string) => { return { SituacionRevistaId: item } })
      this.jsonRes(recordSet, res);
    } catch (error) {
      return next(error)
    } finally {
    }
  }

  private async setSituacionRevistaQuerys(queryRunner: any, personalId: number, SituacionRevistaId: number, desde: Date, motivo: string) {
    desde.setHours(0, 0, 0, 0)
    let yesterday: Date = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() - 1)
    yesterday.setHours(0, 0, 0, 0)
    const fieldErrors: any[] = [];

    if (this.listSitRev.split(',').find((sit: any) => SituacionRevistaId == sit))
      throw new ClientException('La Situación de Revista seleccionada no se puede cargar desde esta pantalla.', { fieldErrors:[{ fieldTree: `SituacionId`, kind: 'server', message: 'La Situación de Revista seleccionada no se puede cargar desde esta pantalla.' }] })

    //Obtengo la última situación de revista
    let sitRevista = await queryRunner.query(`
      SELECT TOP 1 sitrev.PersonalSituacionRevistaId, sitrev.PersonalSituacionRevistaDesde, sitrev.PersonalSituacionRevistaSituacionId,  ISNULL(sitrev.PersonalSituacionRevistaHasta, '9999-12-31') PersonalSituacionRevistaHasta
      FROM PersonalSituacionRevista sitrev
      WHERE sitrev.PersonalId = @0 
      ORDER BY sitrev.PersonalSituacionRevistaDesde DESC, ISNULL(sitrev.PersonalSituacionRevistaHasta, '9999-12-31') DESC
      `, [personalId]
    )

    if (sitRevista.length == 1 && sitRevista[0].PersonalSituacionRevistaDesde.getTime() > desde.getTime())
      fieldErrors.push({ fieldTree: `SituacionId`, kind: 'server', message: `La fecha desde de situación de revista no puede ser menor al ${sitRevista[0].PersonalSituacionRevistaDesde.getDate()}/${sitRevista[0].PersonalSituacionRevistaDesde.getMonth() + 1}/${sitRevista[0].PersonalSituacionRevistaDesde.getFullYear()}` })

    if (sitRevista[0]?.PersonalSituacionRevistaSituacionId == SituacionRevistaId)
      fieldErrors.push({ fieldTree: `SituacionId`, kind: 'server', message: `La situación de revista es igual a la existente` })

    if (sitRevista.length > 0 && this.listSitRev.split(',').find((sit: any) => sitRevista[0]?.PersonalSituacionRevistaSituacionId == sit))
      fieldErrors.push({ fieldTree: `SituacionId`, kind: 'server', message: `No se puede modificar la situación de revista desde esta pantalla` })

    // El msg lleva los motivos para el drawer de situacion de revista, que no lee fieldErrors
    if (fieldErrors.length) {
      throw new ClientException(fieldErrors.map(f => f.message), { fieldErrors})
    }

    if (sitRevista.length > 0 && sitRevista[0].PersonalSituacionRevistaDesde.getTime() == desde.getTime()) {
      await queryRunner.query(`UPDATE PersonalSituacionRevista SET PersonalSituacionRevistaDesde = @2, PersonalSituacionRevistaMotivo = @3, PersonalSituacionRevistaSituacionId = @4,
        PersonalSituacionRevistaHasta = NULL
        WHERE PersonalId = @0 AND PersonalSituacionRevistaId = @1
        `, [personalId, sitRevista[0].PersonalSituacionRevistaId, desde, motivo, SituacionRevistaId]
      )
    } else {
      //Crea una situación de revista nueva
      await queryRunner.query(`
        UPDATE PersonalSituacionRevista SET PersonalSituacionRevistaHasta = @2 WHERE PersonalId IN (@0) AND PersonalSituacionRevistaId = @1`,
        [personalId, sitRevista[0]?.PersonalSituacionRevistaId, yesterday]
      )

      const PersonalSituacionRevistaUltNroQuery = await queryRunner.query(`SELECT PersonalSituacionRevistaUltNro FROM Personal WHERE PersonalId = @0`, [personalId])
      const PersonalSituacionRevistaUltNro = PersonalSituacionRevistaUltNroQuery[0].PersonalSituacionRevistaUltNro + 1

      await queryRunner.query(`
        INSERT INTO PersonalSituacionRevista ( PersonalId, PersonalSituacionRevistaId, PersonalSituacionRevistaDesde, PersonalSituacionRevistaMotivo, PersonalSituacionRevistaSituacionId)
          VALUES(@0, @1, @2, @3, @4)`,
        [personalId, PersonalSituacionRevistaUltNro, desde, motivo, SituacionRevistaId]
      )

      await queryRunner.query(`UPDATE Personal SET PersonalSituacionRevistaUltNro = @1 WHERE PersonalId IN (@0)`, [personalId, PersonalSituacionRevistaUltNro])
    }
  }

  async setSituacionRevista(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const personalId: number = Number(req.params.id);
    const SituacionRevistaId = req.body.SituacionId
    const desde = req.body.Desde
    const motivo = req.body.Motivo
    let error: any = []
    try {
      await queryRunner.startTransaction()

      if (!SituacionRevistaId) {
        error.push(`- Situación de Revista.`);
      }
      if (!desde) {
        error.push(`- Fecha Desde.`);
      }
      if (error.length) {
        error.unshift('Debe completar:');
        throw new ClientException(error);
      }

      await this.setSituacionRevistaQuerys(queryRunner, personalId, SituacionRevistaId, new Date(desde), motivo)

      await queryRunner.commitTransaction()
      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getResponsablesListByPersonal(req: any, res: Response, next: NextFunction) {
    const personalId = Number(req.params.personalId);
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const responsables = await queryRunner.query(`
        SELECT ga.GrupoActividadId, ga.GrupoActividadNumero Numero, ga.GrupoActividadDetalle Detalle,
        gap.GrupoActividadPersonalDesde Desde, gap.GrupoActividadPersonalHasta Hasta,
        CONCAT(TRIM(PersonalApellido),', ',TRIM(PersonalNombre)) Supervisor
        FROM GrupoActividadPersonal gap
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId = gap.GrupoActividadId
        LEFT JOIN GrupoActividadJerarquico gaj ON gaj.GrupoActividadId = ga.GrupoActividadId AND gaj.GrupoActividadJerarquicoComo = 'J' AND gaj.GrupoActividadJerarquicoHasta IS NULL
        LEFT JOIN Personal per ON per.PersonalId = gaj.GrupoActividadJerarquicoPersonalId
        WHERE gap.GrupoActividadPersonalPersonalId IN (@0)
        ORDER BY gap.GrupoActividadPersonalDesde DESC
      `, [personalId]
      );

      this.jsonRes(responsables, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getGrupoActividad(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const options = await queryRunner.query(`
        SELECT ga.GrupoActividadId value, ga.GrupoActividadDetalle label
        FROM GrupoActividad ga
        WHERE ga.GrupoActividadInactivo != 1 OR ga.GrupoActividadInactivo IS NULL
        ORDER BY ga.GrupoActividadDetalle ASC
      `);

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async valPersonalForm(queryRunner: any, personalForm: any, action: string, PersonalId: number = 0) {
    const fieldErrors: any[] = [];

    if (!personalForm.Nombre) {
      fieldErrors.push({ fieldTree: `Nombre`, kind: 'server', message: 'El Nombre es obligatorio' })
    }
    if (!personalForm.Apellido) {
      fieldErrors.push({ fieldTree: `Apellido`, kind: 'server', message: 'El Apellido es obligatorio' })
    }
    let cuitValido = false
    if (!personalForm.CUIT) {
      fieldErrors.push({ fieldTree: `CUIT`, kind: 'server', message: 'El CUIT es obligatorio' })
    } else {
      try {
        this.validarCUIT(personalForm.CUIT)
        cuitValido = true
      } catch (error:any) {
        fieldErrors.push({ fieldTree: `CUIT`, kind: 'server', message: error.message })
      }
    }
    if (!personalForm.SucursalId) {
      fieldErrors.push({ fieldTree: `SucursalId`, kind: 'server', message: 'La Sucursal es obligatorio' })
    }
    if (!personalForm.NacionalidadId) {
      fieldErrors.push({ fieldTree: `NacionalidadId`, kind: 'server', message: 'La Nacionalidad es obligatorio' })
    }
    if (!personalForm.Email) {
      fieldErrors.push({ fieldTree: `Email`, kind: 'server', message: 'El Email es obligatorio' })
    }
    if (action == 'I' && !personalForm.SituacionId) {
      fieldErrors.push({ fieldTree: `SituacionId`, kind: 'server', message: 'La Situacion de Revista es obligatorio' })
    } else if (action == 'I' && this.listSitRev.split(',').find((sit: any) => personalForm.SituacionId == sit)) {
      // Tambien se controla en setSituacionRevistaQuerys, que usa el drawer
      fieldErrors.push({ fieldTree: `SituacionId`, kind: 'server', message: 'La Situación de Revista seleccionada no se puede cargar desde esta pantalla.' })
    }

    // NroLegajo y CUIT en uso por otra persona; solo si cambiaron (en el alta PersonalId es 0)
    const actual = await queryRunner.query(`
      SELECT per.PersonalNroLegajo NroLegajo,
        (SELECT TOP 1 cuit.PersonalCUITCUILCUIT FROM PersonalCUITCUIL cuit WHERE cuit.PersonalId = per.PersonalId ORDER BY cuit.PersonalCUITCUILId DESC) CUIT
      FROM Personal per WHERE per.PersonalId = @0`, [PersonalId])

    if (personalForm.NroLegajo && actual[0]?.NroLegajo != personalForm.NroLegajo) {
      const enUso = await queryRunner.query(`
        SELECT PersonalId FROM Personal WHERE PersonalNroLegajo IN (@0) AND PersonalId != @1`, [personalForm.NroLegajo, PersonalId])
      if (enUso.length)
        fieldErrors.push({ fieldTree: `NroLegajo`, kind: 'server', message: 'El NroLegajo esta en uso.' })
    }
    // Duplicado solo con formato valido, para no mostrar dos errores en el campo
    if (cuitValido && actual[0]?.CUIT != personalForm.CUIT) {
      const enUso = await queryRunner.query(`
        SELECT PersonalId FROM PersonalCUITCUIL WHERE PersonalCUITCUILCUIT IN (@0) AND PersonalId != @1`, [personalForm.CUIT, PersonalId])
      if (enUso.length)
        fieldErrors.push({ fieldTree: `CUIT`, kind: 'server', message: 'El CUIT ya fue registrado.' })
    }

    //Validaciones de Lugar de nacimiento
    if (!personalForm.LugarNacimiento) {
      fieldErrors.push({ fieldTree: `LugarNacimiento`, kind: 'server', message: 'El Lugar de nacimiento es obligatorio' })
    }

    

    // Direcciones: el detalle va debajo del buscador de direccion
    if (!personalForm.domicilio?.Domicilio && personalForm.domicilio?.DomicilioCompleto) {
      fieldErrors.push({ fieldTree: `domicilio.Domicilio`, kind: 'server', message: 'No se pudo identificar la ubicación geográfica del domicilio registrado. Busque nuevamente la dirección y seleccione una de las opciones.' })
    } else {
      const res = domicilioController.valObjDomicilio(personalForm.domicilio?.Domicilio)
      if (res instanceof ClientException)
        fieldErrors.push({ fieldTree: `domicilio.Domicilio`, kind: 'server', message: res.messageArr.join(' ') })
    }

    // Legajo fisico: solo si se eligio una ubicacion
    if (Number(personalForm.LugarFisicoLegajoId)) {
      const desde = new Date(personalForm.LugarFisicoLegajoDesde)
      const hoy = new Date()
      hoy.setHours(0, 0, 0, 0)
      if (!personalForm.LugarFisicoLegajoDesde) {
        fieldErrors.push({ fieldTree: `LugarFisicoLegajoDesde`, kind: 'server', message: 'La Fecha desde es obligatorio.' })
      } else if (Number.isNaN(desde.getTime())) {
        fieldErrors.push({ fieldTree: `LugarFisicoLegajoDesde`, kind: 'server', message: 'La Fecha desde no es valida.' })
      } else {
        desde.setHours(0, 0, 0, 0)
        if (desde.getTime() > hoy.getTime())
          fieldErrors.push({ fieldTree: `LugarFisicoLegajoDesde`, kind: 'server', message: 'La Fecha desde no puede ser mayor al dia de hoy.' })
      }
    }

    // Horas pactadas: vacio no modifica lo registrado
    const valorHoras = personalForm.HorasPactadas
    if (valorHoras !== null && valorHoras !== undefined && valorHoras !== '') {
      const Horas = Number(valorHoras)
      if (Number.isNaN(Horas) || Horas <= 0) {
        fieldErrors.push({ fieldTree: `HorasPactadas`, kind: 'server', message: 'Las Horas Pactadas deben ser un número mayor a 0.' })
      } else if (!Number.isInteger(Horas * 2)) {
        fieldErrors.push({ fieldTree: `HorasPactadas`, kind: 'server', message: 'Las Horas Pactadas solo admiten valores enteros o con decimal .5' })
      }
      if (!personalForm.HorasPactadasDesde) {
        fieldErrors.push({ fieldTree: `HorasPactadasDesde`, kind: 'server', message: 'La Fecha desde es obligatoria.' })
      } else if (Number.isNaN(new Date(personalForm.HorasPactadasDesde).getTime())) {
        fieldErrors.push({ fieldTree: `HorasPactadasDesde`, kind: 'server', message: 'La Fecha desde no es valida.' })
      }
    }

    // Telefonos
    for (const [index, telefono] of (personalForm.telefonos ?? []).entries()) {
      if (telefono.TelefonoNro && !telefono.TipoTelefonoId)
        fieldErrors.push({ fieldTree: `telefonos[${index}].TipoTelefonoId`, kind: 'server', message: 'El Tipo es obligatorio' })
    }

    // Estudios
    for (const [index, estudio] of (personalForm.estudios ?? []).entries()) {
      if (estudio.TipoEstudioId == 8) {
        fieldErrors.push({ fieldTree: `estudios[${index}].TipoEstudioId`, kind: 'server', message: 'El Tipo de estudio "Curso" debe ser registrado en modulo "Estudios".' })
        continue
      }
      if (!(estudio.EstudioTitulo || estudio.TipoEstudioId || estudio.PersonalEstudioOtorgado || estudio.PersonalEstudioVencimiento || estudio.DocTitulo?.length))
        continue
      if (!estudio.EstudioTitulo)
        fieldErrors.push({ fieldTree: `estudios[${index}].EstudioTitulo`, kind: 'server', message: 'El Título Estudio es obligatorio.' })
      if (!estudio.TipoEstudioId)
        fieldErrors.push({ fieldTree: `estudios[${index}].TipoEstudioId`, kind: 'server', message: 'El Tipo Estudio es obligatorio.' })
      if (!estudio.PersonalEstudioOtorgado)
        fieldErrors.push({ fieldTree: `estudios[${index}].PersonalEstudioOtorgado`, kind: 'server', message: 'La Fecha de Otorgamiento es obligatorio.' })
    }

    // Familiares
    for (const [index, familiar] of (personalForm.familiares ?? []).entries()) {
      if (!familiar.Nombre && !familiar.Apellido && !familiar.TipoParentescoId)
        continue
      if (!familiar.Nombre)
        fieldErrors.push({ fieldTree: `familiares[${index}].Nombre`, kind: 'server', message: 'El Nombre es obligatorio.' })
      if (!familiar.Apellido)
        fieldErrors.push({ fieldTree: `familiares[${index}].Apellido`, kind: 'server', message: 'El Apellido es obligatorio.' })
      if (!familiar.TipoParentescoId)
        fieldErrors.push({ fieldTree: `familiares[${index}].TipoParentescoId`, kind: 'server', message: 'El Parentesco es obligatorio.' })
    }

    // Beneficiarios
    for (const [index, beneficiario] of (personalForm.beneficiarios ?? []).entries()) {
      if (!beneficiario.Nombre && !beneficiario.Apellido && !beneficiario.TipoDocumentoId && !beneficiario.DocumentoNro)
        continue
      if (!beneficiario.Nombre)
        fieldErrors.push({ fieldTree: `beneficiarios[${index}].Nombre`, kind: 'server', message: 'El Nombre es obligatorio.' })
      if (!beneficiario.Apellido)
        fieldErrors.push({ fieldTree: `beneficiarios[${index}].Apellido`, kind: 'server', message: 'El Apellido es obligatorio.' })
      if (!beneficiario.TipoDocumentoId)
        fieldErrors.push({ fieldTree: `beneficiarios[${index}].TipoDocumentoId`, kind: 'server', message: 'El Tipo Documento es obligatorio.' })
      if (!beneficiario.DocumentoNro)
        fieldErrors.push({ fieldTree: `beneficiarios[${index}].DocumentoNro`, kind: 'server', message: 'El Documento Nro es obligatorio.' })
    }

    // Un solo throw con todos los errores juntos
    if (fieldErrors.length > 0)
      throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })
  }

  async getDocumentosByPersonalId(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const personalId: number = Number(req.params.personalId);
    // const fechaActual = new Date();
    try {
      // await queryRunner.startTransaction()

      const documentos = await queryRunner.query(`
        SELECT doc.DocumentoImagenDocumentoId docId, doc.DocumentoImagenDocumentoBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', doc.DocumentoImagenDocumentoId, '/DocumentoImagenDocumento/0') url,
        DocumentoImagenDocumentoBlobTipoArchivo TipoArchivo, 'DocumentoImagenDocumento' tableName
        FROM DocumentoImagenDocumento doc
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = doc.DocumentoImagenParametroId
        WHERE doc.PersonalId IN (@0)

UNION ALL
        SELECT CUIT.DocumentoImagenCUITCUILId docId, CUIT.DocumentoImagenCUITCUILBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', CUIT.DocumentoImagenCUITCUILId,'/DocumentoImagenCUITCUIL/0') url,
        DocumentoImagenCUITCUILBlobTipoArchivo TipoArchivo, 'DocumentoImagenCUITCUIL' tableName
        FROM DocumentoImagenCUITCUIL CUIT
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = CUIT.DocumentoImagenParametroId
        WHERE CUIT.PersonalId IN (@0)

UNION ALL
        SELECT doc.DocumentoImagenEstudioId docId, doc.DocumentoImagenEstudioBlobNombreArchivo NombreArchivo, pere.PersonalEstudioOtorgado AS FechaDesde, pere.PersonalEstudioHasta FechaHasta,
        param.DocumentoImagenParametroDe Parametro, 
        CASE
          WHEN pere.PersonalEstudioCursoId is null 
            THEN CONCAT(TRIM(TipoEstudioDescripcion) , ' - ', TRIM(pere.PersonalEstudioTitulo))
          WHEN pere.PersonalEstudioCursoId is not null 
            THEN CONCAT(TRIM(TipoEstudioDescripcion),' - ', ch.CursoHabilitacionDescripcion)
          ELSE pere.PersonalEstudioTitulo
        END as Descripcion,
        CONCAT('api/file-upload/downloadFile/', doc.DocumentoImagenEstudioId, '/DocumentoImagenEstudio/0') AS url,               
				CASE 
          WHEN CHARINDEX('.', doc.DocumentoImagenEstudioBlobNombreArchivo) > 0 
          THEN LOWER(RIGHT(doc.DocumentoImagenEstudioBlobNombreArchivo, CHARINDEX('.', REVERSE(doc.DocumentoImagenEstudioBlobNombreArchivo)) - 1))
          ELSE ''
        END as TipoArchivo,
        'PersonalEstudio' tableName
        FROM PersonalEstudio pere
        JOIN DocumentoImagenEstudio doc ON doc.PersonalId = pere.PersonalId AND doc.DocumentoImagenEstudioId = pere.PersonalEstudioPagina1Id
        LEFT JOIN TipoEstudio tipo ON tipo.TipoEstudioId = pere.TipoEstudioId
			  LEFT JOIN CursoHabilitacion ch ON ch.CursoHabilitacionId = pere.PersonalEstudioCursoId
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = doc.DocumentoImagenParametroId
        WHERE pere.PersonalId IN (@0)

UNION ALL
        SELECT afip.DocumentoImagenImpuestoAFIPId docId, afip.DocumentoImagenImpuestoAFIPBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', afip.DocumentoImagenImpuestoAFIPId,'/DocumentoImagenImpuestoAFIP/0') url,
        DocumentoImagenImpuestoAFIPBlobTipoArchivo TipoArchivo, 'DocumentoImagenImpuestoAFIP' tableName
        FROM DocumentoImagenImpuestoAFIP afip
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = afip.DocumentoImagenParametroId
        WHERE afip.PersonalId IN (@0) 

UNION ALL
        SELECT curso.DocumentoImagenCursoId docId, curso.DocumentoImagenCursoBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', curso.DocumentoImagenCursoId, '/DocumentoImagenCurso/0') url,
        DocumentoImagenCursoBlobTipoArchivo TipoArchivo, 'DocumentoImagenCurso' tableName
        FROM DocumentoImagenCurso curso
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = curso.DocumentoImagenParametroId
        WHERE curso.PersonalId IN (@0)

UNION ALL
        SELECT habil.DocumentoImagenHabilitacionId docId, habil.DocumentoImagenHabilitacionBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', habil.DocumentoImagenHabilitacionId, '/DocumentoImagenHabilitacion/0') url,
        DocumentoImagenHabilitacionBlobTipoArchivo TipoArchivo, 'DocumentoImagenHabilitacion' tableName
        FROM DocumentoImagenHabilitacion habil
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = habil.DocumentoImagenParametroId
        WHERE habil.PersonalId IN (@0)
		
UNION ALL
        SELECT psi.DocumentoImagenPsicofisicoId docId, psi.DocumentoImagenPsicofisicoBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', psi.DocumentoImagenPsicofisicoId, '/DocumentoImagenPsicofisico/0') url,
        DocumentoImagenPsicofisicoBlobTipoArchivo TipoArchivo, 'DocumentoImagenPsicofisico' tableName
        FROM DocumentoImagenPsicofisico psi
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = psi.DocumentoImagenParametroId
        WHERE psi.PersonalId IN (@0)

UNION ALL
        SELECT ren.DocumentoImagenRenarId docId, ren.DocumentoImagenRenarBlobNombreArchivo NombreArchivo,null FechaDesde,null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', ren.DocumentoImagenRenarId, '/DocumentoImagenRenar/0') url,
        DocumentoImagenRenarBlobTipoArchivo TipoArchivo, 'DocumentoImagenRenar' tableName
        FROM DocumentoImagenRenar ren
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = ren.DocumentoImagenParametroId
        WHERE ren.PersonalId IN (@0)

UNION ALL
        SELECT rein.DocumentoImagenCertificadoReincidenciaId docId, rein.DocumentoImagenCertificadoReincidenciaBlobNombreArchivo NombreArchivo,pcr.PersonalCertificadoReincidenciaVigenciaDesde FechaDesde,pcr.PersonalCertificadoReincidenciaVencimiento FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', rein.DocumentoImagenCertificadoReincidenciaId, '/DocumentoImagenCertificadoReincidencia/0') url,
        DocumentoImagenCertificadoReincidenciaBlobTipoArchivo TipoArchivo, 'DocumentoImagenCertificadoReincidencia' tableName
        FROM DocumentoImagenCertificadoReincidencia rein
		LEFT JOIN PersonalCertificadoReincidencia pcr on pcr.PersonalId=rein.PersonalId and rein.DocumentoImagenCertificadoReincidenciaId=pcr.PersonalCertificadoReincidenciaId
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = rein.DocumentoImagenParametroId
        WHERE rein.PersonalId IN (@0)

UNION ALL
        SELECT preo.DocumentoImagenPreocupacionalId docId, preo.DocumentoImagenPreocupacionalBlobNombreArchivo NombreArchivo, pp.PersonalPreocupacionalFecha FechaDesde, null FechaHasta,
        param.DocumentoImagenParametroDe Parametro, param.DocumentoImagenParametroDescripcion Descripcion,
        CONCAT('api/file-upload/downloadFile/', preo.DocumentoImagenPreocupacionalId, '/DocumentoImagenPreocupacional/0') url,
        DocumentoImagenPreocupacionalBlobTipoArchivo TipoArchivo, 'DocumentoImagenPreocupacional' tableName
        FROM DocumentoImagenPreocupacional preo
		LEFT JOIN PersonalPreocupacional pp on pp.PersonalId=preo.PersonalId and preo.DocumentoImagenPreocupacionalId=pp.PersonalPreocupacionalId
        LEFT JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = preo.DocumentoImagenParametroId
        WHERE preo.PersonalId IN (@0)

UNION ALL
        SELECT 
        gen.DocumentoId docId, gen.DocumentoNombreArchivo NombreArchivo, gen.DocumentoFecha FechaDesde,gen.DocumentoFechaDocumentoVencimiento FechaHasta,
        param.DocumentoTipoCodigo Parametro, param.DocumentoTipoDetalle Descripcion,
        CONCAT('api/file-upload/downloadFile/', gen.DocumentoId, '/Documento/0') url,
        RIGHT(gen.DocumentoNombreArchivo, CHARINDEX('.', REVERSE(gen.DocumentoNombreArchivo)) - 1) TipoArchivo,
        'Documento' tableName
        FROM Documento gen
        LEFT JOIN DocumentoTipo param ON param.DocumentoTipoCodigo = gen.DocumentoTipoCodigo
        WHERE gen.PersonalId IN (@0) -- AND gen.DocumentoTipoCodigo NOT IN ('REC')
        `, [personalId]
      )

      // await queryRunner.commitTransaction()
      this.jsonRes(documentos, res);
    } catch (error) {
      // this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getExencionesDocsByPersonalId(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const personalId: number = Number(req.params.personalId);
    // const fechaActual = new Date();
    try {
      // await queryRunner.startTransaction()

      const documentos = await queryRunner.query(`
        SELECT 
          gen.DocumentoId docId, gen.DocumentoNombreArchivo NombreArchivo, CONCAT(gen.DocumentoMes, '/', gen.DocumentoAnio) periodo,
          param.DocumentoTipoCodigo Parametro, param.DocumentoTipoDetalle Descripcion,
          CONCAT('api/file-upload/downloadFile/', gen.DocumentoId, '/Documento/0') url,
          RIGHT(gen.DocumentoNombreArchivo, CHARINDEX('.', REVERSE(gen.DocumentoNombreArchivo)) - 1) TipoArchivo,
          'Documento' tableName
        FROM Documento gen
        LEFT JOIN DocumentoTipo param ON param.DocumentoTipoCodigo = gen.DocumentoTipoCodigo
        WHERE gen.PersonalId IN (@0) AND gen.DocumentoTipoCodigo IN ('FOR152', 'FOR184')
        `, [personalId]
      )

      // await queryRunner.commitTransaction()
      this.jsonRes(documentos, res);
    } catch (error) {
      // this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async downloadPersonaDocumentoImagen(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const id = Number(req.params.id)
    const table = req.params.table
    const pathArchivos = (process.env.PATH_ARCHIVOS) ? process.env.PATH_ARCHIVOS : '.'
    try {
      let ds: any
      if (table == 'docgeneral' || table == 'Documento') {
        ds = await queryRunner.query(`
          SELECT gen.DocumentoId AS id, gen.DocumentoPath path, gen.DocumentoNombreArchivo AS nombreArchivo,
          gen.DocumentoTipoCodigo parametro
          FROM Documento gen
          JOIN DocumentoTipo param ON param.DocumentoTipoCodigo = gen.DocumentoTipoCodigo
          WHERE gen.DocumentoId = @0
          `, [id]
        )
      } else {
        ds = await queryRunner.query(`
          SELECT dir.DocumentoImagenParametroDirectorioPath path, doc.DocumentoImagen${table}BlobNombreArchivo nombreArchivo,
          param.DocumentoImagenParametroDe parametro
          FROM DocumentoImagen${table} doc
          JOIN DocumentoImagenParametroDirectorio dir ON dir.DocumentoImagenParametroDirectorioId = doc.DocumentoImagenParametroDirectorioId AND dir.DocumentoImagenParametroId =  doc.DocumentoImagenParametroId
          JOIN DocumentoImagenParametro param ON param.DocumentoImagenParametroId = doc.DocumentoImagenParametroId
          WHERE doc.DocumentoImagen${table}Id IN (@0)
          `, [id]
        )
      }

      if (ds.length == 0)
        throw new ClientException(`El archivo no existe`);

      const downloadPath = `${pathArchivos}/${ds[0].path.replaceAll('\\', '/')}/${ds[0].nombreArchivo}`;

      if (!existsSync(downloadPath))
        throw new ClientException(`El archivo ${ds[0].parametro} no se encuentra`, { 'path': downloadPath });

      res.download(downloadPath, ds[0].nombreArchivo, (msg) => { });

    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getTipoAsociado(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT tipo.TipoAsociadoId value, TRIM(tipo.TipoAsociadoDescripcion) label
        FROM TipoAsociado tipo
      `)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getCategoriasByTipoAsociado(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const tipoAsociado: number = req.body.tipoAsociadoId
    try {
      const options = await queryRunner.query(`
        SELECT catper.CategoriaPersonalId value, TRIM(catper.CategoriaPersonalDescripcion) label
        FROM CategoriaPersonal catper
        WHERE catper.TipoAsociadoId IN (@0) AND isnull(catper.CategoriaPersonalInactivo, 0) = 0
        `, [tipoAsociado]
      )

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getHistoryPersonalCategoria(req: any, res: Response, next: NextFunction) {
    const personalId = Number(req.params.personalId);
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const listSitRevista = await queryRunner.query(`
        SELECT percat.PersonalCategoriaId, percat.PersonalCategoriaTipoAsociadoId, TRIM(tipo.TipoAsociadoDescripcion) TipoAsociado,
        percat.PersonalCategoriaCategoriaPersonalId, TRIM(catper.CategoriaPersonalDescripcion) Categoria,
        percat.PersonalCategoriaDesde Desde, percat.PersonalCategoriaHasta Hasta
        FROM PersonalCategoria percat 
        LEFT JOIN TipoAsociado tipo ON tipo.TipoAsociadoId = percat.PersonalCategoriaTipoAsociadoId
        LEFT JOIN CategoriaPersonal catper ON catper.CategoriaPersonalId = percat.PersonalCategoriaCategoriaPersonalId AND catper.TipoAsociadoId = percat.PersonalCategoriaTipoAsociadoId
        WHERE percat.PersonalCategoriaPersonalId IN (@0)
        ORDER BY percat.PersonalCategoriaId DESC
        `, [personalId]
      )

      this.jsonRes(listSitRevista, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async setCategoriaQuerys(queryRunner: any, PersonalId: number, TipoAsociadoId: number, CategoriaId: number, Desde: Date) {
    Desde.setHours(0, 0, 0, 0)
    let yesterday: Date = new Date(Desde.getFullYear(), Desde.getMonth(), Desde.getDate() - 1)
    yesterday.setHours(0, 0, 0, 0)

    //Obtengo la última categoria
    let categoria = await queryRunner.query(`
      SELECT TOP 1 perc.PersonalCategoriaId, perc.PersonalCategoriaPersonalId,
      perc.PersonalCategoriaTipoAsociadoId, PersonalCategoriaCategoriaPersonalId,
      perc.PersonalCategoriaDesde, ISNULL(perc.PersonalCategoriaHasta, '9999-12-31') PersonalCategoriaHasta
      FROM PersonalCategoria perc
      WHERE perc.PersonalCategoriaPersonalId IN (@0) AND perc.PersonalCategoriaTipoAsociadoId IN(@1)  AND perc.PersonalCategoriaHasta IS NULL
      ORDER BY perc.PersonalCategoriaDesde DESC, ISNULL(perc.PersonalCategoriaHasta, '9999-12-31') DESC
      `, [PersonalId, TipoAsociadoId]
    )
    //Validaciones
    if (categoria.length && categoria[0].PersonalCategoriaTipoAsociadoId == TipoAsociadoId && categoria[0].PersonalCategoriaCategoriaPersonalId == CategoriaId)
      throw new ClientException(`Debe ingresar una categoria distinta a la que se encuentra activa.`)

    if (categoria.length && categoria[0].PersonalCategoriaDesde.getTime() > Desde.getTime())
      throw new ClientException(`La fecha Desde no puede ser menor al ${categoria[0].PersonalCategoriaDesde.getDate()}/${categoria[0].PersonalCategoriaDesde.getMonth() + 1}/${categoria[0].PersonalCategoriaDesde.getFullYear()}`)

    //Actuliza o Cierra la ultima categorización
    if (categoria.length && categoria[0].PersonalCategoriaDesde.getTime() == Desde.getTime()) {
      await queryRunner.query(`
        UPDATE PersonalCategoria SET PersonalCategoriaDesde = @2, PersonalCategoriaTipoAsociadoId = @3, PersonalCategoriaCategoriaPersonalId = @4
        WHERE PersonalCategoriaPersonalId IN (@0) AND PersonalCategoriaId IN (@1)
        `, [PersonalId, categoria[0]?.PersonalCategoriaId, Desde, TipoAsociadoId, CategoriaId]
      )
    } else {
      if (categoria.length) {
        await queryRunner.query(`
          UPDATE PersonalCategoria SET PersonalCategoriaHasta = @2
          WHERE PersonalCategoriaPersonalId IN (@0) AND PersonalCategoriaId IN (@1)`,
          [PersonalId, categoria[0].PersonalCategoriaId, yesterday]
        )
      }
      //Crea una nueva categoria
      const PersonalCategoriaUltNroQuery = await queryRunner.query(`SELECT ISNULL(PersonalCategoriaUltNro, 0) PersonalCategoriaUltNro, PersonalSuActualSucursalPrincipalId FROM Personal WHERE PersonalId IN (@0)`, [PersonalId])
      const PersonalCategoriaUltNro = PersonalCategoriaUltNroQuery[0].PersonalCategoriaUltNro + 1
      const SucursalId = PersonalCategoriaUltNroQuery[0].PersonalSuActualSucursalPrincipalId

      await queryRunner.query(`
        INSERT INTO PersonalCategoria ( PersonalCategoriaId, PersonalCategoriaPersonalId, PersonalCategoriaTipoAsociadoId, PersonalCategoriaCategoriaPersonalId, PersonalCategoriaDesde, SucursalId, TipoJornadaId)
          VALUES(@0, @1, @2, @3, @4, @5, @6)`,
        [PersonalCategoriaUltNro, PersonalId, TipoAsociadoId, CategoriaId, Desde, SucursalId, 1]
      )

      await queryRunner.query(`UPDATE Personal SET PersonalCategoriaUltNro = @1 WHERE PersonalId IN (@0)`, [PersonalId, PersonalCategoriaUltNro])
    }
  }

  async setCategoria(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const PersonalId: number = Number(req.params.id);
    const TipoAsociadoId = req.body.TipoAsociadoId
    const Desde = req.body.Desde
    const CategoriaId = req.body.CategoriaId
    try {
      let campos_vacios: any[] = []

      await queryRunner.startTransaction()

      if (!TipoAsociadoId) {
        campos_vacios.push(`- Tipo de Asociado`);
      }
      if (!CategoriaId) {
        campos_vacios.push(`- Categoría`);
      }
      if (!Desde) {
        campos_vacios.push(`- Fecha Desde`);
      }
      if (campos_vacios.length) {
        campos_vacios.unshift('Debe completar los siguientes campos:')
        throw new ClientException(campos_vacios);
      }


      await this.setCategoriaQuerys(queryRunner, PersonalId, TipoAsociadoId, CategoriaId, new Date(Desde))
      await queryRunner.commitTransaction()
      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async setGrupoActividadPersonalQuerys(
    queryRunner: any, PersonalId: number, GrupoActividadId: number, Desde: Date,
    usuario: string, usuarioId: number, ip: string
  ) {
    Desde.setHours(0, 0, 0, 0)
    let yesterday: Date = new Date(Desde.getFullYear(), Desde.getMonth(), Desde.getDate() - 1)
    yesterday.setHours(0, 0, 0, 0)
    let now: Date = new Date()

    //Obtengo el ultimo Grupo Actividad Personal
    let ultGrupoActividadPersonal = await queryRunner.query(`
      SELECT TOP 1 grup.GrupoActividadPersonalId, grup.GrupoActividadId, grup.GrupoActividadPersonalPersonalId,
      grup.GrupoActividadPersonalDesde, ISNULL(grup.GrupoActividadPersonalHasta, '9999-12-31') GrupoActividadPersonalHasta
      FROM GrupoActividadPersonal grup
      WHERE grup.GrupoActividadPersonalPersonalId IN (@0) 
      ORDER BY grup.GrupoActividadPersonalDesde DESC, ISNULL(grup.GrupoActividadPersonalHasta, '9999-12-31') DESC
      `, [PersonalId]
    )


    if (ultGrupoActividadPersonal.length == 1 && ultGrupoActividadPersonal[0].GrupoActividadPersonalDesde.getTime() > Desde.getTime())
      throw new ClientException(`La fecha Desde no puede ser menor al ${ultGrupoActividadPersonal[0].GrupoActividadPersonalDesde.getDate()}/${ultGrupoActividadPersonal[0].GrupoActividadPersonalDesde.getMonth() + 1}/${ultGrupoActividadPersonal[0].GrupoActividadPersonalDesde.getFullYear()}`)

    if (ultGrupoActividadPersonal[0]?.GrupoActividadId == GrupoActividadId)
      throw new ClientException(`Debe ingresar un Grupo Actividad distinto al que se encuentra activo.`)

    if (ultGrupoActividadPersonal.length > 0 && ultGrupoActividadPersonal[0].GrupoActividadPersonalDesde.getTime() == Desde.getTime()) {
      await queryRunner.query(`
        UPDATE GrupoActividadPersonal SET GrupoActividadPersonalDesde = @2, GrupoActividadId = @3, 
        GrupoActividadPersonalAudFechaMod = @4, GrupoActividadPersonalAudUsuarioMod = @5, GrupoActividadPersonalAudIpMod = @6
        WHERE GrupoActividadPersonalPersonalId IN (@0) AND GrupoActividadPersonalId IN (@1)
        `, [PersonalId, ultGrupoActividadPersonal[0].GrupoActividadPersonalId, Desde, GrupoActividadId, now, usuario, ip]
      )
    } else {
      if (ultGrupoActividadPersonal.length) {
        await queryRunner.query(`
          UPDATE GrupoActividadPersonal SET GrupoActividadPersonalHasta = @2 ,
          GrupoActividadPersonalAudFechaMod = @3, GrupoActividadPersonalAudUsuarioMod = @4, GrupoActividadPersonalAudIpMod = @5
          WHERE GrupoActividadPersonalPersonalId IN (@0) AND GrupoActividadPersonalId IN (@1)`,
          [PersonalId, ultGrupoActividadPersonal[0].GrupoActividadPersonalId, yesterday, now, usuario, ip]
        )
      }

      //Obtengo y actualizo el ultimo GrupoActividadPersonalId
      const GrupoActividad = await queryRunner.query(`
        SELECT GrupoActividadId, GrupoActividadPersonalUltNro
        FROM GrupoActividad
        WHERE GrupoActividadId IN (@0)
        `, [GrupoActividadId]
      )
      const GrupoActividadPersonalId = GrupoActividad[0].GrupoActividadPersonalUltNro + 1
      await queryRunner.query(`
        UPDATE GrupoActividad SET GrupoActividadPersonalUltNro = @1, GrupoActividadAudFechaMod = @2, GrupoActividadAudUsuarioMod = @3, GrupoActividadAudIpMod = @4
        WHERE GrupoActividadId IN (@0)`, [GrupoActividadId, GrupoActividadPersonalId, now, usuario, ip]
      )

      //Crea un Grupo Actividad Personal nuevo
      await queryRunner.query(`
        INSERT INTO GrupoActividadPersonal ( 
        GrupoActividadPersonalId, GrupoActividadId, GrupoActividadPersonalPersonalId, GrupoActividadPersonalDesde,
        GrupoActividadPersonalAudFechaIng, GrupoActividadPersonalAudUsuarioIng, GrupoActividadPersonalAudIpIng, GrupoActividadPersonalAudFechaMod, GrupoActividadPersonalAudUsuarioMod, GrupoActividadPersonalAudIpMod
        ) VALUES(@0, @1, @2, @3, @4, @5, @6, @4, @5, @6)`, [GrupoActividadPersonalId, GrupoActividadId, PersonalId, Desde, now, usuario, ip]
      )

    }
  }

  async setGrupoActividadPersonal(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const PersonaId = res.locals.PersonalId
    const ip = this.getRemoteAddress(req)
    const PersonalId: number = Number(req.params.id);
    const GrupoActividadId = req.body.GrupoActividadId
    const Desde = req.body.Desde
    try {
      let campos_vacios: any[] = []
      await queryRunner.startTransaction()

      if (!GrupoActividadId) {
        campos_vacios.push(`- Grupo Actividad`);
      }
      if (!Desde) {
        campos_vacios.push(`- Fecha Desde`);
      }
      if (campos_vacios.length) {
        campos_vacios.unshift('Debe completar los siguientes campos:')
        throw new ClientException(campos_vacios);
      }

      const usuarioId = await this.getUsuarioId(res, queryRunner)
      const usuario = res.locals.userName

      await this.setGrupoActividadPersonalQuerys(queryRunner, PersonalId, GrupoActividadId, new Date(Desde), usuario, usuarioId, ip)

      await queryRunner.commitTransaction()
      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getTipoParentesco(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT TipoParentescoId value, TipoParentescoDescripcion label
        FROM TipoParentesco
      `)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getBancos(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT BancoId value, BancoDescripcion label
        FROM Banco
        WHERE BancoInactivo = 0
      `)
      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getHistoryPersonalBanco(req: any, res: Response, next: NextFunction) {
    const personalId = Number(req.params.personalId);
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const listSitRevista = await queryRunner.query(`
        SELECT perb.PersonalBancoId,
        TRIM(ban.BancoDescripcion) Descripcion, TRIM(perb.PersonalBancoCBU) CBU,
        perb.PersonalBancoDesde Desde, perb.PersonalBancoHasta Hasta, perb.IndNuevaCuenta
        FROM PersonalBanco perb
        LEFT JOIN Banco ban ON ban.BancoId = perb.PersonalBancoBancoId
        WHERE perb.PersonalId IN (@0)
        ORDER BY perb.PersonalBancoDesde DESC
        `, [personalId])

      this.jsonRes(listSitRevista, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // private async setPersonalHabilitacionNecesaria(queryRunner: any, personalId: number, habilitaciones: any[], usuario: number, ip: string) {
  //   //Compruebo si hubo cambios
  //   let cambios: boolean = false
  //   const habilitacionesOld = await this.getFormHabilitacionByPersonalIdQuery(queryRunner, personalId)

  //   if (habilitaciones.length != habilitacionesOld.length)
  //     cambios = true
  //   else
  //     habilitacionesOld.forEach((hab: any, index: number) => {
  //       if (habilitaciones.find(h => hab != h)) {
  //         cambios = true
  //       }
  //     });
  //   if (!cambios) return


  //   //Actualizo
  //   const now = new Date()

  //   let PersonalHabilitacionNecesariaId: number = 0
  //   now.setHours(0, 0, 0, 0)
  //   await queryRunner.query(`
  //     DELETE FROM PersonalHabilitacionNecesaria
  //     WHERE PersonalId IN (@0)
  //     `, [personalId])
  //   for (const habilitacionId of habilitaciones) {
  //     PersonalHabilitacionNecesariaId++
  //     await queryRunner.query(`
  //         INSERT INTO PersonalHabilitacionNecesaria (
  //         PersonalId, PersonalHabilitacionNecesariaId, PersonalHabilitacionNecesariaLugarHabilitacionId, PersonalHabilitacionNecesariaDesde, 
  //         PersonalHabilitacionNecesariaAudFechaIng, PersonalHabilitacionNecesariaAudIpIng, PersonalHabilitacionNecesariaAudUsuarioIng,
  //         PersonalHabilitacionNecesariaAudFechaMod, PersonalHabilitacionNecesariaAudIpMod, PersonalHabilitacionNecesariaAudUsuarioMod)
  //         VALUES(@0,@1,@2,@3, @3, @4, @5,@3, @4, @5)
  //         `, [personalId, PersonalHabilitacionNecesariaId, habilitacionId, now, ip, usuario])
  //   }
  //   await queryRunner.query(`
  //     UPDATE Personal SET
  //     PersonalHabilitacionNecesariaUltNro = @1
  //     WHERE PersonalId IN (@0)
  //     `, [personalId, PersonalHabilitacionNecesariaId])
  // }

  async getEstadoCivil(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT EstadoCivilId AS value, EstadoCivilDescripcion AS label
        FROM EstadoCivil
      `)
      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getTipoDocumento(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT TipoDocumentoId value, TipoDocumentoDescripcion label
        FROM TipoDocumento
      `)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async setPersonalSeguroBeneficiario(queryRunner: any, PersonalId: any, beneficiarios: any[], usuario: string, ip: string) {

    await queryRunner.query(`UPDATE PersonalBeneficiario SET PersonalBeneficiarioInactivo = 1 WHERE PersonalId IN (@0)`, [PersonalId])
    // Los obligatorios ya se validaron en valPersonalForm
    for (const beneficiario of beneficiarios) {
      if (!beneficiario.Nombre && !beneficiario.Apellido && !beneficiario.TipoDocumentoId && !beneficiario.DocumentoNro)
        continue

      if (beneficiario.Desde) {
        await this.updatePersonalSeguroBeneficiario(queryRunner, PersonalId, beneficiario, usuario, ip)
      } else
        await this.addPersonalSeguroBeneficiario(queryRunner, PersonalId, beneficiario, usuario, ip)
    }
  }

  async addPersonalSeguroBeneficiario(queryRunner: any, PersonalId: any, beneficiario: any, usuario: string, ip: string) {
    const Nombre = beneficiario.Nombre
    const Apellido = beneficiario.Apellido
    const TipoDocumentoId = beneficiario.TipoDocumentoId
    const DocumentoNro = beneficiario.DocumentoNro
    const TipoParentescoId = beneficiario.TipoParentescoId
    const Observacion = beneficiario.Observacion
    let desde: Date = new Date()
    // desde.setHours(0,0,0,0)
    await queryRunner.query(`
      INSERT INTO PersonalBeneficiario (
      PersonalId,
      PersonalBeneficiarioApellido,
      PersonalBeneficiarioNombre,
      TipoParentescoId,
      TipoDocumentoId,
      PersonalBeneficiarioDocumentoNro,
      PersonalBeneficiarioDesde,
      PersonalBeneficiarioObservacion,
      PersonalBeneficiarioInactivo,

      PersonalBeneficiarioAudFechaIng, 
      PersonalBeneficiarioAudUsuarioIng, 
      PersonalBeneficiarioAudIpIng,
      PersonalBeneficiarioAudFechaMod, 
      PersonalBeneficiarioAudUsuarioMod, 
      PersonalBeneficiarioAudIpMod
      )
      VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, 
        @9, @10, @11, @9, @10, @11)`, [
      PersonalId, Apellido, Nombre, TipoParentescoId,
      TipoDocumentoId, DocumentoNro, desde, Observacion, 0,
      desde, usuario, ip
    ])
  }

  async updatePersonalSeguroBeneficiario(queryRunner: any, PersonalId: any, beneficiario: any, usuario: string, ip: string) {
    const Nombre = beneficiario.Nombre
    const Apellido = beneficiario.Apellido
    const TipoDocumentoId = beneficiario.TipoDocumentoId

    // TODO - VALIDAR EL TAMAÑO DEL NRO DE DOCUMENTO - SINO ARROJA 'Arithmetic overflow error converting expression to data type int'.
    const DocumentoNro = beneficiario.DocumentoNro

    const TipoParentescoId = beneficiario.TipoParentescoId
    const Observacion = beneficiario.Observacion
    const desde: Date = new Date(beneficiario.Desde)
    let now: Date = new Date()
    // now.setHours(0,0,0,0)

    try {

      // COMPRUEBO SI EXISTE UN DNI YA CARGADO EN LA BASE DE DATOS
      let PersonalBeneficiarioDocumentoNro = await queryRunner.query(`
        SELECT PersonalId,PersonalBeneficiarioDocumentoNro
        FROM PersonalBeneficiario
        WHERE PersonalBeneficiarioDocumentoNro=@0 AND PersonalId= @1
        `, [DocumentoNro, PersonalId])


      if (PersonalBeneficiarioDocumentoNro.length > 0) {
        // HAGO UPDATE PERO NO DEL DOCUMENTO NRO
        await queryRunner.query(`
          UPDATE PersonalBeneficiario SET
          PersonalBeneficiarioApellido = @1,
          PersonalBeneficiarioNombre = @2,
          TipoParentescoId = @3,
          TipoDocumentoId = @4,
          PersonalBeneficiarioObservacion = @6,
          PersonalBeneficiarioInactivo = @7,

          PersonalBeneficiarioAudFechaMod = @8, 
          PersonalBeneficiarioAudUsuarioMod = @9, 
          PersonalBeneficiarioAudIpMod = @10

          WHERE PersonalId = @0 AND PersonalBeneficiarioDesde=@11 AND PersonalBeneficiarioDocumentoNro=@5` , [
          PersonalId,
          Apellido,
          Nombre,
          TipoParentescoId,
          TipoDocumentoId,
          DocumentoNro,
          Observacion,
          0,
          now,
          usuario,
          ip,
          desde
        ])

      } else {
        await queryRunner.query(`
          UPDATE PersonalBeneficiario SET
          PersonalBeneficiarioApellido = @1,
          PersonalBeneficiarioNombre = @2,
          TipoParentescoId = @3,
          TipoDocumentoId = @4,
          PersonalBeneficiarioDocumentoNro = @5,
          PersonalBeneficiarioObservacion = @6,
          PersonalBeneficiarioInactivo = @7,
    
          PersonalBeneficiarioAudFechaMod = @8, 
          PersonalBeneficiarioAudUsuarioMod = @9, 
          PersonalBeneficiarioAudIpMod = @10
          WHERE PersonalId = @0 AND PersonalBeneficiarioDesde=@11` , [
          PersonalId,
          Apellido,
          Nombre,
          TipoParentescoId,
          TipoDocumentoId,
          DocumentoNro,
          Observacion,
          0,
          now,
          usuario,
          ip,
          desde
        ])
      }
    } catch (error) {
      return new ClientException(error)

    }



  }

  async unsubscribeCBUs(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const PersonalId: number = Number(req.body.PersonalId);
    const usuario: string = res.locals.userName;
    const today: Date = new Date()
    today.setHours(0, 0, 0, 0)
    const yesterday: Date = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1)
    yesterday.setHours(0, 0, 0, 0)
    try {
      await queryRunner.startTransaction()

      const PersonalBanco = await queryRunner.query(`
        SELECT PersonalBancoId, PersonalBancoDesde, PersonalBancoHasta, PersonalBancoCBU, isnull(IndNuevaCuenta, 0) as IndNuevaCuenta, trim(b.BancoDescripcion) as BancoDescripcion
        FROM PersonalBanco pb
        join banco b on pb.PersonalBancoBancoId = b.BancoId
        WHERE PersonalId = @0 AND (
          (pb.IndNuevaCuenta = 1 AND NULLIF(TRIM(pb.PersonalBancoCBU), '') IS NULL)
          OR pb.PersonalBancoDesde > @1 OR pb.PersonalBancoDesde > isnull(pb.PersonalBancoHasta, '9999-12-31')
          OR (pb.PersonalBancoDesde <= @1 AND isnull(pb.PersonalBancoHasta, '9999-12-31') >= @1)
        )
      `, [PersonalId, today])
      if (!PersonalBanco.length)
        throw new ClientException('No se encontraron cuentas bancarias vigentes ni pendientes de cbu para dar de baja.');

      // Las fechas inconsistentes tienen prioridad sobre la cantidad de CBUs vigentes.
      const periodoInvalido = PersonalBanco.find((r: any) => r.PersonalBancoHasta != null && r.PersonalBancoDesde.getTime() > r.PersonalBancoHasta.getTime())
      if (periodoInvalido)
        throw new ClientException(`La cuenta del banco ${periodoInvalido.BancoDescripcion} con fecha desde ${periodoInvalido.PersonalBancoDesde.toLocaleDateString()} tiene Desde mayor al Hasta. (Inconsistencia de datos.)`)

      const cuentasVigentes = PersonalBanco.filter((r: any) => r.IndNuevaCuenta == 0 && r.PersonalBancoCBU?.trim() && r.PersonalBancoDesde.getTime() <= today.getTime() &&
        (r.PersonalBancoHasta == null || r.PersonalBancoHasta.getTime() >= today.getTime()))

      if (cuentasVigentes.length > 1)
        throw new ClientException(`No se pueden dar de baja las cuentas. La persona cuenta con mas de un CBU vigente. Cantidad: ${cuentasVigentes.length} (Inconsistencia de datos).`)

      // Tras validar los vigentes, se eliminan las pendientes sin CBU y las que empiezan hoy o a futuro.
      await queryRunner.query(`
        DELETE FROM PersonalBanco
        WHERE PersonalId = @0 AND (
          (IndNuevaCuenta = 1 AND NULLIF(TRIM(PersonalBancoCBU), '') IS NULL)
          OR PersonalBancoDesde >= @1
        )
      `, [PersonalId, today])

      // Solo se cierra la vigencia iniciada antes de hoy; los periodos historicos validos se conservan.
      await queryRunner.query(`
        UPDATE PersonalBanco SET
        PersonalBancoHasta = @1
        WHERE PersonalId = @0 AND PersonalBancoDesde < @2
          AND (PersonalBancoHasta IS NULL OR PersonalBancoHasta >= @2)
      `, [PersonalId, yesterday, today])

      await queryRunner.commitTransaction()
      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // PersonalActas
  async getPersonalActa(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const personalId = Number(req.params.personalId);

    try {

      await queryRunner.startTransaction();

      const PersonaActaList = await queryRunner.query(`
        SELECT act.ActaId, act.ActaNroActa AS NroActa
        , CONCAT(act.ActaNroActa, ' - ',TRIM(act.ActaDescripcion)) AS Acta
        , peract.PersonalActaDescripcion
        , act.ActaFechaActa AS Desde
        , act.ActaFechaHasta AS Hasta
        , peract.PersonalId
        , peract.TipoPersonalActaCodigo
        , tipperact.TipoPersonalActaDescripcion
        , CONCAT(TRIM(sit.SituacionRevistaDescripcion),'/Desde: ', FORMAT(persit.PersonalSituacionRevistaDesde, 'dd/MM/yyyy')) AS SituacionRevista

        FROM PersonalActa peract
        LEFT JOIN Acta act ON act.ActaId = peract.ActaId
        LEFT JOIN TipoPersonalActa tipperact ON tipperact.TipoPersonalActaCodigo = peract.TipoPersonalActaCodigo
        LEFT JOIN PersonalSituacionRevista persit ON persit.PersonalSituacionRevistaId = peract.PersonalSituacionRevistaId AND persit.PersonalId = peract.PersonalId
        LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = persit.PersonalSituacionRevistaSituacionId
        WHERE peract.PersonalId IN (@0)
        ORDER BY act.ActaFechaActa desc
      `, [personalId])

      await queryRunner.commitTransaction();

      this.jsonRes(PersonaActaList, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getTipoPersonalActa(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT TipoPersonalActaCodigo value, TipoPersonalActaDescripcion label
        FROM TipoPersonalActa

      `)
      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async addPersonalActa(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const personalId = Number(req.params.personalId);
    const ActaId: number = req.body.ActaId;
    const TipoActa: string = req.body.TipoActa;
    const PersonalActaDescripcion: string = req.body.PersonalActaDescripcion;
    const now = new Date()
    const usuario = res.locals.userName
    const ip = this.getRemoteAddress(req)
    const PersonalNroLegajo = req.body.PersonalNroLegajo

    let campos_vacios: string[] = []
    try {

      await queryRunner.startTransaction();

      //Validadar que los campos no este vacios
      // if (!personalId) campos_vacios.push("- Persona");
      if (!ActaId) campos_vacios.push("- Nro Acta");
      if (!TipoActa) campos_vacios.push("- Tipo");
      // if (!PersonalNroLegajo) campos_vacios.push("- Descripcion");

      if (campos_vacios.length) {
        campos_vacios.unshift('Debe completar los siguientes campos: ')
        throw new ClientException(campos_vacios)
      }

      // busco par personalid + actaid

      const result = await queryRunner.query(`Select PersonalId, ActaId
          from PersonalActa where PersonalId = @0 and ActaId = @1`, [personalId, ActaId])

      if (!result.length) {
        await queryRunner.query(`
      INSERT INTO PersonalActa (
        ActaId,
        TipoPersonalActaCodigo,
        PersonalId,
        PersonalActaDescripcion,
        PersonalActaAudFechaIng,
        PersonalActaAudUsuarioIng,
        PersonalActaAudIpIng,
        PersonalActaAudFechaMod,
        PersonalActaAudUsuarioMod,
        PersonalActaAudIpMod
      ) VALUES (@0, @1, @2, @3, @4, @5, @6, @4, @5, @6)
      `, [ActaId, TipoActa, personalId, PersonalActaDescripcion, now, usuario, ip])
      } else {
        await queryRunner.query(`
        UPDATE PersonalActa SET
          TipoPersonalActaCodigo = @2,
          PersonalActaDescripcion = @3,
          PersonalActaAudFechaMod = @4,
          PersonalActaAudUsuarioMod = @5,
          PersonalActaAudIpMod = @6
        WHERE PersonalId = @0 and ActaId = @1
        `, [personalId, ActaId, TipoActa, PersonalActaDescripcion, now, usuario, ip])
      }


      if (PersonalNroLegajo != undefined && PersonalNroLegajo != null && PersonalNroLegajo != '') {
        await queryRunner.query(`
          UPDATE Personal SET PersonalNroLegajo = @1
          WHERE PersonalId = @0
        `, [personalId, PersonalNroLegajo])
      }
      await queryRunner.commitTransaction();

      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async addPersonalCambios(queryRunner: any, personalId: number, form: any, usuario: string, ip: string) {
    const PersonalCambiosJson = JSON.stringify(form)
    const now = new Date()

    // Validar FK fields - convertir 0 a null
    const PaisId = form.domicilio.PaisId ? form.domicilio.PaisId : null
    const ProvinciaId = form.domicilio.ProvinciaId ? form.domicilio.ProvinciaId : null
    const LocalidadId = form.domicilio.LocalidadId ? form.domicilio.LocalidadId : null

    await queryRunner.query(`
      INSERT INTO PersonalCambios (
        PersonalId,
        PersonalCambiosSucursalIngresoSucursalId,
        PersonalCambiosClasePersonal,
        PersonalCambiosNroLegajo,
        PersonalCambiosApellido,
        PersonalCambiosNombre,
        PersonalCambiosLeyNro,
        PersonalCambiosFechaNacimiento,
        PaisId,
        ProvinciaId,
        LocalidadId,
        PersonalCambiosSexo,
        NacionalidadId,
        PersonalCambiosCantidadHijos,
        PersonalCambiosObservacion,
        PersonalCambiosSuActualSucursalPrincipalId,
        PersonalCambiosAudFechaIng,
        PersonalCambiosAudUsuarioIng,
        PersonalCambiosAudIpIng,
        PersonalCambiosAudFechaMod,
        PersonalCambiosAudUsuarioMod,
        PersonalCambiosAudIpMod,
        PersonalCambiosTipoBajaId,
        PersonalCambiosTipoBajaTramiteId,
        PersonalCambiosEstadoCivilId,
        PersonalCambiosJson
      ) VALUES (
        @0,@1,@2,@3,@4,@5,@6,@7,@8,@9,
        @10,@11,@12,@13,@14,@15,@16,@17,@18,@19,
        @20,@21,@22,@23,@24,@25
      )
    `, [
      personalId,
      form.SucursalId,
      null,
      form.NroLegajo,
      form.Apellido,
      form.Nombre,
      form.LeyNro,
      form.FechaNacimiento,
      PaisId,
      ProvinciaId,
      LocalidadId,
      form.Sexo,
      form.NacionalidadId,
      null,
      null,
      form.SuActualSucursalPrincipalId,
      now,
      usuario,
      ip,
      now,
      usuario,
      ip,
      null,
      null,
      form.EstadoCivilId,
      PersonalCambiosJson
    ])
  }

  private async getSitRevistaAsoByPersonalIdQuery(queryRunner: any, PersonalId: number) {
    return await queryRunner.query(`
        SELECT 
        persit.PersonalSituacionRevistaId AS value,
        CONCAT_WS(' / ',
            TRIM(sit.SituacionRevistaDescripcion),
            CONCAT('Desde: ', FORMAT(persit.PersonalSituacionRevistaDesde, 'dd-MM-yyyy')),
            CONCAT('Hasta: ', ISNULL(FORMAT(persit.PersonalSituacionRevistaHasta, 'dd-MM-yyyy'), 'Actualidad')),
            TRIM(persit.PersonalSituacionRevistaMotivo)
        ) AS label
        FROM PersonalSituacionRevista persit
        JOIN SituacionRevista sit 
            ON sit.SituacionRevistaId = persit.PersonalSituacionRevistaSituacionId
        WHERE persit.PersonalId IN (@0)
        ORDER BY persit.PersonalSituacionRevistaDesde DESC;


      `, [PersonalId])
  }

  async getSitRevistaAsoByPersonalId(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const personalId = Number(req.params.personalId);
    try {
      const options = await this.getSitRevistaAsoByPersonalIdQuery(queryRunner, personalId)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  static async getSitRevistaActiva(queryRunner: any, PersonalId: number, mes: number, anio: number) {
    return await queryRunner.query(`
      SELECT DISTINCT sitrev.PersonalSituacionRevistaDesde, sitrev.PersonalSituacionRevistaHasta, sit.SituacionRevistaDescripcion, ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31') hastafull
        FROM Personal per
        JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId AND sitrev.PersonalSituacionRevistaSituacionId in (2,10,12) and sitrev.PersonalSituacionRevistaDesde<=EOMONTH(DATEFROMPARTS(@1,@2,1)) AND ISNULL(sitrev.PersonalSituacionRevistaHasta, '9999-12-31')>=DATEFROMPARTS(@1,@2,1)
        LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = sitrev.PersonalSituacionRevistaSituacionId
        WHERE per.PersonalId=@0

      `, [PersonalId, anio, mes])
  }

  static async getPersonalSitRevista(queryRunner: any, PersonalId: number, mes: number, anio: number) {
    return await queryRunner.query(`
      SELECT sitrev.PersonalSituacionRevistaDesde, sitrev.PersonalSituacionRevistaHasta, sit.SituacionRevistaDescripcion,
      CONCAT(TRIM(sit.SituacionRevistaDescripcion), 
              ' ( Desde: ',CONVERT(VARCHAR(19), sitrev.PersonalSituacionRevistaDesde, 103), 
              ' - Hasta:', ISNULL(CONVERT(VARCHAR(19), sitrev.PersonalSituacionRevistaHasta, 103), 'Actualidad') ,')') as situacionFull
        FROM Personal per
        JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId and sitrev.PersonalSituacionRevistaDesde<=EOMONTH(DATEFROMPARTS(@1,@2,1)) AND ISNULL(sitrev.PersonalSituacionRevistaHasta, '9999-12-31')>=DATEFROMPARTS(@1,@2,1)
        LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = sitrev.PersonalSituacionRevistaSituacionId
        WHERE per.PersonalId=@0

      `, [PersonalId, anio, mes])
  }


  async searchTipoAsociadoCategoria(req: any, res: Response, next: NextFunction) {
    const { fieldName, value } = req.body;
    let buscar = false;
    // Los términos del usuario van como parámetros, no interpolados en el SQL.
    const params: any[] = [];
    let query: string = `SELECT cat.TipoAsociadoId, cat.CategoriaPersonalId,
        CONCAT(TRIM(tip.TipoAsociadoDescripcion), ' - ', TRIM(cat.CategoriaPersonalDescripcion)) Label,
        CONCAT(cat.TipoAsociadoId,'/', cat.CategoriaPersonalId) id
        FROM CategoriaPersonal cat 
        JOIN TipoAsociado tip ON tip.TipoAsociadoId = cat.TipoAsociadoId
        WHERE (CategoriaPersonalInactivo=0 or CategoriaPersonalInactivo IS NULL) and `;
    switch (fieldName) {
      case "Label":
        const valueArray: Array<string> = value.split(/[\s,.]+/);
        valueArray.forEach((element, index) => {
          if (element.trim().length > 1) {
            query += `(CONCAT(TRIM(tip.TipoAsociadoDescripcion), ' - ', TRIM(cat.CategoriaPersonalDescripcion)) LIKE @${params.length}) AND `;
            params.push(`%${element.trim()}%`);
            buscar = true;
          }
        });
        break;
      case "id":
        if (value && value.length > 0) {
          // El id tiene formato TipoAsociadoId/CategoriaPersonalId
          const parts = value.split('/');
          if (parts.length === 2) {
            query += `cat.TipoAsociadoId = @${params.length} AND cat.CategoriaPersonalId = @${params.length + 1} AND `;
            params.push(parts[0], parts[1]);
            buscar = true;
          } else {
            query += `CONCAT(cat.TipoAsociadoId,'/', cat.CategoriaPersonalId) LIKE @${params.length} AND `;
            params.push(`%${value}%`);
            buscar = true;
          }
        }
        break;
      default:
        break;
    }

    if (buscar == false) {
      this.jsonRes({ recordsArray: [] }, res);
      return;
    }

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const records = await queryRunner.query((query += " 1=1"), params);
      this.jsonRes({ recordsArray: records }, res);
    } catch (error) {
      return next(error)
    } finally {
      // En finally: con .catch() la conexión quedaba tomada en cada error de SQL.
      await queryRunner.release()
    }
  }

  async getExencionesByPersonalId(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    const PersonalId: number = Number(req.params.id);
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    try {

      const PersonalExencion = await queryRunner.query(`
        SELECT PersonalExencionId, PersonalId, PersonalExencionDesde, PersonalExencionHasta
        FROM PersonalExencion
        WHERE PersonalId IN (@0) 
        ORDER BY PersonalExencionId DESC
      `, [PersonalId, now])

      this.jsonRes(PersonalExencion, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async valsExeciones(queryRunner: any, form: any) {
    const PersonalId: number = form.PersonalId
    const DocumentoTipoCodigo: string = form.DocumentoTipoCodigo
    const PersonalExencionId: number = form.PersonalExencionId
    const PersonalExencionDesde: Date = form.PersonalExencionDesde ? new Date(form.PersonalExencionDesde) : null
    const PersonalExencionHasta: Date = form.PersonalExencionHasta ? new Date(form.PersonalExencionHasta) : null
    // let campos_vacios: any[] = [];
    let fieldErrors: any[] = [];

    if (form.archivo?.length) {
      let desdeDocHabilitacion = false
      let cantDoc = 0

      for (const docs of form.archivo) {
        if (docs.file?.[0]) {
          const doc = docs.file[0]

          if (doc) {
            if (!doc.DocumentoFecha) desdeDocHabilitacion = true
            cantDoc++
          }
        }
      }
      if (!DocumentoTipoCodigo && !desdeDocHabilitacion) {
        // campos_vacios.push(`- Tipo de documento`)
        fieldErrors.push({ fieldTree: 'DocumentoTipoCodigo', kind: 'server', message: 'Debe completar el campo Tipo de documento' })
      }

      if (desdeDocHabilitacion && DocumentoTipoCodigo) {
        // campos_vacios.push(`- Desde (Archivo)`)
        fieldErrors.push({ fieldTree: 'archivo', kind: 'server', message: 'Debe completar el campo Desde (Archivo)' })
      }
    }

    // if (!Exencion && PersonalExencionDesde) {
    //   campos_vacios.push('- Exención')
    // }

    if ((PersonalExencionId && !PersonalExencionDesde) || (!PersonalExencionDesde && PersonalExencionHasta)) {
      // campos_vacios.push('- Desde')
      fieldErrors.push({ fieldTree: 'PersonalExencionDesde', kind: 'server', message: 'Debe completar el campo Desde' })
    }

    // if (campos_vacios.length) {
    //   campos_vacios.unshift('Debe completar los siguientes campos: ')
    //   return new ClientException(campos_vacios)
    // }
    if (fieldErrors.length) {
      return new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })
    }

    // Validar que las fechas no esten en un periodo ya creado
    const condition = PersonalExencionId ? `(PersonalExencionId NOT IN(${PersonalExencionId}))` : '(1=1)'

    const valDesde = await queryRunner.query(`
      SELECT PersonalExencionId
      FROM PersonalExencion
      WHERE PersonalId IN (@0) AND PersonalExencionDesde <= @1 AND ISNULL(PersonalExencionHasta, '9999-12-31') >= @1
      AND ${condition}
    `, [PersonalId, PersonalExencionDesde])
    let valHasta = null
    if (PersonalExencionHasta) {
      valHasta = await queryRunner.query(`
        SELECT PersonalExencionId
        FROM PersonalExencion
        WHERE PersonalId IN (@0) AND PersonalExencionDesde <= @1 AND ISNULL(PersonalExencionHasta, '9999-12-31') >= @1
        AND ${condition}
      `, [PersonalId, PersonalExencionHasta])
    }

    if (valDesde.length || valHasta?.length) {
      return new ClientException(`La fecha Desde/Hasta de la exención se superpone con un periodo ya registrado`)
    }

  }

  async addExenciones(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    const DocumentoId: number | null = req.body.DocumentoId === 0 ? null : req.body.DocumentoId;
    const PersonalId: number | null = req.body.PersonalId === 0 ? null : req.body.PersonalId;
    const archivo: any[] = req.body.archivo

    const PersonalExencionDesde: Date = req.body.PersonalExencionDesde ? new Date(req.body.PersonalExencionDesde) : null
    const PersonalExencionHasta: Date = req.body.PersonalExencionHasta ? new Date(req.body.PersonalExencionHasta) : null
    const usuario = res.locals.userName
    const ip = this.getRemoteAddress(req)
    let newDocumentoId: number = null
    // const now = new Date()
    if (PersonalExencionDesde) PersonalExencionDesde.setHours(0, 0, 0, 0)
    if (PersonalExencionHasta) PersonalExencionHasta.setHours(0, 0, 0, 0)
    try {

      await queryRunner.startTransaction();

      const valsTipoDocumento = await this.valsExeciones(queryRunner, req.body)
      if (valsTipoDocumento instanceof ClientException)
        throw valsTipoDocumento

      if (archivo?.length && !DocumentoId) {

        const file = archivo[0]

        const DocumentoFecha = file.DocumentoFecha ? new Date(file.DocumentoFecha) : null
        const DocumentoFechaDocumentoVencimiento = file.DocumentoFechaDocumentoVencimiento ? new Date(file.DocumentoFechaDocumentoVencimiento) : null

        if (DocumentoFecha) DocumentoFecha.setHours(0, 0, 0, 0)
        if (DocumentoFechaDocumentoVencimiento) DocumentoFechaDocumentoVencimiento.setHours(0, 0, 0, 0)

        //Obtengo el CUIT
        let CUIT = await queryRunner.query(`
          SELECT cuit.PersonalId, PersonalCUITCUILCUIT
          FROM PersonalCUITCUIL cuit 
          WHERE cuit.PersonalId IN (@0) AND PersonalCUITCUILHasta IS NULL
        `, [PersonalId])
        if (!CUIT.length) {
          throw new ClientException('No se pudo identificar el CUIT')
        }
        const den_documento = CUIT[0].PersonalCUITCUILCUIT

        const IdsRelacionados = {
          PersonalId: PersonalId,
        }

        const resDoc = await FileUploadController.handleDOCUploadV2(null, DocumentoFecha, DocumentoFechaDocumentoVencimiento, den_documento, null, null, file, usuario, ip, queryRunner, IdsRelacionados)
        newDocumentoId = resDoc.doc_id
      }

      let newPersonalExencionId = 0
      const ultPersonalExencion = await queryRunner.query(`
        SELECT MAX(PersonalExencionId) PersonalExencionId
        FROM PersonalExencion
        WHERE PersonalId IN (@0)
      `, [PersonalId])
      newPersonalExencionId = ultPersonalExencion[0] ? ultPersonalExencion[0].PersonalExencionId + 1 : 1

      await queryRunner.query(`
        INSERT INTO PersonalExencion(
          PersonalExencionId,
          PersonalId,
          PersonalExencionCUIT,
          PersonalExencionDesde,
          PersonalExencionHasta
        )VALUES(@0, @1, @2, @3, @4)
        `, [newPersonalExencionId, PersonalId, 1, PersonalExencionDesde, PersonalExencionHasta])

      await queryRunner.commitTransaction()
      this.jsonRes({ PersonalExencionId: newPersonalExencionId, DocumentoId: (newDocumentoId ? newDocumentoId : DocumentoId) }, res, 'Carga exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async updateExenciones(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);

    const DocumentoId: number | null = req.body.DocumentoId === 0 ? null : req.body.DocumentoId;
    const PersonalId: number | null = req.body.PersonalId === 0 ? null : req.body.PersonalId;
    const archivo: any[] = req.body.archivo
    const PersonalExencionId: number = req.body.PersonalExencionId
    const PersonalExencionDesde: Date = req.body.PersonalExencionDesde ? new Date(req.body.PersonalExencionDesde) : null
    const PersonalExencionHasta: Date = req.body.PersonalExencionHasta ? new Date(req.body.PersonalExencionHasta) : null
    const usuario = res.locals.userName
    const ip = this.getRemoteAddress(req)
    const now = new Date()
    let newDocumentoId: number = null

    now.setHours(0, 0, 0, 0)
    if (PersonalExencionDesde) PersonalExencionDesde.setHours(0, 0, 0, 0)
    if (PersonalExencionHasta) PersonalExencionHasta.setHours(0, 0, 0, 0)

    try {

      await queryRunner.startTransaction();

      const valsTipoDocumento = await this.valsExeciones(queryRunner, req.body)
      if (valsTipoDocumento instanceof ClientException)
        throw valsTipoDocumento

      if (archivo?.length && !DocumentoId) {

        const file = archivo[0]

        const DocumentoFecha = file.DocumentoFecha ? new Date(file.DocumentoFecha) : null
        const DocumentoFechaDocumentoVencimiento = file.DocumentoFechaDocumentoVencimiento ? new Date(file.DocumentoFechaDocumentoVencimiento) : null

        if (DocumentoFecha) DocumentoFecha.setHours(0, 0, 0, 0)
        if (DocumentoFechaDocumentoVencimiento) DocumentoFechaDocumentoVencimiento.setHours(0, 0, 0, 0)

        //Obtengo el CUIT
        let CUIT = await queryRunner.query(`
          SELECT cuit.PersonalId, PersonalCUITCUILCUIT
          FROM PersonalCUITCUIL cuit 
          WHERE cuit.PersonalId IN (@0) AND PersonalCUITCUILHasta IS NULL
        `, [PersonalId])
        if (!CUIT.length) {
          throw new ClientException('No se pudo identificar el CUIT')
        }
        const den_documento = CUIT[0].PersonalCUITCUILCUIT

        const IdsRelacionados = {
          PersonalId: PersonalId,
        }

        const resDoc = await FileUploadController.handleDOCUploadV2(null, DocumentoFecha, DocumentoFechaDocumentoVencimiento, den_documento, null, null, file, usuario, ip, queryRunner, IdsRelacionados)
        newDocumentoId = resDoc.doc_id
      }

      await queryRunner.query(`
        UPDATE PersonalExencion SET
          PersonalExencionDesde = @2,
          PersonalExencionHasta = @3
        WHERE PersonalExencionId IN (@0) AND PersonalId IN (@1)
      `, [PersonalExencionId, PersonalId, PersonalExencionDesde, PersonalExencionHasta])

      await queryRunner.commitTransaction()
      this.jsonRes({ DocumentoId: (newDocumentoId ? newDocumentoId : DocumentoId) }, res, 'Carga exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getLugarFisicoLegajo(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await queryRunner.query(`
        SELECT LugarFisicoLegajoId value, TRIM(LugarFisicoLegajoDescripcion) label
        FROM LugarFisicoLegajo
      `)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getHistoryPersonalUbicacionLegajo(req: any, res: Response, next: NextFunction) {
    const PersonalId = Number(req.params.personalId)
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const history = await queryRunner.query(`
        SELECT
          pul.PersonalUbicacionLegajoId id,
          TRIM(lfl.LugarFisicoLegajoDescripcion) LugarFisicoLegajoDescripcion,
          CONVERT(VARCHAR(10), pul.PersonalUbicacionLegajoDesde, 103) PersonalUbicacionLegajoDesde,
          CASE
            WHEN pul.PersonalUbicacionLegajoHasta IS NULL THEN ''
            ELSE CONVERT(VARCHAR(10), pul.PersonalUbicacionLegajoHasta, 103)
          END PersonalUbicacionLegajoHasta
        FROM PersonalUbicacionLegajo pul
        LEFT JOIN LugarFisicoLegajo lfl ON lfl.LugarFisicoLegajoId = pul.LugarFisicoLegajoId
        WHERE pul.PersonalId = @0
        ORDER BY pul.PersonalUbicacionLegajoDesde asc
      `, [PersonalId])

      this.jsonRes(history, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getHistoryPersonalHorasPactadas(req: any, res: Response, next: NextFunction) {
    const PersonalId = Number(req.params.personalId)
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const history = await queryRunner.query(`
        SELECT
          hp.PersonalHorasPactadasCodigo id,
          hp.Horas,
          CONVERT(VARCHAR(10), hp.Desde, 103) Desde,
          CASE
            WHEN hp.Hasta IS NULL THEN ''
            ELSE CONVERT(VARCHAR(10), hp.Hasta, 103)
          END Hasta,
          TRIM(hp.AudUsuarioIng) AudUsuarioIng,
          CONVERT(VARCHAR(10), hp.AudFechaIng, 103) AudFechaIng,
          TRIM(hp.AudUsuarioMod) AudUsuarioMod,
          CONVERT(VARCHAR(10), hp.AudFechaMod, 103) AudFechaMod
        FROM PersonalHorasPactadas hp
        WHERE hp.PersonalId = @0
        ORDER BY hp.Desde asc, hp.PersonalHorasPactadasCodigo asc
      `, [PersonalId])

      this.jsonRes(history, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getDatosBotByPersonalId(req: any, res: Response, next: NextFunction) {
    const PersonalId = Number(req.params.personalId)
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const result = await queryRunner.query(
        `SELECT 
              per.PersonalId id,
              rt.Telefono,
              rec.DocumentoId,
              concat(rec.DocumentoMes,'/', rec.DocumentoAnio) periodoRecibo,
              rec.DocumentoFecha,
              rec.FechaDescarga
          FROM Personal per
          Left join BotRegTelefonoPersonal rt on per.PersonalId = rt.PersonalId
          OUTER APPLY ( -- Último recibo descargado (según fecha de descarga)
              SELECT TOP 1 doc.DocumentoId, doc.DocumentoMes,doc.DocumentoAnio,doc.DocumentoFecha,ddl.FechaDescarga
              FROM Documento doc
              JOIN DocumentoDescargaLog ddl ON ddl.DocumentoId = doc.DocumentoId
              WHERE doc.DocumentoTipoCodigo = 'REC' AND doc.PersonalId = per.PersonalId
              ORDER BY ddl.FechaDescarga DESC) rec
          WHERE per.PersonalId = @0
        `, [PersonalId])

      const data = result[0] ?? { id: PersonalId, TelefonoBot: '', ultimoReciboPeriodo: '' }
      data.TelefonoBot = data.TelefonoBot ?? ''
      data.ultimoReciboPeriodo = data.ultimoReciboPeriodo ?? ''

      this.jsonRes(data, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getUltimoNroReciboByPersonalId(req: any, res: Response, next: NextFunction) {
    const PersonalId = Number(req.params.personalId)
    const queryRunner = await getConnection(res.locals.userName);
    const now = new Date()
    let usuario = res.locals.userName
    const ip = this.getRemoteAddress(req)
    let EventoLogCodigo = 0

    try {
      ({ EventoLogCodigo } = await this.eventoLogInicio(
        queryRunner,
        `Consulta Último Número de Recibo - PersonalId: ${PersonalId}`,
        { usuario, ip },
        usuario,
        ip,
        "REC"
      ));

      const result = await queryRunner.query(
        `SELECT TOP 1 doc.DocumentoId, doc.DocumentoMes,doc.DocumentoAnio,doc.DocumentoFecha, doc.DocumentoDenominadorDocumento 
          FROM Documento doc
          WHERE doc.DocumentoTipoCodigo = 'REC' AND doc.PersonalId = @0
          ORDER BY doc.DocumentoFecha DESC`, [PersonalId])

      const data = result[0] ?? { DocumentoId: null, DocumentoMes: null, DocumentoAnio: null, DocumentoFecha: null, DocumentoDenominadorDocumento: null }

      await this.eventoLogFin(
        queryRunner,
        EventoLogCodigo,
        'COM',
        {
          res: `Procesado correctamente`,
          'Data': data
        },
        usuario,
        ip
      );
      this.jsonRes(data, res)
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      await this.eventoLogFin(queryRunner,
        EventoLogCodigo,
        'ERR',
        { res: error },
        usuario,
        ip
      );
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async jobMsgCumpleanios(req: any, res: Response, next: NextFunction) {
    const options = {}
    const usuario = this.getUser(res)
    const ip = this.getRemoteAddress(req)

    const queryRunner = await getConnection(usuario);
    const fechaActual = new Date()
    fechaActual.setHours(0, 0, 0, 0)
    const anio = fechaActual.getFullYear()
    const mes = fechaActual.getMonth() + 1
    const fechaAyer = new Date()
    fechaAyer.setDate(fechaAyer.getDate() - 1);
    fechaAyer.setHours(0, 0, 0, 0)

    let EventoLogCodigo = 0


    try {

      ({ EventoLogCodigo } = await this.eventoLogInicio(
        queryRunner,
        `Mensaje Cumpleaños`,
        { usuario, ip },
        usuario,
        ip,
        "JOB"
      ));

      const param = await queryRunner.query(`SELECT par.Parametros FROM ParametroGeneral par WHERE par.ParametroGeneralCodigo='CUMPL'`)
      const msgTexto =  (param[0])? param[0].Parametros:''

      if (!msgTexto)
        throw new ClientException('Parametro "CUMPL" no encontrado o vacío')

      const options: Options = {
        filtros: [
          {
            "index": "SituacionRevistaDescripcion",
            "condition": "AND",
            "operador": "=",
            "valor": [
              "2;10;12"
            ],
          },
          {
            "index": "rt.telefono",
            "condition": "AND",
            "operador": "RAW",
            "valor": [
              " rt.telefono IS NOT NULL "
            ],
          },
          {
            "index": "PersonalFechaIngreso",
            "condition": "AND",
            "operador": "RAW",
            "valor": [
              " MONTH(PersonalFechaNacimiento) = MONTH(GETDATE()) AND DAY(PersonalFechaNacimiento) = DAY(GETDATE()) "
            ],
          }
        ], sort: null, extra: null
      };
      const filterSql = filtrosToSql(options.filtros, columns);
      const orderBy = orderToSQL(options.sort)


      const personas = await this.listPersonalQuery(queryRunner, filterSql, orderBy);
      const ClaseMensaje= `CUMPLE${anio}`
      const TextoMensaje= msgTexto
      for (const persona of personas) {
        const PersonalId=persona.PersonalId

        await queryRunner.query(`INSERT INTO BotColaMensajes (FechaIngreso, PersonalId, ClaseMensaje, TextoMensaje, FechaProceso, AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudFechaMod, AudIpMod) 
            SELECT @0,@1,@2,@3,@4,@5,@6,@7,@8,@9,@10 
            WHERE NOT EXISTS (SELECT * FROM BotColaMensajes WHERE PersonalId=@1 AND ClaseMensaje=@2)
            `, [fechaActual, PersonalId, ClaseMensaje, TextoMensaje, null, usuario, ip, fechaActual, usuario, fechaActual, ip])

      }

      const resp = `Se procesaron ${personas.length} mensajes de cumpleaños`
      await this.eventoLogFin(
        queryRunner,
        EventoLogCodigo,
        'COM',
        {
          res: resp,
          cantidad: personas.length,
        },
        usuario,
        ip
      );

      if (res)
        this.jsonRes({ list: [] }, res, resp);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      await this.eventoLogFin(queryRunner,
        EventoLogCodigo,
        'ERR',
        { res: error },
        usuario,
        ip
      );
      return next(error)
    } finally {
      await queryRunner.release();
    }
  }

}
