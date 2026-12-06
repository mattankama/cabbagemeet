# Event state lives entirely in the event link

CabbageMeet has no server or database: the event, its roster and every response are encoded in the event link, and participants pass it on by handoff, one at a time, until the event is complete. This lets CabbageMeet be a static site with nothing to run or pay for. We accept that anyone holding the event link can read or alter it (security is not a goal), that the link grows with each response (hence a roster cap of 20 names), that copies handed to two participants at once diverge with no way to reconcile them, and that there are no automatic notifications: the last participant hands the event link back to the host.

## Considered Options

- **A backend, or a third-party email or form service**: rejected because it breaks the "no servers" constraint.
- **Carrying only the slots still free for everyone, not each response**: rejected because Results must rank the best slots, and name who can't make each one, even when no slot works for everyone.
