import "reflect-metadata";
import { CONTROLLER_KEY } from "./decorator.keys.js";

type ClassConstructor = abstract new (...args: never[]) => unknown;

export function Controller(basePath: string) {
  return function (target: ClassConstructor) {
    Reflect.defineMetadata(CONTROLLER_KEY, basePath, target);
  };
}
