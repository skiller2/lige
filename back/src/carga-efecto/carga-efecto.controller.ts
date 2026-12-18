import { BaseController, ClientException, ClientWarning } from "../controller/base.controller.ts";
import { getConnection } from "../data-source.ts";
import type { NextFunction, Request, Response } from "express";
import { filtrosToSql, getOptionsSINO } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Selections } from "../schemas/filtro.ts";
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

  async getAtributosOfEfectos(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const list = await queryRunner.query(`
        SELECT Parametros
        FROM ParametroGeneral
        WHERE ParametroGeneralCodigo = 'AEIND'
      `);
      
      this.jsonRes(list, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

}