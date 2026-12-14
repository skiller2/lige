import jwt from "jsonwebtoken";
import { BaseController, ClientException } from "../controller/base.controller.ts";
import { getConnection } from "../data-source.ts";
import { logger } from "../logger/logger.ts";
//import { TokenExpiredError } from "jsonwebtoken";
export class AuthMiddleware {
  catchError = (err: any, res: any) => {


    //if (err instanceof TokenExpiredError) {
    //  return res.status(401).send({ message: "Unauthorized! Access Token was expired!" });
    //}

    return res.status(401).json({ msg: err.message });
  }

  verifyToken = (req: any, res: any, next: any) => {
    const now = new Date()
    const anio = now.getFullYear()
    const mes = now.getMonth() + 1
    const parsetoken = (req.headers.token) ? req.headers.token.split(" ") : "";

    const token = (parsetoken[1]) ? parsetoken[1] : req.headers.token;

    if (!token) return res.status(403).json({ msg: "No token provided" });
    const jwtsecret = (process.env.JWT_SECRET) ? process.env.JWT_SECRET : ""
    jwt.verify(token, jwtsecret, async (err: any, decoded: any) => {
      if (err) return this.catchError(err, res);
      req.decoded_token = decoded;
      req.persona_cuit = (decoded.description != undefined) ? decoded.description : "";
      //      req.PersonalId = (decoded.PersonalId != undefined) ? decoded.PersonalId : 0;
      res.locals.PersonalId = (decoded.PersonalId != undefined) ? decoded.PersonalId : 0;
      res.locals.persona_cuit = (decoded.description != undefined) ? decoded.description : "";
      res.locals.userName = decoded.userName
      let grupos = []
      if (typeof decoded.groups === "string")
        grupos = [decoded.groups]
      else
        grupos = decoded.groups

      req.groups = grupos.map(r => r.match(/CN=([^,]+)/)![1])

      // pasado 20 min, recargar consulta de grupos
      res.locals.GrupoActividad = (decoded.GrupoActividad != undefined) ? decoded.GrupoActividad : [];
      res.locals.lastDbQueryTime = (decoded.lastDbQueryTime != undefined) ? decoded.lastDbQueryTime : '';

      if (!res.locals.lastDbQueryTime || ((now.getTime() - new Date(res.locals.lastDbQueryTime).getTime()) > 20 * 60 * 1000)) {
        // si la consulta es mayor a 20 minutos, recarga
        const queryRunner = await getConnection(res.locals.userName)
        try {
          const listGrupos = await BaseController.getGruposActividad(queryRunner, res.locals.PersonalId, anio, mes);
          res.locals.GrupoActividad = listGrupos.map((row: any) => ({ GrupoActividadNumero: row.GrupoActividadNumero, GrupoActividadId: row.GrupoActividadId }))
          res.locals.lastDbQueryTime = new Date()
        } catch (err) {
          logger.error({ err, userName: res.locals.userName, PersonalId: res.locals.PersonalId }, 'Error recargando grupos de actividad')
        } finally {
          await queryRunner.release();
        }
      }
      return next();
    });
  };

  hasGroup = (group: string[]) => {
    return (req, res, next) => {
      if (res.locals?.skipMiddleware) return next()
      for (const myGrp of req?.groups) {
        for (const grp of group) {
          if (myGrp.toLowerCase() === grp.toLowerCase()){
            res.locals.hasGroup = true
            return next()
          }
        }
      }

      // se agregan las excepciones si cuenta con los sigueintes permisos
      if (res.locals?.verifyGrupoActividad
        || res.locals?.hasAuthObjetivo
        || res.locals?.authResp
        || res.locals?.hasAuthDownloadRec) return next()


      const stopTime = performance.now()
      const motivos = res.locals?.motivoSinPermiso ?? []
      const motivo = (motivos.length > 0) ? `<br /><br />${motivos.join('<br />')}` : ''
      return res.status(409).json({ msg: `Requiere ser miembro del grupo ${group.join(', ')}.${motivo}`, data: [], stamp: new Date(), ms: res.locals.startTime - stopTime });

    }
  }

  authADGroup = (group: string[]) => {
    return (req, res, next) => {
      for (const myGrp of req?.groups) {
        for (const grp of group) {
          if (myGrp.toLowerCase() === grp.toLowerCase()) {
            res.locals.authADGroup = true
          }
        }
      }
      return next()
    }

  }

  filterSucursal = (req: any, res: any, next: any) => {
    res.locals.filterSucursal = []

    if (req?.groups.find((r: any) => r.localeCompare('MDQ') == 0)) {
      res.locals.filterSucursal.push(3)
    }
    if (req?.groups.find((r: string) => r.localeCompare('FORMOSA') == 0)) {
      res.locals.filterSucursal.push(2)
    }
    if (req?.groups.find((r: string) => r.localeCompare('CENTRAL') == 0)) {
      res.locals.filterSucursal.push(1)
    }

    //      res.locals.filterSucursal.push(2)

    return next()
  }

  hasAuthResp = () => {
    return async (req, res, next) => {
      const stmActual = new Date();
      const PersonalId = res.locals.PersonalId
      const PersonalId_auth = req.params.personalId

      const anio = stmActual.getFullYear()
      const mes = stmActual.getMonth() + 1
      const queryRunner = await getConnection(res.locals.userName)

      try {


        if (PersonalId == PersonalId_auth) {
          res.locals.authResp = true
          return next()
        }
        if (PersonalId < 1) return next()

        const grupos = res.locals.GrupoActividad //|| await BaseController.getGruposActividad(queryRunner, res.locals.PersonalId, anio, mes)

        if (!grupos || grupos.length == 0) {
          res.locals.motivoSinPermiso = [`- No se encuentra como responsable/administrativo de -ningún grupo de actividad.`]
          return next()
        }
        const GrupoActividadIdList = grupos.map((grupo: any) => grupo.GrupoActividadId)

        if (!await this.tienePersonaEnGrupo(queryRunner, GrupoActividadIdList, anio, mes, PersonalId_auth)) {
          res.locals.motivoSinPermiso = [`- No se encuentra como responsable/administrativo del grupo de Actividad de la persona.`]
          return next()
        }

        res.locals.authResp = true
        return next()
      } catch (error) {
        logger.error(error);
        return res.status(409).json({ msg: "Error al verificar autorización", error: error.message });
      } finally {
        await queryRunner.release();
      }



    }
  }

  hasAuthGrupoActividad = () => {
    return async (req, res, next) => {
      const stmActual = new Date();
      const PersonalId = res.locals.PersonalId
      const GrupoActividadId = req.params.GrupoActividadId
      const anio = Number(req.body.anio);
      const mes = Number(req.body.mes);
      const opcionGrupoActividad = req.body.options.filtros




      if (PersonalId < 1) return res.status(403).json({ msg: `No se especifico PersonalId` })
      if (!anio || !mes) return res.status(403).json({ msg: `No se especifico anio o mes` })
      // if (!GrupoActividadId) return res.status(403).json({ msg: `No se especifico GrupoActividadId` })

      const queryRunner = await getConnection(res.locals.userName)

      const grupos = await BaseController.getGruposActividad(queryRunner, res.locals.PersonalId, anio, mes)

      if (grupos.length > 0) {
        for (const row of grupos) {
          if (row.GrupoActividadId == GrupoActividadId) {
            res.locals.authGrupoActividad = true
            return next()
          }
        }
      }

      return res.status(403).json({ msg: `No tiene permiso para acceder al grupo de actividad ${GrupoActividadId}` })
    }
  }


  hasAuthByDocId = () => {
    return async (req, res, next) => {
      const queryRunner = await getConnection(res.locals.userName);

      try {

        const stmActual = new Date();
        const UserPersonalId = res.locals?.PersonalId;
        const tableForSearch = req.params?.tableForSearch || req.query?.[1] || req.body?.archivo?.[0]?.tableForSearch || req.body?.files?.[0]?.tableForSearch;

        // predeterminadamente iguala a req.params.id, pero si se le pasa un string, lo toma como variable de req
        const documentId = req.params?.id || req.body?.doc_id || req.query?.[0] || req.body?.DocumentoId;
        const documentType = req.body?.doctipo_id || req.body?.files?.[0]?.doctipo_id || req.body?.DocumentoTipoCodigo//|| req.params.doctipo_id || req.query.doctipo_id;

        const path = req?.route?.path

        if (!documentId && !documentType && !tableForSearch) return res.status(403).json({ msg: "No se ha proporcionado un documento o tipo de documento para verificar permisos." })
        if (!tableForSearch) return res.status(403).json({ msg: "No se ha adjuntado ningún documento." })
        let Documento = null;
        switch (tableForSearch) {
          case 'docgeneral':
            if (documentId) {
              // Verificar existencia del documento
              Documento = await queryRunner.query(
                `SELECT docgen.doc_id, docgen.persona_id ,doctip.DocumentoTipoJsonPermisosActDir json_permisos_act_dir, doctip.DocumentoTipoCodigo doctipo_id
                FROM lige.dbo.docgeneral docgen
                LEFT JOIN DocumentoTipo doctip ON doctip.DocumentoTipoCodigo = docgen.doctipo_id
                WHERE docgen.doc_id = @0
                `,
                [documentId]
              );


              if (Documento.length === 0) return next();

              const doc = Documento[0];
              const DocumentoPersonalId = doc.persona_id;

              // Si el documento no tiene persona_id ni json_permisos_act_dir, se asume que es un documento general, sin restriccion de permisos y se permite el acceso
              if (path.includes('downloadFile') && UserPersonalId == DocumentoPersonalId) return next();

              const documentoTipoIdOld = doc.doctipo_id
              const documentoTipoIdNew = req.body?.doctipo_id
              // cuando se cambia el tipo de documento, se verifica si el nuevo tipo tiene permisos
              if (documentoTipoIdOld !== documentoTipoIdNew && documentoTipoIdNew && documentoTipoIdOld) {
                const permisosADDocumentoTipo = await queryRunner.query(
                  `SELECT tip.DocumentoTipoJsonPermisosActDir
                FROM DocumentoTipo tip
                WHERE tip.DocumentoTipoCodigo = @0`,
                  [documentoTipoIdNew]
                );
                // Si el tipo de documento tiene permisos, se valida
                if (permisosADDocumentoTipo[0].DocumentoTipoJsonPermisosActDir) return this.validateJsonPermisosActDir(permisosADDocumentoTipo[0].DocumentoTipoJsonPermisosActDir)(req, res, next);
              }

              if (!doc.persona_id && !doc.json_permisos_act_dir || !doc.json_permisos_act_dir) return next();

              // validacion cuando caso de ser un supervisor de la persona y quiera descargar un documento de la persona
              if (doc.persona_id && doc.doctipo_id === 'REC' && req.route.path.includes('downloadFile')) {
                const anio = stmActual.getFullYear();
                const mes = stmActual.getMonth() + 1;

                const grupos = await BaseController.getGruposActividad(queryRunner, res.locals.PersonalId, anio, mes);
                const listGrupos = grupos.map(row => row.GrupoActividadId);

                if (listGrupos.length > 0) {
                  const resPers = await queryRunner.query(`
                    SELECT gap.GrupoActividadPersonalPersonalId FROM GrupoActividadPersonal gap 
                    WHERE gap.GrupoActividadPersonalPersonalId = @0  
                    AND gap.GrupoActividadPersonalDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) 
                    AND ISNULL(gap.GrupoActividadPersonalHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1) 
                    AND gap.GrupoActividadId IN (${listGrupos.map((_, i) => `@${i + 3}`).join(',')})
                    UNION
                    SELECT gap.GrupoActividadJerarquicoPersonalId FROM GrupoActividadJerarquico gap 
                    WHERE gap.GrupoActividadJerarquicoPersonalId = @0  
                    AND gap.GrupoActividadJerarquicoDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) 
                    AND ISNULL(gap.GrupoActividadJerarquicoHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1) 
                    AND gap.GrupoActividadId IN (${listGrupos.map((_, i) => `@${i + 3}`).join(',')})
                    AND gap.GrupoActividadJerarquicoComo = 'J'
                `, [DocumentoPersonalId, anio, mes, ...listGrupos]);
                  if (resPers.length > 0) return next();
                }
              }

              // Si el documento tiene json_permisos_act_dir, se valida
              return this.validateJsonPermisosActDir(doc.json_permisos_act_dir)(req, res, next);
            }

            if (documentType) {
              // Si no se pasa el id del documento, pero si el tipo de documento, se verifica los permisos del tipo de documento
              const DocumentoTipo = await queryRunner.query(
                ` SELECT tip.DocumentoTipoJsonPermisosActDir
                FROM DocumentoTipo tip
                WHERE tip.DocumentoTipoCodigo = @0`,
                [documentType]
              );

              // Si el tipo de documento tiene permisos, se valida
              if (!DocumentoTipo[0].DocumentoTipoJsonPermisosActDir) return next();
              return this.validateJsonPermisosActDir(DocumentoTipo[0].DocumentoTipoJsonPermisosActDir)(req, res, next);
            }

            return res.status(403).json({ msg: `No tiene permiso para manipular al documento.` });

          case 'documento':
          case 'Documento':
            if (documentId) {
              // Verificar existencia del documento
              Documento = await queryRunner.query(
                ` SELECT doc.DocumentoId, doc.PersonalId ,doctip.DocumentoTipoJsonPermisosActDir, doctip.DocumentoTipoCodigo
                FROM Documento doc
                LEFT JOIN DocumentoTipo doctip ON doctip.DocumentoTipoCodigo = doc.DocumentoTipoCodigo
                WHERE doc.DocumentoId = @0`,
                [documentId]
              );


              // Si el documento no existe, se asume que es un documento general, sin restriccion de permisos y se permite el acceso
              if (Documento.length === 0) return next();

              const doc = Documento[0];
              const DocumentoPersonalId = doc.PersonalId;
              if (path.includes('downloadFile') && UserPersonalId == DocumentoPersonalId) return next();

              const documentoTipoIdOld = doc.DocumentoTipoCodigo
              const documentoTipoIdNew = req.body?.DocumentoTipoCodigo
              // cuando se cambia el tipo de documento, se verifica si el nuevo tipo tiene permisos
              if (documentoTipoIdOld !== documentoTipoIdNew && documentoTipoIdNew && documentoTipoIdOld) {
                const permisosADDocumentoTipo = await queryRunner.query(
                  ` SELECT DocumentoTipoJsonPermisosActDir
                FROM DocumentoTipo
                WHERE DocumentoTipoCodigo = @0`,
                  [documentoTipoIdNew]
                );
                // Si el tipo de documento tiene permisos, se valida
                if (permisosADDocumentoTipo[0].DocumentoTipoJsonPermisosActDir) return this.validateJsonPermisosActDir(permisosADDocumentoTipo[0].DocumentoTipoJsonPermisosActDir)(req, res, next);
              }

              if (!doc.PersonalId && !doc.DocumentoTipoJsonPermisosActDir || !doc.DocumentoTipoJsonPermisosActDir) return next();

              // validacion cuando caso de ser un supervisor de la persona y quiera descargar un documento de la persona
              // if (doc.PersonalId && doc.DocumentoTipoCodigo === 'REC' && req.route.path.includes('downloadFile')) {
              //   const anio = stmActual.getFullYear();
              //   const mes = stmActual.getMonth() + 1;

              //   const grupos = await BaseController.getGruposActividad(queryRunner, res.locals.PersonalId, anio, mes);
              //   const listGrupos = grupos.map(row => row.GrupoActividadId);


              //   if (listGrupos.length > 0) {
              //     const resPers = await queryRunner.query(`
              //       SELECT gap.GrupoActividadPersonalPersonalId FROM GrupoActividadPersonal gap 
              //       WHERE gap.GrupoActividadPersonalPersonalId = @0  
              //       AND gap.GrupoActividadPersonalDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) 
              //       AND ISNULL(gap.GrupoActividadPersonalHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1) 
              //       AND gap.GrupoActividadId IN (${listGrupos.map((_, i) => `@${i + 3}`).join(',')})
              //       UNION
              //       SELECT gap.GrupoActividadJerarquicoPersonalId FROM GrupoActividadJerarquico gap 
              //       WHERE gap.GrupoActividadJerarquicoPersonalId = @0  
              //       AND gap.GrupoActividadJerarquicoDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) 
              //       AND ISNULL(gap.GrupoActividadJerarquicoHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1) 
              //       AND gap.GrupoActividadId IN (${listGrupos.map((_, i) => `@${i + 3}`).join(',')})
              //       AND gap.GrupoActividadJerarquicoComo = 'J'
              //   `, [DocumentoPersonalId, anio, mes, ...listGrupos]);
              //     if (resPers.length > 0) return next();
              //   }
              // }

              // Si el documento tiene DocumentoTipoJsonPermisosActDir, se valida
              return this.validateJsonPermisosActDir(doc.DocumentoTipoJsonPermisosActDir)(req, res, next);
            }

            if (documentType) {
              // Si no se pasa el id del documento, pero si el tipo de documento, se verifica los permisos del tipo de documento
              const DocumentoTipo = await queryRunner.query(
                ` SELECT DocumentoTipoJsonPermisosActDir
              FROM DocumentoTipo
              WHERE DocumentoTipoCodigo = @0`,
                [documentType]
              );

              // Si el tipo de documento tiene permisos, se valida
              if (!DocumentoTipo[0].DocumentoTipoJsonPermisosActDir) return next();
              return this.validateJsonPermisosActDir(DocumentoTipo[0].DocumentoTipoJsonPermisosActDir)(req, res, next);
            }

            return res.status(403).json({ msg: `No tiene permiso para manipular al documento.` });

          default:
            return next();

        }


      } catch (error) {
        logger.error(error);
        return res.status(409).json({ msg: "Error al verificar autorización", error: error.message });
      } finally {
        await queryRunner.release();
      }
    };
  }

  validateJsonPermisosActDir = (data: any) => {
    return async (req, res, next) => {

      let parsed: { FullAccess?: string[]; ReadOnly?: string[] };
      try {
        parsed = JSON.parse(data);
      } catch (e) {
        // Si el JSON está mal formado, devuelvo 403
        return res.status(403).json({ msg: "Error en el formato de permisos del tipo de documento." });
      }

      const PermisoFullAccess = Array.isArray(parsed.FullAccess) ? parsed.FullAccess : [];
      const PermisoReadOnly = Array.isArray(parsed.ReadOnly) ? parsed.ReadOnly : [];

      const gruposRequeridos = [...PermisoFullAccess, ...PermisoReadOnly];

      if (gruposRequeridos.length === 0) return next();

      const path = req.route.path;

      if (path.includes('downloadFile') && PermisoReadOnly.length === 0) {
        // no tiene detallado permisos de lectura, por lo que se asume que tiene acceso total
        return next();
      }
      if (path.includes('downloadFile')) {
        return this.hasGroup(gruposRequeridos)(req, res, next);
      }
      const writePaths = ["/add", "/update", "/delete", "/setestudio"];
      if (writePaths.includes(path)) {
        return this.hasGroup(PermisoFullAccess)(req, res, next);
      }
    }
  }

  // Middleware directo - Solo valida y guarda grupos de actividad en res.locals
  verifyGrupoActividad = async (req: any, res: any, next: any) => {
    const PersonalId = res.locals.PersonalId
    const GrupoActividad = res.locals.GrupoActividad

    if (Array.isArray(GrupoActividad) && GrupoActividad.length > 0 && PersonalId > 0) {
      // Tiene grupos de actividad, guardar en res.locals para uso posterior
      res.locals.verifyGrupoActividad = true
      return next();
    }

    res.locals.motivoSinPermiso = [`- No se encuentra como responsable/administrativo de ningún grupo de Actividad.`]
    return next()
  }

  // Busca un objetivo del filtro (ObjetivoId, ClienteId o ClienteId + ClienteElementoDependienteId) dentro de los grupos de actividad indicados
  private async tieneObjetivoEnGrupo(queryRunner: any, listGrupos: number[], anio: number, mes: number, filtro: { ObjetivoId?: number, ClienteId?: number, ClienteElementoDependienteId?: number }) {
    if (listGrupos.length === 0) return false

    const params: any[] = [anio, mes, ...listGrupos]
    const paramGrupos = listGrupos.map((_: any, i: number) => `@${i + 2}`).join(',')

    let condicion = ''

    if (!filtro.ObjetivoId && !filtro.ClienteId) return false

    // Las condiciones se suman: cada dato del filtro restringe la búsqueda
    if (filtro.ObjetivoId) {
      condicion += ` AND obj.ObjetivoId = @${params.length}`
      params.push(filtro.ObjetivoId)
    }
    if (filtro.ClienteId) {
      condicion += ` AND obj.ClienteId = @${params.length}`
      params.push(filtro.ClienteId)
    }
    if (filtro.ClienteElementoDependienteId) {
      condicion += ` AND obj.ClienteElementoDependienteId = @${params.length}`
      params.push(filtro.ClienteElementoDependienteId)
    }


    const resultado = await queryRunner.query(`
      SELECT TOP 1 obj.ObjetivoId
      FROM Objetivo obj
      JOIN GrupoActividadObjetivo gao ON gao.GrupoActividadObjetivoObjetivoId = obj.ObjetivoId AND gao.GrupoActividadObjetivoDesde <= EOMONTH(DATEFROMPARTS(@0,@1,1)) AND
          ISNULL(gao.GrupoActividadObjetivoHasta,'9999-12-31') >= DATEFROMPARTS(@0,@1,1)
      WHERE gao.GrupoActividadId IN (${paramGrupos}) ${condicion}
    `, params)

    return resultado.length > 0
  }

  // Indica si el cliente del filtro tiene habilitada la descarga de recibos
  private async clientePermiteDescargaRecibos(queryRunner: any, filtro: { ObjetivoId?: number, ClienteId?: number }) {
    let resultado = []

    if (filtro.ObjetivoId) {
      resultado = await queryRunner.query(`
        SELECT TOP 1 cli.PermiteDescargaRecibos
        FROM Objetivo obj
        JOIN Cliente cli ON cli.ClienteId = obj.ClienteId
        WHERE obj.ObjetivoId = @0
      `, [filtro.ObjetivoId])
    } else if (filtro.ClienteId) {
      resultado = await queryRunner.query(`
        SELECT TOP 1 cli.PermiteDescargaRecibos
        FROM Cliente cli
        WHERE cli.ClienteId = @0
      `, [filtro.ClienteId])
    }

    return resultado.length > 0 && resultado[0].PermiteDescargaRecibos == 1
  }

  // Busca a la persona dentro de los grupos de actividad indicados, como personal o como jerarquico
  private async tienePersonaEnGrupo(queryRunner: any, listGrupos: number[], anio: number, mes: number, PersonalId_auth: any) {
    if (listGrupos.length === 0 || !PersonalId_auth) return false

    const paramGrupos = listGrupos.map((_: any, i: number) => `@${i + 3}`).join(',')

    const resultado = await queryRunner.query(`
      SELECT gap.GrupoActividadPersonalPersonalId FROM GrupoActividadPersonal gap
      WHERE gap.GrupoActividadPersonalPersonalId = @0 AND gap.GrupoActividadPersonalDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) AND
      ISNULL(gap.GrupoActividadPersonalHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1) AND gap.GrupoActividadId IN (${paramGrupos})
      UNION
      SELECT gap.GrupoActividadJerarquicoPersonalId FROM GrupoActividadJerarquico gap
      WHERE gap.GrupoActividadJerarquicoPersonalId = @0 AND gap.GrupoActividadJerarquicoDesde <= EOMONTH(DATEFROMPARTS(@1,@2,1)) AND
      ISNULL(gap.GrupoActividadJerarquicoHasta,'9999-12-31') >= DATEFROMPARTS(@1,@2,1) AND gap.GrupoActividadId IN (${paramGrupos})
      AND gap.GrupoActividadJerarquicoComo = 'J'
    `, [PersonalId_auth, anio, mes, ...listGrupos])

    return resultado.length > 0
  }

  hasAuthObjetivo = async (req: any, res: any, next: any) => {
    const stmActual = new Date()
    const PersonalId = res.locals?.PersonalId
    const GrupoActividad = res.locals?.GrupoActividad
    const ObjetivoId = req.params?.ObjetivoId || req.body?.ObjetivoId || req.query?.ObjetivoId
    const ClienteId = req.params?.ClienteId || req.body?.ClienteId || req.query?.ClienteId
    const ClienteElementoDependienteId = req.params?.ClienteElementoDependienteId || req.body?.ClienteElementoDependienteId || req.query?.ClienteElementoDependienteId

    // El objetivo se identifica por ObjetivoId o por ClienteId + ClienteElementoDependienteId
    const vieneObjetivoId = Boolean(ObjetivoId)
    const vieneClienteElemento = Boolean(ClienteId && ClienteElementoDependienteId)

    if (PersonalId < 1) return next()
    if (!vieneObjetivoId && !vieneClienteElemento) return next()

    if (!GrupoActividad || GrupoActividad.length === 0) return next()
    const listGrupos = GrupoActividad.map((grupo: any) => grupo.GrupoActividadId)

    // Si viene ObjetivoId tiene prioridad
    let filtro = null
    if (vieneObjetivoId)
      filtro = { ObjetivoId: Number(ObjetivoId) }
    else
      filtro = { ClienteId: Number(ClienteId), ClienteElementoDependienteId: Number(ClienteElementoDependienteId) }

    const queryRunner = await getConnection(res.locals.userName)

    try {
      const hasAuthObj = await this.tieneObjetivoEnGrupo(queryRunner, listGrupos, stmActual.getFullYear(), stmActual.getMonth() + 1, filtro)
      if (!hasAuthObj) {
        res.locals.motivoSinPermiso = [`- No se encuentra como responsable/administrativo del grupo de Actividad del objetivo.`]
        return next()
      }

      res.locals.hasAuthObjetivo = true

      return next()
    } catch (error) {
      logger.error(error)
      return res.status(409).json({ msg: "Error al verificar permisos del objetivo", error: error.message })
    } finally {
      await queryRunner.release()
    }

  }

  hasAuthDownloadRec = async (req: any, res: any, next: any) => {
    const PersonalId = res.locals?.PersonalId
    const GrupoActividad = res.locals?.GrupoActividad
    const { desde, lista, SeachField, ObjetivoIdWithSearch, ClienteIdWithSearch, PersonalIdWithSearch } = req.body

    if (PersonalId < 1) return next()

    // la descarga por lista de personas queda solo para DescargaRecibos
    if (lista) return next()
    if (!desde) return next()

    if (!GrupoActividad || GrupoActividad.length === 0) return next()
    const listGrupos = GrupoActividad.map((grupo: any) => grupo.GrupoActividadId)

    // el permiso se valida sobre el primer mes del rango
    const fechaDesde = new Date(desde)
    const anio = fechaDesde.getFullYear()
    const mes = fechaDesde.getMonth() + 1

    const queryRunner = await getConnection(res.locals.userName)

    try {
      let filtro = null

      switch (SeachField) {
        case 'O':
          if (!ObjetivoIdWithSearch || (!ObjetivoIdWithSearch))
            return res.status(409).json({ msg: "No se especifico el objetivo a buscar" })
          filtro = { ObjetivoId: Number(ObjetivoIdWithSearch) }
          break
        case 'C':
          if (!ClienteIdWithSearch)
            return res.status(409).json({ msg: "No se especifico el cliente a buscar" })
          filtro = { ClienteId: Number(ClienteIdWithSearch) }
          break
        case 'P':
          if (!PersonalIdWithSearch)
            return res.status(409).json({ msg: "No se especifico la persona a buscar" })
          // 'P' debe tener grupo de AD 'descarga recibos'. No se verifica acá
          break

        // 'T' y 'S' estan deshabilitados para descarga de recibos, por lo que no se valida
        default:
          break
      }

      if (!filtro) return next()

      const enGrupoActividad = await this.tieneObjetivoEnGrupo(queryRunner, listGrupos, anio, mes, filtro)
      const permiteDescarga = await this.clientePermiteDescargaRecibos(queryRunner, filtro)

      if (enGrupoActividad && permiteDescarga) {
        res.locals.hasAuthDownloadRec = true
        return next()
      }

      // se guarda el motivo para sumarlo al mensaje de hasGroup
      const motivos = []
      if (!enGrupoActividad) motivos.push(`- El objetivo/cliente seleccionado no pertenece a su grupo de actividad.`)
      if (!permiteDescarga) motivos.push(`- El cliente no tiene habilitada la descarga de recibos.`)
      res.locals.motivoSinPermiso = motivos

      return next()
    } catch (error) {
      logger.error(error)
      return res.status(409).json({ msg: "Error al verificar permisos de descarga de recibos", error: error.message })
    } finally {
      await queryRunner.release()
    }
  }

}
