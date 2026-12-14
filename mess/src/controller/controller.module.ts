import { PersonalController } from "./personal.controller.ts";
import { DocumentosController } from "./documentos.controller.ts";
import { ChatBotController } from "./chatbot.controller.ts";
import { NovedadController } from "./novedad.controller.ts";
import { ObjetivoController } from "./objetivo.controller.ts"
import { AsistenciaController } from "./asistencia.controller.ts";
import { AsistenteAuthController } from "./asistente-auth.controller.ts";
import { AuthMiddleware } from "../middlewares/authJwt.ts";

export const personalController = new PersonalController();
export const documentosController = new DocumentosController();
export const chatBotController = new ChatBotController();
export const novedadController = new NovedadController();
export const objetivoController = new ObjetivoController();
export const asistenciaController = new AsistenciaController();
export const asistenteAuthController = new AsistenteAuthController();
export const authMiddleware = new AuthMiddleware()