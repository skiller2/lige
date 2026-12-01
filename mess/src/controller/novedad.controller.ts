import { BaseController, ClientException } from "./base.controller.ts";
import { botServer, dbServer } from "../index.ts";
import { ObjetivoController } from "./objetivo.controller.ts";
import { PersonalController } from "./personal.controller.ts";
import { ChatBotController } from "./chatbot.controller.ts";
import type { QueryRunner } from "typeorm";

const personalController = new PersonalController()

function parseFecha(fecha: string): string {
  const date: Date = new Date(fecha)
  return date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear()
}

export class NovedadController extends BaseController {
  async sendMsgResponsable(novedad: any) {
    const usuario = BaseController.getUser(null)
    const Fecha = new Date(novedad.Fecha)
    const ClienteId = novedad.ClienteId
    const ClienteElementoDependienteId = novedad.ClienteElementoDependienteId
    const DesObjetivo = novedad.DesObjetivo
    const anio = Fecha.getFullYear()
    const mes = Fecha.getMonth() + 1
    const responsables = await ObjetivoController.getObjetivoResponsables(anio, mes, ClienteId, ClienteElementoDependienteId)
    const supervisor = responsables.find(r => r.ord == 3)
    const msg = `Se a registrado una novedad en el objetivo ${(novedad.ClienteId && novedad.ClienteElementoDependienteId) ? (novedad.ClienteId + '/' + novedad.ClienteElementoDependienteId) : 's/d'} ${novedad.DesObjetivo ?? ''}`

    // En prueba el aviso va al PersonalId de PERSONALID_TEST
    const PersonalId = process.env.PERSONALID_TEST ? Number(process.env.PERSONALID_TEST) : supervisor?.GrupoActividadId
    // Sin destinatario no hay a quién avisar
    if (!PersonalId) return

    const queryRunner = await dbServer.connection(usuario);
    try {
      const result = await queryRunner.query(`SELECT tel.Telefono FROM BotRegTelefonoPersonal tel WHERE tel.PersonalId = @0 `, [PersonalId])
      if (result.length > 0)
        ChatBotController.enqueBotMsg(PersonalId, msg, `NOVEDAD${novedad.novedadId}`, usuario, '127.0.0.1')
    } finally {
      await queryRunner.release()
    }
  }

  async saveNovedad(personalId: number, novedad: any, queryRunner: QueryRunner) {
    const jsonNovedad = Object.keys(novedad).length === 0 ? null : JSON.stringify(novedad)
    const res = await queryRunner.query(`
      UPDATE BotRegTelefonoPersonal
      SET JsonNovedad = @1
      WHERE PersonalId = @0
      `, [personalId, jsonNovedad], true
    )

    return res
  }

  async getBackupNovedad(personalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    const result = await queryRunner.query(`
      SELECT JsonNovedad
      FROM BotRegTelefonoPersonal
      WHERE PersonalId = @0
      `, [personalId]
    )

    if (result.length == 0 || !result[0].JsonNovedad) return {}

    try {
      return JSON.parse(result[0].JsonNovedad)
    } catch (error) {
      return {}
    }

  }


  async addRelNovedadDoc(novdedadId: number, documentoId: number, fechaActual: Date, queryRunner: QueryRunner, usuario: string, ip: string) {

    await queryRunner.query(`
      INSERT INTO DocumentoRelaciones (DocumentoId, PersonalId, ObjetivoId, ClienteId, PersonalLicenciaId, NovedadCodigo, AudFechaIng, AudFechaMod, AudUsuarioIng, AudUsuarioMod, AudIpIng, AudIpMod)
 VALUES (@0,@1,@2,@3,@4,@5, @6,@6, @7,@7, @8,@8)
      `, [
      documentoId,
      null,
      null,
      null,
      null,
      novdedadId,
      fechaActual, usuario, ip
    ])
  }


  async addNovedad(novedad: any, Telefono: string, PersonalId: number, queryRunner: QueryRunner) {
    console.info('novedad', novedad)
    const usuario = BaseController.getUser(null)
    const ClienteId = novedad.ClienteId
    const ClienteElementoDependienteId = novedad.ClienteElementoDependienteId

    const Fecha = new Date(novedad.Fecha)

    const Descripcion = novedad.Descripcion
    const Accion = novedad.Accion
    const NovedadTipoCod = novedad.Tipo?.NovedadTipoCod ?? novedad.NovedadTipoCod ?? novedad.TipoNovedadId
    const now: Date = new Date()
    const jsonNovedad = JSON.stringify(novedad)
    const NovedadCodigo = await BaseController.getProxNumero(queryRunner, `Novedad`, usuario, '::1')
    await queryRunner.query(`
      INSERT INTO Novedad (
        NovedadCodigo, ClienteId, ClienteElementoDependienteId, PersonalId, Telefono, Fecha, Descripcion, Accion, NovedadTipoCod,
        Json, AudFechaIng, AudFechaMod, AudIpIng, AudIpMod, AudUsuarioIng, AudUsuarioMod
      ) VALUES (@0,@1,@2,@3,@4,@5,@6,@7,@8,@9,@10,@10,@11,@11,@12,@12)`,
      [NovedadCodigo, ClienteId, ClienteElementoDependienteId, PersonalId, Telefono, Fecha, Descripcion, Accion, NovedadTipoCod, jsonNovedad, now, '::1', usuario])

    await this.saveNovedad(PersonalId, {}, queryRunner)

    return NovedadCodigo
  }

  // Valida la novedad armada por la IA antes del alta; devuelve los datos faltantes
  async validarNovedad(novedad: any): Promise<string[]> {
    if (!novedad.Tipo && novedad.NovedadTipoCod)
      novedad.Tipo = { NovedadTipoCod: novedad.NovedadTipoCod }
    const tipos = await this.getNovedadTipo()
    const faltantes: string[] = []
    if (!novedad.ClienteId || !novedad.ClienteElementoDependienteId) faltantes.push('Objetivo')
    if (!novedad.Fecha || isNaN(new Date(novedad.Fecha).getTime())) faltantes.push('Fecha')
    if (!String(novedad.Descripcion ?? '').trim()) faltantes.push('Descripcion')
    if (!String(novedad.Accion ?? '').trim()) faltantes.push('Accion')
    if (!tipos.some((t: any) => String(t.NovedadTipoCod).trim() === String(novedad.Tipo?.NovedadTipoCod ?? '').trim())) faltantes.push('Tipo')
    return faltantes
  }

  async getNovedadTipo() {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    const result = await queryRunner.query(`
      SELECT NovedadTipoCod, Descripcion, DescripcionAmpliada
      FROM NovedadTipo
    `)
    return result
  }

  async addDocumentoRelaciones(novedadId: any, documentoId: any) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    const now: Date = new Date()
    await queryRunner.query(`

      `, [novedadId, documentoId])
  }

  async getNovedadesPendientesByResponsable(PersonalId: any) {
    const date = new Date()
    const year = date.getFullYear()
    const month = date.getMonth() + 1
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    try {
    const res = await queryRunner.query(`
        SELECT obj.ClienteElementoDependienteId, obj.ClienteId, 'Responsable' tipo,
          per.PersonalId, CONCAT(TRIM(per.PersonalApellido),', ',TRIM(per.PersonalNombre)) AS ApellidoNombre, gaj.GrupoActividadJerarquicoDesde AS desde , gaj.GrupoActividadJerarquicoHasta hasta
          
        FROM Objetivo obj 
        LEFT JOIN GrupoActividadObjetivo gap ON gap.GrupoActividadObjetivoObjetivoId = obj.ObjetivoId AND EOMONTh(DATEFROMPARTS(@1,@2,1)) >=   gap.GrupoActividadObjetivoDesde  AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gap.GrupoActividadObjetivoHasta,'9999-12-31') 
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId=gap.GrupoActividadId
        LEFT JOIN GrupoActividadJerarquico gaj ON gaj.GrupoActividadId = ga.GrupoActividadId AND EOMONTh(DATEFROMPARTS(@1,@2,1)) >=   gaj.GrupoActividadJerarquicoDesde  AND DATEFROMPARTS(@1,@2,1) <  ISNULL(gaj.GrupoActividadJerarquicoHasta,'9999-12-31') AND gaj.GrupoActividadJerarquicoComo = 'J'
        JOIN Personal per ON per.PersonalId = gaj.GrupoActividadJerarquicoPersonalId
        WHERE per.PersonalId = @0
      `, [PersonalId, year, month]
    )
    if (!res.length) return []


    let novPendientes: any[] = []
    for (let index = 0; index < res.length; index++) {
      const ClienteElementoDependienteId = res[index].ClienteElementoDependienteId
      const ClienteId = res[index].ClienteId
      const novedades = await queryRunner.query(`
          SELECT 
            ROW_NUMBER() OVER (ORDER BY nov.NovedadCodigo) id
            , nov.NovedadCodigo, nov.PersonalId, nov.Telefono, nov.Fecha, FORMAT(nov.Fecha, 'dd/MM/yyyy HH:mm') AS FechaHora, nov.Descripcion, nov.NovedadTipoCod, nov.Accion
            , tipo.Descripcion TipoDescripcion
            , CONCAT(TRIM(per.PersonalApellido) , ', ', TRIM(per.PersonalNombre), ' CUIT:' , cuit.PersonalCUITCUILCUIT) PersonalFullName
            , obj.ObjetivoId, obj.ClienteId, obj.ClienteElementoDependienteId
            , CONCAT(TRIM(cli.ClienteDenominacion), ' - ', TRIM(eledep.ClienteElementoDependienteDescripcion)) ObjDescripcion
            , ISNULL(cnt.Cantidad, 0) AS CantDocRelacionados
          FROM Novedad nov
          JOIN NovedadTipo tipo ON tipo.NovedadTipoCod = nov.NovedadTipoCod
          JOIN Personal per ON per.PersonalId = nov.PersonalId
          LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId) 
          JOIN Objetivo obj ON obj.ClienteId = nov.ClienteId AND obj.ClienteElementoDependienteId = nov.ClienteElementoDependienteId
          LEFT JOIN ClienteElementoDependiente eledep ON eledep.ClienteId = obj.ClienteId AND eledep.ClienteElementoDependienteId = obj.ClienteElementoDependienteId
          LEFT JOIN Cliente cli ON cli.ClienteId = obj.ClienteId
          LEFT JOIN (
              SELECT doc.NovedadCodigo, COUNT(doc.NovedadCodigo) AS Cantidad
              FROM DocumentoRelaciones doc
              JOIN Novedad nov ON nov.ClienteId IN (@0) AND nov.ClienteElementoDependienteId IN (@1)
              WHERE doc.NovedadCodigo = nov.NovedadCodigo
              GROUP BY doc.NovedadCodigo
          ) cnt ON cnt.NovedadCodigo = nov.NovedadCodigo
          WHERE nov.ClienteId IN (@0) AND nov.ClienteElementoDependienteId IN (@1) AND nov.VisualizacionFecha IS NULL
        `, [ClienteId, ClienteElementoDependienteId]
      )
      //      novPendientes.push(novedades)
      novPendientes = novPendientes.concat(novedades)

    }

    return novPendientes
    } finally {
      await queryRunner.release()
    }
  }

  async getDocumentosByNovedadCodigo(NovedadCodigo: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    try {
      return await queryRunner.query(`
        SELECT
          doc.DocumentoId, doc.Documentofecha, doc.DocumentoTipoCodigo, tip.DocumentoTipoDetalle
          , tip.DocumentoTipoDescripcionDenominadorDocumento, doc.DocumentoDenominadorDocumento, doc.DocumentoNombreArchivo
        FROM Documento doc
        JOIN DocumentoTipo tip ON tip.DocumentoTipoCodigo = doc.DocumentoTipoCodigo
        LEFT JOIN DocumentoDescargaLog dl ON dl.DocumentoId = doc.DocumentoId
        JOIN DocumentoRelaciones dr ON dr.DocumentoId = doc.DocumentoId AND dr.NovedadCodigo IN (@0)
        `, [NovedadCodigo])
    } finally {
      await queryRunner.release()
    }
  }

  async setNovedadVisualizacion(NovedadCodigo: number, telefono: string, personalId: any) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    const now = new Date()
    try {
      await queryRunner.query(`
        UPDATE Novedad
        SET VisualizacionFecha = @1, VisualizacionTelefono = @2, VisualizacionPersonaId = @3
        WHERE NovedadCodigo = @0 AND VisualizacionFecha IS NULL
        `, [NovedadCodigo, now, telefono, personalId])
    } finally {
      await queryRunner.release()
    }
    return {}
  }

}