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
5. **Mostra a concentração do supply** (só moedas de Solana), com dados da API pública do [Rugcheck](https://rugcheck.xyz), sem chave:
   - % das 10 maiores carteiras e % na pool ou bonding curve, sem contar pools como holders;
   - as 5 maiores carteiras, com link para o Solscan;
   - grupos de carteiras ligadas entre si, como os grupos do mapa da Bubblemaps;
   - alertas: carteira com 5% ou mais, top 10 com 30% ou mais, grupo ligado com 5% ou mais, criador ainda segurando moedas, mint ou freeze authority ativas;
   - links para o mapa na Bubblemaps e para o relatório no Rugcheck.
6. **Claude escreve a lore em duas etapas**, uma depois da outra:
   - **Resumo rápido** (cerca de 5 s): o Claude Haiku resume só com os dados acima, sem buscar na web. O TL;DR aparece primeiro, enquanto o resto termina de chegar.
   - **Pesquisa completa** (1 a 2 min): começa sozinha logo depois, sem apagar o resumo da tela. Ela usa o modelo das configurações, com busca na web, e no fim troca o resumo pelo resultado completo.

   O resumo rápido entrega:
   - TL;DR em uma ou duas frases;
   - a lore e a origem (tweet, notícia, meme, pessoa);
   - se é derivada/cópia, e de quê;
   - quem está envolvido: papel de cada um na lore, link do X, seguidores e idade da conta (contas com menos de 30 dias ganham um aviso);
   - red flags e fontes clicáveis.

   A pesquisa completa entrega tudo isso e mais:
   - **contas grandes do X** que postaram sobre a moeda: a IA busca o ticker, o nome e o contrato na web, e a extensão confere cada post no fxtwitter (autor, seguidores, data, curtidas, views). Post não conferido aparece marcado;
   - **moedas com ideia parecida**, mesmo com outro nome: a IA busca palavras-chave do conceito na DexScreener e explica o que cada uma tem em comum. Só entram moedas que a busca devolveu de verdade, com market cap e data.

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

- Abra uma moeda na Axiom ou na DexScreener: o painel aparece sozinho no canto inferior direito, mostra o resumo rápido e depois a pesquisa completa. Enquanto ela roda, uma faixa tracejada mostra o que a IA está fazendo.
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
- Custo por moeda: o resumo rápido no Haiku custa pouco. A pesquisa completa automática gasta bem mais: tokens do modelo das configurações + US$ 0,01 por busca na web (máximo configurável, padrão 5).
- Para gastar menos: em "Ao abrir uma moeda", escolha "Só o resumo rápido" (a pesquisa completa fica no botão), ou use o Sonnet 5.5 ou o Haiku 5.5 e a profundidade "Baixo".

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
| Ao abrir uma moeda | Resumo rápido e depois a pesquisa completa | Também dá para escolher só o resumo rápido (pesquisa completa no botão) ou só a pesquisa completa |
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
    lore-agent.js        chamadas ao Claude (resumo rápido e pesquisa completa)
    research-tools.js    ferramentas da pesquisa completa (posts do X, busca de moedas) e checagem do resultado
    sources/             dexscreener.js, pumpfun.js, twitter.js, rugcheck.js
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
- O X não tem busca gratuita de posts: as contas grandes vêm do que a busca na web encontrar. Posts recentes demais ou de contas pequenas podem não aparecer.
- Holders só para moedas de Solana, e só se o Rugcheck tiver a moeda. A rede pública da Solana bloqueia a consulta de maiores holders, por isso a extensão usa o Rugcheck.
- A detecção depende do formato das URLs da Axiom e da DexScreener. Se mudarem, ajuste `parseAxiom` / `parseDexScreener` em `src/content/token-page.js`.
