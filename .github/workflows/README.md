# CI/CD do Nutria

Dois workflows em `.github/workflows/`:

| Arquivo | Quando roda | O que faz |
|---|---|---|
| `ci.yml` | PR para `Develop_Teste` ou `main`, e push nessas branches | `npm ci`, `npm run lint` e `npm run check` (compila o bundle Android) |
| `eas-build.yml` | Manual, ou push na `main` que mexa em `Nutria/NutriaApp/**` | Enfileira um build no EAS (Expo) e mostra o link no resumo da execução |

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

## Perfis (`eas.json`)

- `development`: build com dev client (para push, deep links etc. no aparelho). Só
  precisa ser refeito quando muda uma dependência nativa.
- `preview`: APK de teste com o app completo (é o que o push na `main` gera).
- `apk`: APK avulso. `production`: build de loja (incrementa a versão sozinho).

## Observações

- O build **não roda a cada merge na `Develop_Teste` de propósito**: o plano gratuito da
  Expo limita a quantidade de builds por mês. Para mudar, adicione `Develop_Teste` em
  `on.push.branches` do `eas-build.yml`.
- Recomendado: em *Settings → Branches*, exigir o check **CI / Lint e build do bundle**
  para mergear na `Develop_Teste` e na `main`.
- O CI roda em Linux, que diferencia maiúsculas e minúsculas nos nomes de arquivo
  (`Foo.js` ≠ `foo.js`). No Windows isso passa despercebido; se o CI acusar
  "Unable to resolve module", confira a caixa do nome no import.
