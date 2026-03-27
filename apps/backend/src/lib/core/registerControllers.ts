import "reflect-metadata";
import type { Application, RequestHandler } from "express";
import express from "express";
import {
  CONTROLLER_KEY,
  CONTROLLER_MIDDLEWARE_KEY,
  MIDDLEWARE_KEY,
  ROUTE_KEY,
} from "../decorator/decorator.keys.js";
import { RouterDefinition } from "../decorator/router.decorator.js";
import { container } from "tsyringe";
import catchAsync from "../utils/catchAsync.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Constructor = new (...args: any[]) => object;

type ControllerMetadata = {
  basePath: string;
  routes: RouterDefinition[];
  middlewares: RequestHandler[];
};

export function registerControllers(
  app: Application,
  controllers: Constructor[],
): void {
  controllers.forEach((Controller) => {
    const controllerInstance = container.resolve(Controller);

    const controllerMetadata: ControllerMetadata = {
      basePath: Reflect.getMetadata(CONTROLLER_KEY, Controller),
      routes:
        (Reflect.getMetadata(ROUTE_KEY, Controller.prototype) as RouterDefinition[]) || [],
      middlewares:
        (Reflect.getMetadata(CONTROLLER_MIDDLEWARE_KEY, Controller) as RequestHandler[]) || [],
    };

    if (!controllerMetadata.basePath) {
      throw new Error(
        `[registerControllers] Base path is not defined for controller ${Controller.name}`,
      );
    }

    if (!controllerMetadata.routes.length) {
      throw new Error(
        `[registerControllers] No routes defined for controller ${Controller.name}`,
      );
    }

    const router = express.Router();

    if (controllerMetadata.middlewares.length > 0) {
      router.use(controllerMetadata.middlewares);
    }

    controllerMetadata.routes.forEach((route) => {
      if (!(route.methodName in controllerInstance)) {
        throw new Error(
          `[registerControllers] Method ${route.methodName} is not defined in controller ${Controller.name}`,
        );
      }

      const middlewares =
        Reflect.getMetadata(MIDDLEWARE_KEY, Controller.prototype, route.methodName) || [];

      const handler = (
        controllerInstance as Record<string, (...args: unknown[]) => unknown>
      )[route.methodName].bind(controllerInstance);

      router[route.method](route.path, [
        ...route.middlewares,
        ...middlewares,
        catchAsync(handler),
      ]);
    });

    app.use(controllerMetadata.basePath, router);
  });
}
