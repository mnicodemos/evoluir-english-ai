# Roadmap

- [x] Corrigir os achados confirmados do teste A1–C2: vocabulário sem lições, senha, explicação dos cartões de escuta, avanço do quiz, janela do perfil, etiquetas e textos do C2/áudio; 52 testes aprovados; 10 palavras geradas/salvas, quiz 100%, Dashboard e checklist conferidos com conta temporária, perfil sem overflow em 1024×768 e 390×844.
- [ ] Reproduzir a queda de sessão B2 e avaliar os pontos pedagógicos não confirmados — aguardando reprodução isolada com a conta afetada; nenhuma mudança especulativa em sessões, temas ou conteúdo existente.

- [x] Criar a versão com luz azul da foto atual da EVO e alterná-la automaticamente no Dashboard conforme Dark/Soft, em mobile e desktop; troca real Dark → Soft → Dark verificada com dimensões preservadas e 8 testes aprovados.

- [x] Restaurar Dark original (classic) e isolar Soft (google-dark): alternância autenticada Dark → Soft → Dark e recarregamento aprovados; login/home/toasts 926 e 390 px, dimensões do login idênticas; pop-ups verificados; 9 testes passaram.

- [x] Estender o Soft à abertura, login e superfícies flutuantes; abertura/login e avisos verificados em 926/390 px, dimensões do login idênticas entre temas, pop-up de notificações e diálogo autenticado em grafite, 6 testes passaram e build OK; Dark preservado.

- [x] Ajustar o Soft com referência nos apps Google em modo escuro: grafite neutro, superfícies cinza e azul discreto; cadastro verificado em 926/390 px com dimensões idênticas e Tema Dark preservado.

- [x] Harmonizar apenas o Tema Soft com superfícies tonais e estados Material-inspired; cadastro 1440/926/390 px e onboarding autenticado mantêm dimensões, 6 testes de notificações passaram. Dashboard completo não verificado: conta temporária redireciona ao onboarding.
- [x] Preservar integralmente o Tema Dark, incluindo a cor do título no celular; correção posterior: alterações Soft limitadas a google-dark e public-soft-theme.

- [x] Corrigir o carregamento de Adventures: abertura autenticada, navegação interna e recarregamento mobile verificados; progresso preservado e testes de checkpoint aprovados.

- [x] Otimizar Continue evoluindo: histórico por nível separado, cache compartilhado por aluno; 44 testes e validação autenticada do card e Meu progresso passaram (recarregamento com cache: 2,64 s no ambiente local).

- [x] Stabilize Today's Progress daily reads and fit its three labels; authenticated slow-network and 360/390/411/1368/1920 px checks passed, card height and gauge preserved.

- [x] Antecipar as leituras do Life+ AI na Home, preservando dados e ações; 57 testes passaram
- [ ] Medir o carregamento real do Life+ AI na Home desktop — aguardando sessão do aluno no preview
- [x] Explicar Life+ AI e sua integração com o estudo de inglês
- [x] Entregar roteiro de aproximadamente 30 segundos para HeyGen

- [x] Unificar os Toasts com a referência do Vocabulary, mantendo mensagens e ações

- [x] Oferecer Focus no início de uma interação de estudo, com escolha do aluno; "Agora não" vale pela sessão

- [x] Arredondar a imagem desktop da EVO como Why this matters, sem mudar tamanho ou posição
- [x] ~~Formatar Your trail como o selo B2~~ → substituído por botão secundário "Ver sua trilha →" (36px), com um só destaque no card Progresso de hoje
- [x] Painel de notificações segue o tema do celular (claro/escuro) — verificado com sessão assinada
- [x] Transparência no painel de notificações (tema claro e escuro)
- [ ] Testar "Marcar como lida" no aparelho (aguardando Marcelo)
- [ ] Teste end-to-end do push diário; revisar fallback de alguns níveis
- [x] Vocabulary: dismiss pronunciation toast on mic/speaker tap

- [x] Correções 1 a 6 e tema salvo na conta (11/12/2026): checklist do quiz na hora, EVO no nível C1/C2, transcrição oculta, "Agora não" por sessão, avisos de carregamento, textos e plano semanal; 1.167 testes e verificação no navegador com as contas de teste. Não publicado.
- [ ] Medir e reduzir os tempos de 15 a 50 s de geração por IA (lição, leitura, palavras) — fora desta rodada

- [x] Áudio do desafio e da Escuta (11/12/2026): a voz lê a fala em vez de respondê-la, áudio improvisado é recusado, nova tentativa sem repetir, alternativa em texto na lição e na Escuta; conferido no navegador com a conta C2. Não publicado.
- [ ] Limite por minuto da voz do Google (429 após muitas falas novas seguidas) — depende do plano da chave do proprietário

- [x] Próxima lição, voz ocupada e login em português (11/12/2026): sugestões só com lições da própria conta, título da lição que abre, nova tentativa automática da voz, registro por tela/nível/plano, tela de entrada sempre em português. Não publicado.
- [ ] Tema Soft "igual ao Dark": não reproduzido em B1 e A2 (teste e publicado); aguardando aparelho e tela onde aconteceu

## Campanha 14/12 (pedido de 13/12/2026) — não publicar sem confirmação
- [x] 1. Leitura do dia lenta em B2/C1/C2: sem etapa de raciocínio (23–36 s → 9–15 s), espera máxima de 15 s com texto fixo + "Carregar o texto de hoje", texto de amanhã preparado ao concluir, falha com "Tentar de novo" e registro.
- [x] 2. /premium de conta gratuita mostra "Planos", não "Seu plano". Ajuda (/help, A1 gratuita): "Premium" não reproduzido no teste nem no publicado.
- [x] 3. Páginas do menu carregadas com antecedência; Shorts com nível certo e capas reais; Meus erros sem "0"; nota de evolução só com 3 habilidades medidas.
- [x] 4. Home em camadas (Continuar/missão, progresso, Praticar por habilidade)
- [x] 5. Primeira vitória em 2 min após o cadastro
- [x] 6. Trial de 7 dias com missão diária, dia 6 e recuperação em 24 h (sem mudar push)
- [x] 7. Funil: cadastro, 1ª lição, retorno D+1, clique em assinar, conversão por nível/plano
