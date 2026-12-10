import { parseDate } from "./calculations";
import { fieldConfidence } from "./mappingRules";
import type { DataMapping, DataSource, DateRange } from "./models";

export function sourceDateRange(
  rows: DataSource["rows"],
  fields: Iterable<string>,
): DateRange | undefined {
  let start: string | undefined;
  let end: string | undefined;
  for (const field of fields) {
    for (const row of rows) {
      const date = parseDate(row[field]);
      if (!date) continue;
      if (!start || date < start) start = date;
      if (!end || date > end) end = date;
    }
  }
  return start && end ? { start, end } : undefined;
}

export function sourceWithDateRange(
  source: DataSource,
  mappings: DataMapping[],
): DataSource {
  const mappedFields = new Set(
    mappings
      .filter(
        (mapping) =>
          mapping.sourceId === source.id &&
          mapping.inputName === "date" &&
          mapping.status === "confirmed" &&
          source.fieldNames.includes(mapping.sourceField),
      )
      .map((mapping) => mapping.sourceField),
  );
  const dateFields = mappedFields.size
    ? mappedFields
    : source.fieldNames.filter(
        (field) => fieldConfidence(field, "date") >= 0.98,
      );
  const period = sourceDateRange(source.rows, dateFields);
  if (
    source.period?.start === period?.start &&
    source.period?.end === period?.end
  )
    return source;
  return { ...source, period };
}

export function sourceFreshness(
  lastRecord: string | undefined,
  today: string | undefined,
  freshnessDays: number,
): DataSource["freshness"] {
  if (!lastRecord || !today) return "unknown";
  return (Date.parse(today) - Date.parse(lastRecord)) / 86_400_000 >
    freshnessDays
    ? "outdated"
    : "current";
}
