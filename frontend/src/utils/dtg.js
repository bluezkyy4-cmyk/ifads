export function formatDtgParts(value = new Date(), referenceDate = null) {
  const raw = String(value ?? '').trim();
  const reference = referenceDate ? new Date(referenceDate) : null;
  const refValid = reference && !Number.isNaN(reference.getTime());
  const empty = { day: '', time: '', month: '', year: '', value: '' };
  const buddhistYear2 = (year) => String(Number(year) + (Number(year) < 2400 ? 543 : 0)).slice(-2);
  const build = (day, time, month, year) => {
    const parts = {
      day: String(day || '').padStart(2, '0').slice(-2),
      time: String(time || '').padStart(4, '0').slice(-4),
      month: String(month || '').padStart(2, '0').slice(-2),
      year: String(year || '').padStart(2, '0').slice(-2),
    };
    const tail = `${parts.month}${parts.year}`;
    return { ...parts, tail, value: `${parts.day}${parts.time}${tail}` };
  };
  const fromDate = (date) => {
    if (!date || Number.isNaN(date.getTime())) return empty;
    return build(
      date.getDate(),
      `${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}`,
      date.getMonth() + 1,
      buddhistYear2(date.getFullYear())
    );
  };
  if (!raw) return refValid ? fromDate(reference) : empty;
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return fromDate(parsed);
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 12) {
    return build(digits.slice(0, 2), digits.slice(2, 6), digits.slice(6, 8), buddhistYear2(digits.slice(8, 12)));
  }
  if (digits.length === 10) return build(digits.slice(0, 2), digits.slice(2, 6), digits.slice(6, 8), digits.slice(8, 10));
  if (digits.length >= 6 && refValid) {
    return build(
      digits.slice(0, 2),
      digits.slice(2, 6),
      String(reference.getMonth() + 1).padStart(2, '0'),
      buddhistYear2(reference.getFullYear())
    );
  }
  return { ...empty, value: digits || raw };
}

export function formatDtgStamp(value = new Date(), referenceDate = null) {
  return formatDtgParts(value, referenceDate).value;
}
