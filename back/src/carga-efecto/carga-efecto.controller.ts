import { BaseController, ClientException, ClientWarning } from "../controller/base.controller.ts";
import { getConnection } from "../data-source.ts";
import type { NextFunction, Request, Response } from "express";
import { filtrosToSql, getOptionsSINO } from "../impuestos-afip/filtros-utils/filtros.ts";
import { efectoController } from "../controller/controller.module.ts"
import { logger } from "../logger/logger.ts";

const efectoColumns: any[] = [
  {
    id: "id",
    name: "id",
    field: "id",
    fieldName: "stk.id",
    type: "number",
    sortable: false,
    hidden: true,
    searchHidden: true
  },
  {
    id: "EfectoDescripcion",
    name: "Efecto",
    field: "EfectoDescripcion",
    fieldName: "stk.EfectoDescripcion",
    type: "string",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
]

export class CargaEfectoController extends BaseController {

  async getGridCols(req, res) {
    this.jsonRes(efectoColumns, res);
  }
  
  async getCargaEfectoObjetivo(req: any, res: Response, next: NextFunction) {
    const ObjetivoId = req.params.ObjetivoId;
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const list = await queryRunner.query(`
        SELECT ROW_NUMBER() OVER (ORDER BY stk.EfectoDescripcion) as id,
          stk.EfectoDescripcion
        FROM StockReal stk
        WHERE ObjetivoId = @0 AND stk.StockStock > 0
        GROUP BY stk.EfectoDescripcion
      `, [ObjetivoId]);
      this.jsonRes(list, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async getAtributosByEfecto(req: any, res: Response, next: NextFunction) {
    const EfectoId = req.params.EfectoId;
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const list = await queryRunner.query(`
        SELECT Parametros
        FROM ParametroGeneral
        WHERE ParametroGeneralCodigo = 'AEIND'
      `);

      let result = []
      if (list.length) {
        const Parametros = JSON.parse(list[0].Parametros)
        const atributos = Parametros.find(ae => ae.efectoId == EfectoId)?.atributoIngresoId
        
        if (atributos) result = atributos
      }
      
      this.jsonRes(result, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  private async validarEfectoIndividualForm(
    queryRunner: any, efectoId: number | null, individualDescripcion: string, atributos: any[]
  ) {
    const fieldErrors: any[] = [];

    if (!efectoId) 
      fieldErrors.push({ fieldTree: `EfectoId`, kind: 'server', message: 'El Efecto es obligatorio' })

    if (individualDescripcion.length > 60)
      fieldErrors.push({ fieldTree: `EfectoDescripcion`, kind: 'server', message: `La descripción individual no puede superar los 60 caracteres (tiene ${individualDescripcion.length}).` })

    const efecto = await queryRunner.query(`SELECT EfectoId FROM Efecto WHERE EfectoId = @0`, [efectoId]);
    if (!efecto.length)
      fieldErrors.push({ fieldTree: `EfectoId`, kind: 'server', message: `No existe el efecto ${efectoId}.` })

    // Atributos de ingreso: ambas columnas son NOT NULL y el valor es CHAR(40).
    const atributosVistos = new Set<number>();
    for (const [idx, row] of atributos.entries()) {
      const nro = idx + 1;
      const atributoId = Number(row?.EfectoAtributoAtributoId) || null;
      const valor = String(row?.EfectoAtributoValorId ?? '').replace(/\s+/g, ' ').trim();

      if (!atributoId) {
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoAtributoId`, kind: 'server', message: `Atributo #${nro}: debe seleccionar el atributo.` })
        continue;
      }
      if (!valor) {
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoValorId`, kind: 'server', message: `Atributo #${nro}: debe ingresar el valor.` })
        continue;
      }
      if (valor.length > 40)
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoValorId`, kind: 'server', message: `Atributo #${nro}: el valor no puede superar los 40 caracteres (tiene ${valor.length}).` })
      if (atributosVistos.has(atributoId))
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoAtributoId`, kind: 'server', message: `Atributo #${nro}: el atributo está repetido.` })
        
      atributosVistos.add(atributoId);
    }

    // if (atributosVistos.size) {
    //   const existentes = await queryRunner.query(`
    //     SELECT AtributoIngresoId FROM AtributoIngreso WHERE AtributoIngresoId IN (${[...atributosVistos].join(',')})
    //   `);
    //   const validos = new Set(existentes.map((row: any) => Number(row.AtributoIngresoId)));
    //   for (const atributoId of atributosVistos)
    //     if (!validos.has(atributoId)) fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoAtributoId`, kind: 'server', message: `No existe el atributo de ingreso ${atributoId}.` })
    // }

    if (fieldErrors.length)
      throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })
  }

  async addEfectoIndividual(req: any, res: Response, next: NextFunction) {
    const EfectoId = req.body.EfectoId;
    const EfectoDescripcion = req.body.EfectoDescripcion;
    const atributos = req.body.atributos;
    const  ObjetivoId = req.body.ObjetivoId;
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const usuario = res.locals.userName;
      const ip = this.getRemoteAddress(req);
      const now = new Date();

      await efectoController.validarEfectoDuplicado(queryRunner, EfectoId, null)
      await this.validarEfectoIndividualForm(queryRunner, EfectoId, EfectoDescripcion, atributos)
      
      const maxInd = await queryRunner.query(`
        SELECT ISNULL(MAX(EfectoEfectoIndividualId), 0) AS MaxId
        FROM EfectoEfectoIndividual WHERE EfectoId = @0
      `, [EfectoId]);
      const individualId = Number(maxInd[0]?.MaxId ?? 0) + 1;

      // insertados los atributos.
      await queryRunner.query(`
        INSERT INTO EfectoEfectoIndividual
          (EfectoEfectoIndividualId, EfectoId, EfectoEfectoIndividualDescripcion, EfectoEfectoIndividualSuDescripcion,
           EfectoEfectoIndividualAtributoIngresoUltNro,
           AudFechaIng, AudUsuarioIng, AudIpIng, AudFechaMod, AudUsuarioMod, AudIpMod)
        VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @5, @6, @7)
      `, [individualId, EfectoId, EfectoDescripcion, EfectoDescripcion, 0, now, usuario, ip]);

      
      
      this.jsonRes({}, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

}