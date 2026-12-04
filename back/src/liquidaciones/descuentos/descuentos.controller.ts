import { BaseController, ClientException } from "../../controller/base.controller.ts";
import { getConnection } from "../../data-source.ts";
import type { NextFunction, Request, Response } from "express";
import { Utils } from "../liquidaciones.utils.ts";
import { AsistenciaController } from "../../controller/asistencia.controller.ts";
import { recibosController } from "../../controller/controller.module.ts";


export class DescuentosController extends BaseController {


  async procesaCambios(req: any, res: Response, next: NextFunction) {
    let fechaActual = new Date()
    let anio = Number(req.body.anio)
    let mes = Number(req.body.mes)
    let ip = this.getRemoteAddress(req)
    let usuario = res.locals.userName
    //const tipo_movimiento_id = Number(process.env.MOV_DESCUENTO)
    const queryRunner = await getConnection(res.locals.userName);
    let EventoLogCodigo = 0
    try {

      // Log de inicio
      ({ EventoLogCodigo } = await this.eventoLogInicio(
        queryRunner,
        `Actualización de descuentos ${mes}/${anio}`,
        { anio, mes, usuario, ip },
        usuario,
        ip,
        'LIQ'
      ))
      const periodo_id = await Utils.getPeriodoId(queryRunner, fechaActual, anio, mes, usuario, ip)

      const getRecibosGenerados = await recibosController.getRecibosGenerados(queryRunner, periodo_id)

      if (getRecibosGenerados[0].ind_recibos_generados == 1)
        throw new ClientException(`Los recibos para este periodo ya se generaron`)


      //if (tipo_movimiento_id == 0 || Number.isNaN(tipo_movimiento_id))
      //  throw new ClientException("Tipo de monvimiento 'MOV_DESCUENTO' no definindo en .env ")

      if (anio < 2000 || isNaN(anio))
        throw new ClientException(`Año ${anio} no válido `)

      if (mes > 12 || mes < 1 || isNaN(mes))
        throw new ClientException(`Mes ${mes} no válido `)


      await queryRunner.startTransaction();

      const result = await AsistenciaController.getDescuentos(anio, mes, [], queryRunner)

      await queryRunner.query(
        `DELETE FROM lige.dbo.liqmamovimientos WHERE periodo_id=@0 AND tipo_movimiento_id IN (4,5,15,7,14,6,16,17) `, [periodo_id])


      let movimiento_id = await Utils.getMovimientoId(queryRunner)





      for (const row of result) {
        let tipo_movimiento_id: number
        switch (row.tipoint) {
          case "DESC":
            tipo_movimiento_id = 4
            break;

          case "OTRO":
          case "COOOBJ":
            tipo_movimiento_id = 5
            break;
          case "AYUD":
            tipo_movimiento_id = 7
            row.tipomov = ''
            break;
          case "PREP":
            tipo_movimiento_id = 14
            row.tipomov = ''
            break;
          case "RENT":
            tipo_movimiento_id = 6
            row.tipomov = ''
            break;
          case "DDJJ":
            tipo_movimiento_id = 16
            row.tipomov = ''
            break;
          case "TELE":
            tipo_movimiento_id = 17
            row.tipomov = ''
            break;

          default:
            throw new ClientException(`Identificador de descuento ${row.tipoint} desconocido`)
            break;
        }
        let detalle = `${row.DescuentoDescripcion} ${row.desmovimiento.trim()} (${row.perdes_id})`

        //        if (row.desmovimiento == null || row.desmovimiento.trim() == '')
        //          throw new ClientException(`Sin descripción para el registro con id ${row.id} ${row.DescuentoDescripcion} ${row.ApellidoNombre} `,row)

        if (row.cantcuotas > 1){
          if (row.IndOcultarImporteTotal!=1)
            detalle += ` cuota ${row.cuotanro}/${row.cantcuotas}, total $ ${this.currencyPipe.format(row.importetotal)} `
          else 
            detalle += ` cuota ${row.cuotanro}/${row.cantcuotas} `
        }


        if (row.PersonalId == null || row.PersonalId == 0)
          throw new ClientException(`PersonalId no válido para el registro con id ${row.id} `, row)

        await queryRunner.query(
          `INSERT INTO lige.dbo.liqmamovimientos (movimiento_id, periodo_id, tipocuenta_id, tipo_movimiento_id, fecha, detalle, objetivo_id, persona_id, importe,horas,
             aud_usuario_ins, aud_ip_ins, aud_fecha_ins, aud_usuario_mod, aud_ip_mod, aud_fecha_mod)
              VALUES(@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15)
                     `,
          [
            ++movimiento_id,
            periodo_id,
            row.tipocuenta_id,
            tipo_movimiento_id,
            fechaActual,
            detalle,
            row.ObjetivoId,
            row.PersonalId,
            Math.round((row.importe + Number.EPSILON) * 100) / 100,
            0,
            usuario, ip, fechaActual, usuario, ip, fechaActual,
          ]
        );
        if (1 == 1) { //Actualizo el campo LiquidacionMovimientoCodigo caso #838

        }
      }
      await queryRunner.commitTransaction();
      await this.eventoLogFin(
        queryRunner,
        EventoLogCodigo,
        'COM',
        { res: `Procesado correctamente`, 'totalDescuentos': result.length },
        usuario,
        ip
      );

      this.jsonRes({ list: [] }, res, `Se procesaron ${result.length} registros `);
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
