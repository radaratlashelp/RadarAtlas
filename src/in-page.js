// Runs inside the page itself (world: MAIN), for the things content.js can't
// reach from outside:
// - which aircraft are on the map. The logger dispatches "radaratlas-ask" and
//   gets the hex codes back, comma-separated, in "radaratlas-seen".
// - tar1090's LADD filter, set by "radaratlas-ladd".
(() => {
  // The new ADSBx app: the page tells a worker what the map shows, and the worker
  // sends back each frame to draw. A frame has, per aircraft, a 32-bit key (the hex
  // code, plus a bit for non-ICAO) and 12 floats, of which the first two are its
  // position in Web Mercator metres from the frame's anchor.
  const NON_ICAO = 0x1000000;
  const FLOATS = 12;
  const EARTH_RADIUS = 6378137;
  let aircraft = null; // the last frame's, as { hex, lon, lat }
  let viewBox = null; // [south, north, west, east] in degrees

  const workers = new WeakSet();
  const { postMessage } = Worker.prototype;
  Worker.prototype.postMessage = function (...args) {
    if (!workers.has(this)) {
      workers.add(this);
      this.addEventListener("message", ({ data }) => {
        if (data?.type === "frame" && data.keys instanceof ArrayBuffer) aircraft = readFrame(data);
      });
    }
    if (args[0]?.type === "view") viewBox = args[0].view?.viewBox ?? null;
    return postMessage.apply(this, args);
  };

  function keyToHex(key) {
    return (key & NON_ICAO ? "~" : "") + (key & 0xffffff).toString(16).padStart(6, "0");
  }

  function readFrame({ count, keys, instances, anchorX, anchorY }) {
    const positions = new Float32Array(instances, 0, count * FLOATS);
    return Array.from(new Uint32Array(keys, 0, count), (key, i) => {
      const x = (anchorX + positions[i * FLOATS]) / EARTH_RADIUS;
      const y = (anchorY + positions[i * FLOATS + 1]) / EARTH_RADIUS;
      return { hex: keyToHex(key), lon: x * 180 / Math.PI, lat: Math.atan(Math.sinh(y)) * 180 / Math.PI };
    });
  }

  // Frames also hold aircraft just off screen, and selected ones wherever they are.
  function isInView({ lon, lat }) {
    if (!viewBox) return false;
    const [south, north, west, east] = viewBox;
    if (lat < south || lat > north) return false;
    if (west < east) return lon >= west && lon <= east;
    return lon >= west || lon <= east; // the view crosses 180°
  }

  function aircraftOnMap() {
    if (aircraft) return aircraft.filter(isInView).map(({ hex }) => hex);
    // tar1090 keeps everything in a global called g.
    if (typeof g === "undefined" || !g.planesOrdered) return [];
    return g.planesOrdered.filter((p) => p.inView && p.visible).map((p) => p.icao);
  }

  document.addEventListener("radaratlas-ask", () => {
    document.dispatchEvent(new CustomEvent("radaratlas-seen", { detail: aircraftOnMap().join(",") }));
  });

  document.addEventListener("radaratlas-ladd", ({ detail: on }) => {
    if (typeof updateFlagFilter !== "function") return;
    const others = (flagFilter ?? []).filter((flag) => flag !== "ladd");
    const next = on ? [...others, "ladd"] : others;
    flagFilter = next.length ? next : null;
    document.getElementById("flag-filter-ladd")?.classList.toggle("ui-selected", on);
    updateFlagFilter();
  });
})();
