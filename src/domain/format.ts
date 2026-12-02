export function formatPercent(value: number, total: number) {
  if (!total) return "0%";
  return `${((value / total) * 100).toFixed(1)}%`;
}

/** 本机时区的 UTC 偏移标签，例如 UTC+8、UTC-7、UTC+5:30。 */
function formatUtcOffset(date: Date) {
  // getTimezoneOffset 返回“UTC - 本地”的分钟数，符号相反
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absolute = Math.abs(offsetMinutes);
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
}

/** 格式化时间戳（秒或毫秒），使用本机时区并在括号内注明 UTC 偏移。 */
export function formatTimestamp(timestamp?: number) {
  if (!timestamp) return "";
  const date = new Date(timestamp > 10_000_000_000 ? timestamp : timestamp * 1000);
  if (Number.isNaN(date.getTime())) return "";
  const text = date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${text}（${formatUtcOffset(date)}）`;
}
