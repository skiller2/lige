import { BaseController, ClientException } from "../../controller/base.controller.ts";
import { getConnection } from "../../data-source.ts";
import type { NextFunction, Request, Response } from "express";
import { Utils } from "../liquidaciones.utils.ts";
import { AsistenciaController } from "../../controller/asistencia.controller.ts";
import { recibosController } from "../../controller/controller.module.ts";


export class IngresoAsistenciaAdministrativosArt42Controller extends BaseController {


  async procesaCambios(req: any, res: Response, next: NextFunction) {
    let fechaActual = new Date()
    let anio = Number(req.body.anio)
    let mes = Number(req.body.mes)
    let ip = this.getRemoteAddress(req)
    let usuario = res.locals.userName
    let tipo_movimiento_id = 0
    const tipo_movimiento_id_normadmi  = Number(process.env.MOV_ASISTENCIA_ADMINISTRA)
    const tipo_movimiento_id_art42vigi = Number(process.env.MOV_ART42VIGI)
    const tipo_movimiento_id_art42admi = Number(process.env.MOV_ART42ADMI)
    const tipo_movimiento_id_descuento = 31  //Para descontarle a una persona el importe de licencia de otra

    const queryRunner = await getConnection(res.locals.userName);
    let EventoLogCodigo = 0
    try {

      // Log de inicio
      ({ EventoLogCodigo } = await this.eventoLogInicio(
        queryRunner,
        `Ingreso por Asistencia Administrativos Art42 ${mes}/${anio}`,
        { anio, mes, usuario, ip },
        usuario,
        ip,
        'LIQ'
      ))

      const periodo_id = await Utils.getPeriodoId(queryRunner, fechaActual, anio, mes, usuario, ip)

      const getRecibosGenerados = await recibosController.getRecibosGenerados(queryRunner, periodo_id)

      if (getRecibosGenerados[0].ind_recibos_generados == 1)
        throw new ClientException(`Los recibos para este periodo ya se generaron`)

      if (tipo_movimiento_id_normadmi == 0 || Number.isNaN(tipo_movimiento_id_normadmi))
        throw new ClientException("Tipo de monvimiento 'MOV_ASISTENCIA_ADMINISTRA' no definindo en .env ")
      if (tipo_movimiento_id_art42vigi == 0 || Number.isNaN(tipo_movimiento_id_art42vigi))
        throw new ClientException("Tipo de monvimiento 'MOV_ART42VIGI' no definindo en .env ")
      if (tipo_movimiento_id_art42admi == 0 || Number.isNaN(tipo_movimiento_id_art42admi))
        throw new ClientException("Tipo de monvimiento 'MOV_ART42ADMI' no definindo en .env ")


      if (anio < 2000 || isNaN(anio))
        throw new ClientException(`Año ${anio} no válido `)

      if (mes > 12 || mes < 1 || isNaN(mes))
        throw new ClientException(`Mes ${mes} no válido `)

      await queryRunner.startTransaction();


      await queryRunner.query(
        `DELETE FROM lige.dbo.liqmamovimientos WHERE periodo_id=@0 AND tipo_movimiento_id=@1 `, [periodo_id, tipo_movimiento_id_normadmi])
      await queryRunner.query(
        `DELETE FROM lige.dbo.liqmamovimientos WHERE periodo_id=@0 AND tipo_movimiento_id=@1 `, [periodo_id, tipo_movimiento_id_art42vigi])
      await queryRunner.query(
        `DELETE FROM lige.dbo.liqmamovimientos WHERE periodo_id=@0 AND tipo_movimiento_id=@1 `, [periodo_id, tipo_movimiento_id_art42admi])
      await queryRunner.query(
        `DELETE FROM lige.dbo.liqmamovimientos WHERE periodo_id=@0 AND tipo_movimiento_id=@1 `, [periodo_id, tipo_movimiento_id_descuento])

      const result = await AsistenciaController.getAsistenciaAdminArt42(anio, mes, queryRunner, [], null, false, false)
      let cntLincencias = 0

      let movimiento_id = await Utils.getMovimientoId(queryRunner)

      for (const row of result) {
        if (Number(row.total) == 0)
          continue
        cntLincencias++
        tipo_movimiento_id = tipo_movimiento_id_normadmi
        if (row.TipoInasistenciaApartado.indexOf('5'))
          tipo_movimiento_id = tipo_movimiento_id_art42admi
        else if (row.TipoInasistenciaApartado.indexOf('4'))
          tipo_movimiento_id = tipo_movimiento_id_art42vigi

        const detalle = `Art42 (${row.PersonalLicenciaId}) horas ${row.PersonalLicenciaAplicaPeriodoHorasMensuales}, Categoría ${row.CategoriaPersonalDescripcion.trim()}, ${row.TipoInasistenciaDescripcion.trim()} `

        await queryRunner.query(
          `INSERT INTO lige.dbo.liqmamovimientos (movimiento_id, periodo_id, tipo_movimiento_id, fecha, detalle, objetivo_id, persona_id, importe, horas, tipo_asociado_id, categoria_personal_id,
             aud_usuario_ins, aud_ip_ins, aud_fecha_ins, aud_usuario_mod, aud_ip_mod, aud_fecha_mod,tipocuenta_id)
              VALUES(@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13,@14,@15,@16,@17)
                     `,
          [
            ++movimiento_id,
            periodo_id,
            tipo_movimiento_id,
            fechaActual,
            detalle,
            null,
            row.PersonalId,
            Number(row.total),
            row.PersonalLicenciaAplicaPeriodoHorasMensuales,
            row.PersonalLicenciaTipoAsociadoId,
            row.PersonalLicenciaCategoriaPersonalId,
            usuario, ip, fechaActual, usuario, ip, fechaActual,
            'G'
          ]
        );

        await queryRunner.query(
          `UPDATE PersonalLicenciaAplicaPeriodo SET MovimientoIdPersonal=@0 WHERE PersonalLicenciaAplicaPeriodoId=@1 AND PersonalId=@2 AND PersonalLicenciaId=@3 `,
          [
            movimiento_id,
            row.PersonalLicenciaAplicaPeriodoId,
            row.PersonalId,
            row.PersonalLicenciaId
          ])

        if (row.DescontarAPersonalId > 0) {
          const detalle = `Art42 (${row.NombreCompleto} ${row.PersonalLicenciaId}) horas ${row.PersonalLicenciaAplicaPeriodoHorasMensuales}, Categoría ${row.CategoriaPersonalDescripcion.trim()}, ${row.TipoInasistenciaDescripcion.trim()} `
          await queryRunner.query(
            `INSERT INTO lige.dbo.liqmamovimientos (movimiento_id, periodo_id, tipo_movimiento_id, fecha, detalle, objetivo_id, persona_id, importe, horas, tipo_asociado_id, categoria_personal_id,
             aud_usuario_ins, aud_ip_ins, aud_fecha_ins, aud_usuario_mod, aud_ip_mod, aud_fecha_mod, tipocuenta_id)
              VALUES(@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13,@14,@15,@16,17)
                     `,
            [
              ++movimiento_id,
              periodo_id,
              tipo_movimiento_id_descuento,
              fechaActual,
              detalle,
              null,
              row.DescontarAPersonalId,
              Number(row.total),
              row.PersonalLicenciaAplicaPeriodoHorasMensuales,
              row.PersonalLicenciaTipoAsociadoId,
              row.PersonalLicenciaCategoriaPersonalId,
              usuario, ip, fechaActual, usuario, ip, fechaActual,
              'C'
            ]
          );

          await queryRunner.query(
            `UPDATE PersonalLicenciaAplicaPeriodo SET MovimientoIdDescontarA=@0 WHERE PersonalLicenciaAplicaPeriodoId=@1 AND PersonalId=@2 AND PersonalLicenciaId=@3 `,
            [
              movimiento_id,
              row.PersonalLicenciaAplicaPeriodoId,
              row.PersonalId,
              row.PersonalLicenciaId,
          ])
        }
      }

      await queryRunner.commitTransaction();
      await this.eventoLogFin(
        queryRunner,
        EventoLogCodigo,
        'COM',
        { res: `Procesado correctamente`, 'totalAsistenciaAdminArt42': result.length },
        usuario,
        ip
      );

      this.jsonRes({ list: [] }, res, `Se procesaron ${cntLincencias} licencias de ${result.length} `);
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
