#!/usr/bin/env bash
# Cria (ou atualiza) uma Release no GitHub com o APK de cada build Android do EAS.
#
# Uso:   create-release.sh <arquivo.json>
#   O JSON vem de `eas build --json` (lista) ou de `eas build:view <id> --json` (objeto).
# Precisa de: jq, curl, gh, e no ambiente GH_TOKEN e GH_REPO ("dono/repo").
#
# Para cada build ANDROID com status FINISHED:
#   - baixa o APK e o anexa à release `v<versão>-build<número>`;
#   - se a release já existe (ex.: reexecução), só troca o APK;
#   - o texto da release traz versão, build, commit e link da Expo, e o GitHub
#     acrescenta a lista de PRs mergeados desde a release anterior.
set -euo pipefail

json_file="${1:?uso: create-release.sh <arquivo.json>}"
: "${GH_REPO:?GH_REPO não definido}"
summary="${GITHUB_STEP_SUMMARY:-/dev/null}"

# Normaliza lista/objeto em uma linha de JSON por build Android
while read -r build; do
  id=$(jq -r '.id' <<<"$build")
  status=$(jq -r '.status' <<<"$build")
  if [ "$status" != "FINISHED" ]; then
    echo "::warning::Build $id está com status $status (não FINISHED): release ignorada."
    continue
  fi

  version=$(jq -r '.appVersion' <<<"$build")
  number=$(jq -r '.appBuildVersion' <<<"$build")
  sha=$(jq -r '.gitCommitHash' <<<"$build")
  profile=$(jq -r '.buildProfile' <<<"$build")
  apk_url=$(jq -r '.artifacts.buildUrl // empty' <<<"$build")
  owner=$(jq -r '.app.ownerAccount.name' <<<"$build")
  slug=$(jq -r '.app.slug' <<<"$build")
  expo_page="https://expo.dev/accounts/${owner}/projects/${slug}/builds/${id}"

  if [ -z "$apk_url" ]; then
    echo "::warning::Build $id não tem APK nos artefatos: release ignorada."
    continue
  fi

  tag="v${version}-build${number}"
  file="nutria-${version}-build${number}.apk"
  echo "Baixando o APK do build $id → $file"
  curl -fsSL "$apk_url" -o "$file"

  if gh release view "$tag" >/dev/null 2>&1; then
    echo "Release $tag já existe: atualizando o APK."
    gh release upload "$tag" "$file" --clobber
  else
    notes="**Versão:** ${version} · **Build:** ${number} · **Perfil:** ${profile}
**Commit:** \`${sha}\`
[Ver o build na Expo](${expo_page})

**Como instalar:** baixe o \`.apk\` abaixo no celular Android e abra o arquivo (pode ser preciso permitir \"instalar apps desconhecidos\")."

    flags=(--target "$sha" --title "Nutria v${version} (build ${number})" --notes "$notes" --generate-notes)
    # Só builds de produção contam como release "final"; os demais são pré-lançamentos
    [ "$profile" = "production" ] || flags+=(--prerelease)
    gh release create "$tag" "$file" "${flags[@]}"
  fi

  release_url=$(gh release view "$tag" --json url --jq .url)
  echo "- Release: ${release_url}" >> "$summary"
  rm -f "$file"
done < <(jq -c 'if type == "array" then .[] else . end | select(.platform == "ANDROID")' "$json_file")
