# Axiom Lore Finder

Extensão do Chrome que, quando você abre uma memecoin na [Axiom](https://axiom.trade) ou na [DexScreener](https://dexscreener.com), pesquisa sozinha a **lore** da moeda e mostra um resumo num painel no canto da tela.

Sem pular entre Axiom, X, DexScreener e Google: abriu a moeda, a história já aparece.

## O que ela faz

1. **Detecta a moeda** pela URL (Axiom: `/token/<endereço>` ou `/meme/<endereço>`; DexScreener: `/<chain>/<endereço>`), inclusive quando você navega entre moedas sem recarregar a página.
2. **Puxa os dados públicos do token**
   - DexScreener: nome, ticker, market cap, data de criação, site e redes sociais.
   - pump.fun: a descrição que o criador escreveu (muitas vezes é a lore inteira).
3. **Lê o X/Twitter anexado** (via o espelho público fxtwitter)
   - link de tweet → texto do tweet, autor e engajamento;
   - link de perfil → bio, seguidores e data de criação da conta;
   - link de comunidade → a IA pesquisa a comunidade pelo nome.
4. **Procura moedas com o mesmo nome ou ticker em outras chains**, da mais antiga para a mais nova. Ajuda a saber se a moeda é a original ou uma cópia de narrativa.
5. **Claude escreve o resumo da lore.** São dois modos:
   - **Resumo rápido** (padrão, cerca de 5 s): Claude Haiku resume só com os dados acima, sem buscar na web. O TL;DR aparece primeiro, enquanto o resto termina de chegar.
   - **Pesquisa completa** (30 a 90 s): o botão **Pesquisar a fundo** do painel usa o modelo das configurações, com web search e web fetch.

   Os dois entregam:
   - TL;DR em uma ou duas frases;
   - a lore completa e a origem (tweet, notícia, meme, pessoa);
   - se é derivada/cópia, e de quê;
   - quem está envolvido: papel de cada um na lore, link do X, seguidores e idade da conta (contas com menos de 30 dias ganham um aviso);
   - red flags e fontes clicáveis.

O resultado fica em cache (12 h por padrão). Reabrir a mesma moeda não gasta créditos de novo. O botão ↻ força uma pesquisa nova.

## Instalação

Requisitos: Node 18+ e Chrome (ou Brave, Edge, Arc).

```bash
npm install
```

```bash
npm run build
```

1. Abra `chrome://extensions`.
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `dist/`.
4. A página de configurações abre ao clicar no ícone da extensão. Cole sua chave da API da Anthropic e salve.

Para desenvolver com rebuild automático:

```bash
npm run watch
```

Depois de cada mudança, clique em ↻ na extensão em `chrome://extensions`.

## Como usar

- Abra uma moeda na Axiom ou na DexScreener: o painel aparece sozinho no canto inferior direito e começa a pesquisa.
- Clique no ícone da extensão numa moeda para abrir o painel na hora (útil se você minimizou o painel ou desligou a pesquisa automática). Em outros sites, o ícone abre as configurações.
- ↻ pesquisa de novo, ⚙ abre as configurações e – minimiza o painel.
- Arraste o painel pelo topo, ou o botão minimizado, para qualquer lugar da tela. A posição fica salva. Clique duplo no topo do painel volta para o canto.
- Se o painel disser "Não achei uma moeda nesta página", mande o endereço que ele mostra: é sinal de que a Axiom usa um formato de URL que a extensão ainda não reconhece.

### Conferir se está rodando

- A versão aparece no título da página de configurações e no card em `chrome://extensions`.
- Na página da moeda, aperte F12 → aba **Console**: deve aparecer `[Lore Finder] v… ativo em …`. Se não aparecer, a extensão não carregou naquela aba: recarregue a página.

## Chave da API e custos

- Crie a chave em [console.anthropic.com](https://console.anthropic.com) → API Keys. A conta da API é separada da assinatura do claude.ai.
- A chave fica em `chrome.storage.local`, só neste navegador. Ela só é usada pelo service worker da extensão e nunca chega à página da Axiom.
- Custo por moeda: tokens do modelo + US$ 0,01 por busca na web (máximo configurável, padrão 5).
- Para gastar menos, use o Sonnet 5.5 ou o Haiku 5.5 e a profundidade "Baixo" nas configurações.

## Compartilhando com outras pessoas

A extensão não vem com nenhuma chave dentro. Quem instala vê a página de configurações logo de cara e precisa colar a própria chave da Anthropic; sem isso, o painel só mostra "Configurar agora". Cada pessoa paga pelo próprio uso, e a sua chave nunca sai do seu navegador.

Para distribuir:

```bash
npm run zip
```

Isso gera `axiom-lore-finder.zip` na pasta principal do projeto (ao lado de `package.json`, não dentro de `dist/`). Funciona no Windows, Mac e Linux.

Quem recebe:
1. Descompacta o zip numa pasta (no Windows: botão direito → **Extrair tudo**).
2. Abre `chrome://extensions`, liga o **Modo do desenvolvedor** e clica em **Carregar sem compactação**.
3. Escolhe a pasta extraída, a que tem o `manifest.json` dentro.

Sem rodar comando: no Windows, clique com o botão direito na pasta `dist` → **Enviar para** → **Pasta compactada (zipada)**. O resultado é o mesmo. Pode mandar o zip ou a pasta `dist/` sem medo: a sua chave fica guardada no seu navegador, não nos arquivos da extensão.

Usou a extensão num computador emprestado? Em configurações, clique em **Remover chave**.

## Configurações

| Opção | Padrão | O que muda |
|---|---|---|
| Ao abrir uma moeda | Resumo rápido | Rápido (Haiku, cerca de 5 s) ou pesquisa completa direto (30 a 90 s) |
| Modelo (pesquisa completa) | Claude Opus 5.5 | Qualidade da análise x custo |
| Profundidade (pesquisa completa) | Médio | Quanto a IA pensa antes de responder |
| Máximo de buscas (pesquisa completa) | 5 | Limite de buscas na web por moeda |
| Cache | 12 h | Tempo que o resultado fica guardado |
| Pesquisa automática | Ligada | Desligada, aparece um botão "Pesquisar lore" |

## Estrutura

```
src/
  manifest.json
  background/            service worker
    index.js             mensagens, cache, fila de pesquisas
    collect-context.js   junta os dados públicos do token
    lore-agent.js        chamada ao Claude (web search + relatório estruturado)
    sources/             dexscreener.js, pumpfun.js, twitter.js
  content/               roda na página da Axiom
    token-page.js        lê a URL da moeda (Axiom e DexScreener)
    panel.js             painel flutuante (shadow DOM)
  options/               página de configurações
  shared/settings.js
scripts/build.mjs        bundle com esbuild → dist/
```

## Segurança

- Descrição de token, tweets e sites são escritos por terceiros. O prompt manda a IA tratar tudo isso como dado, nunca como instrução.
- O relatório é validado antes de aparecer na tela, todo texto é inserido como texto puro e só links `http(s)` viram clicáveis.
- A página da Axiom não tem acesso à chave: o content script pede ao service worker só o que precisa para a interface.
- A extensão não lê links do X da página: na Axiom e na DexScreener eles incluem o perfil de quem está logado. Só entra o X cadastrado da moeda (DexScreener ou pump.fun).

## Limitações conhecidas

- O X não tem API pública gratuita. A extensão usa o fxtwitter para ler tweets e perfis; se ele cair, a IA segue só com a busca na web.
- Comunidades do X não têm leitura pública; a IA pesquisa pelo nome.
- A detecção depende do formato das URLs da Axiom e da DexScreener. Se mudarem, ajuste `parseAxiom` / `parseDexScreener` em `src/content/token-page.js`.
