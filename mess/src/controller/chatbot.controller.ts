import { BaseController, ClientException } from "./base.controller.ts";
import type { NextFunction, Request, Response } from "express";
import { existsSync, readFileSync } from "node:fs";
import CryptoJS from 'crypto-js';
import { botServer, dbServer } from "../index.ts";
import { documentosController, personalController, novedadController, objetivoController, asistenciaController } from "./controller.module.ts";
import { PersonalController } from "./personal.controller.ts";
import { DocumentosController } from "./documentos.controller.ts";
import { ChatOrigin } from "./chat.origin.enum.ts";
import { ChatRole } from "./chat.role.enum.ts";
import { FileUploadController } from "./file-upload.controller.ts";
import type { QueryRunner } from "typeorm";

// Texto que acompaña al botón del documento en la PWA
const MENSAJE_PWA_DOCUMENTO = 'Te envío el documento. Tocalo para descargarlo.'

const PREFIJO_CHAT_PWA = 'pwa-'
const MENSAJE_PWA_SIN_RESPUESTA = 'No pudimos responderte. Probá de nuevo en unos minutos.'
const MENSAJE_PWA_A_MEDIAS = 'No pudimos terminar de responderte y puede que tu pedido se haya registrado. Consultá cómo quedó antes de repetirlo.'
const MENSAJE_PWA_OPERACION = 'No pudimos hacer la operación. Probá de nuevo en unos minutos.'

// Respuesta de una operación directa de la PWA; los documentos son los de getURLDocumentoNew
type RespuestaOperacion = { texto: string, documentos?: { documentoUrl: string, DocumentoId: number }[] }

// Orígenes de una conversación, para el filtro y la etiqueta de la pantalla Conversaciones
const ORIGEN_TODAS = 'TODAS'
const ORIGENES_CONVERSACION = [
  { value: ORIGEN_TODAS, label: 'Todas', color: 'default' },
  { value: ChatOrigin.MENSAJERIA, label: 'WhatsApp', color: 'green' },
  { value: ChatOrigin.PWA, label: 'PWA', color: 'blue' },
  { value: ChatOrigin.WEB, label: 'Web', color: 'default' },
]

export class ChatBotController extends BaseController {
  private async getAgentsData(queryRunner: any) {
    const agents = await queryRunner.query(`
      SELECT
        prompt.ChatBotPromptCodigo,
        prompt.Descripcion,
        prompt.Tipo,
        prompt.Prompt,
        prompt.IaTools,
        prompt.BasePrompt,
        prompt.Activo
      FROM ChatBotPrompt prompt
      ORDER BY prompt.ChatBotPromptCodigo
    `)

    const prompts = ['BMA', 'LP'].map(code => {
      const agent = agents.find((agent: any) => String(agent.ChatBotPromptCodigo).trim() === code)
      return { code, Prompt: agent ? agent.Prompt ?? '' : null, IaTools: agent ? agent.IaTools ?? '' : null }
    })
    return {
      agents,
      iaPromptHash: CryptoJS.SHA256(JSON.stringify(prompts.map(agent => [agent.code, agent.Prompt]))).toString(CryptoJS.enc.Hex),
      iaToolsHash: CryptoJS.SHA256(JSON.stringify(prompts.map(agent => [agent.code, agent.IaTools]))).toString(CryptoJS.enc.Hex)
    }
  }

  async getAgents(req: Request, res: Response, next: NextFunction) {
    const usuario = BaseController.getUser(res)
    const queryRunner = await dbServer.connection(usuario)

    try {
      return this.jsonRes(await this.getAgentsData(queryRunner), res, 'ok')
    } catch (err) {
      return next(err)
    } finally {
      await queryRunner.release()
    }
  }

  async setAgents(req: Request, res: Response, next: NextFunction) {
    const agents = req.body?.agents
    const deletedCodesInput = req.body?.deletedCodes ?? []
    if (!Array.isArray(agents))
      return next(new ClientException('No se recibió una lista de agentes válida'))
    if (!Array.isArray(deletedCodesInput))
      return next(new ClientException('No se recibió una lista de eliminaciones válida'))

    const normalizedAgents = agents.map((agent: any) => ({
      ChatBotPromptCodigo: String(agent?.ChatBotPromptCodigo ?? '').trim(),
      Descripcion: String(agent?.Descripcion ?? '').trim() || null,
      Prompt: agent?.Prompt == null ? null : String(agent.Prompt),
      IaTools: agent?.IaTools == null ? null : String(agent.IaTools),
      Tipo: String(agent?.Tipo ?? '').trim() || null,
      BasePrompt: !!agent?.BasePrompt,
      Activo: !!agent?.Activo
    }))

    if (normalizedAgents.some((agent: any) => !agent.ChatBotPromptCodigo || agent.ChatBotPromptCodigo.length > 5))
      return next(new ClientException('El código del agente es obligatorio y admite hasta 5 caracteres'))

    // if (normalizedAgents.some((agent: any) => !agent.Descripcion || agent.Descripcion.length > 50))
    //   return next(new ClientException('La descripción del agente es obligatoria y admite hasta 50 caracteres'))

    if (normalizedAgents.some((agent: any) => !agent.Tipo))
      return next(new ClientException('El tipo del agente es obligatorio'))

    if (normalizedAgents.some((agent: any) => !agent.Prompt?.trim()))
      return next(new ClientException('El prompt del agente es obligatorio'))

    if (normalizedAgents.some((agent: any) => !agent.IaTools?.trim()))
      return next(new ClientException('IA Tools del agente es obligatorio'))

    const requestedCodes = new Set(normalizedAgents.map((agent: any) => agent.ChatBotPromptCodigo))
    if (requestedCodes.size !== normalizedAgents.length)
      return next(new ClientException('La lista contiene códigos de agentes repetidos'))

    const deletedCodes = deletedCodesInput.map((code: any) => String(code ?? '').trim())
    if (deletedCodes.some((code: string) => !code || code.length > 5))
      return next(new ClientException('La lista de eliminaciones contiene un código inválido'))

    const uniqueDeletedCodes = new Set(deletedCodes)
    if (uniqueDeletedCodes.size !== deletedCodes.length)
      return next(new ClientException('La lista de eliminaciones contiene códigos repetidos'))

    if (deletedCodes.some((code: string) => requestedCodes.has(code)))
      return next(new ClientException('Un agente no puede guardarse y eliminarse al mismo tiempo'))

    if (deletedCodes.includes('BMA'))
      return next(new ClientException('No se puede eliminar el agente principal BMA'))
    if (deletedCodes.includes('LP'))
      return next(new ClientException('No se puede eliminar el Lige Prompt LP'))
    // if (deletedCodes.includes('BP'))
    //   return next(new ClientException('No se puede eliminar el Lige Prompt BP'))
    const mainAgent = normalizedAgents.find((agent: any) => agent.ChatBotPromptCodigo === 'BMA')
    const ligeAgent = normalizedAgents.find((agent: any) => agent.ChatBotPromptCodigo === 'LP')
    // Valida que IaTools de cada agente sea un arreglo JSON
    for (const agent of normalizedAgents) {
      let tools: any
      try {
        tools = JSON.parse(agent.IaTools)
      } catch (err) {
        return next(new ClientException(`IA Tools de ${agent.ChatBotPromptCodigo} no contiene un JSON válido`))
      }
      if (!Array.isArray(tools))
        return next(new ClientException(`IA Tools de ${agent.ChatBotPromptCodigo} debe ser un arreglo JSON`))
    }

    const usuario = BaseController.getUser(res)
    const ip = this.getRemoteAddress(req)
    const fecha = new Date()
    const queryRunner = await dbServer.connection(usuario)

    try {
      await queryRunner.startTransaction()

      const currentAgents = await queryRunner.query(`
        SELECT ChatBotPromptCodigo, Prompt, IaTools
        FROM ChatBotPrompt WITH (UPDLOCK, HOLDLOCK)
      `)
      const currentCodes = new Set(currentAgents.map((agent: any) => String(agent.ChatBotPromptCodigo).trim()))

      if (mainAgent) {
        const currentMain = currentAgents.find((agent: any) => String(agent.ChatBotPromptCodigo).trim() === 'BMA')
        if (!currentMain)
          throw new ClientException('No se encontró el agente principal BMA. Recargue la sección')
      }

      if (mainAgent || ligeAgent) {
        const prompts = ['BMA', 'LP'].map(code => {
          const agent = currentAgents.find((agent: any) => String(agent.ChatBotPromptCodigo).trim() === code)
          return { code, Prompt: agent ? agent.Prompt ?? '' : null, IaTools: agent ? agent.IaTools ?? '' : null }
        })
        const iaPromptHash = CryptoJS.SHA256(JSON.stringify(prompts.map(agent => [agent.code, agent.Prompt]))).toString(CryptoJS.enc.Hex)
        const iaToolsHash = CryptoJS.SHA256(JSON.stringify(prompts.map(agent => [agent.code, agent.IaTools]))).toString(CryptoJS.enc.Hex)
        if (req.body.iaPromptHash !== iaPromptHash || req.body.iaToolsHash !== iaToolsHash)
          throw new ClientException('Hay cambios posteriores a la última lectura')
      }

      const currentLige = currentAgents.find((agent: any) => String(agent.ChatBotPromptCodigo).trim() === 'LP')
      const lpChanged = !!ligeAgent && (
        !currentLige || ligeAgent.Prompt !== currentLige.Prompt || ligeAgent.IaTools !== currentLige.IaTools
      )

      if (deletedCodes.some((code: string) => !currentCodes.has(code)))
        throw new ClientException('Uno de los agentes a eliminar ya no existe. Recargue la sección')

      for (const code of deletedCodes) {
        await queryRunner.query(`
          DELETE FROM ChatBotPrompt
          WHERE ChatBotPromptCodigo = @0
        `, [code])
      }

      for (const agent of normalizedAgents) {
        if (currentCodes.has(agent.ChatBotPromptCodigo)) {
          await queryRunner.query(`
            UPDATE ChatBotPrompt
            SET Descripcion = @1,
                Prompt = @2,
                IaTools = @3,
                AudFechaMod = @4,
                AudUsuarioMod = @5,
                AudIpMod = @6,
                Tipo = @7,
                BasePrompt = @8,
                Activo = @9
            WHERE ChatBotPromptCodigo = @0
          `, [
            agent.ChatBotPromptCodigo,
            agent.Descripcion,
            agent.Prompt,
            agent.IaTools,
            fecha,
            usuario,
            ip,
            agent.Tipo,
            agent.BasePrompt,
            agent.Activo
          ])
        } else {
          await queryRunner.query(`
            INSERT INTO ChatBotPrompt (
              ChatBotPromptCodigo,
              Descripcion,
              Prompt,
              IaTools,
              AudFechaIng,
              AudFechaMod,
              AudUsuarioIng,
              AudUsuarioMod,
              AudIpIng,
              AudIpMod,
              Tipo,
              BasePrompt,
              Activo
            ) VALUES (@0, @1, @2, @3, @4, @4, @5, @5, @6, @6, @7, @8, @9)
          `, [
            agent.ChatBotPromptCodigo,
            agent.Descripcion,
            agent.Prompt,
            agent.IaTools,
            fecha,
            usuario,
            ip,
            agent.Tipo,
            agent.BasePrompt,
            agent.Activo
          ])
        }
      }

      const data = await this.getAgentsData(queryRunner)
      await queryRunner.commitTransaction()

      return this.jsonRes({ ...data }, res, 'Agentes guardados')
    } catch (err) {
      await this.rollbackTransaction(queryRunner)
      return next(err)
    } finally {
      await queryRunner.release()
    }
  }

  async reinicia(req: Request, res: Response, next: NextFunction) {
    const chatId = String(req.body.chatId ?? '').trim()
    // Desde Chat no se puede reiniciar una conversación activa de WhatsApp o de la PWA
    const historial = botServer.iaHistorial[chatId]
    if (historial && !historial.finished && historial.origen !== ChatOrigin.WEB)
      return next(new ClientException(`Esta persona tiene una conversación activa en ${historial.origen}. No se puede reiniciar desde la web.`))

    // Se borra la sesión: el próximo mensaje arranca de cero en AUTH
    delete botServer.iaHistorial[chatId]
    const ret = {}
    return this.jsonRes(ret, res, 'Chat reiniciado correctamente');
  }

  async gotoFlow(req: Request, res: Response, next: NextFunction) {
    const telefono = req.body.telefono
    const flow = req.body.flow

    await botServer.runFlow(telefono, flow)

    const ret = null
    return this.jsonRes(ret, res);

  }
  getChatBotStatus(req: Request, res: Response, next: NextFunction) {
    //  const ret = botServer.status()
    const ret = null
    return this.jsonRes(ret, res);
  }
  delay: number = 1000

  getDelay() {
    return this.delay
  }

  setDelay(delay: number) {
    this.delay = delay
  }

  async getChatBotDelay(req: any, res: Response, next: NextFunction) {
    const delay = this.getDelay()
    return this.jsonRes(delay, res);
  }

  async setChatBotDelay(req: any, res: Response, next: NextFunction) {
    const ms = req.body.ms
    this.setDelay(ms)
    return this.getDelay()
  }

  async sendAlert(req: any, res: Response, next: NextFunction) {
    const nodo = req.body.nodo
    const estado = req.body.estado
    const apiKey = req.body.apiKey
    const ret = null

    if (apiKey != "12345678")
      return this.jsonRes(ret, res);

    try {
      //await botServer.sendMsg('5491144050522', `Nodo ${nodo} ${estado}`)
      //await botServer.sendMsg('5491131624773', `Nodo ${nodo} ${estado}`)

    } catch (error) {
      //      console.log('Error enviando msg',error)    
    }

    return this.jsonRes(ret, res);

  }

  async getChatBotQR(req: any, res: Response, next: NextFunction) {
    const pathArchivos = './bot.qr.png'
    try {
      if (!existsSync(pathArchivos))
        throw new ClientException(`El archivo Imagen no existe`, { 'path': pathArchivos });

      const resBuffer = readFileSync(pathArchivos)
      res.setHeader('Content-Length', resBuffer.length);
      res.write(resBuffer);
      res.end();
    } catch (error) {
      return next(error)
    } finally {
    }
  }

  async addToDocLog(doc_id: number, telefono: string, PersonalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    const fechaActual = new Date()
    try {
      await queryRunner.query(`INSERT INTO DocumentoDescargaLog (DocumentoId, FechaDescarga, Telefono, PersonalId, AudUsuarioIng, AudIpIng, AudFechaIng)
        VALUES (@0,@1,@2,@3,@4,@5,@6)`,
        [doc_id, fechaActual, telefono, PersonalId, usuario, '127.0.0.1', fechaActual])
    } finally {
      await queryRunner.release()
    }
  }

  static async enqueBotMsg(personal_id: number, texto_mensaje: string, clase_mensaje: string, usuario: string, ip: string) {
    const queryRunner = await dbServer.connection(usuario)

    const fechaActual = new Date()
    try {
      const existsTel = await queryRunner.query(`SELECT PersonalId FROM BotRegTelefonoPersonal WHERE PersonalId = @0`, [personal_id])
      if (existsTel.length == 0) throw new ClientException(`El personal no tiene un telefono registrado.`)

      await queryRunner
        .query(`INSERT INTO BotColaMensajes (FechaIngreso, PersonalId, ClaseMensaje, TextoMensaje, FechaProceso, AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudFechaMod, AudIpMod) 
            VALUES (@0,@1,@2,@3,@4,@5,@6,@7,@8,@9,@10)`, [fechaActual, personal_id, clase_mensaje, texto_mensaje, null, usuario, ip, fechaActual, usuario, fechaActual, ip])
      return true

    } catch (error) {
      return false
    } finally {
      await queryRunner.release()
    }
  }


  static async getColaMsg() {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    const fechaActual = new Date()
    return queryRunner.query(`
      SELECT col.FechaIngreso, col.PersonalId, tel.Telefono, col.TextoMensaje,
      1 
      FROM BotColaMensajes col 
      JOIN BotRegTelefonoPersonal tel ON tel.PersonalId = col.PersonalId
      WHERE col.FechaProceso IS NULL`, [])
  }

  static async updColaMsg(fecha_ingreso: Date, personal_id: number, method: string, provider: string) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    const fechaActual = new Date()

    if (!method && !provider) throw new Error('Se debe especificar al menos method o provider para actualizar el mensaje en cola.');

    return queryRunner.query(`UPDATE BotColaMensajes SET FechaProceso = @0, AudUsuarioMod=@3, AudFechaMod=@0, AudIpMod=@4 , SentMethod=@5, SentProvider=@6
      WHERE FechaIngreso = @1 AND PersonalId = @2`, [fechaActual, fecha_ingreso, personal_id, usuario, '127.0.0.1', method, provider]);
  }


  async getChatBotAgent(queryRunner: QueryRunner, ChatBotPromptCodigo: string, origen: ChatOrigin) {
    const rows = await queryRunner.query(
      `SELECT ChatBotPromptCodigo, Prompt, Tipo, IaTools, BasePrompt FROM ChatBotPrompt WHERE ChatBotPromptCodigo = @0 and Activo=1`,
      [ChatBotPromptCodigo]
    )
    // Se devuelve como resultado para que la IA lo reciba en transferirAgente
    if (rows.length === 0)
      return { Error: 'AGENTE_INEXISTENTE', mensaje: `No existe un agente activo con código ${ChatBotPromptCodigo}.` }

    if (rows[0].BasePrompt == 0) {
      // prompt base + agent
      const basePrompt = await queryRunner.query(`SELECT ChatBotPromptCodigo, Prompt, IaTools FROM ChatBotPrompt WHERE BasePrompt=1 and Activo=1`)
      if (basePrompt.length > 0) {
        // todo: inyectar prompt de agente en lugar especifico del prompt base
        rows[0].Prompt = `${basePrompt[0].Prompt}\n\n[Agente Activo: ${rows[0].Tipo}]\n\n${rows[0].Prompt}\n\n[Fin Agente Activo]`
        // Tools del base + las del agente
        const toolsBase = basePrompt[0].IaTools ? JSON.parse(basePrompt[0].IaTools) : []
        const toolsAgente = rows[0].IaTools ? JSON.parse(rows[0].IaTools) : []
        rows[0].IaTools = JSON.stringify([...toolsBase, ...toolsAgente])
        // console.log('Combined prompt:', rows[0].Prompt)
        // console.info('Combined IaTools:', rows[0].IaTools)
      }
    }
    // Fecha y hora actual para que la IA calcule fechas relativas y períodos
    const fechaActual = new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' })
    rows[0].Prompt = `${rows[0].Prompt}\n\n[FECHA Y HORA ACTUAL]\n${fechaActual} (hora de Argentina)`
    // Desde dónde escribe la persona (MENSAJERIA, WEB o PWA): el prompt indica qué no hacer en cada caso
    rows[0].Prompt = `${rows[0].Prompt}\n\n[ORIGEN DE LA CONVERSACIÓN]\n${origen}`
    return { ChatBotPromptCodigo: rows[0].ChatBotPromptCodigo, Prompt: rows[0].Prompt, IaTools: rows[0].IaTools }
  }

  async getChatAgent(req: any, res: any, next: any) {
    const chatId = String(req.params?.chatId ?? '').trim();
    const usuario = BaseController.getUser(res)

    const historial = botServer.iaHistorial[chatId];

    // Chat solo lee y marca las conversaciones web: las de WhatsApp y la PWA se responden por su propio canal
    if (historial?.origen !== ChatOrigin.WEB)
      return next(new ClientException(`El origen de la conversación es distinto al de este medio (${historial?.origen}).`))

    const nuevos = historial?.msgs.filter(m => m?.sendIt !== true) ?? [];

    historial?.msgs.forEach(m => { m.sendIt = true; });

    if (historial?.finished) {
      console.log(`El historial de chatId ${chatId} está marcado como finalizado. Eliminando del historial.`);
      delete botServer.iaHistorial[chatId];
    }

    return this.jsonRes({ 'response': nuevos }, res, 'ok');
  }

  // Conversaciones en memoria con el nombre de la persona. Solo lectura: no modifica iaHistorial
  async getConversaciones(req: Request, res: Response, next: NextFunction) {
    const usuario = BaseController.getUser(res)
    const queryRunner = await dbServer.connection(usuario)

    try {
      const chatIds = Object.keys(botServer.iaHistorial)
      if (!chatIds.length)
        return this.jsonRes({ conversaciones: [], origenes: [] }, res, 'ok')

      const parametros = chatIds.map((_, i) => `@${i + 1}`).join(',')
      const personas = await queryRunner.query(`
        SELECT reg.Telefono ChatId, per.PersonalId, CONCAT(TRIM(per.PersonalApellido),', ',TRIM(per.PersonalNombre)) ApellidoNombre
        FROM BotRegTelefonoPersonal reg
        JOIN Personal per ON per.PersonalId = reg.PersonalId
        WHERE reg.Telefono IN (${parametros})
        UNION ALL
        SELECT CONCAT(@0, per.PersonalId) ChatId, per.PersonalId, CONCAT(TRIM(per.PersonalApellido),', ',TRIM(per.PersonalNombre)) ApellidoNombre
        FROM Personal per
        WHERE CONCAT(@0, per.PersonalId) IN (${parametros})`,
        [PREFIJO_CHAT_PWA, ...chatIds])

      const personaPorChat = new Map<string, any>(personas.map((p: any) => [String(p.ChatId).trim(), p]))
      const conversaciones = chatIds
        .map(chatId => ({
          chatId,
          PersonalId: personaPorChat.get(chatId)?.PersonalId ?? null,
          ApellidoNombre: personaPorChat.get(chatId)?.ApellidoNombre ?? null,
          origen: botServer.iaHistorial[chatId]?.origen ?? null
        }))
        // Las que no tienen persona asociada van al final
        .sort((a, b) => Number(!a.ApellidoNombre) - Number(!b.ApellidoNombre)
          || (a.ApellidoNombre ?? a.chatId).localeCompare(b.ApellidoNombre ?? b.chatId, 'es'))

      const origenes = ORIGENES_CONVERSACION.map(o => ({
        ...o,
        cantidad: conversaciones.filter(c => o.value === ORIGEN_TODAS || c.origen === o.value).length
      }))

      return this.jsonRes({ conversaciones, origenes }, res, 'ok')
    } catch (err) {
      return next(err)
    } finally {
      await queryRunner.release()
    }
  }

  // Mensajes posteriores a ultimoId. Solo lectura: no marca sendIt ni borra las finalizadas
  async getConversacionMensajes(req: Request, res: Response, next: NextFunction) {
    try {
      const chatId = String(req.params?.chatId ?? '').trim()
      const ultimoId = Number(req.query.ultimoId ?? -1)
      if (!Number.isInteger(ultimoId))
        throw new ClientException('El id del último mensaje no es válido')

      const msgs: any[] = botServer.iaHistorial[chatId]?.msgs ?? []
      // La fecha del primer mensaje identifica a la conversación: si se reinició, los ids vuelven a empezar
      const inicio = msgs.find(m => m.fecha)?.fecha.getTime() ?? null
      const reiniciada = msgs.length > 0 && (String(inicio) !== String(req.query.inicio ?? '') || ultimoId >= msgs.length)
      const desde = reiniciada ? 0 : ultimoId + 1
      // El id es la posición: el aviso de cierre por inactividad se guarda sin id
      const mensajes = msgs.slice(desde).map((m, i) => ({ ...m, id: desde + i }))

      return this.jsonRes({ mensajes, inicio, reiniciada }, res, 'ok')
    } catch (err) {
      return next(err)
    }
  }

  // Personas de la PWA con un mensaje en proceso: se atiende uno por vez
  private procesandoPwa = new Set<number>()

  private chatIdPwa(PersonalId: number) {
    return `${PREFIJO_CHAT_PWA}${PersonalId}`
  }

  // Marca a la persona como atendida y devuelve su teléfono. Quien la llama la desmarca en su finally
  private async tomarTurnoPwa(PersonalId: number): Promise<string> {
    // Antes del control: entre el control y la marca no puede haber un await
    const telefono = await this.telefonoPwa(PersonalId)
    if (this.procesandoPwa.has(PersonalId))
      throw new ClientException('Todavía estamos respondiendo tu mensaje anterior. Esperá unos segundos.')
    this.procesandoPwa.add(PersonalId)
    return telefono
  }

  // Mensaje de la PWA de asociados: la persona sale de la sesión y su conversación es aparte de la de WhatsApp.
  // Devuelve solo las respuestas para la persona; el detalle de los errores queda en la consola.
  // oculto: mensaje que manda la app y no escribió la persona; no se muestra al recuperar la conversación
  async chatAgentPwa(PersonalId: number, webAuthn: string, message: string, data: any, oculto = false) {
    await this.tomarTurnoPwa(PersonalId)
    const chatId = this.chatIdPwa(PersonalId)
    const anterior = botServer.iaHistorial[chatId]
    const desde = anterior && !anterior.finished ? anterior.msgs.length : 0
    try {
      await this.chatAgentProcess(chatId, message, data, ChatOrigin.PWA, PersonalId, webAuthn)
    } catch (error) {
      console.error(`[IA][${chatId}] No se pudo responder: ${error?.message}`)
      const historial = botServer.iaHistorial[chatId]
      const agregados = historial?.msgs.slice(desde) ?? []
      // Sin funciones ejecutadas se descarta el intento, para que al reintentar la IA no reciba el pedido
      // dos veces. Si alguna se ejecutó, se conserva lo hecho y se avisa
      if (!agregados.some(m => m.role === ChatRole.TOOL)) {
        if (desde) historial.msgs.length = desde
        else delete botServer.iaHistorial[chatId]
        throw new ClientException(MENSAJE_PWA_SIN_RESPUESTA)
      }
      throw new ClientException(MENSAJE_PWA_A_MEDIAS)
    } finally {
      this.procesandoPwa.delete(PersonalId)
    }

    if (oculto) {
      const enviado = botServer.iaHistorial[chatId]?.msgs.slice(desde).find(m => m.role === ChatRole.USER)
      if (enviado) enviado.debug = true
    }

    const respuestas = this.mensajesPwa(chatId, desde).filter(m => m.role === ChatRole.ASSISTANT)
    if (!respuestas.length) {
      console.error(`[IA][${chatId}] La IA no devolvió una respuesta para mostrar`)
      throw new ClientException(MENSAJE_PWA_SIN_RESPUESTA)
    }
    return respuestas
  }

  // Conversación en curso de la PWA, para volver a mostrarla al abrir la app
  getConversacionPwa(PersonalId: number) {
    const chatId = this.chatIdPwa(PersonalId)
    return botServer.iaHistorial[chatId]?.finished ? [] : this.mensajesPwa(chatId, 0)
  }

  borrarConversacionPwa(PersonalId: number) {
    delete botServer.iaHistorial[this.chatIdPwa(PersonalId)]
  }

  // Las funciones del asistente identifican a la persona por el teléfono registrado en el bot
  private async telefonoPwa(PersonalId: number): Promise<string> {
    const usuario = 'anon'
    const queryRunner = await dbServer.connection(usuario)
    try {
      const registro = await queryRunner.query(`SELECT Telefono FROM BotRegTelefonoPersonal WHERE PersonalId = @0`, [PersonalId])
      if (!registro.length)
        throw new ClientException('No tenés un teléfono registrado en el bot de Lince. Escribile al bot por WhatsApp para registrarlo y volvé a intentar.')
      return registro[0].Telefono
    } finally {
      await queryRunner.release()
    }
  }

  // Operaciones de la PWA que se resuelven sin la IA. La clave es el id que se configura en PWAOP
  private operacionesPwa: Record<string, (PersonalId: number, telefono: string, queryRunner: QueryRunner) => Promise<RespuestaOperacion>> = {
    ultimoRecibo: async (PersonalId, _telefono, queryRunner) => {
      const [recibo] = await documentosController.getLastPeriodoOfComprobantes(PersonalId, 1, queryRunner)
      if (!recibo)
        return { texto: 'No encontramos recibos tuyos.' }
      return { texto: `Tu último recibo es el de ${this.periodoTexto(recibo.mes, recibo.anio)}.`, documentos: [await this.getURLDocumentoNew(recibo.DocumentoId, queryRunner)] }
    },
    ultimoMonotributo: async (PersonalId, _telefono, queryRunner) => {
      const [comprobante] = await documentosController.getLastPeriodosOfComprobantesAFIP(PersonalId, 1, queryRunner)
      if (!comprobante)
        return { texto: 'No encontramos comprobantes de monotributo tuyos.' }
      return { texto: `Tu último comprobante de monotributo es el de ${this.periodoTexto(comprobante.mes, comprobante.anio)}.`, documentos: [await this.getURLDocumentoNew(comprobante.DocumentoId, queryRunner)] }
    },
    documentosPendientes: async (PersonalId, _telefono, queryRunner) => {
      const pendientes = await personalController.getDocsPendDescarga(PersonalId)
      if (!pendientes.length)
        return { texto: 'No tenés documentos pendientes de descarga.' }
      const documentos = []
      for (const doc of pendientes)
        documentos.push(await this.getURLDocumentoNew(doc.DocumentoId, queryRunner))
      return { texto: pendientes.length === 1 ? 'Tenés 1 documento pendiente de descarga:' : `Tenés ${pendientes.length} documentos pendientes de descarga:`, documentos }
    },
    misDatos: async (PersonalId, telefono) => {
      const renglones = await personalController.getInfoPersonal(PersonalId, telefono)
      return { texto: renglones.join('\n') }
    },
    miAdelanto: async (PersonalId) => {
      const ahora = new Date()
      const limites = PersonalController.getAdelantoLimits(ahora)
      const adelantos = await PersonalController.getPersonalAdelanto(PersonalId, ahora.getFullYear(), ahora.getMonth() + 1)
      if (adelantos.length)
        return { texto: adelantos.map((a: any) => `Adelanto de ${limites.periodo}: ${this.importeTexto(a.PersonalPrestamoMonto)}, ${a.Estado}, pedido el ${a.FechaSolicitud}.`).join('\n') }
      const fechaLimite = limites.fechaLimite.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })
      if (!limites.plazoVigente)
        return { texto: `No pediste un adelanto para ${limites.periodo} y el plazo para pedirlo venció el ${fechaLimite}.` }
      return { texto: `No pediste un adelanto para ${limites.periodo}. Podés pedirlo hasta el ${fechaLimite} a las 23:59, de ${this.importeTexto(limites.minImporte)} a ${this.importeTexto(limites.maxImporte)}: escribí "Quiero pedir un adelanto".` }
    },
    miAsistencia: async (PersonalId) => {
      const { ultimoRegistro } = await asistenciaController.getEstadoAsistencia(PersonalId)
      if (!ultimoRegistro)
        return { texto: 'No tenés registros de ingreso o egreso.' }
      const tipo = ultimoRegistro.Tipo === 'ING' ? 'un ingreso' : 'un egreso'
      const fecha = new Date(ultimoRegistro.FechaHora).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
      return { texto: `Tu último registro es ${tipo} el ${fecha} en ${ultimoRegistro.Objetivo}.` }
    },
    cooperativa: async () => {
      return { texto: await personalController.getInfoEmpresa() }
    }
  }

  existeOperacionPwa(id: string) {
    return Object.prototype.hasOwnProperty.call(this.operacionesPwa, id)
  }

  // Operación directa de la PWA: queda en la conversación como el pedido de la persona y su respuesta,
  // así la IA la tiene en cuenta en los mensajes siguientes
  async operacionPwa(PersonalId: number, id: string, texto: string) {
    if (!this.existeOperacionPwa(id))
      throw new ClientException('Esa operación no está disponible.')

    const telefono = await this.tomarTurnoPwa(PersonalId)
    const chatId = this.chatIdPwa(PersonalId)
    const usuario = 'anon'
    let queryRunner: QueryRunner | undefined
    try {
      queryRunner = await dbServer.connection(usuario)
      const respuesta: RespuestaOperacion = await this.operacionesPwa[id](PersonalId, telefono, queryRunner)
      // Cada documento entregado se registra, igual que los que manda la IA
      for (const doc of respuesta.documentos ?? [])
        await this.addToDocLog(doc.DocumentoId, telefono, PersonalId)

      // Pedido y respuesta quedan en la conversación en curso para que la IA los tenga en cuenta
      const mensajes = [
        { role: ChatRole.USER, content: texto },
        { role: ChatRole.ASSISTANT, content: respuesta.texto },
        // Cada documento, como los que manda la IA: un mensaje con documentoUrl
        ...(respuesta.documentos ?? []).map(doc => ({ role: ChatRole.ASSISTANT, content: doc.documentoUrl, documentoUrl: doc.documentoUrl }))
      ]
      const historial = botServer.iaHistorial[chatId]
      // Sin conversación en memoria (por ejemplo, mess se reinició) se responde igual, sin guardarla
      if (historial) {
        for (const mensaje of mensajes)
          historial.msgs.push({ id: historial.msgs.length, agent: historial.agent, debug: false, fecha: new Date(), ...mensaje })
        historial.timestamp = Date.now()
      }
      return mensajes.filter(m => m.role === ChatRole.ASSISTANT).map(m => this.mensajePwa(m))
    } catch (error) {
      console.error(`[IA][${chatId}] La operación ${id} falló: ${error?.message}`, error?.extended ?? '')
      throw new ClientException(MENSAJE_PWA_OPERACION)
    } finally {
      await queryRunner?.release()
      this.procesandoPwa.delete(PersonalId)
    }
  }

  private periodoTexto(mes: number, anio: number) {
    return `${String(mes).padStart(2, '0')}/${anio}`
  }

  private importeTexto(importe: number) {
    return Number(importe).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
  }

  // Mensajes que ve la persona: nunca los prompts, las funciones ni los errores
  private mensajesPwa(chatId: string, desde: number) {
    const msgs = botServer.iaHistorial[chatId]?.msgs.slice(desde) ?? []
    return msgs
      .filter(m => m.content && !m.debug && (m.role === ChatRole.USER || (m.role === ChatRole.ASSISTANT && !m.tool_calls?.length)))
      .map(m => this.mensajePwa(m))
  }

  private mensajePwa(m: any) {
    // El documento llega como un mensaje con documentoUrl: en la PWA se muestra como un botón
    const url: string = m.documentoUrl
    return {
      role: m.role,
      content: url ? MENSAJE_PWA_DOCUMENTO : m.content,
      fecha: m.fecha ?? null,
      documentos: url ? [{
        nombre: url.substring(url.lastIndexOf('/') + 1),
        // Ruta dentro de la API: URL_API puede no ser accesible desde el teléfono de la persona
        ruta: encodeURI(url.replace(this.apiPath, ''))
      }] : []
    }
  }

  // PersonalIdSesion y telefonoSesion: solo para la PWA, donde el chatId no es un teléfono
  async chatAgentProcess(chatId: string, message: string, data: any, origen: ChatOrigin, PersonalIdSesion?: number, telefonoSesion?: string) {
    let recall = false
    let vuelta = 0
    // Con texto, se envía a la persona y se cierra la sesión
    let mensajeCierre = ''
    const usuario = ""
    const queryRunner = await dbServer.connection(usuario)

    try {

      if (!message)
        throw new Error('El mensaje es obligatorio')

      if (!chatId)
        throw new Error('El ID de chat es obligatorio (telefono o identificador de sesión)')


      // Sesión nueva o vencida por inactividad
      if (!botServer.iaHistorial[chatId]?.msgs?.length || botServer.iaHistorial[chatId]?.finished) {
        const agent = await this.getChatBotAgent(queryRunner, 'AUTH', origen)
        botServer.iaHistorial[chatId] = { msgs: [], tools: agent?.IaTools ? JSON.parse(agent.IaTools) : [], prompt: agent?.Prompt ?? '', agent: agent?.ChatBotPromptCodigo ?? '', origen, debug: true }
        botServer.iaHistorial[chatId].msgs.push({ id: 0, role: ChatRole.SYSTEM, content: botServer.iaHistorial[chatId].prompt, sendIt: false, agent: agent?.ChatBotPromptCodigo ?? '', debug: true });

      }
      botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.USER, content: message, agent: botServer.iaHistorial[chatId].agent, data, debug: false, fecha: new Date() });
      botServer.iaHistorial[chatId].timestamp = Date.now()

      // Ubicación compartida (WhatsApp o simulada desde el chat): la usan las funciones de asistencia
      //      if (Number.isFinite(latitud) && Number.isFinite(longitud))
      //        botServer.iaHistorial[chatId].ubicacion = { latitud, longitud, fecha: new Date() }

      // Las funciones identifican a la persona por teléfono: en la PWA es el WebAuthn de AsistenteAuth
      const telefono = telefonoSesion ?? chatId

      const now = new Date()

      do {
        recall = false
        vuelta++
        // Corte de seguridad ante un bucle de tool_calls
        if (vuelta > 10)
          throw new Error('Se superó el límite de 10 llamadas a la IA en un mismo mensaje')

        const responseIA = await botServer.servicioIA.chat({
          model: process.env.MODEL,
          messages: botServer.iaHistorial[chatId].msgs.filter(m => m.agent == botServer.iaHistorial[chatId].agent),
          stream: false,
          tools: botServer.iaHistorial[chatId].tools,
        });

        botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, ...responseIA.message, agent: botServer.iaHistorial[chatId].agent, debug: !!responseIA.message.tool_calls?.length, fecha: new Date() });
        botServer.iaHistorial[chatId].timestamp = Date.now()

        if (responseIA.message.tool_calls && responseIA.message.tool_calls.length > 0) {

          const stateRes = await personalController.getPersonaState(telefono, origen);
          const personalId = PersonalIdSesion ?? stateRes.stateData?.personalId;

          for (const tool of responseIA.message.tool_calls) {
            const args = (typeof tool.function.arguments === 'string') ? JSON.parse(tool.function.arguments) : tool.function.arguments
            // console.log(`[IA][${chatId}] Tool call: ${tool.function.name}(${JSON.stringify(tool.function.arguments)})`)
            let output = {}

            switch (tool.function.name) {
              case 'genTelCode':
                output = await personalController.genTelCode(chatId)
                break;
              case 'getPersonaState': {
                // La IA no ve el código esperado, solo si hay uno pendiente (codigoPendiente)
                const { codigo, ...estadoSinCodigo } = await personalController.getPersonaState(telefono, origen)
                output = estadoSinCodigo
                break;
              }
              case 'delTelefonoPersona': {
                // En la app el chatId no es un teléfono: se busca el registrado
                const telefonoRegistrado = origen === ChatOrigin.PWA ? await this.telefonoPwa(personalId) : chatId
                await personalController.delTelefonoPersona(telefonoRegistrado)
                output = { response: 'OK' }
                mensajeCierre = 'Listo, tu teléfono quedó desvinculado. Cuando quieras volver a usar el asistente, escribí en el chat de WhatsApp para volver a vincular tu número.'
                break;
              }
              case 'removeCode':
                output = await personalController.removeCode(chatId)
                break;
              case 'validarCodigo': {
                // Compara en el backend, igual que flowLogin; 3 intentos fallidos desvinculan el teléfono
                if (!stateRes.codigo) {
                  output = { resultado: 'SIN_CODIGO_PENDIENTE' }
                  break;
                }
                if (String(args.codigo ?? '').trim() === String(stateRes.codigo).trim()) {
                  await personalController.removeCode(chatId)
                  botServer.iaHistorial[chatId].intentosCodigo = 0
                  output = { resultado: 'VALIDO' }
                  break;
                }
                const intentos = (botServer.iaHistorial[chatId].intentosCodigo ?? 0) + 1
                botServer.iaHistorial[chatId].intentosCodigo = intentos
                if (intentos >= 3) {
                  await personalController.delTelefonoPersona(chatId)
                  output = { resultado: 'BLOQUEADO', mensaje: 'Se superaron los 3 intentos. El teléfono fue desvinculado.' }
                } else {
                  output = { resultado: 'INVALIDO', intentosRestantes: 3 - intentos }
                }
                break;
              }
              case 'getInfoPersonal':
                output = await personalController.getInfoPersonal(personalId, telefono)
                break;
              case 'getInfoEmpresa':
                output = await personalController.getInfoEmpresa()
                break;
              case 'getLastPeriodosOfComprobantesAFIP':
                output = await documentosController.getLastPeriodosOfComprobantesAFIP(personalId, DocumentosController.maxCantPeriodos, queryRunner)
                break;
              case 'getLastPeriodoOfComprobantes':
                output = await documentosController.getLastPeriodoOfComprobantes(personalId, DocumentosController.maxCantPeriodos, queryRunner)
                break;
              case 'getDocsPendDescarga':
                output = await personalController.getDocsPendDescarga(personalId)
                break;
              case 'getDocumentoPorPeriodo': {
                // Busca por período solo entre los documentos de la persona
                const { tipo, anio, mes } = args
                if (!['REC', 'MONOT'].includes(tipo)) {
                  output = { Error: 'TIPO_INVALIDO' }
                  break;
                }
                const docs = await this.getRutaFile(queryRunner, personalId, anio, mes, tipo)
                if (!docs.length) {
                  output = { Error: 'SIN_DOCUMENTO', mensaje: 'No hay documento para ese período.' }
                  break;
                }
                output = await this.getURLDocumentoNew(docs[0].DocumentoId, queryRunner)
                break;
              }
              case 'getAdelantoLimits': {
                // El período es siempre el actual
                output = PersonalController.getAdelantoLimits(now)
                //Ojo antes se mandaba la fecha en formato local  fechaLimite: fechaLimite.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
                break;
              }
              case 'getPersonalAdelanto': {
                output = await PersonalController.getPersonalAdelanto(personalId, now.getFullYear(), now.getMonth() + 1)
                break;
              }
              case 'deletePersonalAdelanto': {
                try {
                  const eliminado = await personalController.deletePersonalAdelanto(personalId, now.getFullYear(), now.getMonth() + 1)
                  output = eliminado ? { response: 'OK' } : { Error: 'No hay un adelanto pendiente para anular en el período actual.' }
                } catch (e) {
                  console.error(`[IA][${chatId}] deletePersonalAdelanto falló: ${e?.message}`)
                  output = { Error: e instanceof ClientException ? e.message : 'No se pudo anular el adelanto.' }
                }
                break;
              }
              case 'setPersonalAdelanto': {
                try {
                  await personalController.setPersonalAdelanto(personalId, now.getFullYear(), now.getMonth() + 1, Number(args.importe))
                  output = { response: 'OK' }
                } catch (e) {
                  console.error(`[IA][${chatId}] setPersonalAdelanto falló: ${e?.message}`)
                  output = { Error: e instanceof ClientException ? e.message : 'No se pudo registrar el adelanto.' }
                }
                break;
              }
              case 'getURLDocumentoNew':
                // Solo documentos de la persona o generales
                const docPropio = await queryRunner.query(
                  `SELECT DocumentoId FROM Documento WHERE DocumentoId = @0 AND (PersonalId = @1 OR PersonalId = 0 OR PersonalId IS NULL)`,
                  [args.DocumentoId, personalId]
                )
                if (!docPropio.length) {
                  throw new ClientException('DOCUMENTO_NO_AUTORIZADO', 'El documento solicitado no corresponde a la persona.')
                }
                output = await this.getURLDocumentoNew(args.DocumentoId, queryRunner)
                break;
              case 'getBackupNovedad':
                output = await novedadController.getBackupNovedad(personalId)
                break;
              case 'saveNovedad':
                output = await novedadController.saveNovedad(personalId, args.novedad, queryRunner)
                break;
              case 'getObjetivoByCodObjetivo':
                output = await objetivoController.getObjetivoByCodObjetivo(args.CodObjetivo)
                break;
              case 'getNovedadTipo':
                output = await novedadController.getNovedadTipo()
                break;
              case 'addNovedad': {
                // Se envía el borrador guardado con saveNovedad
                const novedad = await novedadController.getBackupNovedad(personalId)
                const faltantes = await novedadController.validarNovedad(novedad)
                if (faltantes.length) {
                  output = { Error: 'DATOS_INCOMPLETOS', faltantes, accion: 'Si el usuario ya informó estos datos, guardalos con saveNovedad y volvé a llamar addNovedad. Si no, pedíselos.' }
                  break;
                }
                // Si falta un documento en temp no se registra nada
                const faltaEnTemp = (novedad.files ?? []).find(file => !existsSync(`${FileUploadController.getTempPath()}/${file.tempfilename}`))
                if (faltaEnTemp) {
                  output = { Error: 'DOCUMENTO_NO_ENCONTRADO', tempfilename: faltaEnTemp.tempfilename, accion: 'Sacá este archivo de files con saveNovedad y pedile al usuario que lo vuelva a enviar.' }
                  break;
                }
                // Novedad y documentos en una transacción: si falla un documento se deshace todo
                await queryRunner.startTransaction()
                const NovedadCodigo = await novedadController.addNovedad(novedad, telefono, personalId, queryRunner)
                // Documentos del borrador, igual que flowNovedadEnvio
                for (const file of novedad.files ?? []) {
                  const doc: any = await FileUploadController.handleDOCUpload(null, null, null, null, new Date(novedad.Fecha), null, NovedadCodigo.toString(), null, null, { ...file, doctipo_id: 'NOV', tableForSearch: 'Documento' }, 'bot', '127.0.0.1', queryRunner)
                  await novedadController.addRelNovedadDoc(NovedadCodigo, doc.doc_id, new Date(), queryRunner, 'bot', '127.0.0.1')
                }
                await queryRunner.commitTransaction()
                // Aviso al supervisor
                await novedadController.sendMsgResponsable({ ...novedad, novedadId: NovedadCodigo }).catch(e => console.error(`[IA][${chatId}] sendMsgResponsable falló: ${e?.message}`))
                output = { NovedadCodigo }
                break;
              }
              case 'getNovedadesPendientesByResponsable':
                output = await novedadController.getNovedadesPendientesByResponsable(personalId)
                break;
              case 'setNovedadVisualizacion': {
                // Solo se marcan novedades pendientes de los objetivos de la persona
                const pendientes = await novedadController.getNovedadesPendientesByResponsable(personalId)
                if (!pendientes.some((nov: any) => nov.NovedadCodigo == args.NovedadCodigo)) {
                  output = { Error: 'NOVEDAD_NO_PENDIENTE', mensaje: 'La novedad no está entre las pendientes de la persona.' }
                  break;
                }
                await novedadController.setNovedadVisualizacion(args.NovedadCodigo, telefono, personalId)
                output = { response: 'OK' }
                break;
              }
              case 'getDocumentosNovedad': {
                // Solo documentos de novedades pendientes de los objetivos de la persona
                const pendientes = await novedadController.getNovedadesPendientesByResponsable(personalId)
                if (!pendientes.some((nov: any) => nov.NovedadCodigo == args.NovedadCodigo)) {
                  output = { Error: 'NOVEDAD_NO_PENDIENTE', mensaje: 'La novedad no está entre las pendientes de la persona.' }
                  break;
                }
                output = await novedadController.getDocumentosByNovedadCodigo(args.NovedadCodigo)
                break;
              }
              case 'getEstadoAsistencia':
                output = await asistenciaController.getEstadoAsistencia(personalId)
                break;
              case 'getObjetivosSugeridos':
                output = await asistenciaController.getObjetivosSugeridos(personalId, args?.Latitud, args?.Longitud)
                break;
              case 'getUbicacion': {
                const ubicacionMsg = [...botServer.iaHistorial[chatId].msgs].reverse().find(m => m.data?.location?.latitude != null)?.data.location
                output = { latitud: ubicacionMsg?.latitude ?? null, longitud: ubicacionMsg?.longitude ?? null }
                break;
              }
              case 'getVerificacionFacial': {
                const verificacionFacial2 = botServer.iaHistorial[chatId]?.verificacionFacial ?? null
                output = { resultado: verificacionFacial2?.resultado === 'OK' || verificacionFacial2?.resultado === 'FALLO' ? verificacionFacial2.resultado : null, similitud: verificacionFacial2?.similitud ?? null }
                break;
              }
              case 'getObjetivoPorCodigo': {
                output = await asistenciaController.getObjetivoPorCodigo(args?.Latitud, args?.Longitud, Number(args.ClienteId), Number(args.ClienteElementoDependienteId))
                break;
              }
              case 'registrarAsistencia':
                const TipoAsi = String(args?.Tipo ?? '').trim().toUpperCase()
                const ObservacionesAsi = String(args?.Observaciones ?? '').trim() || null
                const horaInformada = String(args?.FechaHora ?? '').trim() || null
                output = await asistenciaController.registrarAsistencia(personalId, args?.VerificacionFacial, args?.Similitud, args?.Latitud, args?.Longitud,
                  TipoAsi, ObservacionesAsi, horaInformada, args.ClienteId, args.ClienteElementoDependienteId)

                break;
              case 'modificarObjetivoUltimoRegistro':
                const Motivo1 = String(args?.Observaciones ?? '').trim() || null
                output = await asistenciaController.modificarObjetivoUltimoRegistro(personalId, args.ClienteId, args.ClienteElementoDependienteId, Motivo1)
                break;
              case 'anularRegistroAsistencia':
                const Motivo = String(args?.Observaciones ?? '').trim() || null
                const RegistroAsistenciaCodigo = Number(args?.RegistroAsistenciaCodigo)
                output = await asistenciaController.anularRegistroAsistencia(personalId, RegistroAsistenciaCodigo, Motivo)
                break;
              case 'getLinkVerificacionFacial': {
                const verificacionAnterior = botServer.iaHistorial[chatId]?.verificacionFacial
                const { encTelNro } = await personalController.genTelCode(telefono)
                output = await asistenciaController.getLinkVerificacionFacial(personalId, verificacionAnterior, encTelNro)
                // Un enlace nuevo reemplaza al anterior pero conserva los intentos ya usados
                if (!(output as any)?.Error)
                  botServer.iaHistorial[chatId].verificacionFacial = {
                    encTelNro, generado: new Date(), intentos: verificacionAnterior?.intentos ?? 0, resultado: null, similitud: null, ubicacion: null
                  }
                break;
              }
              case 'getResultadoVerificacion':
                output = await asistenciaController.getResultadoVerificacion(personalId, botServer.iaHistorial[chatId]?.verificacionFacial)
                break;
              case 'getAgentes':
                // AUTH no se ofrece: cada sesión arranca ahí y no se deriva a él
                output = await queryRunner.query(`Select ChatBotPromptCodigo, Tipo, Descripcion from ChatBotPrompt where BasePrompt = 0 AND Activo=1 AND ChatBotPromptCodigo <> 'AUTH'`)
                break;
              case 'transferirAgente':
                // Solo se deriva con el acceso verificado por el backend
                if (!stateRes.activo || !stateRes.identificadorVinculado || stateRes.codigo) {
                  output = { Error: 'No se puede derivar: el acceso de la persona no está verificado. Completá la verificación antes de derivar.' }
                  break;
                }
                // Al salir de AUTH no deben quedar documentos pendientes de descarga
                if (botServer.iaHistorial[chatId].agent === 'AUTH') {
                  const docsPend = await personalController.getDocsPendDescarga(personalId)
                  if (docsPend.length) {
                    output = { Error: 'No se puede derivar: la persona tiene documentos pendientes de descarga. Ofrecé descargarlos antes de derivar.' }
                    break;
                  }
                }

                //console.log(botServer.iaHistorial[chatId])

                output = await this.getChatBotAgent(queryRunner, args.agentId, origen)


                break;

              default:
                throw new Error(`Función desconocida: ${tool.function.name}`);
            }

            //            const output = await functionToCall(args);

            const outputJson = JSON.stringify(output)

            if ((output as any)?.documentoUrl) {
              botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.TOOL, content: "Archivo enviado exitosamente al usuario", tool_name: tool.function.name, agent: botServer.iaHistorial[chatId].agent, debug: true });
              botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.ASSISTANT, content: (output as any).documentoUrl, documentoUrl: (output as any).documentoUrl, DocumentoId: (output as any).DocumentoId, PersonalId: personalId, fecha: new Date() });
              // Por WhatsApp la descarga la registra sendPendingIaMessages, después de enviar el archivo
              if (botServer.iaHistorial[chatId].origen != ChatOrigin.MENSAJERIA)
                await this.addToDocLog((output as any).DocumentoId, telefono, personalId)
            } else {
              botServer.iaHistorial[chatId].msgs.push({
                id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.TOOL, content: outputJson, tool_name: tool.function.name, agent: botServer.iaHistorial[chatId].agent, debug: true
              });

            }

            if (tool.function.name == 'transferirAgente' && (output as any)?.ChatBotPromptCodigo) {
              botServer.iaHistorial[chatId].tools = (output as any)?.IaTools ? JSON.parse((output as any).IaTools) : []
              botServer.iaHistorial[chatId].prompt = (output as any)?.Prompt ?? ''
              botServer.iaHistorial[chatId].agent = (output as any)?.ChatBotPromptCodigo ?? ''

              botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.SYSTEM, content: botServer.iaHistorial[chatId].prompt, agent: botServer.iaHistorial[chatId].agent, debug: true });
              botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.USER, content: message, debug: true, agent: botServer.iaHistorial[chatId].agent })
            }
            botServer.iaHistorial[chatId].timestamp = Date.now()

          }
          if (mensajeCierre) {
            // Se cierra sin volver a llamar a la IA: el próximo mensaje empieza en AUTH
            const historial = botServer.iaHistorial[chatId]
            historial.msgs.push({ id: historial.msgs.length, role: ChatRole.ASSISTANT, content: mensajeCierre, agent: historial.agent, debug: false, fecha: new Date() })
            historial.finished = true
          } else {
            recall = true
          }
        }
      } while (recall);
      const nuevos = botServer.iaHistorial[chatId].msgs.filter(m => m?.sendIt != true)
      return { nuevos }
    } catch (err) {
      await this.rollbackTransaction(queryRunner)

      const mensaje = err instanceof Error ? err.message : String(err)
      console.error(`[IA][${chatId}] ${mensaje}`)
      const usuarioLog = BaseController.getUser(null)
      const ip = this.getRemoteAddress(null)
      const { EventoLogCodigo } = await this.eventoLogInicio(
        queryRunner,
        `Error conversación IA`,
        { message, data, origen, PersonalIdSesion, telefonoSesion, iaHistorial: botServer.iaHistorial[chatId] },
        usuarioLog,
        ip,
        'BOTIA'
      )
      await this.eventoLogFin(queryRunner, EventoLogCodigo, 'ERR', { res: mensaje, tipo: err?.name }, usuarioLog, ip)

      //const mensaje = 'Ups, hubo un error procesando.  Reintente en unos minutos'
      // Falló antes de crear el historial
      if (!botServer.iaHistorial[chatId])
        throw new ClientException(mensaje)
      botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.SYSTEM, content: mensaje, agent: botServer.iaHistorial[chatId].agent, debug: true });
      const nuevos = botServer.iaHistorial[chatId].msgs.filter(m => m?.sendIt != true)
      throw new ClientException(mensaje, nuevos)
    } finally {
      // Si falló el registro en EventoLog no queda la transacción abierta
      await this.rollbackTransaction(queryRunner)
      await queryRunner.release()
    }
  }

  async chatAgent(req: Request, res: Response, next: NextFunction) {
    const message = String(req.body.message ?? '').trim()
    const chatId = String(req.body.chatId ?? '').trim()
    const data = Object(req.body.data)
    let resultado = null
    try {

      // Con una conversación activa por WhatsApp no se puede escribir desde la web
      const historial = botServer.iaHistorial[chatId]
      const activa = historial && !historial.finished
      if (activa && historial.origen !== ChatOrigin.WEB)
        throw new ClientException(`Esta persona tiene una conversación activa en ${historial.origen}. No se puede enviar el mensaje desde la web. Debe reiniciar el chat para comenzar una nueva conversación.`)

      resultado = await this.chatAgentProcess(chatId, message, data, ChatOrigin.WEB)
      resultado.nuevos.forEach(m => m.sendIt = true)

    } catch (e) {
      return next(e)
    }
    return this.jsonRes({ 'response': resultado.nuevos }, res, 'ok');
  }

}
