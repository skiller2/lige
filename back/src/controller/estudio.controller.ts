import type { NextFunction, Response } from "express";
import { BaseController, ClientException } from "./base.controller.ts";
import { getConnection } from "../data-source.ts";
import { filtrosToSql, isOptions, orderToSQL } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Options } from "../schemas/filtro.ts";
import type { QueryRunner } from "typeorm";
import { FileUploadController } from "../controller/file-upload.controller.ts"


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
    name: "CUIT",
    type: "string",
    id: "PersonalCUITCUILCUIT",
    field: "PersonalCUITCUILCUIT",
    fieldName: "cuit.PersonalCUITCUILCUIT",
    sortable: true,
    hidden: false,
    searchHidden: true
  },
  {
    name: "Apellido Nombre",
    type: "string",
    id: "ApellidoNombre",
    field: "ApellidoNombre",
    fieldName: "CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre))",
    sortable: true,
    hidden: false,
    searchHidden: true
  },
  {
    name: "Apellido Nombre ",
    type: "number",
    id: "PersonalId",
    field: "PersonalId",
    fieldName: "perest.PersonalId",
    searchComponent: "inputForPersonalSearch",
    sortable: true,
    searchHidden: false,
    hidden: true,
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
    id: "SituacionRevistaDescripcion",
    name: "Situación Revista",
    field: "SituacionRevistaDescripcion",
    type: "string",
    fieldName: "sitrev.SituacionRevistaDescripcion",
    searchType: "string",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    name: "Tipo",
    type: "string",
    id: "TipoEstudioDescripcionCom",
    field: "TipoEstudioDescripcionCom",
    fieldName: "TipoEstudioDescripcionCom",
    sortable: true,
    hidden: false,
    searchHidden: true
  },
  {
    name: "Tipo De Estudio",
    type: "number",
    id: "TipoEstudioId",
    field: "TipoEstudioId",
    fieldName: "perest.TipoEstudioId",
    searchComponent: "inputForNivelEstudioSearch",
    sortable: true,
    searchHidden: false,
    hidden: true,
  },
  {
    name: "Título",
    type: "string",
    id: "PersonalEstudioTitulo",
    field: "PersonalEstudioTitulo",
    fieldName: "perest.PersonalEstudioTitulo",
    sortable: true,
    hidden: false,
    searchHidden: true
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
    name: "Fecha Otorgado",
    type: "date",
    id: "PersonalEstudioOtorgado",
    field: "PersonalEstudioOtorgado",
    fieldName: "perest.PersonalEstudioOtorgado",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
  {
    name: "Hasta",
    type: "date",
    id: "PersonalEstudioHasta",
    field: "PersonalEstudioHasta",
    fieldName: "perest.PersonalEstudioHasta",
    searchComponent: "inputForFechaSearch",
    sortable: true,
    searchHidden: false,
    hidden: false,
  }
];

export class EstudioController extends BaseController {
  private async geEstadosEstudioQuery(queryRunner: any) {
    return await queryRunner.query(`
            SELECT est.EstadoEstudioId value, TRIM(est.EstadoEstudioDescripcion) label
            FROM EstadoEstudio est`)
  }

  async geEstadosEstudio(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await this.geEstadosEstudioQuery(queryRunner)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    }finally {
            await queryRunner.release()
        }
  }

  private async getTiposEstudioQuery(queryRunner: any) {
    return await queryRunner.query(`
            SELECT tipo.TipoEstudioId value, TRIM(tipo.TipoEstudioDescripcion) label
            FROM TipoEstudio tipo`)
  }

  async getTiposEstudio(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const options = await this.getTiposEstudioQuery(queryRunner)

      this.jsonRes(options, res);
    } catch (error) {
      return next(error)
    }finally {
            await queryRunner.release()
        }
  }


  async getGridCols(req, res) {
    this.jsonRes(listaColumnas, res);
  }


  async list(req: any, res: Response, next: NextFunction) {

    const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };
    const filterSql = filtrosToSql(options.filtros, listaColumnas);
    const orderBy = orderToSQL(options.sort);

    const queryRunner = await getConnection(res.locals.userName);

    try {
      const objetivos = await queryRunner.query(
        `SELECT 
          ROW_NUMBER() OVER (ORDER BY perest.PersonalEstudioId) as id,
          CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre)) AS ApellidoNombre
          ,cuit.PersonalCUITCUILCUIT,

		  sitrev.PersonalSituacionRevistaSituacionId,
            sitrev.SituacionRevistaDescripcion,
            sitrev.PersonalSituacionRevistaDesde,
			sitrev.sitRevCom
          ,perest.PersonalEstudioId
          ,perest.PersonalId
          ,perest.TipoEstudioId
          ,TRIM(perest.PersonalEstudioTitulo) as PersonalEstudioTitulo
          ,perest.PersonalEstudioOtorgado
          ,perest.PersonalEstudioHasta
          ,tipest.TipoEstudioDescripcion
		  , CASE WHEN cur.CursoHabilitacionId IS NOT NULL THEN CONCAT(TRIM(tipest.TipoEstudioDescripcion), ' - ', ISNULL(cur.CursoHabilitacionDescripcion,''))
				ELSE tipest.TipoEstudioDescripcion END AS TipoEstudioDescripcionCom
          ,cur.CursoHabilitacionId,
		  suc.SucursalId , TRIM(suc.SucursalDescripcion) AS SucursalDescripcion,
		  
		1

        FROM PersonalEstudio perest

        LEFT JOIN TipoEstudio tipest ON tipest.TipoEstudioId=perest.TipoEstudioId
        LEFT JOIN Personal per ON per.PersonalId=perest.PersonalId
        LEFT JOIN CursoHabilitacion cur ON cur.CursoHabilitacionId=perest.PersonalEstudioCursoId
        LEFT JOIN ModalidadCurso modcur ON modcur.ModalidadCursoCodigo=cur.ModalidadCursoCodigo

        LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId 
                AND cuit.PersonalCUITCUILId = (
                    SELECT MAX(cuitmax.PersonalCUITCUILId) 
                    FROM PersonalCUITCUIL cuitmax 
                    WHERE cuitmax.PersonalId = per.PersonalId
                )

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
			  LEFT JOIN PersonalSucursalPrincipal sucper ON sucper.PersonalId = per.PersonalId AND sucper.PersonalSucursalPrincipalId = (SELECT MAX(a.PersonalSucursalPrincipalId) PersonalSucursalPrincipalId FROM PersonalSucursalPrincipal a WHERE a.PersonalId = per.PersonalId)
        LEFT JOIN Sucursal suc ON suc.SucursalId=sucper.PersonalSucursalPrincipalSucursalId
        WHERE ${filterSql} ${orderBy}`
      )

      this.jsonRes(
        {
          total: objetivos.length,
          list: objetivos,
        },
        res
      );

    } catch (error) {
      return next(error)
    }finally {
            await queryRunner.release()
        }

  }

  async search(req: any, res: Response, next: NextFunction) {

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const TipoEstudio = await queryRunner.query(`SELECT TipoEstudioId, TipoEstudioDescripcion FROM TipoEstudio `)

      return this.jsonRes(TipoEstudio, res);
    } catch (error) {
      return next(error)
    } finally {
            await queryRunner.release()
        }


  }

  async searchId(req: any, res: Response, next: NextFunction) {

    const { id } = req.params
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const CursoHabilitacion = await queryRunner.query(`SELECT TipoEstudioId, TipoEstudioDescripcion FROM TipoEstudio Where TipoEstudioId = ${id}`)

      return this.jsonRes(CursoHabilitacion, res);
    } catch (error) {
      return next(error)
    } finally {
            await queryRunner.release()
        }


  }



  async setEstudio(req: any, res: Response, next: NextFunction) {
    let {
      PersonalId,
      TipoEstudioId, // Primario secundario, terciario, universitario, curso
      CursoHabilitacionId, // tipo de curso
      PersonalEstudioTitulo, //titulo otorgado
      PersonalEstudioOtorgado, // fecha desde
      PersonalIdForEdit,
      PersonalEstudioId,
      PersonalEstudioPagina1Id // Para el archivo 
    } = req.body

    let result = []


    let resultFile = null
    const usuario = res.locals.userName
    const ip = this.getRemoteAddress(req)

    const queryRunner = await getConnection(res.locals.userName)

    try {
      await queryRunner.startTransaction();

      await this.validateFormEstudio(req.body)

      const EstadoEstudioId = 2
      let PersonalEstudioHasta = null
      PersonalEstudioOtorgado = new Date(new Date(PersonalEstudioOtorgado).setHours(0, 0, 0, 0))

      // Curso de habilitacion: el titulo sale del curso y se calcula la fecha hasta
      if (TipoEstudioId == 8) {

        const CursoHabilitacionQuery = await queryRunner.query(`
          SELECT CursoHabilitacionDescripcion, CursoHabilitacionVigencia FROM CursoHabilitacion
          WHERE CursoHabilitacionId = @0
        `, [CursoHabilitacionId])
        PersonalEstudioTitulo = CursoHabilitacionQuery[0].CursoHabilitacionDescripcion
        const CursoHabilitacionVigencia = CursoHabilitacionQuery[0].CursoHabilitacionVigencia

        if (CursoHabilitacionVigencia) {
          let fechaTemp = new Date(new Date(PersonalEstudioOtorgado).getTime() + (CursoHabilitacionVigencia * 24 * 60 * 60 * 1000))
          PersonalEstudioHasta = new Date(fechaTemp.getFullYear(), fechaTemp.getMonth(), fechaTemp.getDate(), 0, 0, 0, 0)
        }

      }
      let PersonalEstudioCursoId = CursoHabilitacionId == '' ? null : CursoHabilitacionId
      if (PersonalIdForEdit > 0) {
        // is edit
        await queryRunner.query(`
          UPDATE PersonalEstudio SET
            TipoEstudioId = @2,
            PersonalEstudioTitulo = @3,
            PersonalEstudioCursoId = @4,
            PersonalEstudioOtorgado = @5,
            PersonalEstudioHasta = @6,
            AudFechaMod = @7,
            AudUsuarioMod = @8,
            AudIpMod = @9
          WHERE PersonalId = @0 AND PersonalEstudioId = @1
          `, [
            PersonalId,
            PersonalEstudioId,
            TipoEstudioId,
            PersonalEstudioTitulo,
            PersonalEstudioCursoId,
            PersonalEstudioOtorgado,
            PersonalEstudioHasta,
            new Date(),
            usuario,
            ip
          ]);

      } else {
        // is new

        PersonalEstudioId = await queryRunner.query(`SELECT MAX(pe.PersonalEstudioId) as PersonalEstudioId FROM  PersonalEstudio pe WHERE PersonalId = @0`, [PersonalId])

        if (PersonalEstudioId[0].PersonalEstudioId)
          PersonalEstudioId = PersonalEstudioId[0].PersonalEstudioId + 1
        else
          PersonalEstudioId = 1


        await queryRunner.query(`
        INSERT INTO PersonalEstudio (
          PersonalId,
          PersonalEstudioId,
          TipoEstudioId,
          EstadoEstudioId,
          PersonalEstudioTitulo,
          PersonalEstudioCursoId,
          PersonalEstudioOtorgado,
          PersonalEstudioHasta,
          AudFechaIng,
          AudUsuarioIng,
          AudIpIng,
          AudFechaMod,
          AudUsuarioMod,
          AudIpMod
        ) VALUES (
          @0,@1,@2,@3,@4,@5,@6,@7,@8,@9,@10,@8,@9,@10
        )`, [
          PersonalId,
          PersonalEstudioId,
          TipoEstudioId,
          EstadoEstudioId,
          PersonalEstudioTitulo,
          PersonalEstudioCursoId,
          PersonalEstudioOtorgado,
          PersonalEstudioHasta,
          new Date(),
          usuario,
          ip
        ]);

        await queryRunner.query(`
          UPDATE Personal SET PersonalEstudioUltNro = @1 WHERE PersonalId = @0`, [PersonalId, PersonalEstudioId])

      }

      if (req.body.files?.length > 0) {
        // hacer for para cada archivo
        for (const file of req.body.files) {

          let fec_doc_ven = file.fec_doc_ven ? file.fec_doc_ven : PersonalEstudioHasta
          let DocumentoClienteId =  null
          resultFile = await FileUploadController.handleDOCUpload(
            PersonalId, 
            null, 
            file.cliente_id, 
            file.id, 
            new Date(), 
            fec_doc_ven, 
            file.den_documento,
            null, null,             
            file, 
            usuario,
            ip,
            queryRunner,
            DocumentoClienteId)

         
          let PersonalEstudioPagina1Id = resultFile.doc_id 
  
          await queryRunner.query(`UPDATE PersonalEstudio SET PersonalEstudioPagina1Id = @0 WHERE PersonalId = @1 AND PersonalEstudioId = @2`,
             [PersonalEstudioPagina1Id, PersonalId, PersonalEstudioId])
          }
        
      }

      result = await queryRunner.query(`SELECT PersonalId,PersonalEstudioId,TipoEstudioId,EstadoEstudioId,PersonalEstudioPagina1Id FROM PersonalEstudio
        WHERE PersonalId = @0 AND PersonalEstudioId = @1`, [PersonalId, PersonalEstudioId])

      if (resultFile) {
        result[0].files = resultFile.ArchivosAnteriores;
      }

      await queryRunner.commitTransaction();
      this.jsonRes({ list: result[0] }, res, (PersonalIdForEdit > 0) ? `se Actualizó con exito el registro` : `se Agregó con exito el registro`);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }

  }

  async validateFormEstudio(params: any) {
    const fieldErrors:any[] = []

    if (!params.PersonalId) {
      fieldErrors.push({ fieldTree: `PersonalId`, kind: 'server', message: 'Persona es obligatorio.' })
    }
    // En edición no se permite cambiar la persona del estudio
    if (params.PersonalIdForEdit > 0 && params.PersonalIdForEdit != params.PersonalId) {
      fieldErrors.push({ fieldTree: `PersonalId`, kind: 'server', message: 'No se puede cambiar la persona de un estudio existente.' })
    }
    if (!params.TipoEstudioId) {
      fieldErrors.push({ fieldTree: `TipoEstudioId`, kind: 'server', message: 'Nivel de Estudio es obligatorio.' })
    }
    if (!params.PersonalEstudioOtorgado) {
      fieldErrors.push({ fieldTree: `PersonalEstudioOtorgado`, kind: 'server', message: 'Fecha Otorgado es obligatoria.' })
    }


    if (params.TipoEstudioId == 8) {
      if (!params.CursoHabilitacionId) {
        fieldErrors.push({ fieldTree: `CursoHabilitacionId`, kind: 'server', message: 'Curso es obligatorio.' })
      }
    } else {
      if (!params.PersonalEstudioTitulo) {
        fieldErrors.push({ fieldTree: `PersonalEstudioTitulo`, kind: 'server', message: 'Título del Certificado es obligatorio.' })
      }
    }

    if(params.files.length == 0){
      fieldErrors.push({ fieldTree: `files`, kind: 'server', message: 'Debe subir al menos un archivo.' })
    }

    if(params.files.length > 1){
      fieldErrors.push({ fieldTree: `files`, kind: 'server', message: 'Debe subir un solo archivo.' })
    }

    if (fieldErrors.length > 0)
      throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })

  }

  async getEstudio(req: any, res: Response, next: NextFunction) {

    const { PersonalId, PersonalEstudioId } = req.params
    const queryRunner = await getConnection(res.locals.userName)

    try {

      let result = await queryRunner.query(`
        SELECT 
          PersonalId,
          PersonalEstudioId,
          TipoEstudioId,
          TRIM(PersonalEstudioTitulo) AS PersonalEstudioTitulo,
          PersonalEstudioCursoId AS CursoHabilitacionId,
          PersonalEstudioOtorgado,
          PersonalEstudioPagina1Id
        FROM PersonalEstudio
        WHERE PersonalId = @0 AND PersonalEstudioId = @1
      `, [PersonalId, PersonalEstudioId])
      this.jsonRes(result[0], res);
    } catch (error) {
      return next(error)
    }finally {
      await queryRunner.release()
    }

  }

  async deleteEstudio(req: any, res: Response, next: NextFunction) {
    const { PersonalId, PersonalEstudioId } = req.body
    const queryRunner = await getConnection(res.locals.userName)

    try {
      
      await queryRunner.startTransaction();

      const PersonalEstudioPagina1Id = await queryRunner.query(`SELECT PersonalEstudioPagina1Id FROM PersonalEstudio WHERE PersonalEstudioId = @0 AND PersonalId = @1`, [PersonalEstudioId, PersonalId])
   
      await queryRunner.query(`DELETE FROM PersonalEstudio  WHERE PersonalId = @0 AND PersonalEstudioId = @1`, [PersonalId, PersonalEstudioId])

      if(PersonalEstudioPagina1Id[0].PersonalEstudioPagina1Id) {
        await FileUploadController.deleteFile(PersonalEstudioPagina1Id[0].PersonalEstudioPagina1Id, 'Documento', queryRunner)
      }
      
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
  async getEstudioAuditoria(req: any, res: Response, next: NextFunction) {
    const PersonalId = Number(req.params.PersonalId)
    const PersonalEstudioId = Number(req.params.PersonalEstudioId)
    if (!PersonalId || !PersonalEstudioId) return this.jsonRes(null, res)

    const queryRunner = await getConnection(res.locals.userName);
    try {
      const auditoria = await queryRunner.query(`
      SELECT pe.PersonalEstudioId, pe.PersonalId
      , pe.AudUsuarioIng, pe.AudFechaIng, pe.AudIpIng
      , pe.AudUsuarioMod, pe.AudFechaMod, pe.AudIpMod
      FROM PersonalEstudio pe
      WHERE pe.PersonalEstudioId = @0 AND pe.PersonalId = @1
      `, [PersonalEstudioId, PersonalId])

      return this.jsonRes(auditoria, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

}