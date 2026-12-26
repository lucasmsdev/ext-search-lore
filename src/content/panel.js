import { PANEL_CSS } from './panel-styles.js';

const CATEGORY_LABELS = {
  celebrity: 'Celebridade',
  political: 'Política',
  animal: 'Animal',
  ai_tech: 'IA / Tech',
  news_event: 'Notícia / Evento',
  internet_meme: 'Meme da internet',
  community_cult: 'Comunidade / Cult',
  derivative: 'Derivada',
  other: 'Outro',
  unknown: 'Indefinida',
};
const LEVEL_LABELS = { weak: 'Fraca', low: 'Baixa', medium: 'Média', strong: 'Forte', high: 'Alta' };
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
    this.header = { name: 'Carregando…', symbol: '', chain: null, imageUrl: null };
    this.renderBody = () => [];
    this.renderFooter = () => null;
    this.ready = chrome.storage.local.get(UI_STATE_KEY).then((stored) => {
      this.minimized = Boolean(stored[UI_STATE_KEY]?.minimized);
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
    chrome.storage.local.set({ [UI_STATE_KEY]: { minimized } });
    this.render();
  }

  render() {
    this.wantsVisible = true;
    this.mount();
    this.root.replaceChildren(this.minimized ? this.renderPill() : this.renderPanel());
  }

  renderPill() {
    const label = this.header.symbol ? `Lore de $${this.header.symbol}` : 'Lore';
    return el('button', { class: 'pill', type: 'button', 'aria-label': 'Abrir painel da lore', onClick: () => this.setMinimized(false) }, [
      el('span', { class: this.busy ? 'dot busy' : 'dot' }),
      el('span', { text: label }),
    ]);
  }

  renderPanel() {
    const { name, symbol, chain, imageUrl } = this.header;
    const subtitle = [symbol && `$${symbol}`, CHAIN_LABELS[chain] || chain].filter(Boolean).join(' · ');
    const header = el('div', { class: 'header' }, [
      this.renderAvatar(imageUrl, name),
      el('div', { class: 'title' }, [el('strong', { text: name }), el('span', { text: subtitle })]),
      el('button', { class: 'icon-btn', type: 'button', title: 'Pesquisar de novo', 'aria-label': 'Pesquisar de novo', text: '↻', onClick: () => this.handlers.onRefresh() }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Configurações', 'aria-label': 'Configurações', text: '⚙', onClick: () => this.handlers.onOpenOptions() }),
      el('button', { class: 'icon-btn', type: 'button', title: 'Minimizar', 'aria-label': 'Minimizar', text: '–', onClick: () => this.setMinimized(true) }),
    ]);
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
    this.steps = ['Começando…'];
    this.setHeader({ name: page.titleHint?.symbol ? `$${page.titleHint.symbol}` : 'Pesquisando…', symbol: page.titleHint?.symbol || '', chain: page.chain, imageUrl: null });
    this.renderBody = () => [
      el('ul', { class: 'steps' }, this.steps.map((step, i) =>
        el('li', {}, i === this.steps.length - 1 ? [el('span', { class: 'spinner', 'aria-hidden': 'true' }), step] : [step]),
      )),
    ];
    this.renderFooter = () => null;
    this.render();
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
    const { report, token, twitter, relatedTokens, usage, model, savedAt } = result;
    this.setHeader({
      name: token.name || 'Memecoin',
      symbol: token.symbol || '',
      chain: token.chain,
      imageUrl: token.imageUrl,
    });

    this.renderBody = () => {
      const blocks = [el('div', { class: 'tldr', text: report.tldr })];

      blocks.push(el('div', { class: 'chips' }, [
        el('span', { class: 'chip' }, ['Tipo: ', el('b', { text: CATEGORY_LABELS[report.category] })]),
        el('span', { class: 'chip' }, ['Narrativa: ', el('b', { text: LEVEL_LABELS[report.narrativeStrength] })]),
        el('span', { class: 'chip' }, ['Confiança: ', el('b', { text: LEVEL_LABELS[report.confidence] })]),
        formatUsd(token.marketCap) && el('span', { class: 'chip' }, ['MC: ', el('b', { text: formatUsd(token.marketCap) })]),
      ]));

      if (result.mode === 'fast') {
        blocks.push(el('button', {
          class: 'btn btn-secondary',
          type: 'button',
          text: 'Pesquisar a fundo (30 a 90 s)',
          onClick: () => this.handlers.onDeep(),
        }));
      }

      if (report.isDerivative) {
        blocks.push(el('div', { class: 'alert', text: `Derivada / cópia de: ${report.derivativeOf || 'outra narrativa já tokenizada'}` }));
      }
      if (report.lore) blocks.push(section('A lore', paragraphs(report.lore)));
      if (report.origin) blocks.push(section('Origem', el('p', { text: report.origin })));
      if (report.keyFigures.length) {
        blocks.push(section('Quem está envolvido', el('div', { class: 'chips' }, report.keyFigures.map((f) => el('span', { class: 'chip', text: f })))));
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
      return blocks;
    };

    const tokens = usage ? `${Math.round((usage.inputTokens + usage.outputTokens) / 1000)}k tokens` : null;
    const when = savedAt ? timeAgo(savedAt) : 'agora';
    this.renderFooter = () => el('div', { class: 'footer', text: [result.mode === 'fast' ? 'Resumo rápido' : 'Pesquisa completa', fromCache ? `do cache, ${when}` : null, model, tokens].filter(Boolean).join(' · ') });
    this.render();
  }
}
