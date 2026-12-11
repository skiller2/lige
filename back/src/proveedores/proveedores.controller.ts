import type { NextFunction, Request, Response } from "express";
import { BaseController, ClientException } from "../controller/base.controller.ts";
import { getConnection } from "../data-source.ts";
import type { QueryRunner } from "typeorm";
import { filtrosToSql, isOptions, orderToSQL, getOptionsSINO } from "../impuestos-afip/filtros-utils/filtros.ts";
import type { Options } from "../schemas/filtro.ts";
import { domicilioController } from "../controller/controller.module.ts"
import { logger } from "../logger/logger.ts";

const getInactivo: any[] = [
  { label: 'Si', value: '0' },
  { label: 'No', value: '1' },
]

const proveedorColumns: any[] = [
  {
    id: "id",
    name: "id",
    field: "id",
    fieldName: "pro.ProveedorId",
    type: "number",
    sortable: false,
    hidden: true,
    searchHidden: true
  },
  {
    name: "Razón Social",
    type: "string",
    id: "ProveedorRazonSocial",
    field: "ProveedorRazonSocial",
    fieldName: "pro.ProveedorRazonSocial",
    // searchComponent: "inputForClientSearch",
    // searchType: "number",
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    name: "CUIT",
    id: "CUIT",
    field: "CUIT",
    fieldName: "pro.CUIT",
    type: "number",
    sortable: true,
    hidden: false,
    searchHidden: false,
  },
  {
    id: "Domicilio",
    name: "Domicilio",
    field: "Domicilio",
    fieldName: "dom.DomicilioCompleto",
    type: "string",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    name: "Contacto",
    id: "Contacto",
    field: "Contacto",
    fieldName: "",
    type: "string",
    sortable: true,
    searchHidden: true,
    hidden: false,
  },
  {
    name: "Activo",
    id: "ProveedorInactivo",
    field: "ProveedorInactivo",
    fieldName: "isnull(pro.ProveedorInactivo, 0)",
    type: "string",
    formatter: 'collectionFormatter',
    params: { collection: getInactivo },
    searchComponent: "inputForInactivo",
    searchType: "number",
    sortable: true,
    searchHidden: false,
    hidden: false,
  },
];

export class ProveedoresController extends BaseController {

  async getGridCols(req, res) {
    this.jsonRes(proveedorColumns, res);
  }

  async listProveedores(req: any, res: any, next: any) {
    const options: Options = isOptions(req.body.options) ? req.body.options : { filtros: [], sort: null };
    const filterSql = filtrosToSql(options.filtros, proveedorColumns);
    const orderBy = orderToSQL(options.sort)
    const queryRunner = await getConnection(res.locals.userName);

    try {
      const proveedor = await queryRunner.query(
        `SELECT pro.ProveedorId id, pro.ProveedorRazonSocial, pro.CUIT,
        CONCAT(TRIM(con.ContactoApellido),', ', TRIM(con.ContactoNombre)) Contacto,
        dom.DomicilioCompleto,
        CONVERT(VARCHAR(1), ISNULL(pro.ProveedorInactivo, 0)) ProveedorInactivo
        FROM Proveedor pro
        LEFT JOIN NexoDomicilio AS nex ON nex.ProveedorId = pro.ProveedorId AND nex.NexoDomicilioActual = 1
        LEFT JOIN Domicilio AS dom ON dom.DomicilioId = nex.DomicilioId
        OUTER APPLY(
          SELECT TOP 1 c.ContactoId, c.ProveedorId, c.ContactoApellido, c.ContactoNombre FROM Contacto c WHERE c.ProveedorId = pro.ProveedorId AND c.ContactoInactivo IS NULL ORDER BY c.ContactoId
        ) con
        WHERE ${filterSql} ${orderBy}`)

      this.jsonRes(proveedor, res);

    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async getProveedorByIdQuery(queryRunner: QueryRunner, proveedorId: number) {
    let data = await queryRunner.query(
      `SELECT pro.ProveedorId, pro.ProveedorInactivo, TRIM(pro.ProveedorRazonSocial) ProveedorRazonSocial, pro.CUIT
      FROM Proveedor pro
      WHERE pro.ProveedorId = @0`,
      [proveedorId]
    )
    if (!data.length) return null
    const Proveedor = data[0]

    return Proveedor
  }

  async getProveedorById(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName)
    const ProveedorId = Number(req.params.id)
    try {
      let data = await this.getProveedorByIdQuery(queryRunner, ProveedorId)
      const domicilio = await domicilioController.getDomicilioById(queryRunner, 'ProveedorId',ProveedorId)
      const contactos = await this.getContactosByProveedorId(queryRunner, ProveedorId)
      if (domicilio.length) {
        data.DomicilioId = domicilio[0].DomicilioId || 0
        data.domicilio = domicilio[0].Domicilio || null
        data.DomicilioDomLugar = domicilio[0].DomicilioDomLugar || ''
      }
      data.contactos = contactos

      this.jsonRes(data, res);
    } catch (error) {
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async getContactosByProveedorId(queryRunner: any, ProveedorId: number) {
    const contactos = await queryRunner.query(
      `SELECT 
        con.ContactoId,
        TRIM(con.ContactoNombre) ContactoNombre,
        TRIM(con.ContactoApellido) ContactoApellido,
        con.ContactoArea,
        con.ContactoJurImpositiva,
        con.ContactoTipoCod,
        tele.TipoTelefonoId,
        TRIM(tele.ContactoTelefonoNro) ContactoTelefonoNro,
        email.ContactoEmailEmail
      FROM Contacto AS con
      LEFT JOIN ContactoEmail AS email ON email.ContactoId = con.ContactoId
      LEFT JOIN ContactoTelefono AS tele ON tele.ContactoId = con.ContactoId
      
      WHERE con.ProveedorId IN (@0)`,
      [ProveedorId]
    )
    return contactos
  }

  async valProveedoresForm(queryRunner: QueryRunner, form: any, type: string) {

    let campos_vacios: any[] = []
    if (!form.ProveedorRazonSocial)
      campos_vacios.push(`- Razón Social`)

    // if (!form.CUIT)
    //   campos_vacios.push(`- CUIT`)

    if (campos_vacios.length) {
      campos_vacios.unshift('Debe completar los siguientes campos: ')
      return new ClientException(campos_vacios)
    }

    // this.validarCUIT(form.CUIT)

    // const valCuit = await queryRunner.query(
    //   `SELECT ProveedorId FROM Proveedor WHERE CUIT = @0`, [form.CUIT]
    // )
    // if (valCuit.length > 0 && form.ProveedorId !== valCuit[0].ProveedorId) {
    //   return new ClientException(`El CUIT ingresado ya existe.`)
    // }

    const valDomicilio = await domicilioController.valObjDomicilio(form.domicilio)
    if (valDomicilio instanceof ClientException) {
      return valDomicilio
    }

    switch (type) {
      case 'U':
        let proveedor: any = await queryRunner.query(
          `SELECT pro.ProveedorId, pro.ProveedorInactivo FROM Proveedor pro WHERE pro.ProveedorId = @0`,
          [form.ProveedorId]
        )
        if (proveedor.length && proveedor[0].ProveedorInactivo) {
          return new ClientException('El proveedor esta inactivo')
        }
        break;

      default:
        break;
    }
  }

  async addProveedor(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName)
    const body = req.body

    try {
      await queryRunner.startTransaction()

      const valForm = await this.valProveedoresForm(queryRunner, body, 'C')
      if (valForm instanceof ClientException) {
        throw valForm
      }

      const usuario = res.locals.userName
      const ip = this.getRemoteAddress(req)

      const ProveedorId = await this.insertProveedor(queryRunner, body, usuario, ip)

      body.domicilio = await domicilioController.normalizeAddress(queryRunner, body.domicilio)
      const DomicilioId = await domicilioController.addDomicilio(queryRunner, body.domicilio, body.DomicilioDomLugar, null, null)
      // Agregar NexoDomicilio
      await queryRunner.query(
        `INSERT INTO NexoDomicilio (
            DomicilioId, NexoDomicilioActual, NexoDomicilioComercial, NexoDomicilioOperativo, NexoDomicilioConstituido, NexoDomicilioLegal, ProveedorId
        ) VALUES ( @0,@1,@2,@3,@4,@5,@6)`, 
        [ DomicilioId, 1, 1, 1, 1, 1, ProveedorId ]
      )
      //Agregar Contactos de Provedor
      await this.ProveedorContactoUpdate(queryRunner, body.contactos, ProveedorId)

      await queryRunner.commitTransaction()
      this.jsonRes({ ProveedorId }, res, 'Carga Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async ProveedorContactoUpdate(queryRunner: any, contactos: any, ProveedorId: number) {
    contactos = contactos || []

    //Validar que los campos no esten vacios
    let campos_vacios: string[] = []
    const contactosVal: any[] = []
    for (const [idx, contacto] of contactos.entries()) {
      const contactoVacio = !contacto.ContactoApellido && !contacto.ContactoNombre && !contacto.ContactoArea &&
        !contacto.ContactoEmailEmail && !contacto.ContactoTelefonoNro && !contacto.ContactoTipoCod && !contacto.ContactoJurImpositiva

      if (contactoVacio) continue //Fila de contacto vacía, se omite (proveedor sin contacto)

      if (!contacto.ContactoTipoCod) campos_vacios.push(`- Tipo del contacto ${idx + 1}`)
      // if (!contacto.ContactoJurImpositiva) campos_vacios.push(`- Jurisdicción Impositiva del contacto ${idx + 1}`)
      if (!contacto.ContactoApellido) campos_vacios.push(`- Apellido del contacto ${idx + 1}`)
      if (!contacto.ContactoNombre) campos_vacios.push(`- Nombre del contacto ${idx + 1}`)
      if (!contacto.ContactoArea) campos_vacios.push(`- Área del contacto ${idx + 1}`)
      if (!contacto.ContactoEmailEmail) campos_vacios.push(`- Email del contacto ${idx + 1}`)
      if (!contacto.ContactoTelefonoNro) campos_vacios.push(`- Teléfono del contacto ${idx + 1}`)
      contactosVal.push(contacto)
    }

    if (campos_vacios.length) {
      campos_vacios.unshift('Debe completar los siguientes campos: ')
      throw new ClientException(campos_vacios)
    }

    //Elimino los contactos antiguos no declarados del provedor
    const ContactoIds = contactosVal.map((row: { ContactoId: any; }) => Number(row.ContactoId)).filter((id: number) => id > 0);
    const ContactoIdsSql = ContactoIds.length ? ContactoIds.join(',') : '0' //Sin ids declarados se borran todos los contactos del proveedor
   
    await queryRunner.query(`DELETE e FROM ContactoEmail e
      JOIN Contacto c ON c.ContactoId = e.ContactoId
      WHERE c.ProveedorId = @0 AND e.ContactoId NOT IN (${ContactoIdsSql}) `, [ProveedorId])
    await queryRunner.query(`DELETE t FROM ContactoTelefono t
      JOIN Contacto c ON c.ContactoId = t.ContactoId
      WHERE c.ProveedorId = @0 AND t.ContactoId NOT IN (${ContactoIdsSql}) `, [ProveedorId])
    await queryRunner.query(`DELETE FROM Contacto WHERE ProveedorId = @0  AND ContactoId NOT IN (${ContactoIdsSql})`, [ProveedorId]);

    //Crea uno por uno los contactos
    for (const contacto of contactosVal) {
      const ContactoApellidoNombre = (contacto.ContactoApellido ? contacto.ContactoApellido : '') + (contacto.ContactoApellido && contacto.ContactoNombre ? ',' : '') + (contacto.ContactoNombre ? contacto.ContactoNombre : '') || null;
      let ContactoTelefonoUltNro = 0
      let ContactoEmailUltNro = 0
      let ContactoId = contacto.ContactoId

      if (contacto.ContactoId) {  //Actualizo contacto
        await queryRunner.query(`DELETE FROM ContactoEmail WHERE ContactoId = @0`, [contacto.ContactoId]);
        await queryRunner.query(`DELETE FROM ContactoTelefono WHERE ContactoId = @0`, [contacto.ContactoId]);
        await queryRunner.query(`UPDATE Contacto SET  ContactoArea=@1,ContactoApellido=@2,ContactoNombre=@3,ContactoApellidoNombre=@4,ContactoTipoCod=@5,ContactoJurImpositiva=@6 WHERE ContactoId=@0 `,
          [contacto.ContactoId, contacto.ContactoArea, contacto.ContactoApellido, contacto.ContactoNombre, ContactoApellidoNombre, contacto.ContactoTipoCod, contacto.ContactoJurImpositiva])
      } else { //Nuevo contacto
        await queryRunner.query(`INSERT INTO Contacto (ProveedorId,ContactoArea,ContactoApellido,ContactoNombre,ContactoTelefonoUltNro,ContactoEmailUltNro,ContactoApellidoNombre,ContactoTipoCod,ContactoJurImpositiva )
              VALUES ( @0,@1,@2,@3,@4,@5,@6,@7,@8)`, [
          ProveedorId, contacto.ContactoArea, contacto.ContactoApellido, contacto.ContactoNombre, ContactoTelefonoUltNro, ContactoEmailUltNro, ContactoApellidoNombre, contacto.ContactoTipoCod, contacto.ContactoJurImpositiva])
        const resContacto = await queryRunner.query(`SELECT IDENT_CURRENT('Contacto')`)
        ContactoId = resContacto[0][''];
      }

      if (contacto.ContactoEmailEmail)
        await queryRunner.query(`INSERT INTO ContactoEmail (ContactoEmailId,ContactoId,ContactoEmailEmail,ContactoEmailInactivo) VALUES (
        @0,@1,@2,@3)`, [++ContactoEmailUltNro, ContactoId, contacto.ContactoEmailEmail, false])

      if (contacto.ContactoTelefonoNro)
        await queryRunner.query(`INSERT INTO ContactoTelefono (ContactoTelefonoId,ContactoId,TipoTelefonoId,ContactoTelefonoNro)
          VALUES (@0,@1,@2,@3)`, [++ContactoTelefonoUltNro, ContactoId, contacto.TipoTelefonoId, contacto.ContactoTelefonoNro])
      await queryRunner.query(`UPDATE Contacto SET ContactoTelefonoUltNro=@1,ContactoEmailUltNro=@2  WHERE ContactoId=@0 `,
        [ContactoId, ContactoTelefonoUltNro, ContactoEmailUltNro])
    }
  }

  async insertProveedor(queryRunner: QueryRunner, proveedor: any, usuario: string, ip: string) {
    let insert: any = await queryRunner.query(`
      INSERT INTO Proveedor (
        CUIT, ProveedorRazonSocial, ProveedorTipoEmpresa, ProveedorInactivo
      ) VALUES (@0,@1,@2,@3)
      SELECT IDENT_CURRENT('Proveedor')`,
      [proveedor.CUIT, proveedor.ProveedorRazonSocial, 'P', 0]
    )
    return insert[0][''] //ProveedorId
  }

  async updateProveedor(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName)
    const body = req.body
    const ProveedorId = req.body.ProveedorId
    try {
      await queryRunner.startTransaction()

      const valForm = await this.valProveedoresForm(queryRunner, body, 'U')
      if (valForm instanceof ClientException) {
        throw valForm
      }

      // const usuario = res.locals.userName
      // const ip = this.getRemoteAddress(req)

      await this.ProveedoresDomicilioUpdate(queryRunner, ProveedorId, body.DomicilioId, body.domicilio, body.DomicilioDomLugar)
      //Agregar Contactos de Provedor
      await this.ProveedorContactoUpdate(queryRunner, body.contactos, ProveedorId)

      await this.updateProveedorQuery(queryRunner, body)

      await queryRunner.commitTransaction()
      this.jsonRes({ ProveedorId }, res, 'Actualización Exitosa');
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  async updateProveedorQuery(queryRunner: QueryRunner, proveedor: any) {
    await queryRunner.query(
      `UPDATE Proveedor SET CUIT = @1, ProveedorRazonSocial= @2 WHERE ProveedorId = @0`,
      [proveedor.ProveedorId, proveedor.CUIT, proveedor.ProveedorRazonSocial]
    )
  }

  async setProveedorInactivo(req: any, res: Response, next: NextFunction) {
    const queryRunner = await getConnection(res.locals.userName)
    const ProveedorId = Number(req.params.id)

    try {
      await queryRunner.startTransaction()

      //Validar que no tenga movimientos relacionados.
      await queryRunner.query(
        `SELECT MovimientoStockCodigo FROM MovimientoStock WHERE ProveedorIdDestino = @0 AND FechaAnulacion IS NULL`,
        [ProveedorId]
      )

      //Volver al proveedor inactivo
      await queryRunner.query(
        `UPDATE Proveedor SET ProveedorInactivo = 1 WHERE ProveedorId = @0`,
        [ProveedorId]
      )

      await queryRunner.commitTransaction()
      this.jsonRes({}, res, "Proveedor Inactivo");
    } catch (error) {
      await this.rollbackTransaction(queryRunner)
      return next(error)
    } finally {
      await queryRunner.release()
    }
  }

  private async ProveedoresDomicilioUpdate(queryRunner: any, ProveedorId: number, DomicilioId: number, domicilio: any, DomicilioDomLugar: string) {
    
    const newDomicilioId = await domicilioController.updateDomicilio(queryRunner, DomicilioId, domicilio, DomicilioDomLugar, null, null)
    
    if (newDomicilioId) {
      await queryRunner.query(
        `INSERT INTO NexoDomicilio (DomicilioId, NexoDomicilioActual, NexoDomicilioComercial, NexoDomicilioOperativo, NexoDomicilioConstituido, NexoDomicilioLegal, ProveedorId)
        VALUES ( @0,@1,@2,@3,@4,@5,@6)`,
        [newDomicilioId, 1, 1, 1, 1, 1, ProveedorId]
      )
    }
    
  }

}