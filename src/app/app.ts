import { availabilityEntryScreen } from '../screens/availability-entry/availability-entry';
import { brokenLinkScreen } from '../screens/broken-link/broken-link';
import { type CreateEventForm, createEventScreen } from '../screens/create-event/create-event';
import { eventPageScreen } from '../screens/event-page/event-page';
import { handoffScreen } from '../screens/handoff/handoff';
import { resultsScreen } from '../screens/results/results';
import { createScreenChanges, type View } from './screen-changes';
import { type ScreenValue, startScreenHistory } from './screen-history';
import { windowHistory } from './window-history';

/** The view for `screen`: the screen built from it, with its moves as the screen's callbacks. */
function viewOf(screen: ScreenValue<CreateEventForm>): View {
  switch (screen.screen) {
    case 'create':
      return { screen: createEventScreen({ form: screen.form, onNext: screen.next }) };
    case 'event-page':
      return {
        screen: eventPageScreen(screen.event, { onPick: ({ index }) => screen.pick(index) }),
        eventTitle: screen.event.title,
      };
    case 'entry':
      return {
        screen: availabilityEntryScreen(screen.event, screen.rosterIndex, {
          onSubmit: screen.submit,
        }),
        eventTitle: screen.event.title,
      };
    case 'handoff':
      return {
        screen: handoffScreen(screen.event, screen.link, { onSeeResults: screen.seeResults }),
        eventTitle: screen.event.title,
      };
    case 'results':
      return { screen: resultsScreen(screen.event, screen.link), eventTitle: screen.event.title };
    case 'broken-link':
      return { screen: brokenLinkScreen(screen.reason) };
  }
}

/**
 * Mounts CabbageMeet into `root`: shows the screen the screen history calls for, for the
 * tab's event link and history entry (ADR-0011), and changes it after every move. Returns a
 * function that stops the app.
 */
export function startApp(root: HTMLElement): () => void {
  const screens = createScreenChanges(root);
  const stopHistory = startScreenHistory<CreateEventForm>(windowHistory(), (screen) =>
    screens.show(viewOf(screen)),
  );
  return () => {
    stopHistory();
    screens.stop();
  };
}
