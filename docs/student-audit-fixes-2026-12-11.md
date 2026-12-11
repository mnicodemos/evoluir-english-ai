# Correções da auditoria A1–C2

## Implementado
- Vocabulário: quando não há lições abertas, a orientação pede palavras de comunicação cotidiana no nível do aluno, sem exigir palavras de lições inexistentes. Erros de geração conhecidos aparecem em português com Tente novamente.
- Cadastro: dica de senha com letras/números e erro persistente no campo; texto legal corrigido para português.
- Quiz: avanço exclusivamente manual por Próximo ou abas; avaliação segura permanece no servidor ao finalizar.
- Flashcards de escuta: mensagem explica por que é necessário ouvir antes de avaliar; requisito pedagógico preservado.
- Perfil: escolha de foto não provoca overflow horizontal; janela desktop respeita a altura disponível; nome vazio não substitui o nome por parte do e-mail.
- Lição: etiqueta mostra a habilidade individual, não a categoria da unidade.
- Progresso: conclusão invalida explicitamente as leituras do Dashboard, histórico de habilidades, liga e calendário.
- Teste final C2: descrição não promete outro nível.
- Áudio indisponível: mensagem aponta para a aba Resumo real, em vez de um resumo abaixo que não existe.
- Guia do app atualizado para o avanço manual e os cartões de escuta.

## Evidências
- 52 testes em 10 arquivos aprovados, incluindo regras de senha, vocabulário, cache de conclusão, habilidades, C2, quiz, flashcards, traduções e temas.
- Conta temporária A1: 10 palavras geradas e salvas, recuperadas pela interface em nova visita.
- Quiz real: responder permaneceu na questão 1; Próximo avançou exatamente para a questão 2.
- Quiz enviado: 100%, conclusão confirmada no banco; Dashboard mostrou 1 lição concluída e 100% de acerto; ao reabrir, a lição mostrou Lição concluída.
- Perfil sem overflow horizontal em 1024×768 e 390×844; no celular permaneceu dentro da tela. Salvar nome vazio preservou o nome anterior da conta temporária.
- Cadastro: erro de senha no campo e texto legal em português conferidos.

## Limites
- Não publicado. Nenhuma configuração, preço, campanha, rotina agendada, tema ou conta de aluno existente foi alterada.
- Queda de sessão B2 não reproduzida isoladamente; nenhuma alteração de autenticação aplicada.
- Não afirma correção de qualidade de respostas C1/C2, transcrição do desafio, Focus recorrente, conteúdo de cartões existentes ou demais pontos não confirmados pela auditoria anterior.
- Flashcards de escuta mantêm a exigência de ouvir; foi corrigida a falta de explicação, não removida a regra.
- CI remoto não executado; testes locais e compilação do preview verificados.