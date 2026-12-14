import { Router } from "express";
import { asistenteAuthController } from "../controller/controller.module.ts";

export const asistenteAuthRouter = Router();
const base = "";

// PWA de asociados (/chat): sin login del ERP
asistenteAuthRouter.post(`${base}/identificar`, [], (req, res, next) => {
  asistenteAuthController.identificar(req, res, next);
});

asistenteAuthRouter.post(`${base}/validar`, [], (req, res, next) => {
  asistenteAuthController.validarCodigo(req, res, next);
});
