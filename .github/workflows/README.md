# CI/CD do Nutria

Três workflows em `.github/workflows/`:

| Arquivo | Quando roda | O que faz |
|---|---|---|
| `ci.yml` | PR para `Develop_Teste` ou `main`, e push nessas branches | `npm ci`, `npm run lint` e `npm run check` (compila o bundle Android) |
| `eas-build.yml` | Manual, ou push na `main` que mexa em `Nutria/NutriaApp/**` | Gera o build no EAS (Expo), espera terminar e publica o APK como **Release** do GitHub |
| `release-from-build.yml` | Manual | Cria a Release de um build do EAS que já existe, a partir do id dele |

O script que cria as Releases fica em `.github/scripts/create-release.sh`.

## Rodar as mesmas verificações localmente

```bash
cd Nutria/NutriaApp
npm run lint     # erros bloqueiam o CI; avisos (warnings) não
npm run check    # expo export --platform android (compila o app inteiro)
```

## Configurar o EAS Build (uma vez só)

1. **Token da Expo.** No [expo.dev](https://expo.dev), com a conta dona do projeto
   (`owner` no `app.json`: `alicfb`; o username precisa ser igual ao da conta, confira com
   `npx eas-cli whoami`): *Account settings → Access tokens → Create token*.
2. **Secret no GitHub.** No repositório: *Settings → Secrets and variables → Actions →
   New repository secret*, nome `EXPO_TOKEN`, valor = o token.
3. **Credenciais do Android.** O build roda sem interação, então a keystore precisa
   existir no EAS antes. Se ainda não gerou, rode uma vez no seu computador
   `eas build --platform android --profile preview` e aceite criar a keystore.
4. **iOS** só funciona com conta Apple Developer paga; sem ela, use apenas `android`.

## Versões e Releases dos APKs

Cada build tem dois números:

- **Versão** (`1.0.0`, `1.1.0`...): campo `version` do `app.json`. Sobe **à mão**, no PR da
  `Develop_Teste` para a `main` (ex.: `1.1.0` quando há funcionalidade nova, `1.0.1` para
  correções). Quem esquece de subir gera builds com a mesma versão, o que não quebra nada:
  o número do build diferencia.
- **Número do build** (1, 2, 3...): sobe **sozinho** a cada build do perfil `preview`
  (`autoIncrement` no `eas.json`; o contador fica no EAS). É o `versionCode` do Android, e o
  Android só deixa instalar um APK por cima de outro se o número for maior ou igual.

Os dois aparecem em **Configurações → Sobre** no app (`v1.0.0 (build 12)`; no Expo Go
aparece só a versão). Peça esse texto a quem reportar um bug.

**Onde baixar os APKs:** aba **Releases** do repositório. Cada release se chama
`Nutria v1.0.0 (build 12)`, tem a tag `v1.0.0-build12`, o APK `nutria-1.0.0-build12.apk`, o
commit, o link do build na Expo e a lista de PRs mergeados desde a release anterior. A mais
recente é a última versão. Só quem tem acesso ao repositório (privado) vê e baixa.
Para instalar, abra o APK no celular Android (pode ser preciso permitir "instalar apps de
fontes desconhecidas").

**Se o job do GitHub estourar o tempo** (build preso na fila da Expo), o build continua lá.
Quando terminar, rode *Actions → Release de um build → Run workflow* com o id do build (o
trecho final da URL `expo.dev/.../builds/<ID>`). O mesmo serve para guardar um build antigo
no histórico, enquanto o APK ainda não tiver expirado na Expo (cerca de 2 semanas).

## Perfis (`eas.json`)

- `development`: build com dev client (para push, deep links etc. no aparelho). Só
  precisa ser refeito quando muda uma dependência nativa.
- `preview`: APK de teste com o app completo (é o que o push na `main` gera). Incrementa o
  número do build sozinho. Gera uma Release marcada como pré-lançamento.
- `apk`: APK avulso. `production`: build de loja (incrementa a versão sozinho); a Release dele
  não é marcada como pré-lançamento.

## Observações

- O build **não roda a cada merge na `Develop_Teste` de propósito**: o plano gratuito da
  Expo limita a quantidade de builds por mês (cerca de 15 no Android).
- O workflow de build **espera o build terminar**, então gasta minutos do GitHub Actions
  enquanto o build está na fila da Expo (no plano gratuito a fila pode passar de 90 minutos).
  Como o build roda só de vez em quando, deve caber na cota mensal do GitHub.
- O CI roda em Linux, que diferencia maiúsculas e minúsculas nos nomes de arquivo
  (`Foo.js` ≠ `foo.js`). No Windows isso passa despercebido; se o CI acusar
  "Unable to resolve module", confira a caixa do nome no import.
