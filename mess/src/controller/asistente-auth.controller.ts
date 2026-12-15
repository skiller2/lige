import { BaseController, ClientException } from "./base.controller.ts";
import type { NextFunction, Response } from "express";
import { randomInt } from "node:crypto";
import { botServer, dbServer } from "../index.ts";

// Ingreso a la PWA de asociados (/chat) por CUIT y código enviado por WhatsApp.
// Lectura de AsistenteAuth.Codigo / FechaCodigo:
// - FechaCodigo NULL: nunca validó un código.
// - Codigo con valor: código pendiente de validar; vence según los minutos desde FechaCodigo.
// - Codigo NULL (con FechaCodigo): ya validó; se cuentan los días desde FechaCodigo para volver a pedirlo.

// Parámetro general con las variables del ingreso a la PWA
const PARAMETRO_PWA = 'PWAWA'
// Valores numéricos obligatorios del parámetro (codigoWhatsappSiempre es booleano y se valida aparte)
const CAMPOS_NUMERICOS_PWA = ['diasCodigoWhatsapp', 'minutosVencimientoCodigo', 'intentosCodigo']
const MENSAJE_NO_DISPONIBLE = 'El ingreso al asistente no está disponible en este momento. Probá más tarde.'
const MENSAJE_ERROR_ENVIO = 'No pudimos enviarte el código por WhatsApp. Probá de nuevo en unos minutos.'
// Situaciones de revista habilitadas: las mismas que getPersonaState
const SITUACIONES_HABILITADAS = [2, 9, 23, 12, 10, 16, 28, 18, 26, 11, 20, 22]

export class AsistenteAuthController extends BaseController {

  // Variables del parámetro general PWAWA, sin valores por defecto: si falta algo falla solo este pedido
  private async getParametrosPwa(queryRunner: any) {
    const rows = await queryRunner.query(`SELECT Parametros FROM ParametroGeneral WHERE ParametroGeneralCodigo = @0`, [PARAMETRO_PWA])
    if (!rows.length) {
      console.error(`[asistente-auth] No se encontró el parámetro general ${PARAMETRO_PWA}`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    let valores: any
    try {
      valores = JSON.parse(rows[0].Parametros)
    } catch (_e) {
      console.error(`[asistente-auth] El parámetro general ${PARAMETRO_PWA} no tiene un formato JSON válido`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    const faltantes = CAMPOS_NUMERICOS_PWA.filter(campo => valores?.[campo] == null || !Number.isFinite(Number(valores[campo])))
    if (typeof valores?.codigoWhatsappSiempre !== 'boolean')
      faltantes.push('codigoWhatsappSiempre')
    if (faltantes.length) {
      console.error(`[asistente-auth] Al parámetro general ${PARAMETRO_PWA} le faltan valores: ${faltantes.join(', ')}`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    return {
      codigoWhatsappSiempre: valores.codigoWhatsappSiempre as boolean,
      diasCodigoWhatsapp: Number(valores.diasCodigoWhatsapp),
      minutosVencimientoCodigo: Number(valores.minutosVencimientoCodigo),
      intentosCodigo: Number(valores.intentosCodigo),
      // Opcional, solo para pruebas: si tiene valor, el código se manda siempre a este número
      telefonoPruebas: valores.telefonoPruebas ? String(valores.telefonoPruebas).replace(/\D/g, '') : ''
    }
  }

  // Persona por CUIT (último CUIT cargado, como getIdentCode), con su situación de revista y teléfono del bot
  private async buscarPersona(queryRunner: any, cuit: string) {
    return await queryRunner.query(`
      SELECT per.PersonalId, TRIM(per.PersonalNombre) name, sitrev.PersonalSituacionRevistaSituacionId,
        reg.Telefono, reg.Codigo CodigoRegistro
      FROM Personal per
      JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = per.PersonalId AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId)
      LEFT JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId AND sitrev.PersonalSituacionRevistaDesde<=@1 AND ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31')>=CAST(@1 AS DATE)
      LEFT JOIN BotRegTelefonoPersonal reg ON reg.PersonalId = per.PersonalId
      WHERE cuit.PersonalCUITCUILCUIT = @0
    `, [cuit, new Date()])
  }

  private async getAuth(queryRunner: any, PersonalId: number) {
    const rows = await queryRunner.query(`
      SELECT IndActivo, Codigo, FechaCodigo, DATEDIFF(MINUTE, FechaCodigo, GETDATE()) MinutosDesdeCodigo, DATEDIFF(DAY, FechaCodigo, GETDATE()) DiasDesdeCodigo
      FROM AsistenteAuth WHERE PersonalId = @0
    `, [PersonalId])
    return rows[0]
  }

  // Validaciones comunes de los dos pasos: devuelve la persona y su fila de AsistenteAuth (si existe)
  private async validarPersona(queryRunner: any, cuitRecibido: any) {
    const cuit = String(cuitRecibido ?? '').replace(/\D/g, '')
    if (cuit.length !== 11)
      throw new ClientException('Ingresá un CUIT válido de 11 números.')

    const personas = await this.buscarPersona(queryRunner, cuit)
    if (personas.length == 0)
      throw new ClientException('No encontramos un asociado con ese CUIT.')
    // Se cuentan personas distintas: dos situaciones de revista vigentes superpuestas repiten la
    // fila del mismo PersonalId, y en ese caso se toma la primera, como getPersonaState
    if (new Set(personas.map((p: any) => p.PersonalId)).size > 1)
      throw new ClientException('Se encontraron varias personas con ese CUIT, comunicate con Personal.')
    const persona = personas[0]

    if (!SITUACIONES_HABILITADAS.includes(persona.PersonalSituacionRevistaSituacionId))
      throw new ClientException(`No se encuentra dentro de una situación de revista habilitada para realizar operaciones por este medio ${persona.PersonalSituacionRevistaSituacionId}.`)

    if (!persona.Telefono || persona.CodigoRegistro != null)
      throw new ClientException('No tenés un teléfono registrado para recibir el código. Escribile al bot de Lince por WhatsApp para registrarlo y volvé a intentar.')

    const auth = await this.getAuth(queryRunner, persona.PersonalId)
    if (auth && !auth.IndActivo)
      throw new ClientException('Tu acceso al asistente está deshabilitado. Comunicate con Lince.')

    // Primer nombre, igual que getPersonaState
    const tmpName = String(persona.name ?? '').trim().split(" ")[0].trim()
    const nombre = tmpName.charAt(0).toUpperCase() + tmpName.slice(1).toLowerCase()

    return { cuit, PersonalId: persona.PersonalId, Telefono: String(persona.Telefono), nombre, auth }
  }

  async identificar(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const { cuit, PersonalId, Telefono, nombre, auth } = await this.validarPersona(queryRunner, req.body?.cuit)
      const p = await this.getParametrosPwa(queryRunner)
      const telefonoDestino = p.telefonoPruebas || Telefono
      if (p.telefonoPruebas)
        console.warn(`[asistente-auth] PWAWA tiene telefonoPruebas: el código de ${cuit} va a ${p.telefonoPruebas} y no a ${Telefono}`)

      const requiereCodigo = !auth || auth.FechaCodigo == null || auth.Codigo != null || p.codigoWhatsappSiempre || auth.DiasDesdeCodigo >= p.diasCodigoWhatsapp
      const codigoVigente = auth?.Codigo != null && auth.MinutosDesdeCodigo < p.minutosVencimientoCodigo
      let codigoEnviado = false

      if (requiereCodigo && !codigoVigente) {
        // Solo para desarrollo, sin bot conectado: no se manda el WhatsApp y el código sale por consola
        const simularEnvio = process.env.ASISTENTE_SIMULAR_ENVIO === 'true'
        const estadoBot = botServer.status().bot_online
        if (!simularEnvio && estadoBot != 'ONLINE') {
          console.error(`[asistente-auth] No se envió el código: el bot no está online (estado: ${estadoBot ?? 'sin conectar'})`)
          throw new ClientException(MENSAJE_ERROR_ENVIO)
        }

        const codigo = String(randomInt(100000, 1000000))
        // En una sola línea: con META va como parámetro de la plantilla
        const texto = `Tu código para ingresar al asistente de Lince es ${codigo}. Vence en ${p.minutosVencimientoCodigo} minutos. No lo compartas con nadie.`

        // Se envía antes de grabar: si se grabara primero y el envío fallara, un Codigo NULL con
        // FechaCodigo se leería como validado
        let envio: any
        try {
          if (simularEnvio) {
            console.warn(`[asistente-auth] ENVÍO SIMULADO a ${telefonoDestino}: ${texto}`)
            envio = { method: 'simulado' }
          } else
            envio = await botServer.sendMsg(telefonoDestino, texto)
        } catch (error) {
          envio = error
        }
        // BAILEY devuelve el error en lugar de lanzarlo: sin method el envío falló
        if (!envio?.method) {
          console.error(`[asistente-auth] No se pudo enviar el código a ${telefonoDestino}:`, envio)
          throw new ClientException(MENSAJE_ERROR_ENVIO)
        }

        await queryRunner.query(
          `IF EXISTS(SELECT PersonalId FROM AsistenteAuth WHERE PersonalId=@0) UPDATE AsistenteAuth SET Codigo=@1, FechaCodigo=GETDATE(), Identificador=@2 WHERE PersonalId=@0 ELSE INSERT INTO AsistenteAuth (PersonalId, Identificador, FechaVinculacion, IndActivo, Codigo, FechaCodigo) VALUES (@0,@2,GETDATE(),1,@1,GETDATE())`,
          [PersonalId, codigo, cuit]
        )
        codigoEnviado = true
      }

      if (!requiereCodigo)
        await queryRunner.query(`UPDATE AsistenteAuth SET UltimoAcceso=GETDATE() WHERE PersonalId=@0`, [PersonalId])

      this.jsonRes({
        requiereCodigo,
        codigoEnviado,
        telefonoOculto: '…' + telefonoDestino.slice(-4),
        minutosVencimiento: p.minutosVencimientoCodigo,
        // El nombre se devuelve solo si entra sin código: con código lo devuelve validarCodigo,
        // así con solo un CUIT no se puede saber el nombre de la persona
        nombre: requiereCodigo ? '' : nombre
      }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async validarCodigo(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const { PersonalId, nombre, auth } = await this.validarPersona(queryRunner, req.body?.cuit)
      const p = await this.getParametrosPwa(queryRunner)

      if (!auth || auth.Codigo == null)
        throw new ClientException('No hay un código pendiente. Volvé a ingresar tu CUIT.')
      if (auth.MinutosDesdeCodigo >= p.minutosVencimientoCodigo)
        throw new ClientException('El código venció. Volvé a ingresar tu CUIT para recibir uno nuevo.')
      if (String(req.body?.codigo ?? '').trim() !== String(auth.Codigo).trim()) {
        // TODO: limitar los intentos según intentosCodigo de PWAWA
        throw new ClientException('El código no es correcto.')
      }

      await queryRunner.query(`UPDATE AsistenteAuth SET Codigo=NULL, UltimoAcceso=GETDATE() WHERE PersonalId=@0`, [PersonalId])

      this.jsonRes({ validado: true, nombre }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

}
