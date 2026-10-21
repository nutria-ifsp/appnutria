# Links de posts compartilhados

O app gera links assim: `https://nutria-ifsp.github.io/website/post/{id}`.
Este diretório **não faz parte do build do app**: os arquivos daqui precisam ser copiados
para o repositório **`nutria-ifsp/website`** (o que publica `nutria-ifsp.github.io/website/`).

## Como o link funciona

| Situação | O que acontece |
|---|---|
| App instalado (build nova) | O Android abre o link direto no Nutria (ou pergunta "abrir com Nutria / Chrome", até a verificação abaixo estar feita). |
| App instalado, mas o link abriu no navegador | A página `404.html` tenta abrir o app (`intent://` no Android, `nutria://post/{id}` nos outros). |
| Sem o app | A mesma página espera ~2,5 s e leva para `https://nutria-ifsp.github.io/website/`. |

## O que precisa estar no ar

### 1. `404.html` no repositório `website` (obrigatório)

Como o GitHub Pages só serve arquivos estáticos, `/website/post/123` não existe como arquivo e
cai no `404.html` da raiz do repositório. É ele que decide entre abrir o app e levar ao site.

1. Copie `404.html` para a **raiz** do repositório `nutria-ifsp/website`.
2. **Confira se já existe um `404.html` lá**: se sim, mescle (este arquivo assume ser o único
   tratamento de 404 do site).
3. Commit e push. O GitHub Pages aplica sozinho.

Sem esse arquivo publicado, o link compartilhado mostra a página de erro do GitHub e nada abre o app.

### 2. Build nova do app (obrigatório)

O `app.json` ganhou um *intent filter* para `https://nutria-ifsp.github.io/website/post`. Mudança
de configuração nativa: só vale em uma **build nova** (não chega por reload nem por Expo Go).

### 3. Link verificado, sem pergunta (opcional, depois)

Para o Android abrir o app direto, sem a pergunta "abrir com...", o domínio precisa publicar
`https://nutria-ifsp.github.io/.well-known/assetlinks.json` (veja `assetlinks.json` aqui). Como
`nutria-ifsp.github.io` é o domínio do GitHub, isso exige o repositório de site da organização,
**`nutria-ifsp/nutria-ifsp.github.io`**, com o arquivo em `.well-known/assetlinks.json` e um
arquivo `.nojekyll` na raiz (sem ele o GitHub Pages ignora pastas que começam com ponto).
O `sha256_cert_fingerprints` é o da assinatura da build (`eas credentials`, perfil Android).
Com um domínio próprio do Nutria isso fica mais simples; aí troque `SHARE_BASE_URL` em
`src/utils/shareLinks.js`, o host no `app.json` e o prefixo em `App.js`.

## Teste

- Sem o app instalado: abra `https://nutria-ifsp.github.io/website/post/qualquer-id` no celular.
  Depois de ~2,5 s deve ir para `https://nutria-ifsp.github.io/website/`.
- Com a build nova instalada: o mesmo link deve abrir o Nutria no post (não funciona no Expo Go).
- Pelo adb: `adb shell am start -a android.intent.action.VIEW -d "nutria://post/123"`.
