import type { NextFunction, Response } from "express";
import { BaseController, ClientException } from "./base.controller.ts";
import { getConnection } from "../data-source.ts";
import { filtrosToSql, isOptions, orderToSQL } from "../impuestos-afip/filtros-utils/filtros.ts";



const columnsCursos: any[] = [
  {
    id: 'id', name: 'Id', field: 'id',
    fieldName: "",
    type: 'number',
    searchType: "number",
    sortable: true,
    hidden: true,
    searchHidden: true,
    // maxWidth: 50,
    // minWidth: 10,
  },
  {
    id: 'Codigo', name: 'Codigo', field: 'CursoHabilitacionCodigo',
    fieldName: 'cur.CursoHabilitacionCodigo',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'Descripcion', name: 'Descripción', field: 'CursoHabilitacionDescripcion',
    fieldName: 'cur.CursoHabilitacionDescripcion',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: true,
  },
  {
    name: "Curso ",
    type: "string",
    id: "CursoHabilitacionId",
    field: "CursoHabilitacionId",
    fieldName: "cur.CursoHabilitacionId",
    searchComponent: "inputForCursoSearch",
    sortable: true,
    searchHidden: false,
    hidden: true,
  },
  {
    id: 'CantidadHoras',
    name: 'Cantidad Horas',
    field: 'CursoHabilitacionCantidadHoras',
    fieldName: 'cur.CursoHabilitacionCantidadHoras',
    type: 'varchar',
    searchType: 'varchar',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'VigenciaD',
    name: 'Vigencia (D)',
    field: 'CursoHabilitacionVigencia',
    fieldName: 'cur.CursoHabilitacionVigencia',
    type: 'number',
    searchType: 'number',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'Modalidad',
    name: 'Modalidad',
    field: 'ModalidadCursoModalidad',
    fieldName: 'modcur.ModalidadCursoModalidad',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: true,
  },
  {
    name: "Modalidad",
    type: "string",
    id: "ModalidadCursoCodigo",
    field: "ModalidadCursoCodigo",
    fieldName: "modcur.ModalidadCursoCodigo",
    searchComponent: "inputForModalidadCursoSearch",
    sortable: true,
    searchHidden: false,
    hidden: true,
  },
]

const columnsCursosHistory: any[] = [
  {
    id: 'id', name: 'Id', field: 'id',
    fieldName: "",
    type: 'number',
    searchType: "number",
    sortable: true,
    hidden: true,
    searchHidden: true,
    // maxWidth: 50,
    // minWidth: 10,
  },
  {
    id: 'Codigo', name: 'Codigo', field: 'CursoHabilitacionCodigo',
    fieldName: 'cur.CursoHabilitacionCodigo',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'Descripcion', name: 'Descripción', field: 'CursoHabilitacionDescripcion',
    fieldName: 'cur.CursoHabilitacionDescripcion',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'CantidadHoras',
    name: 'Cantidad Horas',
    field: 'CursoHabilitacionCantidadHoras',
    fieldName: 'cur.CursoHabilitacionCantidadHoras',
    type: 'number',
    searchType: 'number',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'VigenciaD',
    name: 'Vigencia (D)',
    field: 'CursoHabilitacionVigencia',
    fieldName: 'cur.CursoHabilitacionVigencia',
    type: 'number',
    searchType: 'number',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'Modalidad',
    name: 'Modalidad',
    field: 'ModalidadCursoModalidad',
    fieldName: 'modcur.ModalidadCursoModalidad',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'CentroCapacitacionRazonSocial',
    name: 'Centro de Capacitación',
    field: 'CentroCapacitacionRazonSocial',
    fieldName: 'cencap.CentroCapacitacionRazonSocial',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'CentroCapacitacionSedeDescripcion',
    name: 'Sede de Capacitación',
    field: 'CentroCapacitacionSedeDescripcion',
    fieldName: 'sede.CentroCapacitacionSedeDescripcion',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: 'CursoHabilitacionInstructor',
    name: 'Instructor',
    field: 'CursoHabilitacionInstructor',
    fieldName: 'cur.CursoHabilitacionInstructor',
    type: 'string',
    searchType: 'string',
    sortable: true,
    hidden: false,
    searchHidden: false,
  },

]


export class CursoController extends BaseController {

  async search(req: any, res: Response, next: NextFunction) {

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const Curso = await queryRunner.query(
        `SELECT CursoHabilitacionId
		    ,CONCAT(TRIM(CursoHabilitacionDescripcion), ' (',ISNULL(CursoHabilitacionCodigo,CursoHabilitacionId), ')') AS CursoHabilitacionDesCod
        FROM CursoHabilitacion WHERE ISNULL(CursoHabilitacionInactivo, 0) = 0`)
      return this.jsonRes(Curso, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release();
    }

  }

  async searchId(req: any, res: Response, next: NextFunction) {
    const { id } = req.params
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const Curso = await queryRunner.query(`SELECT CursoHabilitacionId,CursoHabilitacionDescripcion FROM CursoHabilitacion WHERE CursoHabilitacionId = ${id}`)
      return this.jsonRes(Curso, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release();
    }
  }


  async getCursosColumns(req: any, res: Response, next: NextFunction) {
    return this.jsonRes(columnsCursos, res)
  }

  async getCursosColumnsHistory(req: any, res: Response, next: NextFunction) {
    return this.jsonRes(columnsCursosHistory, res)
  }

  async list(req: any, res: Response, next: NextFunction) {


    //const filterSql = filtrosToSql(req.body.filters["options"].filtros, listaColumnas)

    const filterSql = filtrosToSql(req.body.options.filtros, columnsCursos);
    const orderBy = orderToSQL(req.body.options.sort)

    //const orderBy = orderToSQL(req.body.options.sort)
    const queryRunner = await getConnection(res.locals.userName);
    const fechaActual = new Date()
    const anio = fechaActual.getFullYear()
    const mes = fechaActual.getMonth() + 1

    try {
      const cursos = await queryRunner.query(
        `SELECT 
        ROW_NUMBER() OVER (ORDER BY cur.CursoHabilitacionId) as id
        ,cur.CursoHabilitacionId
        , cur.CursoHabilitacionDescripcion
        ,cur.CursoHabilitacionCodigo
        , cur.CursoHabilitacionCantidadHoras
        , cur.CursoHabilitacionInstructor
        , cur.CursoHabilitacionVigencia
        ,cencap.CentroCapacitacionRazonSocial
        ,sede.CentroCapacitacionSedeDescripcion

        ,modcur.ModalidadCursoCodigo
        ,modcur.ModalidadCursoModalidad

        ,cencap.CentroCapacitacionId
        ,cencap.CentroCapacitacionRazonSocial

        ,sede.CentroCapacitacionSedeId
        ,sede.CentroCapacitacionSedeDescripcion

        FROM CursoHabilitacion cur

        LEFT JOIN ModalidadCurso modcur ON modcur.ModalidadCursoCodigo=cur.ModalidadCursoCodigo
        LEFT JOIN CentroCapacitacionSede sede ON sede.CentroCapacitacionId=cur.CursoHabilitacionCentroCapacitacionId AND sede.CentroCapacitacionSedeId=cur.CursoHabilitacionCentroCapacitacionSedeId

        LEFT JOIN CentroCapacitacion cencap ON cencap.CentroCapacitacionId=sede.CentroCapacitacionId
        WHERE ISNULL(cur.CursoHabilitacionInactivo, 0)= 0 and ${filterSql} ${orderBy}`
      )

      this.jsonRes(
        {
          total: cursos.length,
          list: cursos,
        },
        res
      );

    } catch (error) {
      return next(error)
    }finally {
            await queryRunner.release();
        }

  }

  async listHistory(req: any, res: Response, next: NextFunction) {

    const { CursoHabilitacionId, CentroCapacitacionSedeId } = req.body

    const queryRunner = await getConnection(res.locals.userName);

    try {
      const cursos = await queryRunner.query(
        `SELECT 
           ROW_NUMBER() OVER (ORDER BY cur.CursoHabilitacionId) AS id
        ,cur.CursoHabilitacionId
        , TRIM(cur.CursoHabilitacionDescripcion) AS CursoHabilitacionDescripcion
        ,cur.CursoHabilitacionCodigo
        , TRIM(cur.CursoHabilitacionCantidadHoras) AS CursoHabilitacionCantidadHoras
        , cur.CursoHabilitacionInstructor
        , cur.CursoHabilitacionVigencia
        ,cencap.CentroCapacitacionRazonSocial
        ,sede.CentroCapacitacionSedeDescripcion

        ,modcur.ModalidadCursoCodigo
        ,modcur.ModalidadCursoModalidad

        ,cencap.CentroCapacitacionId


        ,sede.CentroCapacitacionSedeId


        FROM CursoHabilitacion cur

        LEFT JOIN ModalidadCurso modcur ON modcur.ModalidadCursoCodigo=cur.ModalidadCursoCodigo
        LEFT JOIN CentroCapacitacionSede sede ON sede.CentroCapacitacionId=cur.CursoHabilitacionCentroCapacitacionId AND sede.CentroCapacitacionSedeId=cur.CursoHabilitacionCentroCapacitacionSedeId

        LEFT JOIN CentroCapacitacion cencap ON cencap.CentroCapacitacionId=sede.CentroCapacitacionId
    WHERE cur.CursoHabilitacionId = ${CursoHabilitacionId} 

    `
      )

      //    ${CentroCapacitacionSedeId ? `AND sede.CentroCapacitacionSedeId = ${CentroCapacitacionSedeId}` : ''}

      this.jsonRes(
        {
          total: cursos.length,
          list: cursos,
        },
        res
      );

    } catch (error) {
      return next(error)
    }finally {
            await queryRunner.release();
        }

  }


  async searchModalidadCurso(req: any, res: Response, next: NextFunction) {

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const Curso = await queryRunner.query(`SELECT ModalidadCursoCodigo, ModalidadCursoModalidad FROM ModalidadCurso`)
      return this.jsonRes(Curso, res);
    } catch (error) {
      return next(error)
    } finally {
            await queryRunner.release();
        }

  }

  async searchModalidadCursoId(req: any, res: Response, next: NextFunction) {
    const { id } = req.params
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const Curso = await queryRunner.query(`SELECT ModalidadCursoCodigo, ModalidadCursoModalidad FROM ModalidadCurso WHERE ModalidadCursoCodigo = @0`, [id])
      return this.jsonRes(Curso, res);
    } catch (error) {
      return next(error)
    } finally {
            await queryRunner.release();
        }
  }


  async setCurso(req: any, res: Response, next: NextFunction) {

    let {
      CursoHabilitacionCodigo, CursoHabilitacionId, CursoHabilitacionDescripcion, CursoHabilitacionCantidadHoras,
      CursoHabilitacionVigencia, ModalidadCursoCodigo, CursoHabilitacionInstructor,
      CentroCapacitacionId, CentroCapacitacionSedeId, CursoHabilitacionIdForEdit
    } = req.body

    let result = []
    const usuario = res.locals.userName;
    const ip = this.getRemoteAddress(req);

    const queryRunner = await getConnection(res.locals.userName)
    try {
      await queryRunner.startTransaction();

      await this.validateFormCursos(req.body)


      if (CursoHabilitacionIdForEdit > 0) {
        // is edit

        await queryRunner.query(`
          UPDATE CursoHabilitacion SET
            CursoHabilitacionDescripcion = @0,
            CursoHabilitacionCodigo = @1,
            CursoHabilitacionCantidadHoras = @2,
            CursoHabilitacionInstructor = @3,
            CursoHabilitacionVigencia = @4,
            ModalidadCursoCodigo = @5,
            CursoHabilitacionCentroCapacitacionId = @6,
            CursoHabilitacionCentroCapacitacionSedeId = @7,
            AudFechaMod = @8,
            AudIpMod = @9,
            AudUsuarioMod = @10
          WHERE CursoHabilitacionId = @11
        `, [
          CursoHabilitacionDescripcion,
          CursoHabilitacionCodigo,
          CursoHabilitacionCantidadHoras,
          CursoHabilitacionInstructor,
          CursoHabilitacionVigencia,
          ModalidadCursoCodigo,
          CentroCapacitacionId,
          CentroCapacitacionSedeId,
          new Date(),
          ip,
          usuario,
          CursoHabilitacionIdForEdit
        ]);

      } else {
        // is new

        const existCursoHabilitacion = await queryRunner.query(`SELECT CursoHabilitacionId FROM CursoHabilitacion WHERE CursoHabilitacionCodigo = @0`, [CursoHabilitacionCodigo])

        if (existCursoHabilitacion.length > 0) {
          throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors: [{ fieldTree: `CursoHabilitacionCodigo`, kind: 'server', message: `El código ya existe.` }] })
          // throw new ClientException(`El código ${CursoHabilitacionCodigo} ya existe.`)
        }

        await queryRunner.query(`
        INSERT INTO CursoHabilitacion (
           CursoHabilitacionDescripcion,
           CursoHabilitacionInactivo,
           CursoHabilitacionCodigo,
           CursoHabilitacionDescripcion2,
           CursoHabilitacionCantidadHoras,
           CursoHabilitacionInstructor,
           CursoHabilitacionVigencia,
           ModalidadCursoCodigo,
           CursoHabilitacionCentroCapacitacionId,
           CursoHabilitacionCentroCapacitacionSedeId,
           AudFechaIng, AudIpIng, AudUsuarioIng,
           AudFechaMod, AudIpMod, AudUsuarioMod
        ) VALUES (
           @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @10, @11, @12
        )`, [
          CursoHabilitacionDescripcion,
          null, // CursoHabilitacionInactivo
          CursoHabilitacionCodigo,
          '-', // CursoHabilitacionDescripcion2
          CursoHabilitacionCantidadHoras,
          CursoHabilitacionInstructor,
          CursoHabilitacionVigencia,
          ModalidadCursoCodigo,
          CentroCapacitacionId,
          CentroCapacitacionSedeId,
          new Date(),
          ip,
          usuario,
        ]);

        result = await queryRunner.query(`SELECT CursoHabilitacionId FROM CursoHabilitacion WHERE CursoHabilitacionCodigo = @0`, [CursoHabilitacionCodigo])


      }

      await queryRunner.commitTransaction();
      this.jsonRes({ list: result }, res, (CursoHabilitacionIdForEdit > 0) ? `se Actualizó con exito el registro` : `se Agregó con exito el registro`);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }

  }

  async validateFormCursos(req: any) {
    const fieldErrors:any[] = []

    const { CursoHabilitacionCodigo, CursoHabilitacionId, CursoHabilitacionDescripcion, CursoHabilitacionCantidadHoras,
      CursoHabilitacionVigencia, ModalidadCursoCodigo, CursoHabilitacionInstructor,
      CentroCapacitacionId, CentroCapacitacionSedeId } = req

    // if (!CursoHabilitacionCodigo) {
    //   fieldErrors.push({ fieldTree: `CursoHabilitacionCodigo`, kind: 'server', message: 'Código es obligatorio.' })
    // }
    if (!CursoHabilitacionDescripcion) {
      fieldErrors.push({ fieldTree: `CursoHabilitacionDescripcion`, kind: 'server', message: 'Descripcion es obligatorio.' })
    }
    // if (!CursoHabilitacionCantidadHoras || CursoHabilitacionCantidadHoras <= 0) {
    //   fieldErrors.push({ fieldTree: `CursoHabilitacionCantidadHoras`, kind: 'server', message: 'Cantidad de Horas es obligatorio y debe ser mayor a 0.' })
    // }
    if (!CursoHabilitacionVigencia || CursoHabilitacionVigencia <= 0) {
      fieldErrors.push({ fieldTree: `CursoHabilitacionVigencia`, kind: 'server', message: 'Vigencia es obligatorio.' })
    }
    if (!ModalidadCursoCodigo) {
      fieldErrors.push({ fieldTree: `ModalidadCursoCodigo`, kind: 'server', message: 'Modalidad es obligatorio.' })
    }
    // if (!CursoHabilitacionInstructor) {
    //   fieldErrors.push({ fieldTree: `CursoHabilitacionInstructor`, kind: 'server', message: 'Instructor es obligatorio.' })
    // }
    // if (!CentroCapacitacionId) {
    //   fieldErrors.push({ fieldTree: `CentroCapacitacionId`, kind: 'server', message: 'Centro de Capacitación es obligatorio.' })
    // }
    // if (!CentroCapacitacionSedeId) {
    //   fieldErrors.push({ fieldTree: `CentroCapacitacionSedeId`, kind: 'server', message: 'Sede del Centro de Capacitación es obligatorio.' })
    // }

    if (fieldErrors.length > 0)
      throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })
  }



  async deleteCurso(req: any, res: Response, next: NextFunction) {
    const { CursoHabilitacionId } = req.query
    const queryRunner = await getConnection(res.locals.userName)

    try {

      await queryRunner.startTransaction();

      await queryRunner.query(`DELETE FROM CursoHabilitacion WHERE CursoHabilitacionId = @0 `, [CursoHabilitacionId])

      await queryRunner.commitTransaction();
      this.jsonRes({}, res, 'Borrado Exitoso')
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Datos de auditoría (alta / última modificación), para el botón de auditoría del drawer
  async getCursoAuditoria(req: any, res: Response, next: NextFunction) {
    const CursoHabilitacionId = Number(req.params.CursoHabilitacionId)
    if (!CursoHabilitacionId) return this.jsonRes(null, res)

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const auditoria = await queryRunner.query(
        `SELECT 
          cur.CursoHabilitacionId
          ,cur.AudUsuarioIng
          ,cur.AudFechaIng
          ,cur.AudIpIng
          ,cur.AudUsuarioMod
          ,cur.AudFechaMod
          ,cur.AudIpMod
        FROM CursoHabilitacion cur
        WHERE cur.CursoHabilitacionId = @0`, [CursoHabilitacionId]
      )

      return this.jsonRes(auditoria, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }
}