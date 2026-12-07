# Event link encoding

An event link is `https://mattankama.github.io/cabbagemeet/#<payload>`. The payload is built in four steps:

1. A version byte.
2. The event, bit-packed as binary.
3. Compression with `deflate-raw`, kept only when it's shorter, plus a CRC-32 checksum.
4. All of it written in base64url without padding.

It's built this way because event links must fit in chat messages (the realistic worst case stays under Discord's 2,000-character limit), must never reach a server ([ADR-0001](./0001-event-state-lives-in-the-event-link.md)), and must still open days later, after the app has changed.

## The rules

- **Hash fragment, not query string.** Browsers never send the fragment to GitHub, whose servers log visitor IPs. A query string over about 8,190 characters also gets HTTP 414 from Pages.
- **Version byte first** (format version plus flags such as "compressed").
  - Decoders for every released version stay in the codebase forever. Each is tested against frozen fixture links.
  - A link from a newer version than the app says: "This link was made with a newer version of CabbageMeet. Reload the page." Pages caches the app for up to 10 minutes, so a reload fixes it.
- **Body.** The title, the host's time zone, the dates, the time window and the roster. Then one bit per participant saying whether they have responded, and one bitmap per response. A pending participant costs one bit.
- **Host time zone as its IANA name** (for example `Europe/London`). Everyone sees times in the host's time zone, never converted. The zone is named only to a viewer whose device has a different UTC offset on any of the event's dates (decided 2026-12-06). The IANA name gets that offset right on every date, even across a daylight-saving change, and gives the zone a readable name such as "Eastern Time". Every date shows the same clock-time slots.
- **Compression** uses the browser's `CompressionStream('deflate-raw')`, keeping whichever is shorter, compressed or raw (a flag bit). It's native, 0 KB, and makes the codec async, which is fine: decoding happens on load, encoding on submit. Compression is required: uncompressed, the realistic worst case is about 3,100 characters.
- **Checksum:** CRC-32 over the uncompressed bytes. A truncated or altered link then reliably shows the broken-link message instead of wrong data: "This link is damaged or incomplete. Ask the person who sent it to send it again." Decoding never throws; it returns a failure result.
  - Widened in format version 1 (decided 2026-12-06): the CRC-32 covers the version byte, the body as stored and, when the body is compressed, the uncompressed body as well. A bit-flip sweep found 13 altered payloads that a CRC over the uncompressed bytes alone let through, because DEFLATE has slack (padding bits, or a back-reference to identical bytes): each inflated to the same bytes and decoded to the same event. With the wider CRC, every altered byte is a failure.
- **base64url without padding.** It uses only URL-safe characters, so nothing gets percent-encoded.
- **Size budget.**
  - Names are at most 32 UTF-8 bytes and the title at most 80 bytes. Any script and emoji are allowed, and inputs stop at the limit without splitting a character.
  - The measured realistic worst case is about 1,850 characters (20 participants, 14 dates, 48 slots, incompressible Chinese names, the longest IANA name). A test keeps it under 2,000.
  - Adversarial random-click patterns can go over 2,000. That's accepted, with no warning.
- **The event link changes only when a response is submitted.** The new event link replaces the old one in the tab's history, so Back never reaches the old one ([ADR-0011](./0011-back-steps-through-screens.md)). An unsubmitted response is never encoded. Nothing is stored on the device: no drafts, and no remembering which participant you are.

## Considered Options

- **JSON + compression**: simpler, but links 25–55% longer.
- **lz-string**: no release since 2023, and its alphabet includes `+`, which form parsing reads as a space.
- **fflate** (synchronous, about 8 KB): unnecessary next to the native API.
- **Fixed UTC offset** (1 byte): wrong on dates after a daylight-saving change, so the check for a different time zone would be too.
- **No checksum**: a damaged link could silently decode into wrong availability.
- **Updating the address bar live during entry**: someone could hand off a response they never submitted.
- **Drafts in localStorage**: rejected, to keep nothing on the device. Closing the tab mid-entry loses the unsubmitted selection.

## Consequences

- Each format version is frozen. Any change to the layout is a new version, with its own decoder and fixtures.
- Byte limits mean the character limit people see depends on the script. A name fits 32 Latin letters, 16 Hebrew letters, 10 Chinese characters or 8 emoji.
