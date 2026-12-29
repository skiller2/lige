import { Router } from "express";
import { chatBotController,authMiddleware } from "../controller/controller.module.ts";

export const chatBotRouter = Router();
chatBotRouter.get(`/qr{/:imgcount}`,[authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => {chatBotController.getChatBotQR(req, res, next)});
chatBotRouter.get(`/status`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])],(req, res, next) => {chatBotController.getChatBotStatus(req, res, next)});
chatBotRouter.get(`/delay`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])],(req, res, next) => {chatBotController.getChatBotDelay(req, res, next)});
chatBotRouter.post(`/delay`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => {chatBotController.setChatBotDelay(req, res, next)});
chatBotRouter.post(`/sendAlert`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])],(req, res, next) => { chatBotController.sendAlert(req, res, next) });
chatBotRouter.post(`/gotoFlow`, (req, res, next) => { chatBotController.gotoFlow(req, res, next) });
chatBotRouter.get(`/chatagent/:chatId`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.getChatAgent(req, res, next) });
chatBotRouter.post(`/chatagent`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.chatAgent(req, res, next) });
chatBotRouter.get(`/conversaciones`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.getConversaciones(req, res, next) });
chatBotRouter.get(`/conversaciones/:chatId`, [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.getConversacionMensajes(req, res, next) });
chatBotRouter.post(`/reinicia`,[authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.reinicia(req, res, next) });
chatBotRouter.get(`/agents`,[authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.getAgents(req, res, next) });
chatBotRouter.post(`/agents`,[authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => { chatBotController.setAgents(req, res, next) });
