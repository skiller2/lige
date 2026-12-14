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
import type { QueryRunner } from "typeorm";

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


  async getChatBotAgent(queryRunner: QueryRunner, ChatBotPromptCodigo: string) {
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
        console.log('Combined prompt:', rows[0].Prompt)
        console.info('Combined IaTools:', rows[0].IaTools)
      }
    }
    // Fecha y hora actual para que la IA calcule fechas relativas y períodos
    const fechaActual = new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' })
    rows[0].Prompt = `${rows[0].Prompt}\n\n[FECHA Y HORA ACTUAL]\n${fechaActual} (hora de Argentina)`
    return { ChatBotPromptCodigo: rows[0].ChatBotPromptCodigo, Prompt: rows[0].Prompt, IaTools: rows[0].IaTools }
  }

  async getChatAgent(req: any, res: any, next: any) {
    const chatId = String(req.params?.chatId ?? '').trim();
    const usuario = BaseController.getUser(res)

    const historial = botServer.iaHistorial[chatId];

    const nuevos = historial?.msgs.filter(m => m?.sendIt !== true) ?? [];

    historial?.msgs.forEach(m => { m.sendIt = true; });

    if (historial?.finished) {
      console.log(`El historial de chatId ${chatId} está marcado como finalizado. Eliminando del historial.`);
      delete botServer.iaHistorial[chatId];
    }

    return this.jsonRes({ 'response': nuevos }, res, 'ok');
  }

  setChatOrigin(chatId: string, origen: ChatOrigin) {
    botServer.iaHistorial[chatId].origen = origen
  }

  async chatAgentProcess(chatId: string, message: string, data: any, role: ChatRole) {
    let recall = false
    let vuelta = 0
    const usuario = ""
    const queryRunner = await dbServer.connection(usuario)

    try {

      if (!message)
        throw new Error('El mensaje es obligatorio')

      if (!chatId)
        throw new Error('El ID de chat es obligatorio (telefono o identificador de sesión)')


      // Sesión nueva o vencida por inactividad: arranca de cero en AUTH
      if (!botServer.iaHistorial[chatId]?.msgs?.length || botServer.iaHistorial[chatId]?.finished) {
        const agent = await this.getChatBotAgent(queryRunner, 'AUTH')
        botServer.iaHistorial[chatId] = { msgs: [], tools: agent?.IaTools ? JSON.parse(agent.IaTools) : [], prompt: agent?.Prompt ?? '', agent: agent?.ChatBotPromptCodigo ?? '', debug: true }
        botServer.iaHistorial[chatId].msgs.push({ id: 0, role: ChatRole.SYSTEM, content: botServer.iaHistorial[chatId].prompt, sendIt: false, agent: agent?.ChatBotPromptCodigo ?? '', debug: true });
      }
      botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.USER, content: message, agent: botServer.iaHistorial[chatId].agent, data, debug: false });
      botServer.iaHistorial[chatId].timestamp = Date.now()

      // Ubicación compartida (WhatsApp o simulada desde el chat): la usan las funciones de asistencia
      //      if (Number.isFinite(latitud) && Number.isFinite(longitud))
      //        botServer.iaHistorial[chatId].ubicacion = { latitud, longitud, fecha: new Date() }

      const now = new Date()
      // Documentos que se mandan junto con la respuesta final de la IA
      const documents = []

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

        botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, ...responseIA.message, agent: botServer.iaHistorial[chatId].agent, debug: !!responseIA.message.tool_calls?.length });
        botServer.iaHistorial[chatId].timestamp = Date.now()

        if (responseIA.message.tool_calls && responseIA.message.tool_calls.length > 0) {

          const stateRes = await personalController.getPersonaState(chatId);
          const personalId = stateRes.stateData?.personalId;

          for (const tool of responseIA.message.tool_calls) {
            const args = (typeof tool.function.arguments === 'string') ? JSON.parse(tool.function.arguments) : tool.function.arguments
            console.log(`[IA][${chatId}] Tool call: ${tool.function.name}(${JSON.stringify(tool.function.arguments)})`)
            let output = {}

            switch (tool.function.name) {
              case 'genTelCode':
                const linkVigenciaHs: number = (process.env.LINK_VIGENCIA) ? Number(process.env.LINK_VIGENCIA) : 3
                const ret = await personalController.genTelCode(chatId)
                output = { url: `${process.env.URL_LINK}/#/init/ident;encTelNro=${encodeURIComponent(ret.encTelNro)}`, encTelNro: ret.encTelNro, linkVigenciaHs }
                break;
              case 'getPersonaState': {
                // El modelo no ve el código esperado, solo si hay uno pendiente
                const { codigo, ...estado } = await personalController.getPersonaState(chatId)
                output = { ...estado, codigoPendiente: !!codigo }
                break;
              }
              case 'delTelefonoPersona':
                output = await personalController.delTelefonoPersona(chatId)
                break;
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
                output = await personalController.getInfoPersonal(personalId, chatId)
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
                try {
                  output = await this.getURLDocumentoNew(docs[0].DocumentoId, queryRunner)
                  await this.addToDocLog(docs[0].DocumentoId, chatId, personalId)
                  // Por WhatsApp se manda el archivo
                  if (botServer.iaHistorial[chatId].origen == ChatOrigin.MENSAJERIA) {
                    documents.push((output as any).url)
                    output = { documentoEnviado: true }
                  }
                } catch (e) {
                  console.error(`[IA][${chatId}] getDocumentoPorPeriodo falló DocumentoId=${docs[0].DocumentoId}: ${e?.message}`)
                  output = { Error: 'ARCHIVO_NO_DISPONIBLE', mensaje: 'El archivo no se encuentra disponible.' }
                }
                break;
              }
              case 'getAdelantoLimits': {
                // El período es siempre el actual
                const { maxImporte, minImporte, fechaLimite, maxCantAdelantos } = PersonalController.getAdelantoLimits(now)
                output = {
                  periodo: `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`,
                  plazoVigente: now <= fechaLimite,
                  fechaLimite: fechaLimite.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
                  minImporte, maxImporte, maxCantAdelantos
                }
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
                  output = { Error: 'DOCUMENTO_NO_AUTORIZADO', mensaje: 'El documento solicitado no corresponde a la persona.' }
                  break;
                }
                try {
                  output = await this.getURLDocumentoNew(args.DocumentoId, queryRunner)
                  // Registra la entrega igual que flowDescargaDocs
                  await this.addToDocLog(args.DocumentoId, chatId, personalId)
                  // Por WhatsApp se manda el archivo
                  if (botServer.iaHistorial[chatId].origen == ChatOrigin.MENSAJERIA) {
                    documents.push((output as any).url)
                    output = { documentoEnviado: true }
                  }
                } catch (e) {
                  console.error(`[IA][${chatId}] getURLDocumentoNew falló DocumentoId=${args.DocumentoId}: ${e?.message}`, e?.extended ?? '')
                  output = { Error: 'ARCHIVO_NO_DISPONIBLE', mensaje: 'El archivo no se encuentra disponible.' }
                }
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
                const NovedadCodigo = await novedadController.addNovedad(novedad, chatId, personalId, queryRunner)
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
                await novedadController.setNovedadVisualizacion(args.NovedadCodigo, chatId, personalId)
                output = { response: 'OK' }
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
                const { encTelNro } = await personalController.genTelCode(chatId)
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
                output = await queryRunner.query(`Select ChatBotPromptCodigo,Descripcion from ChatBotPrompt where BasePrompt = 0 AND Activo=1`)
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

                output = await this.getChatBotAgent(queryRunner, args.agentId)


                break;

              default:
                throw new Error(`Función desconocida: ${tool.function.name}`);
            }

            //            const output = await functionToCall(args);

            const outputJson = JSON.stringify(output)

            botServer.iaHistorial[chatId].msgs.push({
              id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.TOOL, content: outputJson, tool_name: tool.function.name, agent: botServer.iaHistorial[chatId].agent, debug: true
            });

            if (tool.function.name == 'transferirAgente' && (output as any)?.ChatBotPromptCodigo) {
              botServer.iaHistorial[chatId].tools = (output as any)?.IaTools ? JSON.parse((output as any).IaTools) : []
              botServer.iaHistorial[chatId].prompt = (output as any)?.Prompt ?? ''
              botServer.iaHistorial[chatId].agent = (output as any)?.ChatBotPromptCodigo ?? ''

              botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.SYSTEM, content: botServer.iaHistorial[chatId].prompt, agent: botServer.iaHistorial[chatId].agent, debug: true });
              botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.USER, content: message, debug: true, agent: botServer.iaHistorial[chatId].agent })
            }
            botServer.iaHistorial[chatId].timestamp = Date.now()

          }
          recall = true
        }
      } while (recall);
      // Los documentos de las tools viajan con la respuesta final de la IA
      if (documents.length)
        botServer.iaHistorial[chatId].msgs.at(-1).documents = documents
      const nuevos = botServer.iaHistorial[chatId].msgs.filter(m => m?.sendIt != true)
      return { nuevos }
    } catch (err) {

      const mensaje = err instanceof Error ? err.message : String(err)
      //const mensaje = 'Ups, hubo un error procesando.  Reintente en unos minutos'
      botServer.iaHistorial[chatId].msgs.push({ id: botServer.iaHistorial[chatId].msgs.length, role: ChatRole.SYSTEM, content: mensaje, agent: botServer.iaHistorial[chatId].agent, debug: true });
      const nuevos = botServer.iaHistorial[chatId].msgs.filter(m => m?.sendIt != true)
      throw new ClientException(mensaje, nuevos)

    } finally {
      await queryRunner.release()
    }
  }

  async chatAgent(req: Request, res: Response, next: NextFunction) {
    const message = String(req.body.message ?? '').trim()
    const chatId = String(req.body.chatId ?? '').trim()
    const data = Object(req.body.data)
    let resultado = null
    try {
      resultado = await this.chatAgentProcess(chatId, message, data, ChatRole.USER)
      this.setChatOrigin(chatId, ChatOrigin.WEB)
      resultado.nuevos.forEach(m => m.sendIt = true)

    } catch (e) {
      return next(e)
    }
    return this.jsonRes({ 'response': resultado.nuevos }, res, 'ok');
  }

}
