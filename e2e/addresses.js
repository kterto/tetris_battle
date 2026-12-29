// Set these to run the same tests against servers that are already up, such as a container.
const { NORMAL, SEEDED, SHORT } = process.env;
export const OWN_SERVERS = !NORMAL;
/** Real rules and random pieces. */
export const normal = NORMAL ?? "http://127.0.0.1:8123";
/** Always the same pieces. */
export const seeded = SEEDED ?? "http://127.0.0.1:8124";
/** Always the same pieces, and games of 12 seconds. */
export const short = SHORT ?? "http://127.0.0.1:8125";
/** The page as Netlify serves it, playing on `seeded`. */
export const apart = "http://127.0.0.1:8126";
