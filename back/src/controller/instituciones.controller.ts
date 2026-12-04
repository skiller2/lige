import type { NextFunction, Response } from "express";
import { BaseController, ClientException } from "./base.controller.ts";
import { getConnection } from "../data-source.ts";
import { filtrosToSql, isOptions, orderToSQL } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Options } from "../schemas/filtro.ts";
import type { QueryRunner } from "typeorm";
import { FileUploadController } from "./file-upload.controller.ts"

const listaColumnas: any[] = [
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
    name: "Centro de Capacitación",
    type: "number",
    id: "CentroCapacitacionId",
    field: "CentroCapacitacionId",
    fieldName: "cencap.CentroCapacitacionId",
    searchComponent:"inputForCentroCapacitacionSearch",
    sortable: true,
    hidden: true,
    searchHidden: false
  },
  {
    name: "Nombre",
    type: "string",
    id: "CentroCapacitacionRazonSocial",
    field: "CentroCapacitacionRazonSocial",
    fieldName: "cencap.CentroCapacitacionRazonSocial",
    sortable: true,
    hidden: false,
    searchHidden: true
  },
  {
    name: "CUIT",
    type: "string",
    id: "CentroCapacitacionCuit",
    field: "CentroCapacitacionCuit",
    fieldName: "cencap.CentroCapacitacionCuit",
    sortable: true,
    hidden: false,
    searchHidden: false
  },
  {
    name: "Activo",
    type: "boolean",
    id: "CentroCapacitacionInactivo",
    field: "CentroCapacitacionInactivo",
    fieldName: "cencap.CentroCapacitacionInactivo",
    searchComponent: "inputForInactivo",
    sortable: true,
    hidden: false,
    searchHidden: false
  }
];

const listaColumnasEdit: any[] = [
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
    id: "CentroCapacitacionSedeId",
    name: "CentroCapacitacionSedeId",
    field: "CentroCapacitacionSedeId",
    fieldName: "CentroCapacitacionSedeId",
    type: "number",
    sortable: false,
    hidden: true,
    searchHidden: true
  },
  {
    id: "CentroCapacitacionId",
    name: "CentroCapacitacionId",
    field: "CentroCapacitacionId",
    fieldName: "CentroCapacitacionId",
    type: "number",
    sortable: false,
    hidden: true,
    searchHidden: true
  },
  {
    name: "Descripción de Sede",
    type: "string",
    id: "CentroCapacitacionSedeDescripcion",
    field: "CentroCapacitacionSedeDescripcion",
    fieldName: "CentroCapacitacionSedeDescripcion",
    sortable: true,
    hidden: false,
    searchHidden: false
  
  }
];

export class InstitucionesController extends BaseController {


  async getGridCols(req, res) {
    this.jsonRes(listaColumnas, res);
  }

  async getGridColsEdit(req, res) {
    this.jsonRes(listaColumnasEdit, res);
  }

  async list(req: any, res: Response, next: NextFunction) {

    const filterSql = filtrosToSql(req.body.options.filtros, listaColumnas);
    const orderBy = orderToSQL(req.body.options.sort)
    const queryRunner = await getConnection(res.locals.userName);
    const fechaActual = new Date()
    const anio = fechaActual.getFullYear()
    const mes = fechaActual.getMonth() + 1

    try {
      const instituciones = await queryRunner.query(
        `SELECT 
          ROW_NUMBER() OVER (ORDER BY cencap.CentroCapacitacionId) as id,
          cencap.CentroCapacitacionId

        ,cencap.CentroCapacitacionRazonSocial
        ,cencap.CentroCapacitacionCuit
        ,CASE WHEN cencap.CentroCapacitacionInactivo = 0 OR cencap.CentroCapacitacionInactivo IS NULL THEN 'Si' ELSE 'No' END as CentroCapacitacionInactivo

        FROM CentroCapacitacion cencap
     
        WHERE ${filterSql} ${orderBy}`
      )

      this.jsonRes(
        {
          total: instituciones.length,
          list: instituciones,
        },
        res
      );

    } catch (error) {
      return next(error)
    }finally {
      await queryRunner.release()
    }

  }

  async listEdit(req: any, res: Response, next: NextFunction) {

  
    const {CentroCapacitacionId} = req.body
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const instituciones = await queryRunner.query(
        `SELECT ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS id ,CentroCapacitacionId, CentroCapacitacionSedeId, CentroCapacitacionSedeDescripcion FROM CentroCapacitacionSede
        WHERE CentroCapacitacionId = ${CentroCapacitacionId}`
      )

      this.jsonRes(
        {
          total: instituciones.length,
          list: instituciones,
        },
        res
      );

    } catch (error) {
      return next(error)
    }finally {
      await queryRunner.release()
    }

  }

  async listHistory(req: any, res: Response, next: NextFunction) {


    const {CentroCapacitacionId} = req.body
    const queryRunner = await getConnection(res.locals.userName);
 

    try {
      const instituciones = await queryRunner.query(
        `SELECT 
          ROW_NUMBER() OVER (ORDER BY cencap.CentroCapacitacionId) as id,
          cencap.CentroCapacitacionId

          ,cencap.CentroCapacitacionRazonSocial
          ,cencap.CentroCapacitacionCuit
          ,cencap.CentroCapacitacionInactivo

          ,sede.CentroCapacitacionSedeId
          ,TRIM(sede.CentroCapacitacionSedeDescripcion) as CentroCapacitacionSedeDescripcion

        FROM CentroCapacitacion cencap
        LEFT JOIN CentroCapacitacionSede sede ON sede.CentroCapacitacionId=cencap.CentroCapacitacionId
        WHERE cencap.CentroCapacitacionId = ${CentroCapacitacionId}`
      )

      this.jsonRes(
        {
          total: instituciones.length,
          list: instituciones,
        },
        res
      );

    } catch (error) {
      return next(error)
    }finally {
      await queryRunner.release()
    }

  }

  async setSede(req: any, res: Response, next: NextFunction) {

  
    const {CentroCapacitacionId, CentroCapacitacionSedeId, CentroCapacitacionSedeDescripcion} = req.body
    let result = []
    let isNewOrEdit = true
    let maxSedeId = []
    const queryRunner = await getConnection(res.locals.userName)
    
    try {
      await queryRunner.startTransaction();

      if(CentroCapacitacionId > 0 && CentroCapacitacionSedeId > 0){
        // is edit

        await queryRunner.query(`
          UPDATE CentroCapacitacionSede 
          SET CentroCapacitacionSedeDescripcion = @0
          WHERE CentroCapacitacionId = @1 AND CentroCapacitacionSedeId = @2
        `, [CentroCapacitacionSedeDescripcion.trim(), CentroCapacitacionId, CentroCapacitacionSedeId]);

        isNewOrEdit = false

      }else{
        // is new
        isNewOrEdit = true

       maxSedeId = await queryRunner.query(`
        SELECT ISNULL(MAX(CentroCapacitacionSedeId), 0) + 1 AS maxSedeId
        FROM CentroCapacitacionSede
        WHERE CentroCapacitacionId = @0
      `, [CentroCapacitacionId]);
 

      await queryRunner.query(`
        INSERT INTO CentroCapacitacionSede 
        (CentroCapacitacionSedeDescripcion, CentroCapacitacionId,CentroCapacitacionSedeId)
        VALUES (@0, @1, @2)
      `, [CentroCapacitacionSedeDescripcion.trim(), CentroCapacitacionId, maxSedeId?.length > 0 ? maxSedeId[0]?.maxSedeId : CentroCapacitacionSedeId]);


      await queryRunner.query(`UPDATE CentroCapacitacion SET CentroCapacitacionSedeUltNro = @0 WHERE CentroCapacitacionId = @1`, [maxSedeId?.length > 0 ? maxSedeId[0]?.maxSedeId : CentroCapacitacionSedeId, CentroCapacitacionId]);
      
      } 

      const value = CentroCapacitacionSedeId > 0 ? CentroCapacitacionSedeId :  maxSedeId[0]?.maxSedeId 

      result = await queryRunner.query(`
        SELECT * FROM CentroCapacitacionSede 
       WHERE CentroCapacitacionId = @0 AND CentroCapacitacionSedeId = @1
      `, [CentroCapacitacionId, value]);

      await queryRunner.commitTransaction();
      this.jsonRes({ list: result[0] }, res, (!isNewOrEdit) ? `se Actualizó con exito el registro` : `se Agregó con exito el registro`);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }

  }

  async validateFormInstituciones(CentroCapacitacionCuit:any, CentroCapacitacionRazonSocial:any, CentroCapacitacionInactivo:any) {
    const fieldErrors:any[] = []

    if (!CentroCapacitacionCuit) {
      fieldErrors.push({ fieldTree: `CentroCapacitacionCuit`, kind: 'server', message: 'Código es obligatorio.' })
    }
    if (!CentroCapacitacionRazonSocial) {
      fieldErrors.push({ fieldTree: `CentroCapacitacionRazonSocial`, kind: 'server', message: 'Razón Social es obligatorio.' })
    }

    if (fieldErrors.length > 0)
      throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })
    
  }

  async deleteSede(req: any, res: Response, next: NextFunction) {

    let CentroCapacitacionId = req.query[0]
    let CentroCapacitacionSedeId = req.query[1]
    const queryRunner = await getConnection(res.locals.userName)
    
    await queryRunner.startTransaction()
    try {

        if (CentroCapacitacionId ==0 && CentroCapacitacionSedeId == 0) {
            throw new ClientException(`Error al borrar la sede.`)
        }

        await queryRunner.query(`DELETE FROM CentroCapacitacionSede 
          WHERE CentroCapacitacionId = @0 AND CentroCapacitacionSedeId = @1`, [CentroCapacitacionId, CentroCapacitacionSedeId])

        await queryRunner.commitTransaction()
        return this.jsonRes("", res, "Borrado Exitoso")
    } catch (error) {
        await this.rollbackTransaction(queryRunner)
        return next(error)
    }finally {
      await queryRunner.release()
    }
    
  
  }

  async setInstitucion(req: any, res: Response, next: NextFunction) {

    let { CentroCapacitacionId, CentroCapacitacionCuit, CentroCapacitacionRazonSocial, CentroCapacitacionInactivo,CentroCapacitacionIdForEdit } 
    = req.body

    let result = []
    const usuario = res.locals.userName;
    const ip = this.getRemoteAddress(req);

    CentroCapacitacionInactivo = CentroCapacitacionInactivo ? CentroCapacitacionInactivo : false

    const queryRunner = await getConnection(res.locals.userName)

    try {
      await queryRunner.startTransaction();

      await this.validateFormInstituciones(CentroCapacitacionCuit, CentroCapacitacionRazonSocial, CentroCapacitacionInactivo)
   
      if(CentroCapacitacionId > 0){
        // is edit

        await queryRunner.query(`
          UPDATE CentroCapacitacion SET
            CentroCapacitacionCuit = @0,
            CentroCapacitacionRazonSocial = @1,
            CentroCapacitacionInactivo = @2,
            AudFechaMod = @4,
            AudIpMod = @5,
            AudUsuarioMod = @6
          WHERE CentroCapacitacionId = @3
        `, [
          CentroCapacitacionCuit,
          CentroCapacitacionRazonSocial, 
          CentroCapacitacionInactivo,
          CentroCapacitacionId,
          new Date(),
          ip,
          usuario
        ]);

      }else{
        // is new


      await queryRunner.query(`
        INSERT INTO CentroCapacitacion (
          CentroCapacitacionCuit,
          CentroCapacitacionRazonSocial,
          CentroCapacitacionInactivo,
          CentroCapacitacionSedeUltNro,
          AudFechaIng, AudIpIng, AudUsuarioIng,
          AudFechaMod, AudIpMod, AudUsuarioMod
        ) VALUES (
          @0, @1, @2, @3, @4, @5, @6, @4, @5, @6
        )`, [
          CentroCapacitacionCuit,
          CentroCapacitacionRazonSocial, 
          CentroCapacitacionInactivo,
          null,
          new Date(),
          ip,
          usuario
        ]);
      
      }

      await queryRunner.commitTransaction();
      this.jsonRes({ list: result }, res, (CentroCapacitacionId > 0) ? `se Actualizó con exito el registro` : `se Agregó con exito el registro`);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }

  }

  // Datos de auditoría (alta / última modificación), para el botón de auditoría del drawer
  async getInstitucionAuditoria(req: any, res: Response, next: NextFunction) {
    const CentroCapacitacionId = Number(req.params.CentroCapacitacionId)
    if (!CentroCapacitacionId) return this.jsonRes(null, res)

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const auditoria = await queryRunner.query(
        `SELECT 
          cencap.CentroCapacitacionId
          , cencap.AudFechaIng
          , cencap.AudUsuarioIng
          , cencap.AudIpIng
          , cencap.AudFechaMod
          , cencap.AudUsuarioMod
          , cencap.AudIpMod
        FROM CentroCapacitacion cencap
        WHERE cencap.CentroCapacitacionId = @0`, [CentroCapacitacionId]
      )

      return this.jsonRes(auditoria, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }
}