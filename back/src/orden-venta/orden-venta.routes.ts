import { Router } from "express"
import { authMiddleware } from "../middlewares/middleware.module.ts";
import { ordenVentaController } from "../controller/controller.module.ts";

export const ordenVentaRouter = Router();

ordenVentaRouter.get("/cols-ordenes", [authMiddleware.verifyToken], (req, res) => {
  ordenVentaController.getGridColsOrdenes(req, res);
});

ordenVentaRouter.get("/filters", [authMiddleware.verifyToken, authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res) => {
  ordenVentaController.getGridFilters(req, res);
});

ordenVentaRouter.post("/list-ordenes", [authMiddleware.verifyToken,  authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res, next) => {
  ordenVentaController.getListOrdenesVenta(req, res, next);
});

ordenVentaRouter.post("/list", [authMiddleware.verifyToken, authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res, next) => {
  ordenVentaController.getListOrdenVenta(req, res, next);
});

ordenVentaRouter.get("/cabecera/:ClienteId/:ClienteElementoDependienteId/:anio/:mes", [authMiddleware.verifyToken, authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res, next) => {
  ordenVentaController.getCabecera(req, res, next);
});

ordenVentaRouter.get("/plantilla/:ClienteId/:ClienteElementoDependienteId/:anio/:mes", [authMiddleware.verifyToken,  authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res, next) => {
  ordenVentaController.getPlantillaOrdenVenta(req, res, next);
});

ordenVentaRouter.post("/save", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['Liquidaciones','mOrdenVenta'])], (req, res, next) => {
  ordenVentaController.setOrdenVenta(req, res, next);
});

ordenVentaRouter.get("/precio/:ClienteId/:ClienteElementoDependienteId/:anio/:mes/:ProductoCodigo", [authMiddleware.verifyToken, authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res, next) => {
  ordenVentaController.getPrecioProducto(req, res, next);
});

ordenVentaRouter.post("/masiva", [authMiddleware.verifyToken, authMiddleware.hasGroup(['mOrdenVenta', 'Liquidaciones'])], (req, res, next) => {
  ordenVentaController.setOrdenVentaMasiva(req, res, next);
});

ordenVentaRouter.post("/estado", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['Liquidaciones', 'mOrdenVenta'])], (req, res, next) => {
  ordenVentaController.setOrdenVentaEstado(req, res, next);
});



ordenVentaRouter.post("/masiva-list", [authMiddleware.verifyToken, authMiddleware.hasGroup(['Liquidaciones', 'mOrdenVenta'])], (req, res, next) => {
  ordenVentaController.getOrdenVentaMasiva(req, res, next);
});

ordenVentaRouter.post("/anular",[authMiddleware.verifyToken, authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'mOrdenVenta'])], (req, res, next) => {
  ordenVentaController.anularOrdenesVenta(req, res, next);
});


ordenVentaRouter.get("/estados", [authMiddleware.verifyToken], (req, res, next) => {
  ordenVentaController.getEstados(req, res, next);
});


ordenVentaRouter.get("/datos-auditoria/:NroOrdenVenta", [authMiddleware.verifyToken, authMiddleware.hasGroup(['gAuditoria'])], (req, res, next) => {
  ordenVentaController.getOrdenVentaAuditoria(req, res, next);
});

ordenVentaRouter.get("/:NroOrdenVenta", [authMiddleware.verifyToken,  authMiddleware.verifyGrupoActividad, authMiddleware.hasGroup(['Liquidaciones', 'Liquidaciones Consultas', 'mOrdenVenta', 'mOrdenVentaCon'])], (req, res, next) => {
  ordenVentaController.getOrdenVenta(req, res, next);
});
