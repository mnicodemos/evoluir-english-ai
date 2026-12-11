# Correções 1 a 6 e tema na conta — 11/12/2026

Não publicado. Testes: 1.167 aprovados (162 arquivos); compilação OK.

## 1. Checklist do quiz
- A lição marca "Passar no quiz" no instante em que a nota do servidor chega e mostra "Lição concluída" assim que a conclusão é gravada, sem recarregar.
- Ao concluir, as leituras do Dashboard (lições, XP, habilidades, plano, calendário) são descartadas quando a tela não está aberta e relidas quando está; a cópia guardada do "próximo passo" também é apagada.
- Verificado (conta de teste A1): nota em 2,9 s, checklist na hora, "Lição concluída" 1,9 s depois; ao voltar ao Dashboard sem recarregar: 1 lição concluída e 80 XP.

## 2. EVO no nível da conta
- Fala com IA: C1/C2 deixam de ter o limite de 2 frases simples; a EVO fala no nível, com pergunta aberta e exigente. Cenários C1/C2: debate, inglês profissional sênior e acadêmico (nunca restaurante, hotel ou aeroporto). Situações reais C1/C2: debate formal, defesa de tese, negociação, painel, seminário, entrevista sênior. Aberturas fixas de reserva por nível.
- Professor de IA e Fala com IA: pedido para desafiar o raciocínio ou refinar a formulação é cumprido em todos os níveis; C1/C2 têm 50 palavras a mais e a regra "nunca simplificar para B1-B2".
- Verificado por testes das instruções e pela lista de situações na conta C2. A qualidade das respostas ao vivo depende do modelo e não foi medida em conversa longa.

## 3. Áudio e transcrição
- Transcrição oculta por padrão; "Mostrar transcrição" e "Ver tradução" liberam depois que o aluno começa a ouvir. Replay por fala, tradução, 0,8× e "Repetir depois" mantidos.
- No desafio, o áudio já parava em "Sua vez"; agora a fala seguinte (resposta modelo) fica oculta na transcrição até o aluno passar pelo desafio.

## 4. Convite de foco
- "Agora não" silencia o convite pelo resto da sessão do navegador, em todas as telas e mesmo após sair e entrar de novo. Volta em outra sessão ou ao ligar o convite no perfil.

## 5. Carregamentos
- Novo aviso de carregamento (texto + barra em movimento; após 10 s avisa a demora e oferece Recarregar) na abertura, troca de página, trilha, lição, leitura, vocabulário e Professor de IA.
- Troca de página: se a nova tela não fica pronta em 0,2 s, aparece o aviso no lugar da tela anterior.
- Professor de IA: enquanto o histórico é lido aparece "Carregando sua conversa…" em vez da saudação inicial.
- Trilha: não mostra mais a trilha de outro nível antes de o perfil carregar; o servidor recusa lição de nível ainda não alcançado (no teste, uma conta A1 abriu a primeira lição do B1 por esse motivo).
- Não medido: os tempos de 15 a 50 s relatados (geração de lição, leitura e palavras pela IA) não foram reduzidos; agora têm indicador claro.

## 6. Textos e estados
- "0 de 3dias" corrigido; "Unit 1 —" segue o idioma ("Unidade 1 —"); plano de estudo em português (dias, datas, "Dias feitos", "Minutos", "Inglês para viagens", "Perdido", "Em breve"); "Done today." / "Nothing yet." traduzidos.
- "Começar lição" quando a lição ainda não foi aberta.
- Plano semanal: dias anteriores à criação da conta aparecem como "Antes da sua conta", não como perdidos.
- Cartão A1: "Good morning = Bom dia" sob a frase completa. Guia da lição C1: "proxy" mostra a definição, não "proxy: Proxy".
- Áudio B1 (U1 L1): "or cozy fast sounds?" → "or other fast sounds?" (e a tradução), direto no conteúdo compartilhado.
- Não reproduzidos no código nem na tela: "FONTETexto", "acertou4/4das" e "PRÓXIMA LIÇÃO·UNIDADE1,LIÇÃO1" (os espaços existem; a leitura automática do texto os junta).

## Tema
- Soft/Dark é salvo na conta (preferências de aprendizado) e aplicado em qualquer aparelho ao entrar; fora do login vale o tema padrão (Dark). Verificado: troca imediata, persiste após recarregar, volta ao padrão ao sair, e outro navegador recebe o Soft ao entrar.

## Contas de teste alteradas pelos testes
- A1: lição 1 concluída (quiz 100%), tema voltou para Dark.

## Verificação no resto do app (mesmas regras)
- Atualização após atividade: teste de unidade, Teste Final, correção de escrita e relatório da Fala com IA usam agora a mesma regra da lição (telas fechadas leem do banco ao abrir; a aberta atualiza no lugar).
- Nível da conta: a Fala com IA espera o perfil antes de escrever a abertura (antes, ao abrir a tela direto, o nível caía em B1 para qualquer aluno). Conferido na conta A1: "Hello! Do you like to travel?".
- Textos: Escrita ("Inglês do dia a dia", "Inglês profissional"), Premium ("2 meses grátis — R$ 66,66/mês"), Meu progresso ("Prática da lição", "Dezembro de 2026"), Life+ AI ("Sexta-feira, 11 de dezembro"), Laboratório de música (estilo e foco).
- Conferidos e já corretos: Prática de escuta (a frase não aparece antes da tentativa), cartões de escuta (resposta oculta até tocar), convite de foco (um único ponto no app), tema (abertura, login, Dashboard e avisos leem o mesmo valor).
- Não alterados, para decisão: "Inglês ao seu redor" (restaurante, farmácia, hotel conforme o local) e as categorias da Escrita ("Aeroporto, hotel, restaurante") continuam iguais para C1/C2; as meditações mostram o texto enquanto a voz lê; as demais telas (Escrita, Meus erros, Liga, Meu progresso, Life+ AI) mantêm seus carregamentos atuais.
