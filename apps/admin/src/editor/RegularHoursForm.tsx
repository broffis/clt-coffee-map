import { Checkbox } from "@clt-coffee/ui/checkbox";
import { Message } from "@clt-coffee/ui/message";
import { useId, useRef, useState } from "react";
import type { DayHours, RegularHours } from "../domain/hours";

const days = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
type Day = (typeof days)[number];

const emptyHours = (): RegularHours => ({
  timeZone: "",
  source: { url: "", verifiedOn: "" },
  days: {
    monday: { status: "unknown" },
    tuesday: { status: "unknown" },
    wednesday: { status: "unknown" },
    thursday: { status: "unknown" },
    friday: { status: "unknown" },
    saturday: { status: "unknown" },
    sunday: { status: "unknown" },
  },
});

export function RegularHoursForm({
  value,
  onChange,
  error,
}: {
  readonly value: RegularHours | null;
  readonly onChange: (value: RegularHours | null) => void;
  readonly error?: string;
}) {
  const errorId = useId();
  const previousHours = useRef<Partial<Record<Day, DayHours>>>({});
  const current = value ?? emptyHours();
  const [periodKeys, setPeriodKeys] = useState<Record<Day, number[]>>(() => {
    const keys = (day: Day) =>
      Array.from(
        {
          length:
            current.days[day].status === "open"
              ? current.days[day].periods.length
              : 1,
        },
        (_, index) => index,
      );
    return {
      monday: keys("monday"),
      tuesday: keys("tuesday"),
      wednesday: keys("wednesday"),
      thursday: keys("thursday"),
      friday: keys("friday"),
      saturday: keys("saturday"),
      sunday: keys("sunday"),
    };
  });
  const setDay = (day: Day, hours: DayHours) => {
    onChange({ ...current, days: { ...current.days, [day]: hours } });
  };
  const emptyPeriod = () => ({
    opensAt: "",
    closesAt: "",
    closesNextDay: false,
  });
  const setPeriods = (
    day: Day,
    periods: Extract<DayHours, { status: "open" }>["periods"],
  ) => {
    if (
      periods.length === 1 &&
      periods[0].opensAt === "" &&
      periods[0].closesAt === "" &&
      !periods[0].closesNextDay
    ) {
      setDay(day, { status: "unknown" });
    } else {
      setDay(day, { status: "open", periods });
    }
  };
  return (
    <fieldset aria-describedby={error === undefined ? undefined : errorId}>
      <legend>Regular weekly hours</legend>
      <p>
        Regular hours may differ on holidays or temporarily. Verify them against
        a shop-controlled source.
      </p>
      <label>
        Hours time zone
        <input
          value={current.timeZone}
          onChange={(event) =>
            onChange({ ...current, timeZone: event.target.value })
          }
          placeholder="America/New_York"
        />
      </label>
      <label>
        Hours source URL
        <input
          type="url"
          value={current.source.url}
          onChange={(event) =>
            onChange({
              ...current,
              source: { ...current.source, url: event.target.value },
            })
          }
        />
      </label>
      <label>
        Hours verified on
        <input
          type="date"
          value={current.source.verifiedOn}
          onChange={(event) =>
            onChange({
              ...current,
              source: { ...current.source, verifiedOn: event.target.value },
            })
          }
        />
      </label>
      <p>Leave both times blank for unknown hours, or check Closed.</p>
      <table className="hours-table" aria-label="Regular weekly hours">
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Open</th>
            <th scope="col">Close</th>
            <th scope="col">Closed</th>
          </tr>
        </thead>
        {days.map((day) => {
          const label = `${day[0].toUpperCase()}${day.slice(1)}`;
          const hours = current.days[day];
          const periods =
            hours.status === "open" ? hours.periods : [emptyPeriod()];
          const closed = hours.status === "closed";
          return (
            <tbody key={day}>
              {periods.map((period, index) => (
                <tr className="hours-day" key={periodKeys[day][index]}>
                  <th
                    scope="row"
                    aria-label={label}
                    className="hours-day__name"
                  >
                    <span className="hours-day__full-name">{label}</span>
                    <abbr className="hours-day__short-name" title={label}>
                      {label.slice(0, 3)}
                    </abbr>
                    {/* Split-hour entry is disabled for now.
                    {index === 0 && (
                      <button
                        type="button"
                        aria-label={`Add ${label} hours`}
                        disabled={closed}
                        onClick={() => {
                          setPeriodKeys((keys) => ({
                            ...keys,
                            [day]: [
                              ...keys[day],
                              Math.max(-1, ...keys[day]) + 1,
                            ],
                          }));
                          setPeriods(day, [...periods, emptyPeriod()]);
                        }}
                      >
                        +
                      </button>
                    )}
                    */}
                    {periods.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${label} hours ${index + 1}`}
                        onClick={() => {
                          setPeriodKeys((keys) => ({
                            ...keys,
                            [day]: keys[day].filter((_, i) => i !== index),
                          }));
                          setPeriods(
                            day,
                            periods.filter((_, i) => i !== index),
                          );
                        }}
                      >
                        -
                      </button>
                    )}
                  </th>
                  <td>
                    <input
                      aria-label={`${label} opening time ${index + 1}`}
                      type="time"
                      disabled={closed}
                      value={period.opensAt}
                      onChange={(event) =>
                        setPeriods(
                          day,
                          periods.map((item, i) =>
                            i === index
                              ? { ...item, opensAt: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`${label} closing time ${index + 1}`}
                      type="time"
                      disabled={closed}
                      value={period.closesAt}
                      onChange={(event) =>
                        setPeriods(
                          day,
                          periods.map((item, i) =>
                            i === index
                              ? { ...item, closesAt: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    {/* Retained for overnight closing times; disabled for now.
                    <label className="hours-entry__next">
                      <input
                        aria-label={`${label} closes next day ${index + 1}`}
                        type="checkbox"
                        disabled={closed}
                        checked={period.closesNextDay}
                        onChange={(event) =>
                          setPeriods(
                            day,
                            periods.map((item, i) =>
                              i === index
                                ? {
                                    ...item,
                                    closesNextDay: event.target.checked,
                                  }
                                : item,
                            ),
                          )
                        }
                      />
                      Next day
                    </label>
                    */}
                  </td>
                  <td className="hours-day__closed">
                    {index === 0 && (
                      <Checkbox
                        aria-label={`${label} closed`}
                        checked={closed}
                        onChange={(event) => {
                          if (event.target.checked) {
                            previousHours.current[day] = hours;
                            setDay(day, { status: "closed" });
                          } else {
                            setDay(
                              day,
                              previousHours.current[day] ?? {
                                status: "unknown",
                              },
                            );
                            delete previousHours.current[day];
                          }
                        }}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
      {value !== null && (
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Clear all saved regular hours?")) {
              previousHours.current = {};
              setPeriodKeys({
                monday: [0],
                tuesday: [0],
                wednesday: [0],
                thursday: [0],
                friday: [0],
                saturday: [0],
                sunday: [0],
              });
              onChange(null);
            }
          }}
        >
          Clear regular hours
        </button>
      )}
      {error !== undefined && (
        <Message id={errorId} role="alert" tone="error">
          {error}
        </Message>
      )}
    </fieldset>
  );
}
