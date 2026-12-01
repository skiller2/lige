import { Router } from "express"
import { authMiddleware } from "../middlewares/middleware.module.ts";
import { preciosProductosController } from "../controller/controller.module.ts";

export const preciosProductosRouter = Router();

preciosProductosRouter.get("/cols-precios", [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones','Liquidaciones Consultas', 'gComercial', 'gComercialCon'])], (req, res) => {
    preciosProductosController.getGridCols(req, res);
});

preciosProductosRouter.get("/options", [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones','Liquidaciones Consultas', 'gComercial', 'gComercialCon'])], (req, res, next) => {
  preciosProductosController.getProductos(req, res, next);;
});

preciosProductosRouter.post('/list-precios', [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones','Liquidaciones Consultas', 'gComercial', 'gComercialCon'])], (req, res, next) => {
    preciosProductosController.listPrecios(req, res, next)
})

preciosProductosRouter.post('/changecell', [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones', 'gComercial'])], (req, res, next) => {
  preciosProductosController.changecell(req, res, next)
})

preciosProductosRouter.post('/delete', [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones','gComercial'])],  (req, res, next) => {
  preciosProductosController.deleteProductos(req, res, next)
})

preciosProductosRouter.get("/importaciones_anteriores/:anio/:mes", [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones','Liquidaciones Consultas', 'gComercial', 'gComercialCon'])], (req, res, next) => {
    preciosProductosController.getImportacionesPreciosAnteriores(req, res, next);
});

preciosProductosRouter.post("/import-xls-precios", [authMiddleware.verifyToken,authMiddleware.hasGroup(['Liquidaciones', 'gComercial'])], (req, res, next) => {
    preciosProductosController.handleXLSUpload(req, res, next);
});

preciosProductosRouter.get("/cols-productos", [authMiddleware.verifyToken,authMiddleware.hasGroup(['gSistemas'])], (req, res) => {
    preciosProductosController.getGridColsProducto(req, res);
});

preciosProductosRouter.post('/list-productos', [authMiddleware.verifyToken,authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => {
    preciosProductosController.listProductos(req, res, next)
})

preciosProductosRouter.post('/changecell-producto', [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => {
    preciosProductosController.changecellProducto(req, res, next)
})

preciosProductosRouter.delete('/delete-producto/:ProductoCodigo', [authMiddleware.verifyToken, authMiddleware.hasGroup(['gSistemas'])], (req, res, next) => {
    preciosProductosController.deleteProducto(req, res, next)
})
