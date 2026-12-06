// Dev only: the month calendar on its own, until the create-event form shows it.
// See the comment in month-calendar.html.
import '../src/styles/index.css';
import type { IsoDate } from '../src/event/event';
import { mountMonthCalendar } from '../src/month-calendar/month-calendar';

const params = new URLSearchParams(location.search);
const now = new Date();
const pad = (value: number) => String(value).padStart(2, '0');
const today =
  params.get('today') ?? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
let picked: readonly IsoDate[] = params.get('selected')?.split(',').filter(Boolean) ?? [];

const container = document.querySelector<HTMLElement>('.dev-calendar__calendar');
const output = document.querySelector('.dev-calendar__picked');
const show = () => {
  if (output) output.textContent = picked.length ? picked.join(', ') : 'none';
};

if (container) {
  const calendar = mountMonthCalendar(container, {
    today,
    selected: picked,
    onChange: (selected) => {
      picked = selected;
      show();
      if (picked.length) calendar.showProblem(undefined);
    },
  });
  // Like the create-event form's button: it shows the problem when no date is picked.
  document.querySelector('.dev-calendar__check')?.addEventListener('click', () => {
    calendar.showProblem(picked.length ? undefined : 'Pick at least one date.');
  });
}
show();
