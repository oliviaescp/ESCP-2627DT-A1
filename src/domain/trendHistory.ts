import { revenueGrowth } from "./calculations";
import type { KpiResult } from "./models";
import { getMonthRanges } from "./sampleScenarios";

type Series = KpiResult["series"];

export function monthlyGrowth(revenue: Series): Series {
  const amounts = new Map(revenue.map(({ date, value }) => [date, value]));
  return revenue.flatMap(({ date, value }) => {
    const previous = amounts.get(getMonthRanges(date).comparisonPeriod.start);
    const change =
      previous === undefined ? undefined : revenueGrowth(value, previous);
    return change === undefined ? [] : [{ date, value: change }];
  });
}

export function monthlyTrendRows(
  series: Series,
  cost: Series = [],
  growthRevenue?: Series,
) {
  const values = new Map(series.map(({ date, value }) => [date, value]));
  const costs = new Map(cost.map(({ date, value }) => [date, value]));
  const availableMonths = [
    ...new Set([
      ...values.keys(),
      ...costs.keys(),
      ...(growthRevenue?.map(({ date }) => date) ?? []),
    ]),
  ].sort();
  const dates = availableMonths.flatMap((date, index) => {
    const previous = availableMonths[index - 1];
    if (!previous) return [date];
    const precedingMonth = getMonthRanges(date).comparisonPeriod.start;
    // Keep an explicit gap without allocating one row for every month of a sparse file.
    return precedingMonth > previous ? [precedingMonth, date] : [date];
  });
  return dates.map((date) => ({
    date,
    value: values.get(date),
    cost: costs.get(date),
  }));
}
