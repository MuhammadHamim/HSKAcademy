import { singleton } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get } from "@/lib/decorator/router.decorator.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { isDbConnected } from "@/lib/db.js";
import { IHealthStatus } from "./ping.interface.js";

@singleton()
@Controller("/api/v1/ping")
export class PingController {
  @Get("/health")
  health(_req: Request, res: Response) {
    const data: IHealthStatus = {
      uptime: process.uptime(),
      db: isDbConnected() ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    };

    sendResponse(res, {
      statusCode: 200,
      message: "HSKAcademy API is healthy",
      data,
    });
  }
}
