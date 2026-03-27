import { singleton, inject } from "tsyringe";
import { Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { CultureService } from "./culture.service.js";
import { GetLessonCultureSchema } from "./culture.validation.js";
import { Request } from "express";

@singleton()
@Controller("/api/v1/lessons")
export class CultureController {
  constructor(
    @inject(CultureService) private readonly cultureService: CultureService,
  ) {}

  @Get("/:id/culture", [validateRequest(GetLessonCultureSchema)])
  async getCulture(req: Request, res: Response) {
    const data = await this.cultureService.getLessonCulture(
      String(req.params.id),
    );

    sendResponse(res, {
      statusCode: 200,
      data,
    });
  }
}
