import { Router } from "express";
import { asistenteAuthController } from "../controller/controller.module.ts";

export const asistenteAuthRouter = Router();
const base = "";

// PWA de asociados (/chat): sin login del ERP
asistenteAuthRouter.get(`${base}/sesion`, [], (req, res, next) => {
  asistenteAuthController.consultarSesion(req, res, next);
});

asistenteAuthRouter.get(`${base}/conversacion`, [], (req, res, next) => {
  asistenteAuthController.getConversacion(req, res, next);
});

asistenteAuthRouter.post(`${base}/mensaje`, [], (req, res, next) => {
  asistenteAuthController.enviarMensaje(req, res, next);
});

asistenteAuthRouter.get(`${base}/operaciones`, [], (req, res, next) => {
  asistenteAuthController.getOperaciones(req, res, next);
});

asistenteAuthRouter.post(`${base}/operacion`, [], (req, res, next) => {
  asistenteAuthController.ejecutarOperacion(req, res, next);
});

asistenteAuthRouter.post(`${base}/identificar`, [], (req, res, next) => {
  asistenteAuthController.identificar(req, res, next);
});

asistenteAuthRouter.post(`${base}/metodo`, [], (req, res, next) => {
  asistenteAuthController.elegirMetodo(req, res, next);
});

asistenteAuthRouter.post(`${base}/validar`, [], (req, res, next) => {
  asistenteAuthController.validarCodigo(req, res, next);
});

asistenteAuthRouter.post(`${base}/rostro`, [], (req, res, next) => {
  asistenteAuthController.rostro(req, res, next);
});

asistenteAuthRouter.post(`${base}/vincular/opciones`, [], (req, res, next) => {
  asistenteAuthController.opcionesVincular(req, res, next);
});

asistenteAuthRouter.post(`${base}/vincular`, [], (req, res, next) => {
  asistenteAuthController.vincular(req, res, next);
});

asistenteAuthRouter.post(`${base}/autenticar/opciones`, [], (req, res, next) => {
  asistenteAuthController.opcionesAutenticar(req, res, next);
});

asistenteAuthRouter.post(`${base}/autenticar`, [], (req, res, next) => {
  asistenteAuthController.autenticar(req, res, next);
});

asistenteAuthRouter.post(`${base}/salir`, [], (req, res, next) => {
  asistenteAuthController.salir(req, res, next);
});
