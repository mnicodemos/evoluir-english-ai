# Validação Campanha dos Primeiros 10 — 13/12/2026

Base: `ef15328cef1077bbf9a2c9ecb760fc7b4614905d` (main). Sem alteração de lições, EVO, preço R$ 79,90, trial 7 dias ou credenciais. Sem deploy.

## Verificado no código
- FirstWinChip (`src/components/FirstWinChip.tsx`): popover, fecha salvando `evoluir-first-win-closed:<id>`, abre 1x/aparelho (`evoluir-first-win-shown:<id>`), XP semanal via `useWeeklyLeagueStanding`, 3 passos por progresso real (nível, lição, conversa). Mobile ocupa slot do FirstWeekGuide; desktop chip no cabeçalho.
- Início: CSS `flex-shrink:0; min-height:auto` garante rodapé após cartões (sem sobreposição). Zero rolagem em 1440×900 NÃO aplicado: exige decisão do proprietário (compactar última linha/gaps).
- Leitura: `READING_WAIT_MS=15_000`, `fast:true` em `src/lib/dailyReading.functions.ts`.
- Shorts: capa Vimeo `thumbnail_url` (`src/lib/premiumVideos.server.ts`).
- Funil: `funnel_events` nos tipos Supabase e métricas.

## Testes/build (local, clone público)
- `bun x vitest run --maxWorkers=2`: 170 arquivos, 1.220 testes passando, 9 skipped.
- `bun run build`: ok.
- `bun run typecheck`: ok.

## Pendente (exige login manual do proprietário)
- Visual Início 1440×900, 1920×1080, 390×844, 360×740 logado.
- Contas Muse Teste A1–C2: Início, /reading <15s, /shorts capas/nível, /mistakes sem 0/0.
Não inventado: sem login manual, não confirmado visualmente.
