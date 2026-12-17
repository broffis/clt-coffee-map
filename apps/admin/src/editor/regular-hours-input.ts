import { type RegularHours, validateRegularHours } from "../domain/hours";

const days = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRegularHours(value: unknown): value is RegularHours {
  if (
    !object(value) ||
    typeof value.timeZone !== "string" ||
    !object(value.source) ||
    typeof value.source.url !== "string" ||
    typeof value.source.verifiedOn !== "string" ||
    !object(value.days)
  ) {
    return false;
  }
  const schedule = value.days;
  return days.every((key) => {
    const day = schedule[key];
    if (!object(day)) return false;
    if (day.status === "unknown" || day.status === "closed") return true;
    return (
      day.status === "open" &&
      Array.isArray(day.periods) &&
      day.periods.every(
        (period: unknown) =>
          object(period) &&
          typeof period.opensAt === "string" &&
          typeof period.closesAt === "string" &&
          typeof period.closesNextDay === "boolean",
      )
    );
  });
}

export function parseRegularHours(value: unknown): RegularHours | null {
  if (value === null) return null;
  if (!isRegularHours(value)) {
    throw new RangeError("Enter a valid weekly schedule.");
  }
  validateRegularHours(value);
  return value;
}
