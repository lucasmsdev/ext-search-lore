export const PANEL_CSS = `
:host { all: initial; }
* { box-sizing: border-box; margin: 0; padding: 0; }

.root {
  --bg: #121212;
  --surface: #1c1c1f;
  --border: #2c2c31;
  --text: #ffffff;
  --muted: #a1a1aa;
  --accent: #8c47ae;
  --accent-soft: rgba(140, 71, 174, 0.18);
  --warning: #df8f06;
  --warning-soft: rgba(223, 143, 6, 0.14);
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483647;
  font-family: Roboto, Inter, system-ui, -apple-system, 'Segoe UI', sans-serif;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text);
}

.panel {
  width: 376px;
  max-height: 72vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.55);
  overflow: hidden;
}

.header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
  border-bottom: 1px solid var(--border);
}
.avatar { width: 32px; height: 32px; border-radius: 8px; object-fit: cover; background: var(--surface); flex-shrink: 0; }
.title { flex: 1; min-width: 0; }
.title strong {
  display: block;
  font-family: Inter, system-ui, sans-serif;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.title span { color: var(--muted); font-size: 12px; }

.icon-btn {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--muted);
  font-size: 16px;
  cursor: pointer;
}
.icon-btn:hover, .icon-btn:focus-visible { color: var(--text); border-color: var(--border); outline: none; }

.body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }

.tldr {
  padding: 16px;
  border-radius: 8px;
  background: var(--accent-soft);
  border-left: 3px solid var(--accent);
  font-family: Inter, system-ui, sans-serif;
  font-size: 14px;
  font-weight: 600;
}

.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--muted);
  font-size: 12px;
}
.chip b { color: var(--text); font-weight: 600; }

.alert {
  padding: 8px 16px;
  border-radius: 8px;
  background: var(--warning-soft);
  border: 1px solid rgba(223, 143, 6, 0.4);
  color: #f5c46b;
}

.section h3 {
  margin-bottom: 8px;
  font-family: Inter, system-ui, sans-serif;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
}
.section p + p { margin-top: 8px; }
.section ul { list-style: none; display: flex; flex-direction: column; gap: 8px; }
.flags li::before { content: '⚠ '; color: var(--warning); }

a { color: #c08ad9; text-decoration: none; word-break: break-word; }
a:hover, a:focus-visible { text-decoration: underline; outline: none; }

.header { cursor: grab; touch-action: none; user-select: none; }
.pill { cursor: grab; touch-action: none; }
.dragging, .dragging * { cursor: grabbing !important; user-select: none; }

.figures { gap: 8px; }
.figure {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--border);
}
.figure-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.figure-head strong { font-family: Inter, system-ui, sans-serif; font-weight: 600; }
.figure-role { color: var(--text); }
.figure small { color: var(--muted); font-size: 12px; }
.figure .figure-warn { color: #f5c46b; }

.related li { display: flex; justify-content: space-between; gap: 8px; }
.figure .quote { color: var(--text); font-style: italic; }
.similar { display: flex; flex-direction: column; gap: 4px; padding: 8px; border: 1px solid var(--border); border-radius: 8px; }
.similar-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.similar small { color: var(--muted); font-size: 12px; }
.similar-head small { white-space: nowrap; }
.muted { color: var(--muted); font-size: 12px; }
.deep-error { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.section ul + ul { margin-top: 8px; }
.links { margin-top: 8px; font-size: 13px; }
.deep-status { display: flex; align-items: center; gap: 8px; padding: 8px; border: 1px dashed var(--accent); border-radius: 8px; color: var(--muted); font-size: 13px; }
.related small { color: var(--muted); white-space: nowrap; }

.steps { display: flex; flex-direction: column; gap: 8px; color: var(--muted); }
.steps li:last-child { color: var(--text); }
.spinner {
  width: 16px; height: 16px; border-radius: 50%;
  border: 2px solid var(--border); border-top-color: var(--accent);
  animation: spin 0.8s linear infinite; display: inline-block; vertical-align: middle; margin-right: 8px;
}
@keyframes spin { to { transform: rotate(360deg); } }

.btn {
  align-self: flex-start;
  padding: 8px 16px;
  border-radius: 8px;
  border: none;
  background: var(--accent);
  color: #ffffff;
  font-family: Inter, system-ui, sans-serif;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
.btn:hover, .btn:focus-visible { filter: brightness(1.15); outline: none; }
.btn-secondary { background: transparent; color: var(--text); border: 1px solid var(--accent); }

.footer { padding: 8px 16px; border-top: 1px solid var(--border); color: var(--muted); font-size: 11px; }

.pill {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-family: Inter, system-ui, sans-serif;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
}
.pill .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.pill .dot.busy { animation: pulse 1s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: 0.3; } }

@media (max-width: 480px) {
  .root { right: 8px; left: 8px; bottom: 8px; }
  .panel { width: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .spinner, .pill .dot.busy { animation: none; }
}
`;
