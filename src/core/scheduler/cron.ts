/**
 * Minimal 5-field cron parser + scheduler helpers (spec §7 Phase 1:
 * "real background Heartbeat & Cron Scheduler daemon, replacing manual triggers").
 * Fields: minute hour day-of-month month day-of-week (0=Sunday).
 */

export interface CronFields {
  minutes: Set<number>;
  hours: Set<number>;
  doms: Set<number>;
  months: Set<number>;
  dows: Set<number>;
}

function parseField(spec: string, min: number, max: number): Set<number> {
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const piece = part.trim();
    if (!piece) continue;
    if (piece === "*") {
      for (let i = min; i <= max; i++) out.add(i);
      continue;
    }
    const stepMatch = /^(\*|\d+-\d+|\d+)(?:\/(\d+))?$/.exec(piece);
    if (!stepMatch) throw new Error(`Invalid cron field: ${piece}`);
    const [, base, stepStr] = stepMatch;
    const step = stepStr ? Math.max(1, Number(stepStr)) : 1;
    let lo = min;
    let hi = max;
    if (base !== "*") {
      const range = base.split("-").map(Number);
      lo = range[0];
      hi = range.length > 1 ? range[1] : range[0];
    }
    for (let i = lo; i <= hi; i += step) out.add(i);
  }
  for (const v of out) {
    if (v < min || v > max) throw new Error(`Cron value out of range: ${v}`);
  }
  return out;
}

export function parseCron(expr: string): CronFields {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) throw new Error(`Cron expression must have 5 fields: "${expr}"`);
  return {
    minutes: parseField(parts[0], 0, 59),
    hours: parseField(parts[1], 0, 23),
    doms: parseField(parts[2], 1, 31),
    months: parseField(parts[3], 1, 12),
    dows: parseField(parts[4], 0, 6),
  };
}

export function cronMatches(expr: string, date = new Date()): boolean {
  let f: CronFields;
  try {
    f = parseCron(expr);
  } catch {
    return false;
  }
  return (
    f.minutes.has(date.getMinutes()) &&
    f.hours.has(date.getHours()) &&
    f.doms.has(date.getDate()) &&
    f.months.has(date.getMonth() + 1) &&
    f.dows.has(date.getDay())
  );
}

/** Next fire time after `from` (1-minute resolution, 400-day horizon). */
export function nextCronRun(expr: string, from = new Date()): number | null {
  let f: CronFields;
  try {
    f = parseCron(expr);
  } catch {
    return null;
  }
  const d = new Date(from.getTime());
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  for (let i = 0; i < 400 * 24 * 60; i++) {
    if (
      f.minutes.has(d.getMinutes()) &&
      f.hours.has(d.getHours()) &&
      f.doms.has(d.getDate()) &&
      f.months.has(d.getMonth() + 1) &&
      f.dows.has(d.getDay())
    ) {
      return d.getTime();
    }
    d.setMinutes(d.getMinutes() + 1);
  }
  return null;
}

export const CADENCE_CRON: Record<string, string> = {
  Hourly: "0 * * * *",
  Daily: "0 9 * * *",
  Weekly: "0 9 * * 1",
  Heartbeat: "*/30 * * * *",
};
