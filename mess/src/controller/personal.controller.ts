import { BaseController, ClientException } from "./base.controller.ts";
import type { NextFunction, Request, Response } from "express";
import * as CryptoJS from 'crypto-js';
import { botServer, dbServer } from "../index.ts";
import { chatBotController } from "./controller.module.ts";
import { ChatOrigin } from "./chat.origin.enum.ts";

// Mensaje con el que se dispara la IA cuando la persona termina la validación de identidad en la web
const MENSAJE_IDENTIDAD_VALIDADA = 'La web le mostró a la persona un código de verificación. El registro del teléfono todavía no está completo. Consultá getPersonaState y pedile que pegue el código en este chat.'

export class PersonalController extends BaseController {
  async setPersonalAdelanto(personalId: any, anio: any, mes: any, monto: number) {
    const now = new Date()
    const ip = this.getRemoteAddress(null)
    const FormaPrestamoId = 7 //Adelanto
    const usuario = BaseController.getUser(null)
    const { maxImporte, minImporte, fechaLimite } = PersonalController.getAdelantoLimits(now)

    if (monto > maxImporte)
      throw new ClientException("El monto informado supera el límite")
    if (monto < minImporte)
      throw new ClientException("El monto informado se encuentra por debajo del límite")
    if (now > fechaLimite)
      throw new ClientException("Fuera de vigencia para agregar o modificar un adelanto")
    if (now.getFullYear() != anio)
      throw new ClientException("El año del adelato debe ser el corriente")
    if (now.getMonth() + 1 != mes)
      throw new ClientException("El mes del adelato debe ser el corriente")


    const queryRunner = await dbServer.connection(usuario);
    try {
      await queryRunner.query(
        `DELETE FROM PersonalPrestamo WHERE PersonalPrestamoAprobado IS NULL AND FormaPrestamoId = @1 AND PersonalId = @0 AND PersonalPrestamoAplicaEl = CONCAT(FORMAT(@3,'00'),'/',@2)`
        , [personalId, FormaPrestamoId, anio, mes]
      );

      const prestamoId =
        Number((
          await queryRunner.query(
            `SELECT per.PersonalPrestamoUltNro as max FROM Personal per WHERE per.PersonalId = @0`,
            [personalId]
          )
        )[0].max) + 1;

      await queryRunner.query(
        `INSERT INTO PersonalPrestamo(
        PersonalPrestamoId, PersonalId, PersonalPrestamoMonto, FormaPrestamoId,
        PersonalPrestamoAprobado, PersonalPrestamoFechaAprobacion, PersonalPrestamoCantidadCuotas, PersonalPrestamoAplicaEl,
        PersonalPrestamoLiquidoFinanzas, PersonalPrestamoUltimaLiquidacion, PersonalPrestamoCuotaUltNro, PersonalPrestamoMontoAutorizado,
        PersonalPrestamoAudFechaIng, PersonalPrestamoAudUsuarioIng, PersonalPrestamoAudIpIng, PersonalPrestamoAudFechaMod, PersonalPrestamoAudUsuarioMod, PersonalPrestamoAudIpMod)
        VALUES(
        @0, @1, @2, @3,
        @4, @5, @6, @7,
        @8, @9, @10, @11,
        @12, @13, @14, @12, @13, @14)`,
        [
          prestamoId, //PersonalPrestamoId
          personalId, //PersonalId
          monto, //PersonalPrestamoMonto
          FormaPrestamoId, //FormaPrestamoId = 7 Adelanto

          null, //PersonalPrestamoAprobado
          null, //PersonalPrestamoFechaAprobacion
          1,  //PersonalPrestamoCantidadCuotas
          `${mes.toString().padStart(2, '0')}/${anio}`, //PersonalPrestamoAplicaEl

          null, //PersonalPrestamoLiquidoFinanzas
          "", //PersonalPrestamoUltimaLiquidacion
          null, //PersonalPrestamoCuotaUltNro
          0, //PersonalPrestamoMontoAutorizado

          now, usuario, ip //Aud data
        ]
      );

      await queryRunner.query(
        `UPDATE Personal SET PersonalPrestamoUltNro=@1 WHERE PersonalId=@0 `,
        [
          personalId,
          prestamoId,
        ]
      );
    } finally {
      await queryRunner.release()
    }
  }

  // Devuelve true si eliminó un adelanto pendiente
  async deletePersonalAdelanto(personalId: any, anio: any, mes: any): Promise<boolean> {
    const FormaPrestamoId = 7 //Adelanto
    const now = new Date()
    const { maxImporte, minImporte, fechaLimite } = PersonalController.getAdelantoLimits(now)

    if (now > fechaLimite)
      throw new ClientException("Fuera de vigencia para eliminar un adelanto")
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    try {
      const adelanto: any = await queryRunner.query(`
        SELECT ade.PersonalId, ade.PersonalPrestamoMonto, ade.PersonalPrestamoFechaAprobacion, ade.PersonalPrestamoAprobado, ade.PersonalPrestamoAplicaEl FROM PersonalPrestamo ade
        WHERE ade.FormaPrestamoId = 7 AND ade.PersonalPrestamoAplicaEl = CONCAT(FORMAT(@2,'00'),'/',@1)
        AND ade.PersonalId = @0
        `, [personalId, anio, mes]
      )

      const pendiente = adelanto.some((a: any) => a.PersonalPrestamoAprobado == null && !a.PersonalPrestamoFechaAprobacion)
      if (!pendiente) return false

      await queryRunner.query(
        `DELETE FROM PersonalPrestamo WHERE PersonalPrestamoAprobado IS NULL AND FormaPrestamoId = @1 AND PersonalId = @0 AND PersonalPrestamoAplicaEl = CONCAT(FORMAT(@3,'00'),'/',@2)`
        , [personalId, FormaPrestamoId, anio, mes]
      );
      return true
    } finally {
      await queryRunner.release()
    }
  }

  async getDocsPendDescarga(PersonalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    try {
    const result = await queryRunner.query(
      `SELECT doc.personalid PersonalId,
        doc.DocumentoId, doc.Documentofecha, doc.DocumentoTipoCodigo, tip.DocumentoTipoDetalle, tip.DocumentoTipoDescripcionDenominadorDocumento, doc.DocumentoDenominadorDocumento, pr.anio, pr.mes, doc.DocumentoNombreArchivo,
        MAX(dl.FechaDescarga) fecha_descarga, IIF(dl.DocumentoId IS NOT NULL,1,0) AS visto
        FROM Documento doc
        JOIN DocumentoTipo tip ON tip.DocumentoTipoCodigo = doc.DocumentoTipoCodigo
        LEFT JOIN lige.dbo.liqmaperiodo pr ON pr.anio = doc.DocumentoAnio AND pr.mes = doc.DocumentoMes
        LEFT JOIN DocumentoDescargaLog dl ON dl.DocumentoId=doc.DocumentoId AND dl.PersonalId = @0
        WHERE doc.DocumentoIndividuoDescargaBot = 1  AND dl.FechaDescarga IS NULL AND (doc.PersonalId =0 OR doc.PersonalId =  @0 or doc.PersonalId is null) AND Documentofecha > '2025-01-01'
        GROUP BY doc.personalid, doc.DocumentoId, doc.Documentofecha, doc.DocumentoTipoCodigo, tip.DocumentoTipoDetalle, DocumentoTipoDescripcionDenominadorDocumento, doc.DocumentoDenominadorDocumento, dl.DocumentoId, pr.anio, pr.mes, doc.DocumentoNombreArchivo`
      ,
      [PersonalId]
    )
    return result
    } finally {
      await queryRunner.release()
    }
  }

  async removeCode(telefono: string) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    return queryRunner.query(
      `UPDATE BotRegTelefonoPersonal SET Codigo=NULL WHERE Telefono=@0`,
      [telefono]
    );
  }

  linkVigenciaHs: number = (process.env.LINK_VIGENCIA) ? Number(process.env.LINK_VIGENCIA) : 3

  async delTelefonoPersona(telefono: string) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    const result = await queryRunner.query(
      `DELETE FROM BotRegTelefonoPersonal WHERE Telefono=@0`,
      [telefono]
    );
    return result
  }

  /*
    getRemoteAddress(req: any) {
      return req.headers['x-origin-ip'] ??
        (req.headers['x-forwarded-for'] as string)?.split(',')[0] ??
        req.socket.remoteAddress
    }
  
    async searchQuery(cuit: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario
      const result = await queryRunner.query(
        `SELECT per.PersonalId, CONCAT(TRIM(per.PersonalApellido) , ', ', TRIM(per.PersonalNombre), ' CUIT:' , cuit.PersonalCUITCUILCUIT) fullName 
        FROM dbo.Personal per 
        LEFT JOIN PersonalCUITCUIL cuit 
        ON cuit.PersonalId = per.PersonalId 
        AND cuit.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) 
        FROM PersonalCUITCUIL cuitmax 
        WHERE cuitmax.PersonalId = per.PersonalId)
        WHERE cuit.PersonalCUITCUILCUIT LIKE '%${cuit}%'`
      );
      return result
    }
    */
  /*
    async search(req: any, res: Response, next: NextFunction) {
      const cuit = req.params.cuit;
      try {
        const result = await this.searchQuery(cuit)
        return this.jsonRes(result, res);
      } catch (error) {
        return next(error)
      }finally {
      await queryRunner.release();
    }
    }
  
  */

  // telefono: en la PWA llega la credencial WebAuthn del teléfono vinculado
  async getPersonaState(telefono: string, origen: ChatOrigin) {
    let res
    switch (origen) {         
      case ChatOrigin.MENSAJERIA:
      case ChatOrigin.WEB:
            res = await this.getPersonalQuery(telefono, 0)
            break;
      case ChatOrigin.PWA:
        res = await this.getPersonalPwa(telefono)
        break;
      default:
        throw new ClientException(`Origen de chat no soportado: ${origen}`)

    }

    let activo = false
    let PersonalSituacionRevistaSituacionId = 0
    let stateData: any = {}
    let firstName = ""
    let fullName = ""
    let codigo = 0
    let identificadorVinculado = false
    //force

    if (res.length) {
      stateData = { personalId: res[0].PersonalId, cuit: res[0].cuit, codigo: res[0].codigo, name: res[0].name.trim() }
      if ([2, 9, 23, 12, 10, 16, 28, 18, 26, 11, 20, 22].includes(res[0].PersonalSituacionRevistaSituacionId))
        activo = true
      PersonalSituacionRevistaSituacionId = res[0].PersonalSituacionRevistaSituacionId

      const tmpName = String(res[0].name).trim().split(" ")[0].trim();
      firstName = tmpName.charAt(0).toUpperCase() + tmpName.slice(1).toLowerCase()

      codigo = res[0].Codigo
      fullName = res[0].fullName

      if ((origen === ChatOrigin.PWA ? res[0].WebAuthn : res[0].Telefono) === telefono) {
        identificadorVinculado = true
      }
    }

    return { activo, stateData, PersonalSituacionRevistaSituacionId, firstName, fullName, codigo, identificadorVinculado, codigoPendiente: !!codigo }
  }

  // Persona de la PWA por la credencial de su teléfono vinculado. Codigo va en NULL: para tener sesión
  // ya validó su identidad, no hay un código pendiente que la IA tenga que pedir
  async getPersonalPwa(webAuthn: string) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    try {
      return await queryRunner.query(
        `SELECT auth.PersonalId, auth.WebAuthn, TRIM(per.PersonalNombre) name, CONCAT(TRIM(per.PersonalApellido),', ', TRIM(per.PersonalNombre)) fullName, cuit.PersonalCUITCUILCUIT cuit, NULL Codigo,
        sitrev.PersonalSituacionRevistaSituacionId
        FROM AsistenteAuth auth
        JOIN Personal per ON per.PersonalId = auth.PersonalId
        LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = auth.PersonalId AND cuit.PersonalCUITCUILId =( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = auth.PersonalId)
        LEFT JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId AND sitrev.PersonalSituacionRevistaDesde<=@1 AND ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31')>=CAST(@1 AS DATE)
        WHERE auth.WebAuthn = @0 AND auth.IndActivo = 1`,
        [webAuthn, new Date()]
      )
    } finally {
      await queryRunner.release()
    }
  }

  async getPersonalQuery(telefono: string, PersonalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario)
    return await queryRunner.query(
      `SELECT reg.PersonalId, reg.Telefono, TRIM(per.PersonalNombre) name,CONCAT(TRIM(per.PersonalApellido),', ', TRIM(per.PersonalNombre)) fullName, cuit.PersonalCUITCUILCUIT cuit, reg.Codigo, 
      sitrev.PersonalSituacionRevistaSituacionId, sitrev.PersonalSituacionRevistaDesde, sitrev.PersonalSituacionRevistaHasta, 
      sit.SituacionRevistaDescripcion, per.PersonalNroLegajo, ing.PersonalFechaIngreso, ing.PersonalFechaBaja 
      FROM BotRegTelefonoPersonal reg
      LEFT JOIN Personal per ON per.PersonalId = reg.PersonalId
      LEFT JOIN PersonalIngresoEgreso ing ON ing.PersonalId = per.PersonalId
      LEFT JOIN PersonalCUITCUIL cuit ON cuit.PersonalId = reg.PersonalId AND cuit.PersonalCUITCUILId =( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = reg.PersonalId)
      LEFT JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId AND sitrev.PersonalSituacionRevistaDesde<=@2 AND  ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31')>=CAST(@2 AS DATE) 
      LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = sitrev.PersonalSituacionRevistaSituacionId


      WHERE reg.Telefono = @0 or reg.PersonalId = @1`,
      [telefono, PersonalId, new Date()]
    );
  }



  async genTelCode(data: string) {
    const stmgen = new Date();
    //const usuario = 'anon'
    //const ip = 'localhost'
    const dataStr = JSON.stringify({ stmgen, data });

    try {
      const _key = CryptoJS.default.enc.Utf8.parse(process.env.KEY_IDENT_TEL);
      const _iv = CryptoJS.default.enc.Utf8.parse(process.env.KEY_IDENT_TEL);
      const encrypted = CryptoJS.default.AES.encrypt(
        dataStr, _key, {
        keySize: 16,
        iv: _iv,
        mode: CryptoJS.default.mode.ECB,
        padding: CryptoJS.default.pad.Pkcs7
      });

      console.log('Cryptos', CryptoJS)

      const linkVigenciaHs: number = (process.env.LINK_VIGENCIA) ? Number(process.env.LINK_VIGENCIA) : 3

      return { 
        encTelNro: encrypted.ciphertext.toString(CryptoJS.default.enc.Hex), 
        url: `${process.env.URL_LINK}/#/init/ident;encTelNro=${encodeURIComponent(encrypted.ciphertext.toString(CryptoJS.default.enc.Hex))}`,
        linkVigenciaHs
      }
    } catch (error) {
      console.log('Encoding:', error)
      throw error
    }
  }

  async getIdentCode(req: any, res: Response, next: NextFunction) {
    const CUIT = req.query.cuit
    const des_doc_ident = req.query.identData || ""
    //    const des_doc_ident = '00417052787@OROFINO@ALFREDO GONZALO@M@7595775@A@24/05/1973@22/01/2016@239'
    const encryptedData = req.query.encTelNro

    const stmactual = new Date();
    const usuario = 'anon'
    const ip = this.getRemoteAddress(req)
    let dni = ''
    const des_doc_ident_parts = des_doc_ident.split('@')
    const queryRunner = await dbServer.connection(usuario)

    try {
      if (des_doc_ident_parts.length > 4) {
        if (des_doc_ident_parts[0] == '')
          dni = des_doc_ident_parts[1].trim()
        else
          dni = des_doc_ident_parts[4].trim()
      } else if (CUIT) {

      } else
        throw new ClientException('No se pudo obtener el número de dni', { des_doc_ident })

      const _key = CryptoJS.default.enc.Utf8.parse(process.env.KEY_IDENT_TEL);
      const _iv = CryptoJS.default.enc.Utf8.parse(process.env.KEY_IDENT_TEL);
      const decrypted = CryptoJS.default.AES.decrypt(
        encryptedData, _key, {
        keySize: 16,
        iv: _iv,
        mode: CryptoJS.default.mode.ECB,
        padding: CryptoJS.default.pad.Pkcs7,
        format: CryptoJS.default.format.Hex
      });

      const dataObj = JSON.parse(decrypted.toString(CryptoJS.default.enc.Utf8))
      if (!dataObj.stmgen || (new Date().getTime() - Date.parse(dataObj?.stmgen)) / 1000 / 60 / 60 > this.linkVigenciaHs) {
        throw new ClientException('El enlace proporcionado expiró, vuelve a saludar al BOT para recibir uno nuevo')
      }

      const telNro = String(dataObj?.data)

      const telValid = /^\d+$/.test(telNro);
      const dniValid = /^\d+$/.test(dni);
      let bus = ''
      if (CUIT) {
        bus = CUIT
      } else {
        if (!telValid || telNro.length < 8)
          throw new ClientException('No se puede verificar el número de teléfono', { telNro })

        if (!dniValid || dni.length < 6)
          throw new ClientException('No se puede verificar el número de dni', { dni })
        bus = "%${dni}_"
      }
      await queryRunner.startTransaction()

      const result = await queryRunner.query(
        `SELECT DISTINCT
        per.PersonalId, cuit2.PersonalCUITCUILCUIT AS CUIT, CONCAT(TRIM(per.PersonalApellido), ',', TRIM(per.PersonalNombre)) ApellidoNombre,
        1
        FROM Personal per
        JOIN PersonalCUITCUIL cuit2 ON cuit2.PersonalId = per.PersonalId AND cuit2.PersonalCUITCUILId = ( SELECT MAX(cuitmax.PersonalCUITCUILId) FROM PersonalCUITCUIL cuitmax WHERE cuitmax.PersonalId = per.PersonalId)
        WHERE cuit2.PersonalCUITCUILCUIT LIKE @0`,
        [bus]
      )
      if (result.length == 0)
        throw new ClientException('No se pudo verificar el documento, contáctese con personal')
      if (result.length > 1)
        throw new ClientException('Se encontraron múltiples coincidencias para el DNI, contáctese con personal')
      const PersonalId = result[0].PersonalId
      const codigo = Math.floor(Math.random() * (999999 - 100000) + 100000)

      await queryRunner.query(
        `IF EXISTS(select Telefono from BotRegTelefonoPersonal where PersonalId=@0) UPDATE BotRegTelefonoPersonal SET Codigo=@1, Telefono=@2, DesDocIdent=@6, AudUsuarioMod=@3, AudIpMod=@4, AudFechaMod=@5 WHERE PersonalId=@0 ELSE INSERT INTO BotRegTelefonoPersonal (PersonalId, Codigo, Telefono, DesDocIdent, AudUsuarioIng, AudIpIng, AudFechaIng, AudUsuarioMod, AudIpMod, AudFechaMod) values(@0,@1,@2,@6,@3,@4,@5,@3,@4,@5)   `,
        [PersonalId, codigo, telNro, usuario, ip, stmactual, des_doc_ident]
      )

      await queryRunner.commitTransaction()

      if (process.env.ENABLE_WHATSAPP_IA === 'true') {
        //si la IA falla, el código ya está guardado y la web lo muestra igual
        chatBotController.chatAgentProcess(telNro, MENSAJE_IDENTIDAD_VALIDADA, {}, ChatOrigin.MENSAJERIA).catch(e => console.error(`[IA][${telNro}] Aviso de identidad validada falló: ${e?.message}`))
      } else
        botServer.runFlow(telNro, 'REGISTRO_FINAL')


      this.jsonRes({ codigo }, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release();
    }
  }

  async getIdentDecode(req: any, res: Response, next: NextFunction) {
    const encryptedData = req.query.encTelNro

    const stmactual = new Date();
    const usuario = 'anon'
    const ip = this.getRemoteAddress(req)
    const queryRunner = await dbServer.connection(usuario)

    try {

      const _key = CryptoJS.default.enc.Utf8.parse(process.env.KEY_IDENT_TEL);
      const _iv = CryptoJS.default.enc.Utf8.parse(process.env.KEY_IDENT_TEL);
      const decrypted = CryptoJS.default.AES.decrypt(
        encryptedData, _key, {
        keySize: 16,
        iv: _iv,
        mode: CryptoJS.default.mode.ECB,
        padding: CryptoJS.default.pad.Pkcs7,
        format: CryptoJS.default.format.Hex
      });

      const clearTextStr = decrypted.toString(CryptoJS.default.enc.Utf8)
      if (clearTextStr == '')
        throw new ClientException('El enlace proporcionado no es válido, vuelve a saludar al BOT para recibir uno nuevo')

      const dataObj = JSON.parse(clearTextStr)
      if (!dataObj.stmgen || (new Date().getTime() - Date.parse(dataObj?.stmgen)) / 1000 / 60 / 60 > this.linkVigenciaHs) {
        throw new ClientException('El enlace proporcionado expiró, vuelve a saludar al BOT para recibir uno nuevo')
      }
      const telNro = String(dataObj?.data)
      this.jsonRes({ telNro }, res);
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release();
    }
  }

  static async getPersonalSitRevista(personalId: number, anio: number, mes: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    const responsables = await queryRunner.query(
      `SELECT DISTINCT sitrev.PersonalSituacionRevistaDesde, sitrev.PersonalSituacionRevistaHasta, sit.*, ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31') hastafull
        FROM Personal per
        JOIN PersonalSituacionRevista sitrev ON sitrev.PersonalId = per.PersonalId AND ((DATEPART(YEAR,sitrev.PersonalSituacionRevistaDesde)=@1 AND  DATEPART(MONTH, sitrev.PersonalSituacionRevistaDesde)=@2) OR (DATEPART(YEAR,sitrev.PersonalSituacionRevistaHasta)=@1 AND  DATEPART(MONTH, sitrev.PersonalSituacionRevistaHasta)=@2) OR (sitrev.PersonalSituacionRevistaDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) AND ISNULL(sitrev.PersonalSituacionRevistaHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1)))
        LEFT JOIN SituacionRevista sit ON sit.SituacionRevistaId = sitrev.PersonalSituacionRevistaSituacionId
        WHERE per.PersonalId=@0
        ORDER BY sitrev.PersonalSituacionRevistaDesde, hastafull`, [personalId, anio, mes])

    return responsables
  }


  static async getCategoriasPorPersonaQuery(anio: number, mes: number, personalId: number, SucursalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    return queryRunner.query(
      `SELECT cat.TipoAsociadoId, catrel.PersonalCategoriaCategoriaPersonalId, catrel.PersonalCategoriaPersonalId, CONCAT(cat.TipoAsociadoId, '-',catrel.PersonalCategoriaCategoriaPersonalId) AS id, catrel.PersonalCategoriaDesde, catrel.PersonalCategoriaHasta,
        TRIM(tip.TipoAsociadoDescripcion) as TipoAsociadoDescripcion ,TRIM(cat.CategoriaPersonalDescripcion) as CategoriaPersonalDescripcion ,
        TRIM(cat.CategoriaPersonalDescripcion) as fullName,
        val.ValorLiquidacionHoraNormal, val.ValorLiquidacionHorasTrabajoHoraNormal, val.ValorLiquidacionSucursalId
                  FROM PersonalCategoria catrel
                    JOIN CategoriaPersonal cat ON cat.TipoAsociadoId = catrel.PersonalCategoriaTipoAsociadoId AND cat.CategoriaPersonalId = catrel.PersonalCategoriaCategoriaPersonalId
                   JOIN TipoAsociado tip ON tip.TipoAsociadoId = cat.TipoAsociadoId
                   LEFT JOIN ValorLiquidacion val ON val.ValorLiquidacionTipoAsociadoId = cat.TipoAsociadoId AND val.ValorLiquidacionCategoriaPersonalId = cat.CategoriaPersonalId AND val.ValorLiquidacionSucursalId = @3
                   AND val.ValorLiquidacionDesde <= DATEFROMPARTS(@1,@2,1) AND ISNULL(val.ValorLiquidacionHasta,'9999-12-31')>=DATEFROMPARTS(@1,@2,1)
                WHERE ((DATEPART(YEAR,catrel.PersonalCategoriaDesde)=@1 AND  DATEPART(MONTH, catrel.PersonalCategoriaDesde)=@2) OR (DATEPART(YEAR,catrel.PersonalCategoriaHasta)=@1 AND  DATEPART(MONTH, catrel.PersonalCategoriaHasta)=@2) OR (catrel.PersonalCategoriaDesde <= DATEFROMPARTS(@1,@2,28) AND ISNULL(catrel.PersonalCategoriaHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,28))
                ) AND catrel.PersonalCategoriaPersonalId=@0`, [personalId, anio, mes, SucursalId])

  }


  static async getResponsablesListByPersonal(personalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    return await queryRunner.query(`
        SELECT ga.GrupoActividadId, ga.GrupoActividadNumero Numero, ga.GrupoActividadDetalle Detalle,
        gap.GrupoActividadPersonalDesde Desde, gap.GrupoActividadPersonalHasta Hasta,
        gaj.GrupoActividadJerarquicoPersonalId PersonalId,
        CONCAT(TRIM(PersonalApellido),', ',TRIM(PersonalNombre)) Supervisor
        FROM GrupoActividadPersonal gap
        LEFT JOIN GrupoActividad ga ON ga.GrupoActividadId = gap.GrupoActividadId
        LEFT JOIN GrupoActividadJerarquico gaj ON gaj.GrupoActividadId = ga.GrupoActividadId AND gaj.GrupoActividadJerarquicoComo = 'J' AND gaj.GrupoActividadJerarquicoHasta IS NULL
        LEFT JOIN Personal per ON per.PersonalId = gaj.GrupoActividadJerarquicoPersonalId
        WHERE gap.GrupoActividadPersonalPersonalId IN (@0)
        ORDER BY gap.GrupoActividadPersonalDesde DESC
      `, [personalId]
    );

  }


  static getAdelantoLimits(fecha: Date) {
    const maxImporte = 150000  //Antes 100000
    const minImporte = 10000
    const maxCantAdelantos = 1  //Antes 1
    const fechaLimite = new Date(fecha.getFullYear(), fecha.getMonth(), 18, 23, 59, 59); // 23:59 del día 18 del mes actual
    const periodo= `${String(fecha.getMonth() + 1).padStart(2, '0')}/${fecha.getFullYear()}`
    const plazoVigente= fecha <= fechaLimite
    return { maxImporte, minImporte, fechaLimite, maxCantAdelantos,periodo,plazoVigente }
  }

  static async getPersonalAdelanto(personalId: number, anio: number, mes: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    try {
      return await queryRunner.query(`
        SELECT ade.PersonalPrestamoId, ade.PersonalId, ade.PersonalPrestamoMonto, ade.PersonalPrestamoFechaAprobacion, ade.PersonalPrestamoAplicaEl, ade.PersonalPrestamoAprobado, ade.PersonalPrestamoAudFechaIng,
          CASE ade.PersonalPrestamoAprobado
            WHEN 'S' THEN 'Confirmado'
            WHEN 'N' THEN 'Rechazado'
            WHEN 'A' THEN 'Anulado'
            ELSE 'Pendiente'
          END AS Estado,
          FORMAT(ade.PersonalPrestamoAudFechaIng, 'dd/MM/yyyy') AS FechaSolicitud
        FROM PersonalPrestamo ade
        WHERE ade.FormaPrestamoId = 7 AND ade.PersonalPrestamoAplicaEl = CONCAT(FORMAT(@2,'00'),'/',@1)
        AND ade.PersonalId = @0
        `, [personalId, anio, mes]
      )
    } finally {
      await queryRunner.release()
    }
  }

  static async getTelefono(personalId: number) {
    const usuario = BaseController.getUser(null)
    const queryRunner = await dbServer.connection(usuario);
    try {
      return await queryRunner.query(`SELECT tel.Telefono FROM BotRegTelefonoPersonal tel WHERE tel.PersonalId IN (@0)`, [personalId])
    } finally {
      await queryRunner.release()
    }
  }

  async getInfoEmpresa() {
    return `🟢 Información de la Cooperativa 
Razón Social: Cooperativa de Trabajo Lince Seguridad Limitada
CUIT: 30-64344551-0
📍 Ubicación 
Sede central: Av. Federico Lacroze 4168, Chacarita, Cdad. Aut. de Bs. As.
Formosa: Barrio Parque Urbano II Mz 215 Casa 4, Formosa
Mar del Plata: Av. Colón 3083 3° Piso, Mar del Plata, Pcia. de Buenos Aires
🌐 Página web: https://www.linceseguridad.com.ar/
📲 Redes sociales 
Instagram: https://www.instagram.com/linceseguridadoficial/
LinkedIn: https://ar.linkedin.com/company/lince-seguridad-oficial
Facebook: https://www.facebook.com/profile.php?id=100076266804842
Consejo de Administración (mandato hasta el 30/04/2028) 🗓
Ricardo Augusto Elicabe – Presidente
Omar Alberto Muñoz– Secretario
Julio Marcelo Ruiz– Tesorero
José Manuel Cuenca – Síndico
`


  }

  async getInfoPersonal(personalId: number, chatId: string) {
    const fechaActual = new Date()
    const anio = fechaActual.getFullYear()
    const mes = fechaActual.getMonth() + 1
    let response = []


    const infoPersonal = await this.getPersonalQuery(chatId, personalId)
    const PersonalNroLegajo = infoPersonal[0].PersonalNroLegajo
    const PersonalFechaIngreso = (infoPersonal[0].PersonalFechaIngreso) ? new Date(infoPersonal[0].PersonalFechaIngreso) : null
    response.push(`Su número de socio: ${PersonalNroLegajo}`)
    response.push(`Su fecha de ingreso: ${this.dateOutputFormat(PersonalFechaIngreso)}`)
    const sitrevs: any[] = await PersonalController.getPersonalSitRevista(personalId, anio, mes)
    if (sitrevs.length > 0) {
      const sitrev = sitrevs[sitrevs.length - 1]
      //await flowDynamic([{ body: `Su situación de revista: ${sitrev.SituacionRevistaDescripcion.trim()} desde ${personalController.dateOutputFormat(sitrev.PersonalSituacionRevistaDesde)}`, delay }])
      response.push(`Su situación de revista actual: ${sitrev.SituacionRevistaDescripcion.trim()}`)
    } else {
      response.push(`No posee situación de revista aún`)
    }

    const categs: any[] = await PersonalController.getCategoriasPorPersonaQuery(anio, mes, personalId, 1)
    const catstring: string[] = categs.map(c => ' - ' + c.fullName)

    //await provider.vendor.sendPresenceUpdate('composing', ctx.key.remoteJid)
    //await provider.vendor.sendPresenceUpdate()

    if (catstring.length == 1)
      catstring.unshift('Su categoría actual es:')
    else if (catstring.length > 1)
      catstring.unshift('Sus categorías actuales son:')
    else
      catstring.unshift('No posee categorías asignadas aún')

    response.push(catstring.join('\n'))

    const coordinadorgeneralrec: any[] = await PersonalController.getResponsablesListByPersonal(personalId)

    //        const coordinador = (coordinadorgeneralrec[0]) ? coordinadorgeneralrec[0].Supervisor.trim() + ' desde ' + personalController.dateOutputFormat(coordinadorgeneralrec[0].Desde) : 'No asignado aún'
    const coordinador = (coordinadorgeneralrec[0]) ? coordinadorgeneralrec[0].Supervisor.trim() : 'No asignado aún'

    response.push(`Su coordinador de zona es: ${coordinador}`)

    if (coordinadorgeneralrec[0]?.PersonalId) {
      const telrec = await PersonalController.getTelefono(coordinadorgeneralrec[0].PersonalId)
      if (telrec[0])
        response.push(`Contacto del coordinador 📞 ${telrec[0].Telefono}`)
    }


    return response
  }

}