import { BaseController, ClientException, ClientWarning } from "../controller/base.controller.ts";
import { getConnection } from "../data-source.ts";
import type { NextFunction, Request, Response } from "express";
import { filtrosToSql, getOptionsSINO } from "../impuestos-afip/filtros-utils/filtros.ts";
import { efectoController } from "../controller/controller.module.ts"
import { movimientoStockController } from "../controller/controller.module.ts"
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
    queryRunner: any, efectoId: number | null, individualDescripcion: string, cantidad:number, atributos: any[]
  ) {
    const fieldErrors: any[] = [];

    if (!efectoId) 
      fieldErrors.push({ fieldTree: `EfectoId`, kind: 'server', message: 'El Efecto es obligatorio' })

    if (individualDescripcion.length > 60)
      fieldErrors.push({ fieldTree: `EfectoDescripcion`, kind: 'server', message: `La descripción individual no puede superar los 60 caracteres (tiene ${individualDescripcion.length}).` })

    if (!cantidad)
      fieldErrors.push({ fieldTree: `Cantidad`, kind: 'server', message: `La Cantidad es obligatorio.` })

    const efecto = await queryRunner.query(`SELECT EfectoId FROM Efecto WHERE EfectoId = @0`, [efectoId]);
    if (!efecto.length)
      fieldErrors.push({ fieldTree: `EfectoId`, kind: 'server', message: `No existe el efecto ${efectoId}.` })

    // Valida los campos obligatorios definidos en AEIND.
      const list = await queryRunner.query(`
        SELECT Parametros
        FROM ParametroGeneral
        WHERE ParametroGeneralCodigo = 'AEIND'
      `);
      let atributoIngresoIds: number[] = list.length
      ? (JSON.parse(list[0].Parametros).find((ae: any) => ae.efectoId == efectoId)?.atributoIngresoId ?? [])
      : [];
      
    // Atributos de ingreso: ambas columnas son NOT NULL y el valor es CHAR(40).
    const atributosVistos = new Set<number>();
    for (const [idx, row] of atributos.entries()) {
      const nro = idx + 1;
      const atributoId = Number(row?.EfectoAtributoAtributoIngresoId) || null;
      const valor = String(row?.EfectoAtributoValor ?? '').replace(/\s+/g, ' ').trim();

      if (!atributoId) {
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoAtributoIngresoId`, kind: 'server', message: `Atributo #${nro}: debe seleccionar el atributo.` })
        continue;
      } else if (atributoIngresoIds.length && atributoIngresoIds.includes(atributoId)){ 
        atributoIngresoIds = atributoIngresoIds.filter(id => {id != atributoId})
      }
      

      if (!valor) {
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoValor`, kind: 'server', message: `Atributo #${nro}: debe ingresar el valor.` })
        continue;
      }
      if (valor.length > 40)
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoValor`, kind: 'server', message: `Atributo #${nro}: el valor no puede superar los 40 caracteres (tiene ${valor.length}).` })
      if (atributosVistos.has(atributoId))
        fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoAtributoIngresoId`, kind: 'server', message: `Atributo #${nro}: el atributo está repetido.` })
        
      atributosVistos.add(atributoId);
    }

    // if (atributosVistos.size) {
    //   const existentes = await queryRunner.query(`
    //     SELECT AtributoIngresoId FROM AtributoIngreso WHERE AtributoIngresoId IN (${[...atributosVistos].join(',')})
    //   `);
    //   const validos = new Set(existentes.map((row: any) => Number(row.AtributoIngresoId)));
    //   for (const atributoId of atributosVistos)
    //     if (!validos.has(atributoId)) fieldErrors.push({ fieldTree: `atributos[${idx}].EfectoAtributoAtributoIngresoId`, kind: 'server', message: `No existe el atributo de ingreso ${atributoId}.` })
    // }

    if (fieldErrors.length){
      throw new ClientException(`Debe solucionar los errores indicados en el formulario`, { fieldErrors })
    }

    if (atributoIngresoIds.length) {
      throw new ClientException(`Falta atributos obligatorios`)
    }
  
  }

  async addEfectoIndividual(req: any, res: Response, next: NextFunction) {
    const EfectoId = req.body.EfectoId;
    const EfectoDescripcion = req.body.EfectoDescripcion;
    const Cantidad = req.body.Cantidad;
    const atributos = req.body.atributos;
    const ObjetivoId = req.body.ObjetivoId;
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const usuario = res.locals.userName;
      const ip = this.getRemoteAddress(req);
      const now = new Date();
      let StockId = req.body.StockId; 
      let EfectoAtributoId = req.body.EfectoAtributoId;

      await this.validarEfectoIndividualForm(queryRunner, EfectoId, EfectoDescripcion, Cantidad, atributos)
      
      if (!EfectoAtributoId) {
        
        await efectoController.validarEfectoDuplicado(queryRunner, EfectoId, null)
        try {
          await queryRunner.startTransaction();

          EfectoAtributoId = await efectoController.altaEfectoIndividualQuerys(queryRunner, EfectoId, EfectoDescripcion, atributos, now, usuario, ip)
          await efectoController.validarEfectoDuplicado(queryRunner, EfectoId, EfectoAtributoId);
          
          // await queryRunner.commitTransaction();
        } catch (error:any) {
          EfectoAtributoId = (error.extended?.EfectoEfectoIndividualId) | 0
          // await this.rollbackTransaction(queryRunner);
          throw new ClientException('En Desarrollo.')
        }
      }
      await queryRunner.startTransaction();
      const efectos = [{StockId: (StockId? StockId : 102), EfectoId:EfectoId, EfectoIndividualId:EfectoAtributoId, Cantidad:Cantidad, Usado:0}]
      const movimientoCodigo = await movimientoStockController.insertMovimiento(queryRunner, req, res, null, null, ObjetivoId, null, '', now, efectos, null, null, !StockId, now, usuario, ip);

      if (StockId) {
        // Impacto en Stock: resta el origen, suma el destino (el intermediario si existe)
        await movimientoStockController.aplicarMovimientoStock(queryRunner, req, res, null, null, ObjetivoId, null, efectos, null, null, !StockId, now, usuario, ip);
      }
      throw new ClientException('DEBUG')
      await queryRunner.commitTransaction();
      this.jsonRes({}, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner);
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

  async getEfectoIndividual(req: any, res: Response, next: NextFunction) {
    const EfectoId = req.body.EfectoId;
    const AtributoId = req.body.AtributoId;
    const Valor = req.body.Valor;
    const queryRunner = await getConnection(res.locals.userName);
    try {
      const list = await queryRunner.query(`
        SELECT 
          eei.EfectoId, 
          eei.EfectoEfectoIndividualId,
          ei.EfectoEfectoIndividualDescripcion,
          stk.StockId,
          stk.StockStock,
          CASE
            WHEN stk.PersonalId IS NOT NULL THEN 'personal'
            WHEN stk.ObjetivoId IS NOT NULL THEN 'objetivo'
            WHEN stk.ProveedorId IS NOT NULL THEN 'proveedor'
            WHEN stk.DepositoId IS NOT NULL THEN 'deposito'
          END AS Tipo,
          stk.PersonalId,
          stk.ObjetivoId,
          stk.ProveedorId,
          stk.DepositoId,
          IIF(per.PersonalId IS NULL, NULL, CONCAT(TRIM(per.PersonalApellido), ', ', TRIM(per.PersonalNombre))) AS PersonalApellidoNombre,
          IIF(ele.ClienteElementoDependienteId IS NULL, NULL, CONCAT(cli.ClienteId, '/', ele.ClienteElementoDependienteId, ' ', ele.ClienteElementoDependienteDescripcion)) AS ObjetivoDescripcion,
          pro.ProveedorRazonSocial,
          dep.DepositoNombre,
          dep.DepositoSucursalId,
          TRIM(suc.SucursalDescripcion) AS SucursalDescripcion
        FROM EfectoEfectoIndividualAtributoIngreso eei
        INNER JOIN EfectoEfectoIndividual ei ON ei.EfectoId = eei.EfectoId AND ei.EfectoEfectoIndividualId = eei.EfectoEfectoIndividualId
        INNER JOIN StockReal stk ON stk.EfectoId = eei.EfectoId AND stk.EfectoEfectoIndividualId = eei.EfectoEfectoIndividualId
        LEFT JOIN Personal per ON per.PersonalId = stk.PersonalId
        LEFT JOIN Objetivo obj ON obj.ObjetivoId = stk.ObjetivoId
        LEFT JOIN ClienteElementoDependiente ele ON ele.ClienteElementoDependienteId = obj.ClienteElementoDependienteId AND ele.ClienteId = obj.ClienteId
        LEFT JOIN Cliente cli ON cli.ClienteId = obj.ClienteId
        LEFT JOIN Proveedor pro ON pro.ProveedorId = stk.ProveedorId
        LEFT JOIN Deposito dep ON dep.DepositoId = stk.DepositoId
        LEFT JOIN Sucursal suc ON suc.SucursalId = dep.DepositoSucursalId
        WHERE eei.EfectoId = @0
          AND eei.EfectoAtributoAtributoIngresoId = @1
          AND eei.EfectoAtributoIngresoValor LIKE @2
          AND stk.StockStock > 0;
      `,[EfectoId, AtributoId, `%${Valor}%`]);

      if (list.length) {
        const EfectoEfectoIndividualId = list[0].EfectoEfectoIndividualId
        const Atributos = await queryRunner.query(`
          SELECT 
            TRIM(ai.AtributoIngresoDescripcion) AS AtributoIngresoDescripcion,
            eei.EfectoAtributoAtributoIngresoId,
            TRIM(eei.EfectoAtributoIngresoValor) AS EfectoAtributoIngresoValor
          FROM EfectoEfectoIndividualAtributoIngreso eei
          INNER JOIN AtributoIngreso ai ON ai.AtributoIngresoId = eei.EfectoAtributoAtributoIngresoId
          WHERE eei.EfectoId = @0 AND eei.EfectoEfectoIndividualId = @1
        `,[EfectoId, EfectoEfectoIndividualId]);

        list[0].atributos = Atributos
      }
      
      this.jsonRes(list, res);
    } catch (error) {
      return next(error);
    } finally {
      await queryRunner.release();
    }
  }

}