import { postDraftRequest, type SaveOutcome } from "./draft-request";
import type { RegularHours } from "../domain/hours";
import type { MobileSpot } from "../domain/location";

export interface LocationDraftValues {
  readonly shopId: string;
  readonly type: string;
  readonly format?: string;
  readonly mobileSpot?: MobileSpot | null;
  readonly mobileSpotAction?:
    | { readonly action: "hide" }
    | {
        readonly action: "verify";
        readonly source: string;
        readonly verifiedOn: string;
      };
  readonly streetLine1: string;
  readonly streetLine2: string;
  readonly postalCode: string;
  readonly latitude: string;
  readonly longitude: string;
  readonly website: string;
  readonly regionId: string;
  readonly cityId: string;
  readonly hoursInfoUrl: string;
  readonly regularHours: RegularHours | null;
  readonly clearNeighborhood?: boolean;
}

export function saveLocationDraftRequest(
  values: LocationDraftValues & { readonly id?: string },
): Promise<SaveOutcome> {
  return postDraftRequest("/api/admin/locations", values);
}
