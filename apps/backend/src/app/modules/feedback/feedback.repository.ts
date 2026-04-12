import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { FeedbackModel } from "./feedback.model.js";
import { IFeedbackDocument } from "./feedback.interface.js";

@injectable()
export class FeedbackRepository extends BaseRepository<IFeedbackDocument> {
  constructor() {
    super(FeedbackModel);
  }
}
