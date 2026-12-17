export interface MarketHoursInfo {
  isOpen: boolean;
  is24_7: boolean;
  is23_5: boolean;
  openLocal: string;
  closeLocal: string;
  localTzShort: string;
  exchangeTz: string;
}

interface ExchangeSchedule {
  tz: string;
  openH: number;
  openM: number;
  closeH: number;
  closeM: number;
}

function getExchangeSchedule(symbol: string, exchange?: string): ExchangeSchedule {
  const u = symbol.trim().toUpperCase();
  const ex = (exchange || "").toUpperCase();

  if (u.endsWith(".AS") || u.endsWith(".BR") || u.endsWith(".PA") || u.endsWith(".LS") || ex.includes("EURONEXT") || ex.includes("AMS") || ex.includes("BRU") || ex.includes("PAR")) {
    return { tz: "Europe/Amsterdam", openH: 9, openM: 0, closeH: 17, closeM: 30 };
  }
  if (u.endsWith(".DE") || u.endsWith(".F") || ex.includes("XETRA") || ex.includes("FRA")) {
    return { tz: "Europe/Berlin", openH: 9, openM: 0, closeH: 17, closeM: 30 };
  }
  if (u.endsWith(".SW") || ex.includes("SIX") || ex.includes("EBS")) {
    return { tz: "Europe/Zurich", openH: 9, openM: 0, closeH: 17, closeM: 30 };
  }
  if (u.endsWith(".MI") || ex.includes("MIL")) {
    return { tz: "Europe/Rome", openH: 9, openM: 0, closeH: 17, closeM: 30 };
  }
  if (u.endsWith(".MC") || ex.includes("MCE")) {
    return { tz: "Europe/Madrid", openH: 9, openM: 0, closeH: 17, closeM: 35 };
  }
  if (u.endsWith(".L") || ex.includes("LSE") || ex.includes("LON")) {
    return { tz: "Europe/London", openH: 8, openM: 0, closeH: 16, closeM: 30 };
  }
  if (u.endsWith(".CO") || ex.includes("CPH")) {
    return { tz: "Europe/Copenhagen", openH: 9, openM: 0, closeH: 17, closeM: 0 };
  }
  if (u.endsWith(".ST") || ex.includes("STO")) {
    return { tz: "Europe/Stockholm", openH: 9, openM: 0, closeH: 17, closeM: 30 };
  }
  if (u.endsWith(".OL") || ex.includes("OSL")) {
    return { tz: "Europe/Oslo", openH: 9, openM: 0, closeH: 16, closeM: 20 };
  }
  if (u.endsWith(".T") || ex.includes("JPX") || ex.includes("TYO")) {
    return { tz: "Asia/Tokyo", openH: 9, openM: 0, closeH: 15, closeM: 0 };
  }
  if (u.endsWith(".HK") || ex.includes("HKG")) {
    return { tz: "Asia/Hong_Kong", openH: 9, openM: 30, closeH: 16, closeM: 0 };
  }
  if (u.endsWith(".TO") || ex.includes("TOR") || ex.includes("TSX")) {
    return { tz: "America/Toronto", openH: 9, openM: 30, closeH: 16, closeM: 0 };
  }
  // Default US (Nasdaq / NYSE / ARCA)
  return { tz: "America/New_York", openH: 9, openM: 30, closeH: 16, closeM: 0 };
}

function getTzParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: string;
} {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour,
    minute: Number(get("minute")),
    weekday: get("weekday"),
  };
}

/**
 * Converts an exchange's local HH:MM on today's exchange date into the user's local HH:MM.
 */
function convertExchangeTimeToLocal(
  now: Date,
  exchangeTz: string,
  targetH: number,
  targetM: number
): string {
  // Find offset between exchangeTz and UTC at `now`
  const exParts = getTzParts(now, exchangeTz);
  const utcParts = getTzParts(now, "UTC");

  const exAsUtcMs = Date.UTC(
    exParts.year,
    exParts.month - 1,
    exParts.day,
    exParts.hour,
    exParts.minute
  );
  const utcMs = Date.UTC(
    utcParts.year,
    utcParts.month - 1,
    utcParts.day,
    utcParts.hour,
    utcParts.minute
  );
  const tzOffsetMs = exAsUtcMs - utcMs;

  // Target time in exchangeTz today, converted back to real UTC instant
  const targetExAsUtcMs = Date.UTC(
    exParts.year,
    exParts.month - 1,
    exParts.day,
    targetH,
    targetM
  );
  const realInstant = new Date(targetExAsUtcMs - tzOffsetMs);

  return realInstant.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function getLocalTzShort(now: Date): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      timeZoneName: "short",
    }).formatToParts(now);
    return parts.find((p) => p.type === "timeZoneName")?.value || "Local";
  } catch {
    return "Local";
  }
}

export function getMarketHoursInfo(
  symbol: string,
  exchange?: string
): MarketHoursInfo {
  const now = new Date();
  const u = symbol.trim().toUpperCase();
  const localTzShort = getLocalTzShort(now);

  // 24/7 Crypto
  if (u.endsWith("USDT") || u.endsWith("USDC") || u.endsWith("BUSD") || u.includes("-USD")) {
    return {
      isOpen: true,
      is24_7: true,
      is23_5: false,
      openLocal: "00:00",
      closeLocal: "24:00",
      localTzShort,
      exchangeTz: "UTC",
    };
  }

  // 23/5 Futures (e.g. NQ=F, ES=F)
  if (u.endsWith("=F")) {
    const ny = getTzParts(now, "America/New_York");
    const mins = ny.hour * 60 + ny.minute;
    const isSat = ny.weekday === "Sat";
    const isSunClosed = ny.weekday === "Sun" && mins < 18 * 60;
    const isFriClosed = ny.weekday === "Fri" && mins >= 17 * 60;
    const isDailyBreak = mins >= 17 * 60 && mins < 18 * 60;
    const isOpen = !isSat && !isSunClosed && !isFriClosed && !isDailyBreak;
    return {
      isOpen,
      is24_7: false,
      is23_5: true,
      openLocal: convertExchangeTimeToLocal(now, "America/New_York", 18, 0),
      closeLocal: convertExchangeTimeToLocal(now, "America/New_York", 17, 0),
      localTzShort,
      exchangeTz: "America/New_York",
    };
  }

  const sched = getExchangeSchedule(symbol, exchange);
  const exNow = getTzParts(now, sched.tz);
  const isWeekend = exNow.weekday === "Sat" || exNow.weekday === "Sun";
  const curMins = exNow.hour * 60 + exNow.minute;
  const openMins = sched.openH * 60 + sched.openM;
  const closeMins = sched.closeH * 60 + sched.closeM;
  const isOpen = !isWeekend && curMins >= openMins && curMins < closeMins;

  return {
    isOpen,
    is24_7: false,
    is23_5: false,
    openLocal: convertExchangeTimeToLocal(now, sched.tz, sched.openH, sched.openM),
    closeLocal: convertExchangeTimeToLocal(now, sched.tz, sched.closeH, sched.closeM),
    localTzShort,
    exchangeTz: sched.tz,
  };
}
