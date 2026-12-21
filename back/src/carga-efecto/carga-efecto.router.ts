import { Router } from "express"
import { authMiddleware } from "../middlewares/middleware.module.ts";
import { cargaEfectoController } from "../controller/controller.module.ts";

export const cargaEfectoRouter = Router();

cargaEfectoRouter.get("/cols", [authMiddleware.verifyToken,], (req, res, next) => {
  cargaEfectoController.getGridCols(req, res);
});

cargaEfectoRouter.get("/parametros/:EfectoId", [authMiddleware.verifyToken, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
  cargaEfectoController.getAtributosByEfecto(req, res, next);
});

cargaEfectoRouter.get("/getCargaEfectoObjetivo/:ObjetivoId", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
  cargaEfectoController.getCargaEfectoObjetivo(req, res, next);
});

// cargaEfectoRouter.get("/getEfectoIndividual", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
//   cargaEfectoController.getEfectoIndividual(req, res, next);
// });

cargaEfectoRouter.post("/altaIndividual", [authMiddleware.verifyToken, authMiddleware.hasAuthObjetivo, authMiddleware.hasGroup(['gLogistica'])], (req, res, next) => {
  cargaEfectoController.addEfectoIndividual(req, res, next);
});