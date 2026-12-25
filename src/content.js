(() => {
  // --- Talking to the extension -------------------------------------------

  async function ask(type, payload = {}) {
    const { result, error } = await chrome.runtime.sendMessage({ type, ...payload });
    if (error) throw new Error(error);
    return result;
  }

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function shadowHost(id, css) {
    const host = el("div", { id });
    const root = el("div", { className: "root" });
    host.attachShadow({ mode: "open" }).append(el("style", { textContent: css }), root);
    return { host, root };
  }

  // --- The map site ---------------------------------------------------------
  // tar1090 (and ADSBx's "Classic UI") shows the selection in #selected_icao.
  // The new ADSBx app has no stable ids, but keeps its selection in ?icao=,
  // where the last entry is the aircraft shown in the details card.

  function normalizeHex(text) {
    return text?.match(/(?:^|[^0-9a-z~])([0-9a-f]{6})(?![0-9a-z])/i)?.[1].toLowerCase() ?? null;
  }

  function readSelection() {
    const classic = document.getElementById("infoblock-container");
    if (classic) {
      const hex = normalizeHex(document.getElementById("selected_icao")?.textContent);
      const reg = document.getElementById("selected_registration")?.textContent.trim();
      return hex && { hex, reg: cleanReg(reg), place: (host) => classic.prepend(host), parent: classic };
    }

    const card = document.querySelector('[data-cockpit-panel="card"]');
    if (!card?.firstElementChild) return null;
    const hex = normalizeHex(new URLSearchParams(location.search).get("icao")?.split(",").pop());
    const regLine = card.firstElementChild.querySelector("img + span")?.textContent;
    return hex && {
      hex,
      reg: cleanReg(regLine?.split("·")[0].trim()),
      place: (host) => card.firstElementChild.after(host),
      parent: card,
    };
  }

  function cleanReg(reg) {
    return reg && !/^(n\/a|reg\.?:?)$/i.test(reg) ? reg : null;
  }

  const inReplay = () => new URLSearchParams(location.search).has("replay");

  // Reloads the site with URL parameters that both kinds of site understand.
  // Both keep the replay time in the URL, so a replay carries on from there.
  function openMap(params) {
    const current = new URLSearchParams(location.search);
    const keep = inReplay() ? ["replay", "lat", "lon", "zoom"].filter((key) => current.has(key)) : [];
    const all = { ...Object.fromEntries(keep.map((key) => [key, current.get(key)])), ...params };
    const query = Object.entries(all)
      .map(([key, value]) => `${key}=${encodeURIComponent(value).replaceAll("%2C", ",")}`)
      .join("&");
    location.assign(`${location.pathname}?${query}`);
  }

  function showAircraft(hexes, view) {
    if (!inReplay()) return openMap({ icao: hexes.join(","), ...view });
    // Keep the view being replayed. A short list fits in the site's hex filter;
    // the new ADSBx app takes anything over 100 characters as plain text.
    const pattern = `^(${hexes.join("|")})$`;
    if (pattern.length <= 100) return applyFilters({ filterIcao: pattern });
    openMap({ icaoFilter: hexes.join(",") });
  }

  // --- Filtering without a reload -------------------------------------------
  // Fills in the site's own filter controls. Takes the same parameters as the
  // URL, and replaces whatever text filters and LADD setting were there.

  const TEXT_FILTERS = ["callsign", "squawk", "type", "description", "icao", "registration", "country", "category"];

  async function applyFilters(query) {
    const wanted = Object.fromEntries(
      Object.entries(query).map(([key, value]) => [key.replace(/^filter/, "").toLowerCase(), value]));
    const ladd = wanted.dbflag === "ladd";
    // The site is limited to certain aircraft, whatever the filter, when several
    // are selected or it was opened with icaoFilter. Only a reload lifts that.
    const current = new URLSearchParams(location.search);
    const isolated = current.has("icaoFilter") || current.get("icao")?.includes(",");
    const fill = document.querySelector(".skin-modern") ? fillFilterPanel : fillFilterForms;
    if (isolated || !(await fill(wanted, ladd))) openMap(query);
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // React replaces the value setter on its own inputs and ignores changes made
  // through it, so use the browser's original.
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;

  function setText(input, value) {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // The new ADSBx app. Its panel only exists while open, so open it unseen.
  async function fillFilterPanel(wanted, ladd) {
    const findPanel = () => document.querySelector('[data-menu="filters"]');
    const wasOpen = Boolean(findPanel());
    document.documentElement.classList.add("radaratlas-filtering"); // see page.css
    try {
      if (!wasOpen) {
        document.querySelector('.skin-modern :is([aria-label^="Filters"], [title^="Filters"])')?.click();
        await sleep(100);
      }
      const panel = findPanel();
      const chip = [...(panel?.querySelectorAll("button[aria-pressed]") ?? [])]
        .find((button) => button.textContent.trim() === "LADD");
      const inputs = TEXT_FILTERS.map((key) => [panel?.querySelector(`#filter-${key}`), wanted[key] ?? ""]);
      if (!chip || inputs.some(([input]) => !input)) return false;

      const changed = inputs.filter(([input, value]) => input.value !== value);
      for (const [input, value] of changed) setText(input, value);
      await sleep(50); // let the app take in the text before Enter commits it
      for (const [input] of changed) {
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      }
      if ((chip.ariaPressed === "true") !== ladd) chip.click();
      await sleep(50);
      return true;
    } finally {
      if (!wasOpen) findPanel()?.querySelector('[aria-label="Close filters"]')?.click();
      await sleep(50);
      document.documentElement.classList.remove("radaratlas-filtering");
    }
  }

  // tar1090 and ADSBx's Classic UI, which has the forms only while its sidebar is open.
  async function fillFilterForms(wanted, ladd) {
    const forms = TEXT_FILTERS.map((key) => [document.getElementById(`filters_${key}`), wanted[key] ?? ""]);
    const flagForm = document.getElementById("flag_filter_form");
    // Older tar1090 versions lack some of these; that only matters if we need them.
    if (forms.some(([form, value]) => !form && value) || (!flagForm && ladd)) return false;
    if (!forms.some(([form]) => form)) return false;

    for (const [form, value] of forms) {
      const input = form?.querySelector("input");
      if (!input || input.value === value) continue;
      setText(input, value);
      await sleep(50);
      form.requestSubmit();
    }
    const chip = document.querySelector("#flag-filter-ladd button[aria-pressed]");
    if (chip) {
      if ((chip.ariaPressed === "true") !== ladd) {
        chip.click();
        await sleep(50);
        flagForm.requestSubmit();
      }
    } else if (flagForm) {
      document.dispatchEvent(new CustomEvent("radaratlas-ladd", { detail: ladd })); // handled by in-page.js
    }
    return true;
  }

  // --- Owner card in the aircraft details -----------------------------------

  const ownerCard = shadowHost("radaratlas-owner", RA_OWNER_CSS);
  const siteTitle = document.title;
  let shown = "";

  async function updateOwner() {
    const selection = readSelection();
    filters.setSelected(selection?.hex ?? null);
    if (!selection) {
      if (shown) document.title = siteTitle;
      ownerCard.host.remove();
      shown = "";
      return;
    }
    if (ownerCard.host.parentElement !== selection.parent) selection.place(ownerCard.host);

    const { hex, reg } = selection;
    const key = `${hex}/${reg}`;
    if (key === shown) return;
    shown = key;
    ownerCard.root.replaceChildren();

    let owner;
    try {
      owner = await ask("owner", { hex });
    } catch (error) {
      if (shown === key) shown = ""; // try again on the next tick
      throw error;
    }
    if (shown !== key) return; // another aircraft was selected meanwhile

    const name = reg ?? hex.toUpperCase();
    ownerCard.root.append(
      el("div", { className: "card" },
        el("div", { className: "label", textContent: `RadarAtlas · ${hex.toUpperCase()}${reg ? ` / ${reg}` : ""}` }),
        el("div", { className: "owner", textContent: owner?.toUpperCase() ?? "No ownership data" }),
        el("a", {
          href: `https://www.google.com/search?q=${encodeURIComponent(name)}`,
          target: "_blank",
          rel: "noreferrer",
          textContent: `Search Google for ${name}`,
        }),
      ),
    );
    document.title = owner ? `${name} - ${owner.toUpperCase()}` : name;
  }

  // --- Map logger -----------------------------------------------------------
  // Records every aircraft that appears on the map while it's running.

  const logger = (() => {
    const HEX = /~?\b[0-9a-f]{6}\b/g;
    const logged = new Set();
    let timer = null;
    let clearArmed = false;

    const status = el("p", { className: "status" });
    const list = el("textarea", { readOnly: true, rows: 6 });
    list.setAttribute("aria-label", "Logged hex codes");
    const toggle = el("button", { className: "btn", onclick: () => setRunning(!timer) });
    const copy = el("button", { className: "btn", onclick: onCopy });
    const clear = el("button", { className: "btn", onclick: onClear });

    function render() {
      status.textContent = `${logged.size.toLocaleString()} aircraft logged`;
      toggle.textContent = timer ? "Stop logging" : "Start logging";
      toggle.classList.toggle("on", Boolean(timer));
      copy.textContent = "Copy";
      copy.disabled = clear.disabled = logged.size === 0;
      clear.textContent = clearArmed ? "Really clear?" : "Clear log";
      clear.classList.toggle("warn", clearArmed);
      const { scrollTop } = list;
      list.value = [...logged].join("\n");
      list.scrollTop = scrollTop;
    }

    function save() {
      return chrome.storage.local.set({ logged: [...logged] });
    }

    // Adds hex codes and saves if any were new.
    async function record(codes) {
      const before = logged.size;
      for (const code of codes) logged.add(code);
      if (logged.size === before) return;
      render();
      await save();
    }

    document.addEventListener("radaratlas-seen", (event) => {
      if (timer) record(String(event.detail).match(HEX) ?? []);
    });

    // Remembered per tab, because every filter reloads the page.
    function setRunning(running) {
      clearInterval(timer);
      timer = running ? setInterval(ask, 1000) : null;
      sessionStorage.setItem("radaratlasLogging", running ? "1" : "");
      render();
    }

    function ask() {
      if (!chrome.runtime?.id) return clearInterval(timer); // extension was reloaded
      document.dispatchEvent(new CustomEvent("radaratlas-ask")); // answered by in-page.js
    }

    async function onCopy() {
      await navigator.clipboard.writeText([...logged].join(","));
      copy.textContent = "Copied";
    }

    function onClear() {
      if (clearArmed) logged.clear();
      clearArmed = !clearArmed;
      render();
      if (!clearArmed) return save();
    }

    async function load() {
      const stored = await chrome.storage.local.get({ logged: [], logImportedFrom: [] });
      for (const code of stored.logged) logged.add(code);
      // The separate Map Logger extension kept its log in each site's localStorage.
      if (!stored.logImportedFrom.includes(location.origin)) {
        await record(localStorage.getItem("LocalStorageMutationHexCodes")?.toLowerCase().match(HEX) ?? []);
        await chrome.storage.local.set({ logImportedFrom: [...stored.logImportedFrom, location.origin] });
      }
      setRunning(sessionStorage.getItem("radaratlasLogging") === "1");
    }

    // Another tab may be logging too, or may have cleared the log.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes.logged) return;
      const codes = changes.logged.newValue ?? [];
      if (!codes.length) logged.clear();
      for (const code of codes) logged.add(code);
      render();
    });

    return { load, nodes: [el("div", { className: "row" }, toggle, copy, clear), status, list] };
  })();

  // --- Sidebar --------------------------------------------------------------

  const dashboard = shadowHost("radaratlas-panel", RA_PANEL_CSS);
  const launcher = el("button", { className: "launcher", textContent: "RadarAtlas", onclick: () => setOpen(true) });
  const panel = el("section", { className: "panel", hidden: true });
  panel.setAttribute("aria-label", "RadarAtlas dashboard");

  function setOpen(open) {
    panel.hidden = !open;
    launcher.hidden = open;
    document.documentElement.classList.toggle("radaratlas-open", open); // see page.css
    window.dispatchEvent(new Event("resize")); // the map has to redraw at its new size
    chrome.storage.local.set({ sidebarOpen: open });
  }

  function lookup(placeholder, onSubmit) {
    const input = el("input", { placeholder });
    input.setAttribute("aria-label", placeholder);
    const msg = el("p", { className: "msg" });
    const form = el("form", { className: "row" }, input, el("button", { className: "btn", textContent: "Go" }));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const value = input.value.trim().toUpperCase();
      if (value) msg.textContent = (await onSubmit(value)) ?? "";
    });
    return [form, msg];
  }

  function openGroup(group) {
    if (group.aircraft) return showAircraft(Object.keys(group.aircraft), group.view);
    const { zoom, ...filters } = group.query;
    if (inReplay()) return applyFilters(filters); // keep the view being replayed
    openMap(group.query);
  }

  // --- Interesting filters --------------------------------------------------
  // The bundled groups, which can be hidden, plus the user's own.

  const filters = (() => {
    const MAX_AIRCRAFT = 500; // they all have to fit in a URL
    let bundled = [];
    let custom = []; // { id, label, hexes }
    let hidden = []; // ids of bundled groups
    let selected = null;
    let editing = false;
    let draftId = null; // the custom filter open in the form, or null for a new one
    let deleteArmed = false;

    const grid = el("div", { className: "grid" });
    const add = el("button", { className: "btn", textContent: "New filter", onclick: () => openForm() });
    const edit = el("button", { className: "btn", onclick: () => setEditing(!editing) });
    const actions = el("div", { className: "row" }, add, edit);

    const name = el("input", { placeholder: "Name, e.g. Local news choppers", maxLength: 60 });
    name.setAttribute("aria-label", "Filter name");
    const codes = el("textarea", { rows: 5, placeholder: "Hex codes, e.g. A835AF, A7E67C" });
    codes.setAttribute("aria-label", "Hex codes in this filter");
    const msg = el("p", { className: "msg" });
    const addSelected = el("button", {
      className: "btn", type: "button", textContent: "Add selected aircraft",
      onclick: () => { codes.value = [...new Set([...parse(codes.value), selected])].join(", ").toUpperCase(); },
    });
    const remove = el("button", { className: "btn", type: "button", onclick: onDelete });
    const form = el("form", { className: "editor", hidden: true },
      el("div", { className: "row" }, name), codes, msg,
      el("div", { className: "row wrap" },
        el("button", { className: "btn on", textContent: "Save" }),
        el("button", { className: "btn", type: "button", textContent: "Cancel", onclick: closeForm }),
        addSelected, remove));
    form.addEventListener("submit", onSubmit);

    const parse = (text) => [...new Set(text.toLowerCase().split(/[\s,]+/).filter(Boolean))];

    function render() {
      const groups = [
        ...bundled.filter(({ id }) => editing || !hidden.includes(id)),
        ...custom.map((filter) => ({
          ...filter, custom: true, view: { zoom: 2 },
          aircraft: Object.fromEntries(filter.hexes.map((hex) => [hex, ""])),
        })),
      ];
      // Pinned groups first, then alphabetical.
      groups.sort((a, b) => Boolean(b.pinned) - Boolean(a.pinned) || a.label.localeCompare(b.label));
      grid.replaceChildren(...groups.map(button));
      edit.textContent = editing ? "Done" : "Edit filters";
      edit.classList.toggle("on", editing);
      addSelected.disabled = !selected;
      remove.hidden = !draftId;
      remove.textContent = deleteArmed ? "Really delete?" : "Delete";
      remove.classList.toggle("warn", deleteArmed);
    }

    function button(group) {
      const isHidden = hidden.includes(group.id);
      const names = [...new Set(Object.values(group.aircraft ?? {}))].filter(Boolean);
      const count = group.aircraft ? Object.keys(group.aircraft).length : "";
      const [action, icon] = group.custom ? ["Edit", "✎"] : isHidden ? ["Show", "+"] : ["Hide", "×"];
      // Names like SpaceX/Musk/Tesla may wrap after a slash.
      const label = el("span", { className: "name" }, ...group.label.split(/(?<=\/)/).flatMap((part) => [part, el("wbr")]));
      const node = el("button", {
        className: ["btn", group.pinned && "pinned", isHidden && "off"].filter(Boolean).join(" "),
        title: editing ? action : names.join(", "),
        onclick: () => {
          if (!editing) openGroup(group);
          else if (group.custom) openForm(group);
          else save({ hiddenFilters: isHidden ? hidden.filter((id) => id !== group.id) : [...hidden, group.id] });
        },
      }, label, el("span", { className: "count", textContent: editing ? icon : count }));
      if (editing) node.ariaLabel = `${action} ${group.label}`;
      return node;
    }

    function setEditing(on) {
      editing = on;
      closeForm();
    }

    function openForm(filter) {
      draftId = filter?.id ?? null;
      deleteArmed = false;
      name.value = filter?.label ?? "";
      codes.value = filter?.hexes.join(", ").toUpperCase() ?? "";
      msg.textContent = "";
      form.hidden = false;
      render();
      form.scrollIntoView({ block: "nearest" });
      name.focus();
    }

    function closeForm() {
      draftId = null;
      form.hidden = true;
      render();
    }

    async function onSubmit(event) {
      event.preventDefault();
      const label = name.value.trim();
      const hexes = parse(codes.value);
      const bad = hexes.filter((code) => !/^~?[0-9a-f]{6}$/.test(code));
      msg.textContent = !label ? "Give the filter a name."
        : bad.length ? `Not a 6-digit hex code: ${bad.slice(0, 5).join(", ")}`
        : !hexes.length ? "Add at least one hex code."
        : hexes.length > MAX_AIRCRAFT ? `A filter can hold ${MAX_AIRCRAFT} aircraft; this has ${hexes.length}.`
        : "";
      if (msg.textContent) return;
      const id = draftId ?? `custom-${Date.now()}`;
      closeForm();
      await save({ customFilters: [...custom.filter((filter) => filter.id !== id), { id, label, hexes }] });
    }

    function onDelete() {
      if (!deleteArmed) {
        deleteArmed = true;
        return render();
      }
      const id = draftId;
      closeForm();
      return save({ customFilters: custom.filter((filter) => filter.id !== id) });
    }

    async function save(changes) {
      custom = changes.customFilters ?? custom;
      hidden = changes.hiddenFilters ?? hidden;
      render();
      await chrome.storage.local.set(changes);
    }

    // Favorites were a separate list before 1.4, and before that were kept in
    // each site's own localStorage. Either way they become a filter.
    async function importFavorites() {
      const { favorites, importedFrom } = await chrome.storage.local.get({ favorites: [], importedFrom: [] });
      const isNew = !importedFrom.includes(location.origin);
      const old = isNew ? localStorage.getItem("fav")?.toLowerCase().match(/\b[0-9a-f]{6}\b/g) ?? [] : [];
      if (favorites.length || old.length) {
        const id = "favorites";
        const current = custom.find((filter) => filter.id === id) ?? { id, label: "Favorites", hexes: [] };
        const hexes = [...new Set([...current.hexes, ...favorites, ...old])];
        await save({ customFilters: [...custom.filter((filter) => filter.id !== id), { ...current, hexes }] });
        await chrome.storage.local.remove("favorites");
      }
      if (isNew) await chrome.storage.local.set({ importedFrom: [...importedFrom, location.origin] });
    }

    async function load(groups) {
      bundled = groups;
      const stored = await chrome.storage.local.get({ customFilters: [], hiddenFilters: [] });
      custom = stored.customFilters;
      hidden = stored.hiddenFilters;
      await importFavorites();
      render();
    }

    // Another tab may have changed them.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !(changes.customFilters || changes.hiddenFilters)) return;
      if (changes.customFilters) custom = changes.customFilters.newValue ?? [];
      if (changes.hiddenFilters) hidden = changes.hiddenFilters.newValue ?? [];
      render();
    });

    return {
      load,
      nodes: [grid, actions, form],
      setSelected(hex) {
        if (hex === selected) return;
        selected = hex;
        addSelected.disabled = !selected;
      },
    };
  })();

  function buildPanel(quick) {
    const close = el("button", { className: "close", textContent: "×", onclick: () => setOpen(false) });
    close.setAttribute("aria-label", "Close RadarAtlas");
    const header = el("header", {}, el("strong", { textContent: "RadarAtlas" }), close);

    panel.append(header, el("div", { className: "body" },
      el("details", { open: true }, el("summary", { textContent: "Interesting filters" }), ...filters.nodes),
      el("button", {
        className: "btn reset", textContent: "Reset map",
        onclick: () => (inReplay() ? applyFilters({}) : openMap({ icao: "", zoom: 8 })),
      }),
      ...lookup("Registration, e.g. N926NA", (reg) => openMap({ reg })),
      ...lookup("Airport ICAO, e.g. KATL", async (icao) => {
        const airport = await ask("airport", { icao });
        if (!airport) return `No airport found for ${icao}`;
        openMap({ lat: airport[1], lon: airport[2], zoom: 13 });
      }),
      el("details", {}, el("summary", { textContent: "Quick filters" }),
        el("div", { className: "list" }, ...quick.map((filter) => el("button", {
          className: "btn",
          textContent: filter.label,
          title: Object.entries(filter.query).map(([k, v]) => `${k}: ${v}`).join("\n"),
          onclick: () => applyFilters(filter.query),
        })))),
      el("details", { open: true }, el("summary", { textContent: "Map logger" }), ...logger.nodes),
    ));
  }

  // --- Start ----------------------------------------------------------------

  async function start() {
    const { groups, quick } = await ask("filters");
    await filters.load(groups);
    buildPanel(quick);
    dashboard.root.append(launcher, panel);
    document.body.append(dashboard.host);

    const { sidebarOpen } = await chrome.storage.local.get({ sidebarOpen: true });
    setOpen(sidebarOpen);
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === "toggle") setOpen(panel.hidden);
    });
    await logger.load();

    // Neither site announces selection changes, and this check is cheap.
    const timer = setInterval(() => {
      // Reloading the extension orphans this script; stop quietly.
      if (!chrome.runtime?.id) return clearInterval(timer);
      updateOwner().catch((error) => console.warn("RadarAtlas:", error));
    }, 300);
  }

  start().catch((error) => console.error("RadarAtlas failed to start:", error));
})();
