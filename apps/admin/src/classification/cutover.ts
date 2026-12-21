import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import type { ClassificationIssue } from "./review";

export interface ClassificationCutoverPlan {
  readonly shops: readonly Shop[];
  readonly locations: readonly ShopLocation[];
  readonly issues: readonly ClassificationIssue[];
  readonly token: string;
}

export interface ClassificationCutoverStore {
  preview(): Promise<ClassificationCutoverPlan>;
  apply(token: string): Promise<ClassificationCutoverPlan>;
}

export class StaleClassificationPreviewError extends Error {}
