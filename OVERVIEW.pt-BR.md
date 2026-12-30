O GroupDock é uma visualização de barra lateral em que você cria grupos para seus projetos ou agrupa os workspaces por status ou rótulo. As linhas dos workspaces mostram o status do agente e podem incluir branch, pull request, verificações e serviços.

## Configuração

- Requer Paseo 0.22.4 ou posterior no daemon e no app.
- Depois de instalar, escolha **GroupDock** em **Configurações > Barra lateral**. Escolha ali a barra lateral padrão para voltar.
- Selecione o botão de controles deslizantes no topo da visualização para abrir as **Preferências de exibição**. Lá você muda os campos das linhas, o tamanho do texto, a altura da linha ou o recuo.
- **Zoom neste dispositivo**, também nas **Preferências de exibição**, redimensiona toda a lista de 50% a 200%. Cada dispositivo guarda o próprio nível.
- Disponível em inglês, chinês (simplificado), japonês, coreano, espanhol, francês, português (Brasil), russo e árabe.

## Organizar

- **Estrelas:** colocam um grupo, projeto ou workspace no início do seu nível.
- **Ocultar:** remove um item da lista com um clique. O botão de olho mostra os itens ocultos para restaurá-los; a busca também os encontra.
- **Fixar:** pressione o alfinete de um workspace para movê-lo para a seção de fixados e pressione de novo para desafixar.
- **Molduras:** uma linha e um fundo suave na cor do grupo mostram até onde ele vai.
- **Criar em um grupo:** o + do grupo cria um workspace em um de seus projetos ou em uma pasta; um projeto sem grupo entra nele.
- **Grupos e subgrupos:** coloque projetos em grupos, com um nível de subgrupos, cada um com uma cor e um ícone ou emoji.
- **Arrastar para organizar:** reordene grupos, subgrupos, projetos e workspaces fixados, ou arraste um projeto para outro grupo. Em telas sensíveis ao toque, mantenha pressionado primeiro.
- **Recolher:** grupos e projetos recolhidos mostram uma contagem, e um ponto de status quando algo precisa de atenção ou está em execução. O botão Recolher tudo no cabeçalho recolhe ou expande todas as seções de uma vez. As seções também podem começar recolhidas.
- **Abrir o primeiro espaço:** opcional. Um clique no nome de um projeto abre o primeiro workspace dele, e a seta recolhe o projeto.
- **Ícones de projeto:** opcional. Os nomes dos projetos mostram o ícone de projeto do Paseo, enviado nas configurações do projeto no Paseo ou encontrado no repositório, no lugar do ícone do GroupDock. Projetos sem ícone mantêm o ícone do GroupDock.
- **Agendamentos:** sob o nome do projeto, cada agendamento mostra a próxima execução e o resultado da última, ou se está em execução, falhou, está em pausa ou não iniciou no horário. Heartbeats mostram o próximo horário, ou se estão em pausa ou atrasados. Pressione um agendamento em execução ou um heartbeat para abrir o agente. Aparecem ao agrupar por projeto, para o host em que a visualização é executada, com o projeto expandido e sem busca ativa. Agendamentos encerrados ou cujo projeto não está na barra lateral não aparecem.
- **Agrupar por:** projeto, status ou rótulo.
- **Ordem:** por nome, última atividade ou data de criação, ou Manual para arrastar os workspaces para uma ordem salva. Em Manual, Espaços novos define onde ficam os que não foram arrastados.
- **Limites:** mostre os poucos workspaces mais recentes por seção de projeto ou rótulo, e oculte os que estão sem uso há um número definido de dias. O restante fica atrás de uma linha Mostrar mais, a contagem do cabeçalho continua sendo a total, o workspace aberto sempre aparece, e a busca ou os filtros ignoram os limites.

## Linhas dos workspaces

- **Status:** executando, aguarda entrada, atenção, concluído ou com falha.
- **Linha 1:** o título, quantos agentes estão em execução (subagentes incluídos) e a última atividade, cada um quando sua opção está ativada.
- **Agentes em execução:** toque no número para ver os agentes em execução do workspace, com os subagentes sob o agente principal, e abrir um.
- **Título da linha:** o título, o nome ou a branch do workspace.
- **Campos:** branch, projeto, pull request, verificações, alterações, serviços em execução e rótulos. Coloque cada um na linha 2 ou na linha 3, ou oculte-o. Linhas fixadas sempre mostram o projeto.
- **Pull requests:** número e estado, quando o host os fornece. Toque em um pull request com link para abri-lo no navegador.
- **Verificações:** com texto, só com ícone ou ocultas.
- **Serviços:** serviços em execução, com portas quando disponíveis.
- **Linhas curtas:** linhas vazias são recolhidas, então workspaces simples ocupam uma só linha.
- **Workspaces em segundo plano:** ocultos, a menos que você ative Mostrar espaços em segundo plano.

## Encontrar

- **Busca:** encontra por título, branch, projeto, rótulo e host. O campo de busca pode ser desativado em Preferências de exibição.
- **Filtros:** por host, projeto ou rótulo.
- **Ir para o atual:** traz de volta à vista o workspace aberto e expande o grupo dele, se necessário.
- **Ir para o mais recente:** traz à vista o workspace com a atividade mais recente.
- **Cabeçalhos fixos:** mantêm o grupo e o projeto atuais visíveis na web e no desktop.

## Agir

- **Menu do workspace:** copiar caminho ou branch, renomear, fixar, rótulos e arquivar com uma etapa de confirmação.
- **Renomear:** no desktop, clique duas vezes no nome de um workspace, digite o novo título e pressione Enter.
- **Menu do projeto:** novo workspace, copiar caminho, cor e ícone, mover para grupo e arquivar workspaces.
- **Menu do grupo:** editar, novo subgrupo, mover um subgrupo para outro grupo ou torná-lo grupo principal, recolher ou expandir todos os projetos e excluir.
- **Arquivamento em massa:** arquive vários workspaces de um projeto de uma vez, com seleções rápidas para concluídos, mesclados e ociosos. Workspaces em execução, aguardando entrada, fixados e abertos no momento, além dos que têm um pull request aberto ou em rascunho, não são selecionados por padrão.

## Cartões

Selecione **GroupDock** acima da lista na barra lateral para ver todos os workspaces como cartões com a conversa ao vivo.

- **Conversas:** leia e responda aos agentes nos cartões, com a caixa de mensagem do Paseo e uma aba por conversa aberta.
- **Mesma ordem da barra lateral:** grupos, estrelas, fixados e ocultos coincidem, e as mudanças valem nos dois sentidos. Arraste um cartão pela linha do título, ou pela alça em telas sensíveis ao toque, para reordenar workspaces e projetos ou mover um projeto para outro grupo.
- **Encontrar:** filtre por estado e grupo, busque, escolha qualquer número de colunas ou ordene pela última conclusão. Essa ordem só muda quando você a atualiza.
- **Arquivos:** na web e no app para desktop, um link de arquivo abre ao lado dos cartões: HTML, PDF, Word (.docx, .docm), imagens, Markdown e texto de até 30 MB. Uma seta o abre no workspace. Um link para uma pasta lista os arquivos dela. O arquivo só é lido no host quando você clica no link. PDFs abrem no PDF Glide se esse plugin (0.21.0 ou posterior) estiver em execução no host; caso contrário, no visualizador do navegador. Arraste a borda desse painel para alterar a largura, que fica salva no dispositivo; pressione a borda duas vezes para voltar à metade da tela. Arquivos Markdown podem ser lidos em claro, sépia, verde ou escuro, com a fonte, o tamanho do texto, as entrelinhas e as margens que você escolher, salvos no dispositivo. Um arquivo HTML também pode ser aberto no navegador do computador que o contém: o host serve a página e os scripts, estilos, imagens, fontes e mídias da pasta dela em um endereço local temporário, o que exige um navegador compatível com endereços .localhost, como Chrome, Edge ou Firefox. Se uma página não mostrar nada no painel, o GroupDock informa as causas que conseguiu encontrar. No navegador, a página funciona como qualquer outra página da web, com acesso à rede; abra apenas páginas confiáveis. Um link para um arquivo sem prévia, como ZIP ou Excel, inicia o download na hora se o Paseo Large Download 0.5.1 ou posterior estiver em execução no host.
- **Novas conversas:** inicie uma no cartão com o provedor que escolher: em um cartão vazio ou com + ao lado das abas. O campo de mensagem do próprio Paseo aparece, e nele é possível mudar o modelo e o modo antes da primeira mensagem. Ao pressionar o caminho abaixo de uma conversa, aparecem as conversas do workspace para alternar entre elas.
- **Busca:** com o Chat Finder 0.2.0 ou posterior no mesmo host, a lupa de cada cartão pesquisa a conversa dele, ou todas, ao lado dos cartões.
- **No celular:** um cartão ocupa a tela inteira. Deslize para os lados para ir ao próximo, para cima e para baixo para rolar a conversa, ou toque na posição (3/12) para ver a lista de cartões. Nele, os cartões são reordenados na barra lateral.
- **Visão rápida:** estado, próxima execução agendada, uso do contexto e limites de uso semanais.
- Os cartões estão em inglês e japonês. Nos outros idiomas, aparecem em inglês.

## Acesso a dados

- Lê workspaces, projetos, agentes e hosts dos seus hosts Paseo conectados, incluindo detalhes de pull requests, verificações e serviços.
- Com os ícones de projeto do Paseo ativados, lê a imagem do ícone do projeto no host: a enviada nas configurações do projeto no Paseo ou um arquivo de ícone na pasta do projeto.
- Com Mostrar agendamentos ativado, lê os agendamentos com o comando `paseo schedule` do host a cada 30 segundos. Nunca os altera.
- Enquanto os cartões estão abertos, lê o uso semanal com o comando `paseo usage` do host, as próximas execuções nos arquivos de agendamento do Paseo e a hora da última resposta no banco de dados do Paseo, somente leitura. Os nomes das contas de uso não são enviados ao app.
- Só altera um workspace (renomear, fixar, rótulos, arquivar) quando você escolhe essa ação.
- Grupos, ordem dos projetos, cores e ícones dos cabeçalhos, preferências de exibição e a ordem manual dos workspaces e dos fixados ficam salvos nas configurações do plugin no host Paseo e são compartilhados pelos dispositivos dele.
- Filtros e o estado recolhido ficam salvos em cada dispositivo.
- Não se comunica com nenhum serviço fora do Paseo. Os links de pull requests abrem no seu navegador.
- Ao escolher uma pasta, lista os nomes das pastas do host. Uma nova pasta só é criada ali quando você digita um nome e pressiona Criar pasta. O workspace só é criado quando você confirma.
