# Confiabilidade do código — 11/12/2026

Nada foi publicado. Checklist de publicação: `docs/publish-checklist.md`.

## 1. Testes automáticos de estado

- Causa: não havia teste que comparasse a tela com o banco depois de trocar idioma, recarregar e sair/entrar.
- Correção: `tests/e2e/state-consistency.spec.ts` (contas `E2E_PREMIUM_*` e `E2E_FREE_*`) lê o estado salvo
  com a sessão da própria conta e compara com selo lateral, página de assinatura, trilha (lições) e liga (XP),
  além de nome e tema; um observador registra todo plano e nome pintados desde o primeiro quadro.
  Marcas de teste: `profile-plan` (com `data-plan`), `profile-name`, `premium-plan`, `path-core-progress`,
  `league-week-xp`, `ui-lang-toggle`.
- Validação (mesmo roteiro, no navegador): B1 Premium (Dark, 1/30, 82 XP) e A2 gratuita (Soft, 2/30, 130 XP)
  iguais ao banco após login, PT→EN→PT→EN, recarga e sair/entrar; só o plano e o nome certos foram pintados.
- Pendente: o spec roda no CI; falta cadastrar ali os segredos das duas contas.

## 2. Registro de erros

- Tabela `student_error_events` (só o servidor lê e grava): data/hora, conta, nível, plano, área, tela, ação,
  causa, código de resposta. Nível e plano vêm do banco. E-mails, ids e tokens são removidos; nada digitado
  pelo aluno é guardado.
- Origem: serviço de voz e transcrição informam a causa devolvida; todo aviso de erro mostrado ao aluno
  (Professor de IA, Fala com IA, vocabulário, salvamento de progresso) é registrado com a tela.
- Consulta: Admin → Sistema → "Erros dos alunos" (24 h, 7 ou 14 dias; filtro por área e nível; "O que se
  repete" por tela e nível; lista recente).

## 3. Voz ocupada

- Causa: o aviso era genérico, sem tempo de espera, e nas telas com voz do aparelho não aparecia nada.
- Correção: mensagem em português com o tempo aproximado e a alternativa em texto, em qualquer tela; só áudio
  novo espera (áudio já salvo continua tocando) e o exercício segue. Cada ocorrência é registrada
  (`voice_rate_limit`) e somada por dia no Admin.
- Validação: Escuta, conta B2, limite simulado: aviso "cerca de 40 segundos", exercício liberado, ocorrência
  gravada (as três linhas simuladas foram apagadas depois).

## 4. Checklist dos demais fluxos

- Causa encontrada: tentativa reprovada no teste de unidade e no Teste Final atualizava só os resultados do
  quiz; a promoção de nível não atualizava XP nem os números de hoje.
- Correção: os dois casos usam a mesma atualização da correção de escrita e do relatório da Fala com IA;
  teste `refreshKeysCoverage.test.ts` garante que ela cobre tudo o que o quiz da lição atualiza.
- Validação no navegador: correção de escrita (B2): XP da semana 80 → 100 e linha no Dashboard, sem recarregar.
- Não validado no navegador: teste de unidade e Teste Final (as contas de teste não têm unidades concluídas)
  e relatório da Fala com IA (exige microfone).

## Testes

1.190 testes automáticos aprovados; build OK.
