# Push notifications — scripts de backend

Estes arquivos não são aplicados automaticamente — é preciso colar/deployar
manualmente no projeto Supabase (`egoceniricvxorzeqihu`).

## Passo a passo

### 1. Deployar as duas Edge Functions primeiro

No dashboard: **Edge Functions → Create a new function**.

- `send-push-notification` → cole o conteúdo de `functions/send-push-notification/index.ts`
- `streak-reminder` → cole o conteúdo de `functions/streak-reminder/index.ts`

**As duas precisam ser deployadas com "Verify JWT" DESLIGADO** (opção na tela
de criação da function no dashboard, ou `--no-verify-jwt` via CLI) — elas são
chamadas pelo `pg_net` direto do banco (trigger/cron), sem token de usuário:

```
npx supabase login
npx supabase functions deploy send-push-notification --project-ref egoceniricvxorzeqihu --no-verify-jwt
npx supabase functions deploy streak-reminder --project-ref egoceniricvxorzeqihu --no-verify-jwt
```

(rodando dentro da pasta `supabase/`)

### 2. Rodar a primeira migration

Só depois do passo 1. No [SQL Editor do Supabase](https://supabase.com/dashboard/project/egoceniricvxorzeqihu/sql/new),
cole e rode o conteúdo de `migrations/0001_push_notifications_setup.sql`.

Isso adiciona as colunas `push_token` e `notification_prefs` ao `profiles`,
habilita a extensão `pg_net` e cria 4 triggers (likes, comments, follows,
group_messages) que chamam `send-push-notification` via HTTP a cada insert.

Os avisos vermelhos que o editor mostrar nesse arquivo são só o linter de SQL
do VS Code assumindo dialeto T-SQL — o arquivo é Postgres válido, só rodar no
SQL Editor do Supabase mesmo.

### 3. Rodar a segunda migration (agendamento do lembrete diário)

Rode `migrations/0002_streak_reminder_cron.sql` no SQL Editor. Isso habilita
`pg_cron`/`pg_net` e agenda `streak-reminder` pra rodar todo dia às 20h UTC
(17h em Brasília).

### 4. Testar

- Curta um post de outro usuário com o app aberto em dois devices/contas →
  o dono do post deve receber o push.
- Pra testar o lembrete de streak sem esperar o cron, pode invocar a function
  manualmente pelo dashboard (**Edge Functions → streak-reminder → Invoke**).
- Pra depurar, **Edge Functions → send-push-notification → Logs** mostra cada
  chamada recebida do trigger.

## Observação sobre o app (client)

Push remoto **não funciona no Expo Go** a partir do SDK 53 no Android — é
preciso gerar um development build (`eas build --profile development
--platform android`, perfil já existe no `eas.json`) pra testar de ponta a
ponta no celular/emulador.

## Carrossel de fotos nos posts

Rode `migrations/0003_post_image_urls.sql` no SQL Editor. Ela adiciona a coluna
`posts.image_urls text[]` (lista de fotos de posts com 2+ imagens). `image_url`
continua sendo a capa, então posts antigos e de uma foto não mudam.

## Menções (@usuario)

Menções são só texto (`@username` em legendas e comentários) — não há tabela
nova. Para as notificações push de menção:

1. Redeploye a Edge Function `send-push-notification` com o código atualizado
   (ela agora trata `posts` e as menções em `comments`).
2. Rode `migrations/0004_mentions_push.sql` no SQL Editor (cria a trigger de
   INSERT em `posts`).

A preferência "Menções" em Configurações grava `notification_prefs.mentions`
(ativada por padrão).

## Curtidas em comentários

1. Rode `migrations/0005_comment_likes.sql` no SQL Editor (cria a tabela
   `comment_likes` com RLS e a trigger de push).
2. Redeploye a Edge Function `send-push-notification` (agora trata
   `comment_likes` e avisa o autor do comentário; usa a preferência "Curtidas").

## Tela de notificações

As notificações passam a ser gravadas na tabela `notifications` (além do push):

1. Rode `migrations/0006_notifications.sql` no SQL Editor (tabela, RLS e
   realtime).
2. Redeploye a Edge Function `send-push-notification` (agora grava o registro
   antes de enviar o push; tipo desligado em `notification_prefs` não gera nada,
   e quem não tem `push_token` ainda recebe o item na lista).

Curtidas em post/comentário e novo seguidor repetidos (curtir → descurtir →
curtir) não geram uma notificação nova se a anterior ainda existe.

## Tipos de refeição e hashtags

Rode `migrations/0007_meal_types_hashtags.sql` no SQL Editor. Ela:

- adiciona `posts.meal_type` (café da manhã, almoço, lanche, jantar ou outro; opcional);
- cria a tabela `post_hashtags`, mantida por uma trigger a partir da **legenda** (inserir ou
  editar a legenda reescreve as hashtags do post; as de comentários são só tocáveis no app);
- monta as hashtags dos posts que já existem;
- cria a função `search_hashtags(prefix, max_results)`, usada pelo autocomplete ao digitar
  `#` e pela aba Hashtags da busca.

O app novo grava `meal_type` ao publicar: **rode a migration antes** de usar o app dessa versão,
senão publicar falha com "column meal_type does not exist".

## Respostas em comentários

1. Rode `migrations/0008_comment_replies.sql` no SQL Editor: adiciona `comments.parent_id`
   (raiz da thread, `ON DELETE CASCADE`) e `comments.reply_to_user_id` (quem foi respondido),
   uma trigger que garante um único nível de respostas no mesmo post, e o tipo `reply` em
   `notifications`.
2. Redeploye a Edge Function `send-push-notification`: respostas notificam o autor do
   comentário respondido ("respondeu seu comentário", preferência "Comentários"). Quem recebe
   o aviso de resposta não recebe também o de menção nem o de "comentou no seu post".

O app novo lê `parent_id` ao buscar comentários: **rode a migration antes** de usar essa versão.

## Posts salvos

Rode `migrations/0009_saved_posts.sql` no SQL Editor: cria `saved_posts` (usuário + post, `ON DELETE CASCADE`
no post) com RLS — cada usuário lê, cria e apaga **só os próprios** salvos. Salvar é privado: sem notificação
e sem contador. Não há Edge Function nova.

O app novo consulta `saved_posts` ao abrir: **rode a migration antes** de usar essa versão.

## Ocultar contagens

Rode `migrations/0010_hide_counts.sql` no SQL Editor: adiciona `profiles.hide_counts` ("Ocultar contagens":
esconde os números para o próprio usuário) e `profiles.hide_my_counts` ("Ocultar minhas contagens": esconde
para os outros os números dos posts e do perfil dele). É só preferência de exibição aplicada pelo app: o banco
continua contando e as notificações não mudam. Sem Edge Function nova.

O app novo lê `hide_my_counts` junto com os posts: **rode a migration antes** de usar essa versão, senão os
feeds falham ao carregar (coluna inexistente).

## Excluir comentários

Rode `migrations/0011_comments_delete_policy.sql` no SQL Editor: cria a política que deixa cada usuário
apagar os **próprios** comentários. A RLS de `comments` foi criada à mão no painel e nunca esteve numa
migration; sem essa política, o DELETE era barrado em silêncio e o comentário voltava ao recarregar. Não há
Edge Function nova.

## Prato equilibrado (grupos alimentares)

Rode `migrations/0012_food_groups.sql` no SQL Editor: adiciona `posts.food_groups` (lista dos grupos do prato:
vegetais, frutas, proteina, carboidrato, gordura_boa, ultraprocessado; sem repetir, validada pela função
`is_valid_food_groups`). Posts antigos e sem marcação ficam com o campo nulo. A meta da semana é calculada pelo
app a partir dos posts; não há tabela de progresso e não há Edge Function nova.

O app novo lê `food_groups` junto com os posts: **rode a migration antes** de usar essa versão, senão os feeds
falham ao carregar (coluna inexistente).

## Notificação de meta concluída

Quando os posts da semana (segunda a domingo, horário de Brasília) juntam os 5 grupos da meta, a pessoa recebe
a notificação "Meta da semana concluída!" (item na tela de notificações + push), uma vez por semana. A
preferência fica em `notification_prefs.goals` (padrão ligado; toggle "Metas" nas configurações).

1. Faça o deploy da Edge Function `send-push-notification` (com **Verify JWT** desligado, como antes).
2. Depois rode `migrations/0013_goal_completed_notification.sql` no SQL Editor: aceita o tipo `goal_completed`
   em `notifications`, faz o trigger mandar a operação (`op`) para a função e dispara também quando os grupos de
   um post existente mudam (editar o post pode concluir a meta).

A ordem importa: com a função antiga no ar, editar os grupos reenviaria o aviso de menção da legenda.

## Reações com significado

A curtida (coração) continua como sempre, e há três reações separadas: "boa escolha 💪", "quero a receita 😋" e
"me inspirou 🌱", escolhidas no ícone ao lado do coração. Cada pessoa tem no máximo uma reação por post (tabela
`post_reactions`) e pode curtir e reagir ao mesmo post.

1. Faça o deploy da Edge Function `send-push-notification` (Verify JWT desligado). Ela avisa o autor com
   "reagiu com 💪 ao seu post" (preferência "Curtidas") e, na troca de reação, só atualiza o aviso existente.
2. Depois rode `migrations/0014_post_reactions.sql` no SQL Editor: cria `post_reactions` (com RLS), o resumo
   `posts.reactions` mantido por trigger, o tipo `reaction` em `notifications` e os triggers de push. O arquivo
   também desfaz a primeira versão da 0014 (reação dentro de `likes`), se ela já tiver sido rodada.

**Rode a migration antes** de usar o app novo, senão os feeds falham ao carregar (coluna `reactions` inexistente).

## Tipos de meta semanal

Cada pessoa escolhe a meta da semana na aba Metas do perfil ("Trocar meta") e pode mudar quando quiser; o
progresso é calculado dos posts e interações da semana, então trocar no meio não perde nada. Tipos: `variety`
(os 5 grupos alimentares, o padrão), `consistency` (posts em 5 dias diferentes), `full_day` (café da manhã, almoço,
lanche e jantar) e `encourage` (curtir, reagir ou comentar em 5 posts de outras pessoas). A escolha fica em
`profiles.weekly_goal`.

1. Faça o deploy da Edge Function `send-push-notification` (Verify JWT desligado). Ela passa a avaliar a meta
   escolhida (também ao curtir, reagir ou comentar, para a meta "Incentivar") e avisa uma vez por semana.
2. Depois rode `migrations/0015_weekly_goal_type.sql` no SQL Editor: adiciona `profiles.weekly_goal` (padrão
   `variety`, então quem já usava a meta de variedade continua nela).

As regras de cada meta existem em dois lugares (`src/utils/weeklyGoals.js` e a Edge Function): ao mudar uma, mude
a outra. **Rode a migration antes** de abrir o app novo, senão trocar de meta falha.

## Conquistas (badges) das metas

Cada semana com a meta concluída rende uma badge (Prato variado, Constância, Dia completo ou Incentivador), guardada em `weekly_goal_results` (uma linha por semana, com RLS: cada pessoa lê e grava só as próprias). A estante fica na aba "Progresso" do perfil (e na tela Metas, aberta pela notificação de meta concluída). Tocar numa badge abre o cartão da conquista, que dá para postar no feed ou compartilhar em outro app (imagem).

Rode `migrations/0016_weekly_goal_results.sql`, `0021_achievements.sql` (o app não grava mais receita) e `0022_achievement_posts.sql` (post do tipo `achievement`, que não conta para a ofensiva nem para as metas) no SQL Editor. Não há Edge Function nova.

## Modo sem números

Em Configurações > Bem-estar, "Modo sem números" esconde para a própria pessoa as calorias (meta calórica no perfil), os dias de sequência (no perfil, nos posts e nos rankings dos grupos), as contagens de curtidas, comentários e seguidores (o mesmo efeito de "Ocultar contagens") e os números de progresso das metas ("3 de 5"). É só exibição: o app continua calculando e salvando tudo, e nada muda para os outros. "Preciso de ajuda" mostra o apoio do CVV (188) e orienta a procurar um profissional de saúde.

Rode `migrations/0017_no_numbers_mode.sql` no SQL Editor: adiciona `profiles.no_numbers_mode`. Não há Edge Function nova.

## Perfil alimentar (dietas, restrições e alergias)

Etapa opcional do onboarding e tela "Perfil alimentar" (Configurações e menu do perfil): a pessoa escolhe dietas e restrições (vegana, vegetariana, sem glúten, sem lactose, baixo sódio, baixo açúcar) e lista alergias. As dietas viram selos no perfil público; **as alergias ficam numa tabela privada (`profile_health`)**, com RLS que só deixa a própria pessoa ler, gravar e apagar. Ao postar, o autor marca as dietas que a refeição atende (`posts.diets`, declaratório: o app não verifica). O feed, a busca por hashtag/refeição e "Explorar por dieta" ganham o filtro "compatível com a minha dieta" (posts marcados com todas as dietas do perfil).

Rode `migrations/0018_diet_profile.sql` no SQL Editor: `profiles.diets`, `posts.diets` (com validação e índice) e `profile_health`. Não há Edge Function nova. **Rode a migration antes** de abrir o app novo, senão as consultas de posts falham (coluna `diets` inexistente).

LGPD: dietas de saúde (hipertensão, diabetes) e alergias são dados pessoais sensíveis. Devem entrar no consentimento e na exportação/exclusão de dados (issue de LGPD); a pessoa já consegue apagar tudo em "Perfil alimentar".

## Tipos de post (refeição e receita)

Ao criar um post, a pessoa escolhe "Refeição" (padrão) ou "Receita". A receita tem título, tempo, porções, ingredientes e modo de preparo (um item por linha), além das fotos, da legenda, das dietas e das hashtags. O post de receita mostra o selo "Receita" e um bloco com "Ver receita"; no perfil, a miniatura ganha um ícone de livro. Tipo de refeição, grupos alimentares e meta semanal valem só para refeições.

1. Faça o deploy da Edge Function `send-push-notification` (Verify JWT desligado): ela passa a ignorar receitas na meta semanal.
2. Rode `migrations/0019_post_types.sql` no SQL Editor: `posts.post_type` ('meal' por padrão, então os posts atuais continuam refeições), `posts.recipe` (jsonb, validado pela função `is_valid_recipe`) e um índice por tipo e data (usado pelas issues do feed e da busca).

**Rode a migration antes** de abrir o app novo, senão os feeds falham ao carregar (colunas `post_type` e `recipe` inexistentes).

Observação: o trigger de ofensiva do banco conta qualquer post inserido, então publicar uma receita também conta para a ofensiva do dia.

## Ligar receita a posts de refeição

Ao publicar (ou editar) uma refeição, dá para ligá-la, de forma opcional, a uma receita (minha, salva ou buscada pelo título). A refeição mostra "Feito com a receita X de @autor"; a receita ganha o botão "Fiz esta receita" (abre a câmera já com o vínculo) e a contagem de refeições feitas. O autor da receita recebe o aviso "@fulano fez sua receita" (preferência "Receitas feitas", ligada por padrão). Receita apagada: a refeição continua e mostra "receita removida".

1. Faça o deploy da Edge Function `send-push-notification` (Verify JWT desligado).
2. Rode `migrations/0020_recipe_link.sql` no SQL Editor: `posts.recipe_post_id` (só refeições, e o alvo precisa ser uma receita, conferido por trigger), `posts.recipe_removed`, o tipo `recipe_made` em `notifications` e o gatilho do aviso ao ligar depois de publicar.

**Rode a migration antes** de abrir o app novo, senão os feeds falham ao carregar (colunas novas inexistentes).

## Ofensiva mais rica

A aba "Progresso" do perfil mostra a ofensiva atual, o recorde, os congelamentos, o calendário do mês e os marcos de 3, 7, 30 e 100 dias (com popup e notificação). O dia da ofensiva passa a ser o dia no **fuso da pessoa** (`profiles.timezone`, enviado pelo app a partir do fuso do celular), não mais o dia em UTC.

- **Congelamento:** 1 por semana, guardando até 2. Se falta exatamente 1 dia, é usado sozinho e o popup avisa; faltando 2 dias ou mais, a sequência se perde. Quem já tinha ofensiva mantém a que tem (o recorde começa no maior valor entre a atual e a maior sequência achada nos posts).
- **Banco:** `streak_days` (um registro por dia postado ou congelado, preenchido com os posts existentes), `streak_milestones` (marcos), colunas novas em `profiles` e as funções `settle_streak` (usada por `get_corrected_streak` e pelo trigger de post).
- **Lembrete diário** (`streak-reminder`): agora compara com o dia de cada pessoa, no fuso dela.

1. Faça o deploy das Edge Functions `send-push-notification` e `streak-reminder` (Verify JWT desligado).
2. Rode `migrations/0023_streak_plus.sql` no SQL Editor.

**Rode a migration antes** de abrir o app novo: o popup de ofensiva e a aba Progresso usam colunas e tabelas novas.

## Exclusão de conta e limpeza de imagens

Configurações > Excluir conta abre um fluxo em duas etapas: a pessoa vê o que será apagado, depois digita a senha (conferida no servidor) e a palavra EXCLUIR. A Edge Function `delete-account` então: passa os grupos criados pela pessoa para outro membro (ou apaga o grupo se ela era a única), recusa apagar a última pessoa admin do app, remove do Storage as imagens dela (bucket `posts`, `avatars` e fotos de grupo em `group_avatars`) e apaga o usuário da autenticação, o que apaga em cascata perfil, posts, comentários, curtidas, follows, mensagens de grupo, notificações e o resto. Depois o app encerra a sessão e volta para o login. Respostas a um comentário apagado também somem (a resposta é filha do comentário).

**Denúncias:** continuam na Central de Denúncias. Quem denunciou fica com `reporter_id` nulo e o nome guardado em `reports.reporter_username` (preenchido por trigger); o autor do post já tinha o texto guardado (`post_author_username`, `post_caption`).

**Imagens de posts apagados:** antes, apagar um post só removia a linha do banco e a foto ficava no Storage. Agora o trigger `posts_cleanup_images` chama a Edge Function `cleanup-post-images` a cada post apagado (pela pessoa, pela moderação ou pela exclusão da conta). A função só apaga arquivos que nenhum post existente usa. Fotos antigas que já ficaram órfãs não são removidas por isso.

1. Implante as Edge Functions `delete-account` (pode ficar com **Verify JWT ligado**, pois quem chama é uma pessoa logada) e `cleanup-post-images` (**Verify JWT desligado**, chamada pelo banco).
2. Rode `migrations/0024_delete_account.sql` no SQL Editor.

## LGPD: aceite dos termos e exportação de dados

- **Aceite:** o cadastro tem o checkbox obrigatório "Li e aceito os Termos de Uso e a Política de Privacidade" (link para o PDF). A versão e a data do aceite ficam em `profiles.terms_version` e `terms_accepted_at` (a data é do servidor, pela função `accept_terms`). Quem já tem conta vê a tela de aceite na próxima abertura, e de novo sempre que `TERMS_VERSION` (em `src/utils/terms.js`) mudar: **ao atualizar o PDF, aumente a versão**. O documento é o PDF em `TERMS_URL`; o texto deve ser revisado por quem responde juridicamente pelo projeto e citar os serviços de terceiros (Supabase, Expo e, quando houver, analytics e relatório de erros).
- **Privacidade e dados** (Configurações): quais dados são guardados, serviços de terceiros, direitos, exportação, contato de privacidade e atalho para excluir a conta. O contato (`PRIVACY_CONTACT_EMAIL` em `src/utils/terms.js`) é provisório: troque pelo e-mail real.
- **Exportar meus dados:** a Edge Function `export-my-data` junta (com a service role, sempre filtrando pelo id de quem pediu) perfil, dados de saúde, posts, comentários, curtidas, reações, salvos, seguidores e seguindo (só nomes de usuário), grupos e mensagens, metas, ofensiva, notificações, despensa, análises de refeição e denúncias feitas. O app grava o JSON num arquivo e abre o compartilhamento do celular. As fotos vão como links.
- **Analytics:** o app ainda não usa; quando a issue de analytics existir, o interruptor entra em "Privacidade e dados".

1. Implante a Edge Function `export-my-data` (pode ficar com **Verify JWT ligado**).
2. Rode `migrations/0025_lgpd_terms.sql` no SQL Editor.

**Rode a migration antes** de abrir o app novo: sem a função `accept_terms`, a pessoa não consegue aceitar e fica na tela de aceite.

## Torcida (incentivo rápido)

No perfil de quem a pessoa segue (botão "Torcer") e na lista de membros dos grupos (coração), dá para mandar uma mensagem curta de apoio: "Bora!", "Você consegue!", "Estou com você", "Um dia de cada vez" ou "Tenho orgulho de você". Quem recebe ganha a notificação "@fulano mandou uma torcida pra você" (tipo `cheer`), vê as torcidas dos últimos dias no popup de sequência perdida e, a qualquer momento, na seção "Torcidas recebidas" da aba Progresso do perfil.

Regras no banco (trigger `check_cheer`, migration 0026): não dá para torcer por si mesma; só por quem a pessoa segue ou por quem está num grupo em comum; no máximo 1 torcida por dia para a mesma pessoa e 10 por dia no total (dia no fuso de quem manda); quem desligou "Torcidas" em Configurações > Notificações (`notification_prefs.cheers = false`) não recebe a torcida nem o aviso.

**Bloqueio de usuários:** o critério "pessoas bloqueadas não podem mandar torcida" depende da issue de bloqueio, que ainda não existe. O ponto de entrada está marcado em `check_cheer` (levantar `cheer_blocked`).

1. Faça o deploy da Edge Function `send-push-notification` (Verify JWT desligado).
2. Rode `migrations/0026_cheers.sql` no SQL Editor.

**Rode a migration antes** de abrir o app novo: sem a tabela `cheers`, enviar a torcida falha e a seção "Torcidas recebidas" fica vazia.

## Bloquear usuários

"Bloquear" fica no menu de um post de outra pessoa e no menu (três pontinhos) do perfil dela. Ao bloquear, o follow some nos dois sentidos e as duas pessoas deixam de ver o conteúdo uma da outra: posts, perfil, comentários, curtidas, reações, notificações, mensagens e participação nos rankings de grupo (e na busca e no feed, que leem as mesmas tabelas). Quem foi bloqueado não consegue comentar, curtir, reagir, seguir nem mandar torcida. O bloqueio é **silencioso**: ninguém recebe aviso, e a pessoa bloqueada não consegue ver que existe um bloqueio. Configurações > Usuários bloqueados lista quem foi bloqueado e permite desbloquear (desbloquear não refaz o follow).

Como funciona: a tabela `blocks` (cada pessoa só lê os bloqueios que fez), a função `block_user` (bloqueia e desfaz os follows), políticas **restritivas** de leitura em `posts`, `profiles`, `comments`, `likes`, `post_reactions`, `notifications`, `group_messages` e `group_members` (valem em cima das políticas que já existem, nos dois sentidos) e triggers que recusam interações de quem foi bloqueado. Pessoas admin continuam vendo tudo, para a moderação. A Edge Function `send-push-notification` também não envia aviso entre pessoas bloqueadas. As tabelas `posts` e `profiles` estavam com o **RLS desligado** (qualquer pessoa com a chave pública do app podia ler e, em tese, alterar ou apagar posts e perfis de qualquer conta). A migration liga o RLS nelas, com políticas que mantêm o comportamento do app (logados leem tudo; cada pessoa cria, edita e apaga só o que é dela; admin apaga posts), faz as funções `increment_likes`, `decrement_likes` e `handle_new_user` rodarem como dono e protege `streak`, `last_streak_update`, `longest_streak`, `streak_freezes`, `freezes_week` e o aceite dos termos contra edição direta pelo app. Para desfazer só o RLS: `alter table public.posts disable row level security; alter table public.profiles disable row level security;`. Ainda aberto, para uma issue de segurança: `profiles.push_token` fica legível por qualquer pessoa logada (o ideal é uma tabela privada).

1. Faça o deploy da Edge Function `send-push-notification` (Verify JWT desligado).
2. Rode `migrations/0027_block_users.sql` no SQL Editor.

**Rode a migration antes** de abrir o app novo, senão bloquear falha (função `block_user` inexistente).
