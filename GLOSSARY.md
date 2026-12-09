# CabbageMeet

A way for a group to find a time they can all meet, without a server: the event is handed from person to person as a link until everyone has answered.

## Language

### People

**Participant**:
Anyone named on the roster, including the host.
_Avoid_: user, member, attendee, invitee

**Host**:
The participant who created the event; always first on the roster.
_Avoid_: organizer, owner, creator

**Roster**:
The fixed list of participant names the host sets when creating the event.
_Avoid_: group, guest list, invite list

**Pending participant**:
A participant on the roster who has no response yet.
_Avoid_: unanswered participant, remaining participant

### Events

**Event**:
What the group is finding a time for: a title, a set of dates, a daily time window in the host's time zone, and a roster.
_Avoid_: meeting, poll

**Time window**:
The start and end hour that every one of an event's dates shares.
_Avoid_: hours, time range

**Slot**:
One 30-minute block on one of the event's dates.
_Avoid_: cell, time block

**Time range**:
A run of back-to-back slots on one date during which exactly the same participants are free.
_Avoid_: block, window, best slot

**Response**:
One participant's availability across all of the event's slots.
_Avoid_: answer, vote, submission, schedule

**Event link**:
The URL that holds the event and every response so far.
_Avoid_: share link, invite link, URL

**Handoff**:
Passing the event link to the next participant, by direct message, one person at a time.
_Avoid_: forward, broadcast

**Complete**:
An event is complete when every participant on the roster has a response.
_Avoid_: done, finished, closed

**Heatmap**:
The grid that shows, for each slot, how many of the responses so far mark it free.
_Avoid_: group grid, availability chart

**Results**:
What a complete event shows: the heatmap and a ranked list of the best time ranges.
_Avoid_: schedule, outcome, summary

### The app

**Screen**:
One of the six things CabbageMeet shows at a time: the create-event form, the event page, the entry screen (where a participant marks their availability), the handoff screen, Results, or the broken-link screen.
_Avoid_: view, route, step
