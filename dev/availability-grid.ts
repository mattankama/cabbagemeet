// Dev only: a read-only heatmap, or the entry grid (?mode=entry), with made-up responses,
// until a screen shows one. See the comment in availability-grid.html.
import '../src/styles/index.css';
import { type GridSlot, mountAvailabilityGrid } from '../src/availability-grid/availability-grid';
import type { HeatLevel } from '../src/event/event';

const params = new URLSearchParams(location.search);
const dateCount = Math.min(14, Math.max(1, Number(params.get('dates') ?? 5) || 5));
const [startHour = 9, endHour = 17] = (params.get('window') ?? '9-17').split('-').map(Number);

const roster = ['Ana', 'Ben', 'Chen', 'Dara', 'Eli', 'Fatima'];

/** Weekdays from Tuesday 8 December 2026. */
const dates: string[] = [];
for (let day = new Date(Date.UTC(2026, 11, 8)); dates.length < dateCount; ) {
  if (day.getUTCDay() % 6 !== 0) dates.push(day.toISOString().slice(0, 10));
  day = new Date(day.getTime() + 86_400_000);
}

const dateName = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const clock = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});
const at = (minutes: number) => clock.format(new Date(Date.UTC(2000, 0, 1, 0, minutes)));

const heat = (free: number): HeatLevel =>
  free === 0
    ? 0
    : free === roster.length
      ? 5
      : ((1 + Math.floor((free / roster.length) * 4)) as HeatLevel);

const perDate = (endHour - startHour) * 2;
const slots: GridSlot[] = dates.flatMap((date, d) =>
  Array.from({ length: perDate }, (_, s) => {
    // Every heat level shows up, with a different set of names free on each date.
    const free = (d * 3 + s) % (roster.length + 1);
    const cant = roster.filter((_, p) => (p + d) % roster.length >= free);
    const count = `${free} of ${roster.length} free${cant.length ? ` · can't: ${cant.join(', ')}` : ''}`;
    const start = startHour * 60 + s * 30;
    const when = `${dateName.format(new Date(`${date}T00:00:00Z`))}, ${at(start)} to ${at(start + 30)}`;
    return { heat: heat(free), label: `${when}, ${count}`, tooltip: count };
  }),
);

const entry = params.get('mode') === 'entry';
const caption = document.querySelector('.dev-heatmap__caption');
const showCaption = (marked: number) => {
  if (!caption) return;
  caption.textContent = entry
    ? `${roster.length} of ${roster.length} others have responded · you've marked ${marked} slots`
    : `${roster.length} of ${roster.length} have responded`;
};
showCaption(0);
const container = document.querySelector<HTMLElement>('.dev-heatmap__grid');
const common = { dates, timeWindow: { start: startHour, end: endHour }, slots };
if (container) {
  mountAvailabilityGrid(
    container,
    entry
      ? {
          ...common,
          label: 'Your availability',
          mode: 'entry',
          selection: new Set(),
          onSelectionChange: (selection) => showCaption(selection.size),
        }
      : { ...common, label: 'Availability so far', mode: 'read-only' },
  );
}
