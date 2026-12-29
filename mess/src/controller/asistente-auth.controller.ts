import { BaseController, ClientException } from "./base.controller.ts";
import type { NextFunction, Response } from "express";
import { randomBytes, randomInt } from "node:crypto";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { botServer, dbServer } from "../index.ts";
import { asistenciaController, chatBotController } from "./controller.module.ts";

// Ingreso a la PWA de asociados (/chat), con un solo teléfono vinculado por persona (credencial WebAuthn):
// - Sin teléfono vinculado: CUIT, validación de identidad y vinculación del teléfono.
// - Con teléfono vinculado: CUIT, validación solo si lo pide PWAWA, y confirmación con el teléfono.
// La validación es una sola y la elige la persona: foto de la cara o código enviado por WhatsApp.
// La sesión se abre recién al vincular o al confirmar con el teléfono, y vence después de minutosSesion
// (PWAWA) sin uso. Salir desvincula.
// AsistenteAuth.WebAuthn es el id de la credencial y PublicKey su clave pública, los dos en base64url.
// Lectura de AsistenteAuth.Codigo / FechaCodigo:
// - FechaCodigo NULL: nunca validó, salió de la app o agotó los intentos del código; tiene que validar.
// - Codigo con valor: código pendiente de validar; vence según los minutos desde FechaCodigo.
// - Codigo NULL (con FechaCodigo): ya validó; se cuentan los días desde FechaCodigo para volver a pedirlo.
// Validar con la cara deja la fila igual que un código validado.

// Parámetro general con las variables del ingreso a la PWA
const PARAMETRO_PWA = 'PWAWA'
// Valores numéricos obligatorios del parámetro (codigoWhatsappSiempre es booleano y se valida aparte)
const CAMPOS_NUMERICOS_PWA = ['diasCodigoWhatsapp', 'minutosVencimientoCodigo', 'intentosCodigo', 'minutosSesion']
// Parámetro general con la detección del rostro; el umbral de similitud lo usa solo back
const PARAMETRO_ROSTRO = 'ROSTR'
const CAMPOS_DETECCION = ['intervaloDeteccionMs', 'tiempoEstableMs', 'tamanioMinimoRostro', 'desvioMaximoCentro', 'confianzaMinimaDeteccion', 'ladoFoto']
const MENSAJE_NO_DISPONIBLE = 'El ingreso al asistente no está disponible en este momento. Probá más tarde.'
const MENSAJE_ERROR_ENVIO = 'No pudimos enviarte el código por WhatsApp. Probá de nuevo en unos minutos.'
// Situaciones de revista habilitadas: las de las personas cuya cara compara back (getVectoresPersonalActivo)
const SITUACIONES_HABILITADAS = [2, 10, 12]
const METODOS_VALIDACION = ['cara', 'whatsapp']
const MENSAJE_SIN_FOTO = 'No pudimos verificar tu identidad porque no tenemos una foto tuya válida. Elegí el código por WhatsApp o comunicate con Personal.'
const MENSAJE_CARA_FALLIDA = 'No pudimos verificar tu identidad. Elegí el código por WhatsApp o comunicate con Personal.'
const MENSAJE_CODIGO_ANULADO = 'Superaste los intentos y el código se anuló. Elegí de nuevo cómo validar tu identidad.'
const MENSAJE_ERROR_CARA = 'No pudimos verificar tu foto. Probá de nuevo en unos minutos.'
const MENSAJE_PROCESO_VENCIDO = 'La verificación venció. Volvé a ingresar tu CUIT.'
const MENSAJE_DESHABILITADO = 'Tu acceso al asistente está deshabilitado. Comunicate con Lince.'
const MENSAJE_NO_CONFIRMADO = 'No pudimos confirmar que sos vos. Probá de nuevo.'
const MENSAJE_OTRO_TELEFONO = 'Ya tenés otro teléfono vinculado. Para cambiarlo, comunicate con soporte.'
// Parámetro general con los botones de operaciones frecuentes de la PWA (lista JSON)
const PARAMETRO_OPERACIONES = 'PWAOP'
const GRUPOS_OPERACION = ['principal', 'gestiones']
const INTENTOS_CARA = 3
const LARGO_MAXIMO_MENSAJE = 2000
// Con este mensaje la app arranca la conversación, para mostrar el saludo y el menú del asistente
const MENSAJE_INICIO = 'Hola'
const VIGENCIA_PROCESO_MS = 10 * 60 * 1000
const COOKIE_PROCESO = 'asistente-proceso'
const COOKIE_SESION = 'asistente-sesion'
// ES256, el algoritmo que soportan todos los teléfonos
const ALGORITMOS_WEBAUTHN = [-7]
// Tamaño de las columnas PublicKey y WebAuthn de AsistenteAuth
const LARGO_MAXIMO_CREDENCIAL = 255
const OPCIONES_COOKIE = { httpOnly: true, secure: true, sameSite: 'strict' as const, path: '/' }

type PasoProceso = 'cara' | 'vincular' | 'autenticar'

// Ingreso en curso: el paso es el único que se acepta a continuación
type ProcesoIngreso = {
  PersonalId: number
  cuit: string
  nombre: string
  paso: PasoProceso
  intentosCara: number
  comparando: boolean
  // Desafío WebAuthn pendiente, de un solo uso
  desafio: string
  vence: number
}

type SesionAsistente = {
  PersonalId: number
  nombre: string
  credencial: string
  duracionMs: number
  vence: number
}

export class AsistenteAuthController extends BaseController {

  // Ingresos en curso por id opaco, que viaja en la cookie: la persona sale siempre de acá, nunca del body
  private procesos = new Map<string, ProcesoIngreso>()

  // Sesiones abiertas por id opaco, que viaja en otra cookie
  private sesiones = new Map<string, SesionAsistente>()

  // Intentos del código pendiente por PersonalId: se reinician al mandar un código nuevo
  private intentosCodigo = new Map<number, number>()

  private crearProceso(res: Response, PersonalId: number, cuit: string, nombre: string, paso: PasoProceso) {
    const ahora = Date.now()
    for (const [idProceso, proceso] of this.procesos)
      if (proceso.vence <= ahora) this.procesos.delete(idProceso)

    const id = randomBytes(32).toString('base64url')
    this.procesos.set(id, { PersonalId, cuit, nombre, paso, intentosCara: 0, comparando: false, desafio: '', vence: ahora + VIGENCIA_PROCESO_MS })
    res.cookie(COOKIE_PROCESO, id, { ...OPCIONES_COOKIE, maxAge: VIGENCIA_PROCESO_MS })
  }

  private borrarProceso(res: Response, id: string) {
    this.procesos.delete(id)
    res.clearCookie(COOKIE_PROCESO, OPCIONES_COOKIE)
  }

  private leerCookie(req: any, nombre: string) {
    const cookie = String(req.headers.cookie ?? '').split(';').map(c => c.trim()).find(c => c.startsWith(`${nombre}=`))
    return cookie ? cookie.slice(nombre.length + 1) : ''
  }

  // Ingreso en curso de la cookie, solo si está vigente y en el paso indicado
  private getProceso(req: any, paso: PasoProceso) {
    const id = this.leerCookie(req, COOKIE_PROCESO)
    const proceso = this.procesos.get(id)
    if (!proceso || proceso.paso !== paso || proceso.vence <= Date.now()) return null
    return { id, proceso }
  }

  // Termina el ingreso: queda una sola sesión por persona
  private abrirSesion(res: Response, idProceso: string, proceso: ProcesoIngreso, credencial: string, minutosSesion: number) {
    const { PersonalId, nombre } = proceso
    const ahora = Date.now()
    for (const [idSesion, sesion] of this.sesiones)
      if (sesion.PersonalId === PersonalId || sesion.vence <= ahora) this.sesiones.delete(idSesion)

    const id = randomBytes(32).toString('base64url')
    this.sesiones.set(id, { PersonalId, nombre, credencial, duracionMs: minutosSesion * 60 * 1000, vence: 0 })
    this.renovarSesion(res, id)
    this.borrarProceso(res, idProceso)
  }

  // Vuelve a contar los minutos sin uso, en la sesión y en la cookie
  renovarSesion(res: Response, id: string) {
    const sesion = this.sesiones.get(id)
    if (!sesion) return
    sesion.vence = Date.now() + sesion.duracionMs
    res.cookie(COOKIE_SESION, id, { ...OPCIONES_COOKIE, maxAge: sesion.duracionMs })
  }

  // Sesión de la cookie, o null si no hay o venció. Se controla siempre contra la base: si se deshabilitó
  // a la persona, cambió su situación de revista o se cambió la credencial, la sesión deja de valer
  async getSesion(req: any, queryRunner: any) {
    const id = this.leerCookie(req, COOKIE_SESION)
    const sesion = this.sesiones.get(id)
    if (!sesion) return null
    if (sesion.vence <= Date.now()) {
      this.sesiones.delete(id)
      return null
    }

    const auth = await this.getAuth(queryRunner, sesion.PersonalId)
    if (!auth?.IndActivo || auth.WebAuthn !== sesion.credencial || !(await this.situacionHabilitada(queryRunner, sesion.PersonalId))) {
      this.sesiones.delete(id)
      return null
    }
    return { id, PersonalId: sesion.PersonalId, nombre: sesion.nombre, credencial: sesion.credencial }
  }

  // Dominio y origen de la PWA: salen solo del .env, nunca de los headers del pedido
  private getConfigWebAuthn() {
    const rpID = process.env.WEBAUTHN_RP_ID
    const origin = process.env.WEBAUTHN_ORIGIN
    if (!rpID || !origin) {
      console.error('[asistente-auth] Falta WEBAUTHN_RP_ID o WEBAUTHN_ORIGIN en el .env: no se puede vincular ni confirmar con el teléfono')
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }
    return { rpID, origin }
  }

  // La comparación de la cara con la foto del legajo la hace back (registro-asistencia)
  private async compararRostro(PersonalId: number, foto: string) {
    const base_url = process.env.URL_BACK_API
    if (!base_url) {
      console.error('[asistente-auth] Falta URL_BACK_API en el .env: no se puede comparar la cara')
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    try {
      const response = await fetch(`${base_url}/api/registro-asistencia/comparar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ PersonalId, foto }),
        signal: AbortSignal.timeout(30000)
      })
      const responsejson: any = await response.json()
      if (response.status != 200 || typeof responsejson?.data?.tieneVector !== 'boolean')
        throw new Error(`back respondió ${response.status}: ${responsejson?.msg}`)
      return responsejson.data
    } catch (error) {
      console.error(`[asistente-auth] No se pudo comparar la cara de PersonalId ${PersonalId}:`, error)
      throw new ClientException(MENSAJE_ERROR_CARA)
    }
  }

  // JSON de un parámetro general, sin valores por defecto: si falta algo falla solo este pedido
  private async leerParametro(queryRunner: any, codigo: string, camposNumericos: string[], camposBooleanos: string[] = []) {
    const rows = await queryRunner.query(`SELECT Parametros FROM ParametroGeneral WHERE ParametroGeneralCodigo = @0`, [codigo])
    if (!rows.length) {
      console.error(`[asistente-auth] No se encontró el parámetro general ${codigo}`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    let valores: any
    try {
      valores = JSON.parse(rows[0].Parametros)
    } catch (_e) {
      console.error(`[asistente-auth] El parámetro general ${codigo} no tiene un formato JSON válido`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    const faltantes = [
      ...camposNumericos.filter(campo => valores?.[campo] == null || !Number.isFinite(Number(valores[campo]))),
      ...camposBooleanos.filter(campo => typeof valores?.[campo] !== 'boolean')
    ]
    if (faltantes.length) {
      console.error(`[asistente-auth] Al parámetro general ${codigo} le faltan valores: ${faltantes.join(', ')}`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }
    return valores
  }

  // Detección del rostro en la pantalla de la PWA: la misma configuración que registro-asistencia
  private async getParametrosDeteccion(queryRunner: any) {
    const valores = await this.leerParametro(queryRunner, PARAMETRO_ROSTRO, CAMPOS_DETECCION)
    return Object.fromEntries(CAMPOS_DETECCION.map(campo => [campo, Number(valores[campo])]))
  }

  private async getParametrosPwa(queryRunner: any) {
    const valores = await this.leerParametro(queryRunner, PARAMETRO_PWA, CAMPOS_NUMERICOS_PWA, ['codigoWhatsappSiempre'])

    return {
      codigoWhatsappSiempre: valores.codigoWhatsappSiempre as boolean,
      diasCodigoWhatsapp: Number(valores.diasCodigoWhatsapp),
      minutosVencimientoCodigo: Number(valores.minutosVencimientoCodigo),
      intentosCodigo: Number(valores.intentosCodigo),
      minutosSesion: Number(valores.minutosSesion),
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

  private async situacionHabilitada(queryRunner: any, PersonalId: number) {
    const rows = await queryRunner.query(`
      SELECT sitrev.PersonalSituacionRevistaSituacionId
      FROM PersonalSituacionRevista sitrev
      WHERE sitrev.PersonalId = @0 AND sitrev.PersonalSituacionRevistaDesde<=@1 AND ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31')>=CAST(@1 AS DATE)
    `, [PersonalId, new Date()])
    return rows.some((r: any) => SITUACIONES_HABILITADAS.includes(r.PersonalSituacionRevistaSituacionId))
  }

  private async getAuth(queryRunner: any, PersonalId: number) {
    const rows = await queryRunner.query(`
      SELECT IndActivo, WebAuthn, PublicKey, Codigo, FechaCodigo, DATEDIFF(MINUTE, FechaCodigo, GETDATE()) MinutosDesdeCodigo, DATEDIFF(DAY, FechaCodigo, GETDATE()) DiasDesdeCodigo
      FROM AsistenteAuth WHERE PersonalId = @0
    `, [PersonalId])
    return rows[0]
  }

  // Validaciones comunes a los pasos que reciben el CUIT (11 números, sin guiones): devuelve la persona y su fila de AsistenteAuth (si existe).
  // Telefono queda vacío si no terminó el registro en el bot: solo hace falta para mandar el código
  private async validarPersona(queryRunner: any, cuitRecibido: any) {
    const cuit = String(cuitRecibido ?? '')
    if (!/^\d{11}$/.test(cuit))
      throw new ClientException('Ingresá un CUIT válido de 11 números.')

    const personas = await this.buscarPersona(queryRunner, cuit)
    if (personas.length == 0)
      throw new ClientException('No encontramos un asociado con ese CUIT.')
    // Se cuentan personas distintas: dos situaciones de revista vigentes superpuestas repiten la
    // fila del mismo PersonalId, y en ese caso alcanza con que una esté habilitada, como en back
    if (new Set(personas.map((p: any) => p.PersonalId)).size > 1)
      throw new ClientException('Se encontraron varias personas con ese CUIT, comunicate con Personal.')
    const persona = personas.find((p: any) => SITUACIONES_HABILITADAS.includes(p.PersonalSituacionRevistaSituacionId))

    if (!persona)
      throw new ClientException('No tenés permiso para usar esta aplicación. Comunicate con Personal.')

    const auth = await this.getAuth(queryRunner, persona.PersonalId)
    if (auth && !auth.IndActivo)
      throw new ClientException(MENSAJE_DESHABILITADO)

    // Primer nombre, igual que getPersonaState
    const tmpName = String(persona.name ?? '').trim().split(" ")[0].trim()
    const nombre = tmpName.charAt(0).toUpperCase() + tmpName.slice(1).toLowerCase()

    const Telefono = persona.CodigoRegistro == null ? String(persona.Telefono ?? '') : ''

    return { cuit, PersonalId: persona.PersonalId, Telefono, nombre, auth }
  }

  // Si tiene que validar su identidad antes de vincular o de confirmar con el teléfono vinculado
  private async requiereValidacion(queryRunner: any, auth: any) {
    const p = await this.getParametrosPwa(queryRunner)
    return !auth || !auth.WebAuthn || auth.FechaCodigo == null || auth.Codigo != null || p.codigoWhatsappSiempre || auth.DiasDesdeCodigo >= p.diasCodigoWhatsapp
  }

  async identificar(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const { cuit, PersonalId, nombre, auth } = await this.validarPersona(queryRunner, req.query.cuit)

      // El nombre se devuelve recién al terminar el ingreso: con solo un CUIT no se puede saber de quién es
      if (await this.requiereValidacion(queryRunner, auth)) {
        this.jsonRes({ paso: 'metodo' }, res)
        return
      }

      // Sin validación se confirma con el teléfono vinculado: nunca se entra solo con el CUIT
      this.crearProceso(res, PersonalId, cuit, nombre, 'autenticar')
      this.jsonRes({ paso: 'autenticar' }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Método que eligió la persona para validar su identidad: la cara o un código por WhatsApp
  async elegirMetodo(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const metodo = String(req.body?.metodo ?? '')
      if (!METODOS_VALIDACION.includes(metodo))
        throw new ClientException('Elegí cómo querés validar tu identidad.')

      const persona = await this.validarPersona(queryRunner, req.body?.cuit)
      const { cuit, PersonalId, nombre, auth } = persona
      // Si no hace falta validar no se manda el código: con solo un CUIT se le pisaría la validación vigente
      if (!(await this.requiereValidacion(queryRunner, auth))) {
        this.crearProceso(res, PersonalId, cuit, nombre, 'autenticar')
        this.jsonRes({ paso: 'autenticar' }, res)
        return
      }

      if (metodo === 'whatsapp') {
        this.jsonRes(await this.enviarCodigo(queryRunner, persona), res)
        return
      }

      if (!(await asistenciaController.tieneVectorFacial(queryRunner, PersonalId))) {
        this.jsonRes({ paso: 'aviso', mensaje: MENSAJE_SIN_FOTO, otroMetodo: true }, res)
        return
      }
      const deteccion = await this.getParametrosDeteccion(queryRunner)

      this.crearProceso(res, PersonalId, cuit, nombre, 'cara')
      this.jsonRes({ paso: 'cara', deteccion }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Manda el código al teléfono registrado en el bot, salvo que haya uno vigente
  private async enviarCodigo(queryRunner: any, persona: any) {
    const { cuit, PersonalId, Telefono, auth } = persona
    if (!Telefono)
      throw new ClientException('No tenés un teléfono registrado para recibir el código. Escribile al bot de Lince por WhatsApp para registrarlo y volvé a intentar.')

    const p = await this.getParametrosPwa(queryRunner)
    const telefonoDestino = p.telefonoPruebas || Telefono
    if (p.telefonoPruebas)
      console.warn(`[asistente-auth] PWAWA tiene telefonoPruebas: el código de ${cuit} va a ${p.telefonoPruebas} y no a ${Telefono}`)

    const codigoVigente = auth?.Codigo != null && auth.MinutosDesdeCodigo < p.minutosVencimientoCodigo
    let codigoEnviado = false

    if (!codigoVigente) {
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
      this.intentosCodigo.delete(PersonalId)
      codigoEnviado = true
    }

    return {
      paso: 'codigo',
      codigoEnviado,
      telefonoOculto: '…' + telefonoDestino.slice(-4),
      minutosVencimiento: p.minutosVencimientoCodigo
    }
  }

  // Al abrir la PWA: con la sesión vigente se entra directo. Consultarla no la renueva
  async consultarSesion(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const sesion = await this.getSesion(req, queryRunner)
      this.jsonRes({ activa: !!sesion, nombre: sesion?.nombre ?? '' }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Mensaje del chat: solo con sesión vigente, que se renueva con cada mensaje
  async enviarMensaje(req: any, res: Response, next: NextFunction) {
    try {
      const sesion = await this.leerSesion(req)
      if (!sesion) {
        this.jsonRes({ activa: false }, res)
        return
      }

      // Inicio: solo si no hay una conversación en curso, por ejemplo abierta en otra pestaña
      if (req.body?.inicio === true) {
        const enCurso = chatBotController.getConversacionPwa(sesion.PersonalId)
        this.renovarSesion(res, sesion.id)
        const mensajes = enCurso.length ? enCurso : await chatBotController.chatAgentPwa(sesion.PersonalId, sesion.credencial, MENSAJE_INICIO, {}, true)
        this.jsonRes({ activa: true, mensajes }, res)
        return
      }

      const mensaje = String(req.body?.mensaje ?? '').trim()
      if (!mensaje)
        throw new ClientException('Escribí un mensaje.')
      if (mensaje.length > LARGO_MAXIMO_MENSAJE)
        throw new ClientException(`El mensaje es muy largo. Escribilo en menos de ${LARGO_MAXIMO_MENSAJE} caracteres.`)

      this.renovarSesion(res, sesion.id)
      const mensajes = await chatBotController.chatAgentPwa(sesion.PersonalId, sesion.credencial, mensaje, {})
      this.jsonRes({ activa: true, mensajes }, res)
    } catch (error) {
      return next(error)
    }
  }

  // Botones de operaciones frecuentes de la PWA. Consultarlos no renueva la sesión
  async getOperaciones(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const sesion = await this.getSesion(req, queryRunner)
      this.jsonRes({ activa: !!sesion, operaciones: sesion ? await this.getOperacionesPwa(queryRunner) : [] }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Operación directa, sin la IA: solo las configuradas en PWAOP sin mensaje
  async ejecutarOperacion(req: any, res: Response, next: NextFunction) {
    const id = String(req.body?.id ?? '').trim()
    const usuario = 'anon'
    let sesion: any
    let operacion: any
    const queryRunner = await dbServer.connection(usuario)
    try {
      sesion = await this.getSesion(req, queryRunner)
      if (sesion)
        operacion = (await this.getOperacionesPwa(queryRunner)).find(op => op.id === id && !op.mensaje)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }

    try {
      if (!sesion) {
        this.jsonRes({ activa: false }, res)
        return
      }
      if (!operacion)
        throw new ClientException('Esa operación no está disponible.')

      this.renovarSesion(res, sesion.id)
      const mensajes = await chatBotController.operacionPwa(sesion.PersonalId, operacion.id, operacion.texto)
      this.jsonRes({ activa: true, mensajes }, res)
    } catch (error) {
      return next(error)
    }
  }

  // Lista de PWAOP ordenada. Las que tienen mensaje se mandan a la IA; las demás tienen que existir
  // como operación en mess. Una mal cargada se deja afuera y se avisa en la consola
  private async getOperacionesPwa(queryRunner: any) {
    const lista = await this.leerParametro(queryRunner, PARAMETRO_OPERACIONES, [])
    if (!Array.isArray(lista)) {
      console.error(`[asistente-auth] El parámetro general ${PARAMETRO_OPERACIONES} tiene que ser una lista`)
      throw new ClientException(MENSAJE_NO_DISPONIBLE)
    }

    const operaciones = []
    for (const op of lista) {
      const id = String(op?.id ?? '').trim()
      const mensaje = String(op?.mensaje ?? '').trim()
      const valida = id && String(op?.texto ?? '').trim() && String(op?.icono ?? '').trim()
        && GRUPOS_OPERACION.includes(op?.grupo) && Number.isFinite(Number(op?.orden))
        && (mensaje || chatBotController.existeOperacionPwa(id))
      if (!valida) {
        console.error(`[asistente-auth] Operación mal cargada en ${PARAMETRO_OPERACIONES}, se deja afuera: ${JSON.stringify(op)}`)
        continue
      }
      operaciones.push({
        id,
        texto: String(op.texto).trim(),
        icono: String(op.icono).trim(),
        color: op.color ? String(op.color) : null,
        grupo: op.grupo,
        orden: Number(op.orden),
        mensaje: mensaje || null
      })
    }
    return operaciones.sort((a, b) => a.orden - b.orden)
  }

  // Conversación en curso, para mostrarla al volver a abrir la app
  async getConversacion(req: any, res: Response, next: NextFunction) {
    try {
      const sesion = await this.leerSesion(req)
      this.jsonRes({ activa: !!sesion, mensajes: sesion ? chatBotController.getConversacionPwa(sesion.PersonalId) : [] }, res)
    } catch (error) {
      return next(error)
    }
  }

  // La conexión se libera enseguida: la respuesta de la IA puede demorar
  private async leerSesion(req: any) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      return await this.getSesion(req, queryRunner)
    } finally {
      await queryRunner.release()
    }
  }

  // Al salir se desvincula el teléfono: el próximo ingreso pide validar la identidad, en este u otro teléfono
  async salir(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const sesion = await this.getSesion(req, queryRunner)
      if (!sesion)
        throw new ClientException('Tu sesión venció. Cerrá y volvé a abrir la aplicación para salir.')

      await queryRunner.query(`UPDATE AsistenteAuth SET PublicKey=NULL, WebAuthn=NULL, Codigo=NULL, FechaCodigo=NULL WHERE PersonalId=@0`, [sesion.PersonalId])

      this.sesiones.delete(sesion.id)
      chatBotController.borrarConversacionPwa(sesion.PersonalId)
      res.clearCookie(COOKIE_SESION, OPCIONES_COOKIE)

      this.jsonRes({ salio: true }, res)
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
      const { cuit, PersonalId, nombre, auth } = await this.validarPersona(queryRunner, req.body?.cuit)
      const p = await this.getParametrosPwa(queryRunner)

      if (!auth || auth.Codigo == null)
        throw new ClientException('No hay un código pendiente. Volvé a elegir cómo validar tu identidad.')
      if (auth.MinutosDesdeCodigo >= p.minutosVencimientoCodigo)
        throw new ClientException('El código venció. Volvé a elegir cómo validar tu identidad para recibir uno nuevo.')

      // El intento se cuenta antes de comparar: varios pedidos juntos no ganan intentos
      const intentos = (this.intentosCodigo.get(PersonalId) ?? 0) + 1
      this.intentosCodigo.set(PersonalId, intentos)
      const correcto = String(req.body?.codigo ?? '').trim() === String(auth.Codigo).trim()
      if (intentos > p.intentosCodigo || (!correcto && intentos === p.intentosCodigo)) {
        await queryRunner.query(`UPDATE AsistenteAuth SET Codigo=NULL, FechaCodigo=NULL WHERE PersonalId=@0 AND Codigo=@1`, [PersonalId, auth.Codigo])
        this.jsonRes({ validado: false, paso: 'metodo', mensaje: MENSAJE_CODIGO_ANULADO }, res)
        return
      }
      if (!correcto)
        throw new ClientException('El código no es correcto.')

      // Con dos pedidos a la vez, el código lo consume uno solo
      const [consumo] = await queryRunner.query(
        `UPDATE AsistenteAuth SET Codigo=NULL, UltimoAcceso=GETDATE() WHERE PersonalId=@0 AND Codigo=@1; SELECT @@ROWCOUNT AS actualizadas`,
        [PersonalId, auth.Codigo]
      )
      if (!consumo.actualizadas)
        throw new ClientException('El código no es correcto.')
      this.intentosCodigo.delete(PersonalId)

      const paso = auth.WebAuthn ? 'autenticar' : 'vincular'
      this.crearProceso(res, PersonalId, cuit, nombre, paso)
      this.jsonRes({ validado: true, paso }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // La cara coincidió: vale lo mismo que un código validado. Devuelve el paso que sigue
  private async registrarCaraValidada(PersonalId: number, cuit: string): Promise<PasoProceso> {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      await queryRunner.query(
        `IF EXISTS(SELECT PersonalId FROM AsistenteAuth WHERE PersonalId=@0) UPDATE AsistenteAuth SET Codigo=NULL, FechaCodigo=GETDATE(), FechaReconocimientoFacial=GETDATE(), UltimoAcceso=GETDATE(), Identificador=@1 WHERE PersonalId=@0 ELSE INSERT INTO AsistenteAuth (PersonalId, Identificador, FechaVinculacion, UltimoAcceso, IndActivo, FechaCodigo, FechaReconocimientoFacial) VALUES (@0,@1,GETDATE(),GETDATE(),1,GETDATE(),GETDATE())`,
        [PersonalId, cuit]
      )
      const auth = await this.getAuth(queryRunner, PersonalId)
      return auth?.WebAuthn ? 'autenticar' : 'vincular'
    } finally {
      await queryRunner.release()
    }
  }

  // Foto de la cara de la persona que eligió ese método: se compara con la de su legajo
  async rostro(req: any, res: Response, next: NextFunction) {
    try {
      const actual = this.getProceso(req, 'cara')
      if (!actual) {
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }
      const { id, proceso } = actual

      const foto = String(req.body?.foto ?? '')
      if (!foto)
        throw new ClientException('Falta la foto. Sacala de nuevo.')
      // Se compara una foto por vez, para que dos pedidos juntos no ganen intentos
      if (proceso.comparando)
        throw new ClientException('Todavía estamos verificando tu foto. Esperá unos segundos.')

      // El intento se cuenta antes de comparar y se devuelve si no se pudo comparar
      proceso.comparando = true
      proceso.intentosCara++
      let comparacion: any
      try {
        comparacion = await this.compararRostro(proceso.PersonalId, foto)
      } catch (error) {
        proceso.intentosCara--
        throw error
      } finally {
        proceso.comparando = false
      }

      // Si venció mientras se comparaba, crearProceso pudo borrarlo
      if (this.procesos.get(id) !== proceso) {
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }

      if (!comparacion.tieneVector) {
        this.borrarProceso(res, id)
        this.jsonRes({ paso: 'aviso', mensaje: MENSAJE_SIN_FOTO, otroMetodo: true }, res)
        return
      }

      if (comparacion.rostrosDetectados !== 1) {
        proceso.intentosCara--
        const mensaje = comparacion.rostrosDetectados > 1
          ? 'Tiene que aparecer solo tu cara en la foto.'
          : 'No vemos tu cara. Ponete de frente y con buena luz.'
        this.jsonRes({ paso: 'cara', mensaje, intentosRestantes: null }, res)
        return
      }

      if (!comparacion.encontrado) {
        const intentosRestantes = INTENTOS_CARA - proceso.intentosCara
        if (intentosRestantes <= 0) {
          this.borrarProceso(res, id)
          this.jsonRes({ paso: 'aviso', mensaje: MENSAJE_CARA_FALLIDA, otroMetodo: true }, res)
          return
        }
        this.jsonRes({ paso: 'cara', mensaje: 'Tu cara no coincide con la foto que tenemos.', intentosRestantes }, res)
        return
      }

      // Se sigue solo si la cara coincidió: vincular este teléfono o confirmar con el ya vinculado
      proceso.paso = await this.registrarCaraValidada(proceso.PersonalId, proceso.cuit)
      this.jsonRes({ paso: proceso.paso }, res)
    } catch (error) {
      return next(error)
    }
  }

  // Opciones para crear la credencial en el teléfono, con un desafío nuevo
  async opcionesVincular(req: any, res: Response, next: NextFunction) {
    try {
      const actual = this.getProceso(req, 'vincular')
      if (!actual) {
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }
      const { proceso } = actual
      const { rpID } = this.getConfigWebAuthn()

      const opciones = await generateRegistrationOptions({
        rpName: 'Lince Seguridad',
        rpID,
        userName: proceso.cuit,
        userDisplayName: proceso.nombre,
        userID: new TextEncoder().encode(String(proceso.PersonalId)),
        attestationType: 'none',
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        supportedAlgorithmIDs: ALGORITMOS_WEBAUTHN
      })
      proceso.desafio = opciones.challenge

      this.jsonRes({ paso: 'vincular', opciones }, res)
    } catch (error) {
      return next(error)
    }
  }

  // Graba la credencial creada en el teléfono y abre la sesión
  async vincular(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const actual = this.getProceso(req, 'vincular')
      if (!actual) {
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }
      const { id, proceso } = actual
      const { PersonalId } = proceso
      const { rpID, origin } = this.getConfigWebAuthn()
      const { minutosSesion } = await this.getParametrosPwa(queryRunner)

      const desafio = proceso.desafio
      proceso.desafio = ''
      let verificacion: any
      try {
        if (!desafio) throw new Error('No hay un desafío pendiente')
        verificacion = await verifyRegistrationResponse({
          response: req.body?.respuesta,
          expectedChallenge: desafio,
          expectedOrigin: origin,
          expectedRPID: rpID,
          requireUserVerification: true,
          supportedAlgorithmIDs: ALGORITMOS_WEBAUTHN
        })
        if (!verificacion.verified) throw new Error('La credencial no pasó la verificación')
      } catch (error) {
        console.error(`[asistente-auth] No se pudo vincular el teléfono de PersonalId ${PersonalId}:`, error)
        throw new ClientException(MENSAJE_NO_CONFIRMADO)
      }

      const credencial: string = verificacion.registrationInfo.credential.id
      const clavePublica = Buffer.from(verificacion.registrationInfo.credential.publicKey).toString('base64url')
      if (credencial.length > LARGO_MAXIMO_CREDENCIAL || clavePublica.length > LARGO_MAXIMO_CREDENCIAL) {
        console.error(`[asistente-auth] La credencial de PersonalId ${PersonalId} no entra en AsistenteAuth: id de ${credencial.length} y clave de ${clavePublica.length} caracteres`)
        throw new ClientException('No pudimos vincular este teléfono. Comunicate con soporte.')
      }

      await queryRunner.startTransaction()

      // Con bloqueo: dos teléfonos a la vez no pueden quedar vinculados
      const filas = await queryRunner.query(
        `SELECT WebAuthn, IndActivo FROM AsistenteAuth WITH (UPDLOCK, HOLDLOCK) WHERE PersonalId=@0`,
        [PersonalId]
      )
      if (!filas[0]?.IndActivo)
        throw new ClientException(MENSAJE_DESHABILITADO)
      if (filas[0].WebAuthn) {
        await queryRunner.rollbackTransaction()
        this.borrarProceso(res, id)
        this.jsonRes({ paso: 'aviso', mensaje: MENSAJE_OTRO_TELEFONO }, res)
        return
      }

      await queryRunner.query(
        `UPDATE AsistenteAuth SET PublicKey=@1, WebAuthn=@2, FechaVinculacion=GETDATE(), UltimoAcceso=GETDATE() WHERE PersonalId=@0`,
        [PersonalId, clavePublica, credencial]
      )

      await queryRunner.commitTransaction()

      this.abrirSesion(res, id, proceso, credencial, minutosSesion)
      this.jsonRes({ paso: 'listo', nombre: proceso.nombre }, res)
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Opciones para confirmar con el teléfono vinculado, con un desafío nuevo
  async opcionesAutenticar(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const actual = this.getProceso(req, 'autenticar')
      if (!actual) {
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }
      const { id, proceso } = actual
      const { rpID } = this.getConfigWebAuthn()

      const auth = await this.getAuth(queryRunner, proceso.PersonalId)
      if (!auth?.IndActivo)
        throw new ClientException(MENSAJE_DESHABILITADO)
      // Se desvinculó después de identificarse: hay que empezar de nuevo
      if (!auth.WebAuthn) {
        this.borrarProceso(res, id)
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }

      const opciones = await generateAuthenticationOptions({
        rpID,
        allowCredentials: [{ id: auth.WebAuthn, transports: ['internal'] }],
        userVerification: 'required'
      })
      proceso.desafio = opciones.challenge

      this.jsonRes({ paso: 'autenticar', opciones }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  // Comprueba la firma del teléfono vinculado y abre la sesión
  async autenticar(req: any, res: Response, next: NextFunction) {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const actual = this.getProceso(req, 'autenticar')
      if (!actual) {
        this.jsonRes({ paso: 'cuit', mensaje: MENSAJE_PROCESO_VENCIDO }, res)
        return
      }
      const { id, proceso } = actual
      const { PersonalId } = proceso
      const { rpID, origin } = this.getConfigWebAuthn()
      const { minutosSesion } = await this.getParametrosPwa(queryRunner)

      const desafio = proceso.desafio
      proceso.desafio = ''

      const auth = await this.getAuth(queryRunner, PersonalId)
      if (!auth?.IndActivo)
        throw new ClientException(MENSAJE_DESHABILITADO)

      try {
        if (!desafio) throw new Error('No hay un desafío pendiente')
        if (!auth.WebAuthn || !auth.PublicKey) throw new Error('No hay un teléfono vinculado')
        const verificacion = await verifyAuthenticationResponse({
          response: req.body?.respuesta,
          expectedChallenge: desafio,
          expectedOrigin: origin,
          expectedRPID: rpID,
          // AsistenteAuth no tiene columna para el contador de usos: con 0 no se controla
          credential: { id: auth.WebAuthn, publicKey: new Uint8Array(Buffer.from(auth.PublicKey, 'base64url')), counter: 0 },
          requireUserVerification: true
        })
        if (!verificacion.verified) throw new Error('La firma no es válida')
      } catch (error) {
        console.error(`[asistente-auth] No se pudo confirmar el teléfono de PersonalId ${PersonalId}:`, error)
        throw new ClientException(MENSAJE_NO_CONFIRMADO)
      }

      // Se vuelve a exigir la misma credencial activa, por si cambió mientras se verificaba
      const [acceso] = await queryRunner.query(
        `UPDATE AsistenteAuth SET UltimoAcceso=GETDATE() WHERE PersonalId=@0 AND IndActivo=1 AND WebAuthn=@1; SELECT @@ROWCOUNT AS actualizadas`,
        [PersonalId, auth.WebAuthn]
      )
      if (!acceso.actualizadas)
        throw new ClientException(MENSAJE_NO_CONFIRMADO)

      this.abrirSesion(res, id, proceso, auth.WebAuthn, minutosSesion)
      this.jsonRes({ paso: 'listo', nombre: proceso.nombre }, res)
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

}
