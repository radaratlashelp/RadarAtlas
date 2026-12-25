// Styles for the shadow roots, where page styles can't reach and vice versa.

const RA_BASE_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .root { font: 13px/1.4 system-ui, sans-serif; color: #e2e8f0; }
  a { color: #5ee0a0; }
  button { font: inherit; color: inherit; cursor: pointer; }
  button:focus-visible, input:focus-visible, textarea:focus-visible, summary:focus-visible, a:focus-visible {
    outline: 2px solid #5ee0a0; outline-offset: 1px;
  }
`;

const RA_PANEL_CSS = `${RA_BASE_CSS}
  :host { position: fixed; inset: 0; z-index: 100000; pointer-events: none; }
  .launcher, .panel { pointer-events: auto; position: fixed; }
  .launcher {
    bottom: 12px; left: 50%; transform: translateX(-50%);
    padding: 7px 16px; border-radius: 999px; border: 1px solid #ffffff30;
    background: #262a31; font-weight: 600; box-shadow: 0 4px 14px #0008;
  }
  .launcher:hover { background: #363c46; }
  .panel {
    top: 0; right: 0; bottom: 0; width: min(340px, 100vw); /* page.css leaves this much room */
    display: flex; flex-direction: column;
    background: #262a31; border-left: 1px solid #ffffff24;
  }
  header { display: flex; align-items: center; padding: 10px 12px; }
  header strong { flex: 1; font-size: 15px; }
  .close { border: 0; background: none; font-size: 18px; line-height: 1; padding: 4px 8px; border-radius: 6px; }
  .close:hover { background: #ffffff1c; }
  .body { overflow-y: auto; padding: 0 12px 12px; }
  .row { display: flex; gap: 6px; margin-bottom: 8px; }
  input {
    flex: 1; min-width: 0; font: inherit; color: inherit; padding: 6px 9px;
    border-radius: 8px; border: 1px solid #ffffff26; background: #0003;
  }
  input::placeholder, textarea::placeholder { color: #94a3b8; }
  .btn { padding: 6px 10px; border-radius: 8px; border: 1px solid #ffffff20; background: #ffffff14; }
  .btn:hover { background: #ffffff2a; }
  .btn:disabled { opacity: .45; cursor: default; }
  .btn.warn { background: #8f2f38; }
  .btn.on { background: #1f7a4d; }
  .status { margin: 0 0 6px; color: #94a3b8; }
  textarea {
    width: 100%; resize: vertical; padding: 6px 9px; border-radius: 8px; border: 1px solid #ffffff26;
    background: #0003; color: inherit; font: 12px/1.5 ui-monospace, monospace;
  }
  .msg { color: #fca5a5; margin: 0 0 8px; }
  .msg:empty { display: none; }
  .reset { width: 100%; margin-bottom: 10px; background: #8f2f38; }
  details { border-top: 1px solid #ffffff1c; padding: 8px 0; }
  summary { cursor: pointer; font-weight: 600; margin-bottom: 6px; }
  details:first-child { border-top: 0; padding-top: 0; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; margin: 8px 0; }
  .grid .btn, .list .btn { text-align: left; }
  .grid .btn { display: flex; justify-content: space-between; gap: 6px; }
  .name { min-width: 0; overflow-wrap: break-word; }
  .grid .pinned { grid-column: 1 / -1; background: #c62f3b; font-weight: 600; }
  .grid .pinned:hover { background: #dc4350; }
  .pinned .count { color: inherit; }
  .count { flex: none; color: #94a3b8; font-variant-numeric: tabular-nums; }
  .list { display: grid; gap: 5px; }
  .grid .off { opacity: .45; }
  .row.wrap { flex-wrap: wrap; }
  .editor { margin: 4px 0 8px; }
  .editor textarea { display: block; margin-bottom: 8px; }
`;

const RA_OWNER_CSS = `${RA_BASE_CSS}
  .card { margin: 8px 12px; padding: 8px 10px; border-radius: 8px; background: #17553a; color: #f0fdf4; }
  .label { font-size: 11px; opacity: .8; }
  .owner { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
  a { color: #a7f3d0; font-size: 12px; }
`;
