// Keeps typing in our panel from triggering the site's keyboard shortcuts.
// The new ADSBx app listens on window in the capture phase, so this has to be
// registered first: it runs at document_start, before any page script.
for (const type of ["keydown", "keyup", "keypress"]) {
  window.addEventListener(type, (event) => {
    if (event.target.id === "radaratlas-panel") event.stopImmediatePropagation();
  }, true);
}
