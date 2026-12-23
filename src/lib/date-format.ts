function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getDayDiff(target: Date, reference: Date): number {
  const targetDay = startOfLocalDay(target).getTime();
  const refDay = startOfLocalDay(reference).getTime();
  return Math.round((refDay - targetDay) / (24 * 60 * 60 * 1000));
}

export function formatMessageTime(isoDate: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoDate));
}

export function formatListTimestamp(
  isoDate: string,
  now: Date = new Date(),
): string {
  const date = new Date(isoDate);
  const diffDays = getDayDiff(date, now);

  if (diffDays === 0) {
    return formatMessageTime(isoDate);
  }
  if (diffDays === 1) {
    return "Ontem";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export function formatDayDivider(
  isoDate: string,
  now: Date = new Date(),
): string {
  const date = new Date(isoDate);
  const diffDays = getDayDiff(date, now);

  if (diffDays === 0) {
    return "Hoje";
  }
  if (diffDays === 1) {
    return "Ontem";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
  }).format(date);
}
