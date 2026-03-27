import "reflect-metadata";
import type { RequestHandler } from "express";
import { CONTROLLER_MIDDLEWARE_KEY, MIDDLEWARE_KEY } from "./decorator.keys.js";

export function Use(middleware: RequestHandler | RequestHandler[]) {
  return function (target: object, propertyKey?: string | symbol) {
    const middlewares = Array.isArray(middleware) ? middleware : [middleware];

    if (propertyKey && typeof propertyKey === "string") {
      const existing = Reflect.getMetadata(MIDDLEWARE_KEY, target, propertyKey) || [];
      Reflect.defineMetadata(MIDDLEWARE_KEY, [...existing, ...middlewares], target, propertyKey);
      return;
    }

    const existing = Reflect.getMetadata(CONTROLLER_MIDDLEWARE_KEY, target) || [];
    Reflect.defineMetadata(CONTROLLER_MIDDLEWARE_KEY, [...existing, ...middlewares], target);
  };
}
