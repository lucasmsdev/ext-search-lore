import { PANEL_CSS } from './panel-styles.js';

const CHAIN_LABELS = { solana: 'Solana', bsc: 'BNB', base: 'Base', ethereum: 'Ethereum' };
const UI_STATE_KEY = 'uiState';

// Every piece of text goes through textContent: token data and AI output are untrusted.
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'onClick') node.addEventListener('click', value);
    else node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child) node.append(child);
  }
  return node;
}

function safeLink(url, text) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return el('span', { text });
  } catch {
    return el('span', { text });
  }
  return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: text || url });
}

function formatUsd(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return `$${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)}`;
}

function formatDate(timestamp) {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' });
}

function timeAgo(timestamp) {
  const minutes = Math.round((Date.now() - timestamp) / 60000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  return `há ${Math.round(minutes / 60)} h`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const NEW_ACCOUNT_DAYS = 30;
const EDGE_PX = 8;
const DRAG_THRESHOLD_PX = 4;

function formatCount(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function accountAge(joined) {
  const time = joined ? new Date(joined).getTime() : NaN;
  if (Number.isNaN(time)) return null;
  const days = Math.floor((Date.now() - time) / DAY_MS);
  const since = new Date(time).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
  return { since, isNew: days < NEW_ACCOUNT_DAYS, days };
}

// Old cached reports stored people as plain strings.
function renderFigure(figure) {
  const item = typeof figure === 'string' ? { name: figure, role: '', xHandle: '' } : figure;
  const age = accountAge(item.joined);
  const followers = formatCount(item.followers);
  const stats = [followers && `${followers} seguidores`, age && `conta desde ${age.since}`].filter(Boolean).join(' · ');
  const showHandle = item.xHandle && item.name.toLowerCase() !== `@${item.xHandle}`.toLowerCase();

  return el('li', { class: 'figure' }, [
    el('div', { class: 'figure-head' }, [
      el('strong', { text: item.name }),
      item.xHandle && safeLink(`https://x.com/${item.xHandle}`, showHandle ? `@${item.xHandle}` : 'ver no X'),
    ]),
    item.role && el('span', { class: 'figure-role', text: item.role }),
    stats && el('small', { text: stats }),
    age?.isNew && el('small', { class: 'figure-warn', text: `⚠ Conta criada ${age.days === 0 ? 'hoje' : age.days === 1 ? 'ontem' : `há ${age.days} dias`}` }),
  ]);
}

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function formatPct(value) {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

function shortAddress(address) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

function renderHolders(holders) {
  const summary = [
    `Top 10 carteiras: ${formatPct(holders.top10WalletsPct)}`,
    holders.poolPct > 0 && `pool/curva: ${formatPct(holders.poolPct)}`,
    holders.totalHolders && `${formatCount(holders.totalHolders)} holders`,
  ].filter(Boolean).join(' · ');
  const wallets = holders.topWallets.filter((w) => SOLANA_ADDRESS.test(w.owner));

  return section('Holders', el('div', {}, [
    el('p', { text: summary }),
    holders.alerts.length > 0 && el('ul', { class: 'flags' }, holders.alerts.map((a) => el('li', { text: a }))),
    wallets.length > 0 && el('ul', { class: 'related' }, wallets.map((w) => el('li', {}, [
      safeLink(`https://solscan.io/account/${w.owner}`, shortAddress(w.owner)),
      el('small', { text: [formatPct(w.pct), w.kind === 'creator' && 'criador', w.insider && 'insider'].filter(Boolean).join(' · ') }),
    ]))),
    holders.groups.length > 0 && el('small', {
      class: 'muted',
      text: `Carteiras ligadas: ${holders.groups.map((g) => `${g.size} com ${formatPct(g.pct)}`).join(' · ')}`,
    }),
    el('p', { class: 'links' }, [safeLink(holders.bubblemapsUrl, 'Mapa na Bubblemaps'), ' · ', safeLink(holders.rugcheckUrl, 'Relatório no Rugcheck')]),
  ]));
}

function renderBigAccount(account) {
  const followers = formatCount(account.followers);
  const date = formatDate(account.postDate);
  const stats = [followers && `${followers} seguidores`, date, !account.verified && 'post não conferido'].filter(Boolean).join(' · ');
  return el('li', { class: 'figure' }, [
    el('div', { class: 'figure-head' }, [
      el('strong', { text: account.name }),
      safeLink(`https://x.com/${account.handle}`, `@${account.handle}`),
    ]),
    account.interaction && el('span', { class: 'figure-role', text: account.interaction }),
    stats && el('small', { text: stats }),
    account.postText && el('small', { class: 'quote', text: `“${account.postText}”` }),
    account.postUrl && safeLink(account.postUrl, 'Ver post'),
  ]);
}

function renderSimilarToken(token) {
  return el('li', { class: 'similar' }, [
    el('div', { class: 'similar-head' }, [
      safeLink(token.url, `${token.name} ($${token.symbol}) · ${CHAIN_LABELS[token.chain] || token.chain}`),
      el('small', { text: [formatUsd(token.marketCap), formatDate(token.pairCreatedAt)].filter(Boolean).join(' · ') }),
    ]),
    token.why && el('small', { text: token.why }),
  ]);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function section(title, content) {
  return el('div', { class: 'section' }, [el('h3', { text: title }), content]);
}

function paragraphs(text) {
  return el('div', {}, text.split(/\n{2,}/).map((p) => el('p', { text: p.trim() })));
}

export class LorePanel {
  constructor({ onRefresh, onRun, onDeep, onOpenOptions }) {
    this.handlers = { onRefresh, onRun, onDeep, onOpenOptions };
    this.host = el('div', { id: 'axiom-lore-finder' });
    this.shadow = this.host.attachShadow({ mode: 'closed' });
    // A constructed stylesheet is not blocked by the site's Content-Security-Policy, unlike a <style> tag.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(PANEL_CSS);
    this.shadow.adoptedStyleSheets = [sheet];
    this.wantsVisible = false;
    this.root = el('div', { class: 'root', role: 'complementary', 'aria-label': 'Lore da memecoin' });
    this.shadow.append(this.root);
    this.minimized = false;
    this.busy = false;
    // Holder data and the full research arrive on their own, under whatever is on screen.
    this.holders = null;
    this.deep = null;
    this.header = { name: 'Carregando…', symbol: '', chain: null, imageUrl: null };
    this.renderBody = () => [];
    this.renderFooter = () => null;
    // Top-left corner chosen by dragging; null keeps the default bottom-right corner.
    this.position = null;
    this.suppressClick = false;
    this.ready = chrome.storage.local.get(UI_STATE_KEY).then((stored) => {
      this.minimized = Boolean(stored[UI_STATE_KEY]?.minimized);
      const position = stored[UI_STATE_KEY]?.position;
      if (Number.isFinite(position?.left) && Number.isFinite(position?.top)) this.position = position;
    });
    window.addEventListener('resize', () => this.isVisible() && this.applyPosition());
  }

  saveUiState() {
    chrome.storage.local.set({ [UI_STATE_KEY]: { minimized: this.minimized, position: this.position } });
  }

  // Keeps the panel fully on screen, also after it grows from the pill or the window shrinks.
  applyPosition() {
    const style = this.root.style;
    if (!this.position) {
      Object.assign(style, { left: '', top: '', right: '', bottom: '' });
      return;
    }
    const rect = this.root.getBoundingClientRect();
    const left = clamp(this.position.left, EDGE_PX, Math.max(EDGE_PX, window.innerWidth - rect.width - EDGE_PX));
    const top = clamp(this.position.top, EDGE_PX, Math.max(EDGE_PX, window.innerHeight - rect.height - EDGE_PX));
    Object.assign(style, { left: `${left}px`, top: `${top}px`, right: 'auto', bottom: 'auto' });
  }

  resetPosition() {
    this.position = null;
    this.applyPosition();
    this.saveUiState();
  }

  // Window-level listeners: the panel re-renders while loading, which would drop element-level ones mid-drag.
  makeDraggable(handle) {
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('.icon-btn')) return;
      this.suppressClick = false;
      const rect = this.root.getBoundingClientRect();
      const start = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
      let moved = false;

      const onMove = (moveEvent) => {
        const dx = moveEvent.clientX - start.x;
        const dy = moveEvent.clientY - start.y;
        if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        moved = true;
        this.root.classList.add('dragging');
        this.position = { left: start.left + dx, top: start.top + dy };
        this.applyPosition();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        this.root.classList.remove('dragging');
        if (!moved) return;
        // Store where it ended up after clamping, so it reopens in the same spot.
        const end = this.root.getBoundingClientRect();
        this.position = { left: Math.round(end.left), top: Math.round(end.top) };
        this.suppressClick = true;
        this.saveUiState();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  mount() {
    if (this.host.isConnected) return;
    // A previous copy of the extension (before reload/update) may have left its panel behind.
    document.getElementById(this.host.id)?.remove();
    document.documentElement.append(this.host);
  }

  hide() {
    this.wantsVisible = false;
    this.host.remove();
  }

  setMinimized(minimized) {
    this.minimized = minimized;
    this.saveUiState();
    this.render();
  }

  render() {
    this.wantsVisible = true;
    this.mount();
    this.root.replaceChildren(this.minimized ? this.renderPill() : this.renderPanel());
    this.applyPosition();
  }

  renderPill() {
    const label = this.header.symbol ? `Lore de $${this.header.symbol}` : 'Lore';
    const pill = el('button', {
      class: 'pill',
      type: 'button',
      title: 'Clique para abrir · arraste para mover',
      'aria-label': 'Abrir painel da lore',
      onClick: () => {
        if (this.suppressClick) {
          this.suppressClick = false;
          return;
        }
        this.setMinimized(false);
      },
    }, [
      el('span', { class: this.busy ? 'dot busy' : 'dot' }),
      el('span', { text: label }),
    ]);
    this.makeDraggable(pill);
    return pill;
  }

  renderPanel() {
    const { name, symbol, chain, imageUrl } = this.header;
    const subtitle = [symbol && `$${symbol}`, CHAIN_LABELS[chain] || chain].filter(Boolean).join(' · ');
    const header = el('div', { class: 'header', title: 'Arraste para mover · clique duplo volta para o canto' }, [
      this.renderAvatar(imageUrl, name),
      el('div', { class: 'title' }, [el('strong', { text: name }), el('span', { text: subtitle })]),
      el('button', { class: 'icon-btn', type: 'button', title: 'Pesquisar de novo', 'aria-label': 'Pesquisar de novo', text: '↻', onClick: () => this.handlers.onRefresh() }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Configurações', 'aria-label': 'Configurações', text: '⚙', onClick: () => this.handlers.onOpenOptions() }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Minimizar', 'aria-label': 'Minimizar', text: '–', onClick: () => this.setMinimized(true) }),
    ]);
    this.makeDraggable(header);
    header.addEventListener('dblclick', (event) => {
      if (!event.target.closest('.icon-btn')) this.resetPosition();
    });
    const body = el('div', { class: 'body', 'aria-live': 'polite' }, this.renderBody());
    return el('div', { class: 'panel' }, [header, body, this.renderFooter()]);
  }

  renderAvatar(imageUrl, name) {
    if (!imageUrl) return el('div', { class: 'avatar' });
    const img = el('img', { class: 'avatar', src: imageUrl, alt: `Logo de ${name}` });
    // The page's CSP may block third-party images; fall back to the empty square.
    img.addEventListener('error', () => img.replaceWith(el('div', { class: 'avatar' })));
    return img;
  }

  setHeader(partial) {
    this.header = { ...this.header, ...partial };
  }

  showIdle(page) {
    this.busy = false;
    this.setHeader({ name: page.titleHint?.symbol ? `$${page.titleHint.symbol}` : 'Memecoin', symbol: page.titleHint?.symbol || '', chain: page.chain, imageUrl: null });
    this.renderBody = () => [
      el('p', { text: 'Quer saber do que se trata essa moeda?' }),
      el('button', { class: 'btn', type: 'button', text: 'Pesquisar lore', onClick: () => this.handlers.onRun() }),
    ];
    this.renderFooter = () => null;
    this.render();
  }

  showLoading(page) {
    this.busy = true;
    this.preview = null;
    this.holders = null;
    this.deep = null;
    this.steps = ['Começando…'];
    this.setHeader({ name: page.titleHint?.symbol ? `$${page.titleHint.symbol}` : 'Pesquisando…', symbol: page.titleHint?.symbol || '', chain: page.chain, imageUrl: null });
    this.renderBody = () => [
      this.preview && el('div', { class: 'tldr', text: this.preview }),
      el('ul', { class: 'steps' }, this.steps.map((step, i) =>
        el('li', {}, i === this.steps.length - 1 ? [el('span', { class: 'spinner', 'aria-hidden': 'true' }), step] : [step]),
      )),
      this.holders && renderHolders(this.holders),
    ];
    this.renderFooter = () => null;
    this.render();
  }

  // The one-line summary arrives before the full report; show it right away.
  showPreview(tldr) {
    if (!this.busy || typeof tldr !== 'string' || !tldr.trim()) return;
    this.preview = tldr.trim();
    this.steps = [...this.steps.slice(-5), 'Completando o resumo…'];
    this.render();
  }

  setHolders(holders) {
    if (!holders || !Array.isArray(holders.topWallets)) return;
    this.holders = holders;
    this.render();
  }

  startDeep() {
    this.deep = { status: 'running', step: 'Começando a pesquisa completa…' };
    this.render();
  }

  addDeepStep(text) {
    if (!this.deepRunning()) return;
    this.deep = { ...this.deep, step: text };
    this.render();
  }

  deepFailed(message) {
    this.deep = { status: 'error', message };
    this.render();
  }

  deepRunning() {
    return this.deep?.status === 'running';
  }

  renderDeepStatus(result) {
    if (this.deepRunning()) {
      return el('div', { class: 'deep-status', role: 'status' }, [
        el('span', { class: 'spinner', 'aria-hidden': 'true' }),
        el('span', { text: `Pesquisa completa: ${this.deep.step}` }),
      ]);
    }
    if (this.deep?.status === 'error') {
      return el('div', { class: 'deep-error' }, [
        el('div', { class: 'alert', role: 'alert', text: `A pesquisa completa falhou: ${this.deep.message}` }),
        el('button', { class: 'btn btn-secondary', type: 'button', text: 'Tentar a pesquisa completa de novo', onClick: () => this.handlers.onDeep() }),
      ]);
    }
    if (result.mode === 'fast') {
      return el('button', { class: 'btn btn-secondary', type: 'button', text: 'Pesquisar a fundo (1 a 2 min)', onClick: () => this.handlers.onDeep() });
    }
    return null;
  }

  addStep(text) {
    if (!this.busy) return;
    this.steps = [...this.steps.slice(-5), text];
    this.render();
  }

  isVisible() {
    return this.host.isConnected;
  }

  showNoToken(url) {
    this.busy = false;
    this.minimized = false;
    this.setHeader({ name: 'Lore Finder', symbol: '', chain: null, imageUrl: null });
    this.renderBody = () => [
      el('p', { text: 'Não achei uma moeda nesta página. Abra uma moeda na Axiom ou na DexScreener e o painel aparece sozinho.' }),
      el('p', { text: 'Já está numa moeda? Então copie o endereço abaixo e mande para quem mantém a extensão:' }),
      el('p', { class: 'chip', text: url }),
      el('button', { class: 'btn', type: 'button', text: 'Fechar', onClick: () => this.hide() }),
    ];
    this.renderFooter = () => null;
    this.render();
  }

  showSetup() {
    this.busy = false;
    this.setHeader({ name: 'Lore Finder', symbol: '', chain: null, imageUrl: null });
    this.renderBody = () => [
      el('p', { text: 'Falta só colar a sua própria chave da API da Anthropic. Leva 1 minuto e o uso fica na sua conta.' }),
      el('button', { class: 'btn', type: 'button', text: 'Configurar agora', onClick: () => this.handlers.onOpenOptions() }),
    ];
    this.renderFooter = () => null;
    this.render();
  }

  showError(message) {
    this.busy = false;
    this.renderBody = () => [
      el('div', { class: 'alert', role: 'alert', text: message }),
      el('button', { class: 'btn', type: 'button', text: 'Tentar de novo', onClick: () => this.handlers.onRefresh() }),
    ];
    this.renderFooter = () => null;
    this.render();
  }

  showResult(result, fromCache) {
    this.busy = false;
    if (result.mode === 'deep') this.deep = null;
    if (result.holders) this.holders = result.holders;
    const { report, token, twitter, relatedTokens, usage, model, savedAt } = result;
    const bigAccounts = report.bigAccounts || [];
    const similarTokens = report.similarTokens || [];
    this.setHeader({
      name: token.name || 'Memecoin',
      symbol: token.symbol || '',
      chain: token.chain,
      imageUrl: token.imageUrl,
    });

    this.renderBody = () => {
      const blocks = [el('div', { class: 'tldr', text: report.tldr }), this.renderDeepStatus(result)];

      if (report.isDerivative) {
        blocks.push(el('div', { class: 'alert', text: `Derivada / cópia de: ${report.derivativeOf || 'outra narrativa já tokenizada'}` }));
      }
      if (report.lore) blocks.push(section('A lore', paragraphs(report.lore)));
      if (report.origin) blocks.push(section('Origem', el('p', { text: report.origin })));
      if (this.holders) blocks.push(renderHolders(this.holders));
      if (report.keyFigures.length) {
        blocks.push(section('Quem está envolvido', el('ul', { class: 'figures' }, report.keyFigures.map(renderFigure))));
      }
      if (bigAccounts.length) {
        blocks.push(section('Contas grandes no X', el('ul', { class: 'figures' }, bigAccounts.map(renderBigAccount))));
      }
      if (similarTokens.length) {
        blocks.push(section('Moedas com ideia parecida', el('ul', { class: 'figures' }, similarTokens.map(renderSimilarToken))));
      }
      if (report.redFlags.length) {
        blocks.push(section('Red flags', el('ul', { class: 'flags' }, report.redFlags.map((f) => el('li', { text: f })))));
      }
      if (twitter.length) {
        blocks.push(section('X / Twitter anexado', el('ul', {}, twitter.map((t) =>
          el('li', {}, [safeLink(t.url, t.handle ? `@${t.handle}` : t.kind === 'community' ? 'Comunidade no X' : 'Tweet da lore')]),
        ))));
      }
      if (relatedTokens.length) {
        blocks.push(section('Mesmo nome em outras moedas', el('ul', { class: 'related' }, relatedTokens.map((t) =>
          el('li', {}, [
            safeLink(t.url, `$${t.symbol} · ${CHAIN_LABELS[t.chain] || t.chain}`),
            el('small', { text: [formatUsd(t.marketCap), formatDate(t.pairCreatedAt)].filter(Boolean).join(' · ') }),
          ]),
        ))));
      }
      if (report.sources.length) {
        blocks.push(section('Fontes', el('ul', {}, report.sources.map((s) => el('li', {}, [safeLink(s.url, s.title)])))));
      }
      return blocks.filter(Boolean);
    };

    const tokens = usage ? `${Math.round((usage.inputTokens + usage.outputTokens) / 1000)}k tokens` : null;
    const when = savedAt ? timeAgo(savedAt) : 'agora';
    this.renderFooter = () => el('div', { class: 'footer', text: [result.mode === 'fast' ? 'Resumo rápido' : 'Pesquisa completa', fromCache ? `do cache, ${when}` : null, model, tokens, `v${chrome.runtime.getManifest().version}`].filter(Boolean).join(' · ') });
    this.render();
  }
}
