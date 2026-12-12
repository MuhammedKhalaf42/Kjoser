/* Startup, in order, once everything above is loaded: restore the language and theme, check a
   saved login is still valid, fetch the ratings, draw the first view and lift the loading
   panel. This runs last on purpose - it is the only file that does anything on its own. */

if (token) api("/me").then(d => { me = d.user; try { localStorage.setItem("kjoser-user", JSON.stringify(me)); } catch {} renderAcctBtn(); }).catch(() => {});

if (lang === "zh") loadChineseFonts();
applyStatic();
renderThemeToggle();
renderAcctBtn();
loadRatings();
renderChips();
// A shared link ending in #book-<id> still opens that activity directly. show() draws the grid when it
// lands on the list, so the grid is only drawn here when the booking view is what opens on top of it.
const startId = routeId();
if (startId) renderGrid();
show(startId);
// First load: the panel is visible from the start (it is in the HTML) and leaves once the first photos are in
document.body.setAttribute("aria-busy", "true");
hideLoader($(location.hash.startsWith("#book-") && !$("#view-book").hidden ? "#view-book" : "#view-list"), loadToken, 0);
// The frieze font is a local 13 KB subset, so there is nothing to defer: just reveal it once it is ready
loadGlyphFont();
