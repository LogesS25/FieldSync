export function localAttendanceTime(value?: string | null): string {
  if (!value) return '';
  const time = new Date(value);
  return `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
}

export function displayAttendanceTime(value: string): string {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
