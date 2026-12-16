import { Router } from "express"
import { authMiddleware } from "../middlewares/middleware.module.ts";
import { cargaEfectoController } from "../controller/controller.module.ts";

export const cargaEfectoRouter = Router();

cargaEfectoRouter.get("/cols", [authMiddleware.verifyToken,], (req, res, next) => {
  cargaEfectoController.getGridCols(req, res);
});

cargaEfectoRouter.get("/by-atributos", [authMiddleware.verifyToken, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
  cargaEfectoController.getAtributosOfEfectos(req, res, next);
});

cargaEfectoRouter.get("/getCargaEfectoObjetivo/:ObjetivoId", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
  cargaEfectoController.getCargaEfectoObjetivo(req, res, next);
});

// cargaEfectoRouter.post("/altaIndividual", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
//   cargaEfectoController.getListEfectoByObjetivo(req, res, next);
// });