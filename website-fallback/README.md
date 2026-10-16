# Página de fallback do link de posts compartilhados

Este arquivo não é usado pelo app em si — ele precisa ser copiado pro
repositório **`nutria-ifsp/website`** (o que publica `nutria-ifsp.github.io/website/`),
não faz parte do build do app React Native.

## O que é e por que um 404.html

O app gera links assim: `https://nutria-ifsp.github.io/website/post/{id}`.

Como o GitHub Pages só serve arquivos estáticos, uma URL com um `id` dinâmico
no caminho (`/post/123`, `/post/456`...) não existe como arquivo de verdade —
então o GitHub Pages cai no `404.html` da raiz do repositório. É esse arquivo
que lê o `id` da URL (via JS, `location.pathname`) e decide o que fazer:

1. Tenta abrir `nutria://post/{id}` (deep link do app)
2. Se a aba continuar em foco depois de ~1,8s (sinal de que não tinha app
   instalado pra responder o deep link), mostra a tela "Baixe o Nutria"

## Como aplicar

1. Copie `404.html` pra **raiz** do repositório `nutria-ifsp/website`
2. **Confira se já existe um `404.html` lá** — se sim, precisa mesclar com o
   que já existe em vez de sobrescrever (esse aqui assume que é o único
   handler de 404 do site)
3. Commit + push — o GitHub Pages aplica automaticamente, sem build

## Teste

- Com o app instalado (build nativa/dev client — não funciona via Expo Go):
  abra `https://nutria-ifsp.github.io/website/post/qualquer-id` no navegador
  do celular → deve abrir o Nutria direto no post
- Sem o app instalado: mesma URL deve, depois de ~2s, mostrar a tela
  "Baixe o Nutria"

## Quando tiverem domínio próprio

Troque `SHARE_BASE_URL` em `src/utils/shareLinks.js` (no repo do app) pelo
domínio novo, e aí vale migrar de custom scheme pra Universal Links/App Links
de verdade — precisa publicar `apple-app-site-association` (iOS) e
`assetlinks.json` (Android) nesse domínio. Esse 404.html continua servindo
como fallback pra quem não tem o app, mesmo depois da migração.
