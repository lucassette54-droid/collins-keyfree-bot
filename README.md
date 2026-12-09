# Collins Key Free External FiveM — OCR local gratuito

Bot Discord para **External FiveM**, com envio de prints, revisão de acesso por cargo e geração de keys por DM. **Não usa API de IA paga**, nem cobra por imagem. A imagem é lida por **Tesseract.js 6.0.1**, uma biblioteca de OCR de código aberto que roda no próprio servidor.

## Fluxo pelo Discord

1. O usuário envia um print da página de inscrição no canal **#liberar-acesso**. Com a opção de mensagem direta ligada, não precisa usar /liberar. Também é possível usar /liberar com um print anexado.
2. O bot tenta extrair texto **no servidor**. Acompanha a inscrição em diferentes idiomas (por exemplo Inscrito, Subscribed, Suscrito, Abonné, Abonniert, Iscritto). Para idiomas não latinos, os pacotes de idioma precisam estar habilitados no OCR.
3. O resultado é exibido num embed: **verde** (OCR aparentemente compatível), **vermelho** (botão ainda não inscrito), **amarelo** (inconclusivo) ou **cinza** (OCR indisponível). Quando há nome diferente ou o @handle não aparece com clareza, o resultado é **inconclusivo**.
4. O bot conclui a análise automaticamente. Se o @handle oficial e o botão de inscrição ativa forem reconhecidos com alta confiança, libera o cargo. Se a imagem for incerta ou não puder ser lida, encerra o pedido sem liberar e orienta a enviar outra foto. Isso é apenas aprovação visual, **não confirma inscrição real no YouTube**.
5. Depois de aprovado, o usuário recebe o cargo **1580111447965569024** e pode acessar os canais **#download** e **#gerar-key-free-external** (ID **1569115456944738546**).
6. Ao apertar **Gerar Key Free External**, o bot confere novamente o cargo e a permissão efetiva de visualizar os dois canais antes de entregar uma key por DM.

Um usuário sem o cargo ou sem acesso a ambos os canais vê **ACESSO NEGADO**. Não é possível contornar isso com o comando ou botão antigo.

## Configuração gratuita no Render

Não precisa de OPENAI_API_KEY. NÃO é necessário adicionar cartão de crédito para usar o Tesseract.js. Configure apenas as variáveis que o bot já exige para Discord/banco:

- DISCORD_TOKEN, DATABASE_URL e STOCK_ENCRYPTION_KEY (segredos, nunca envie para chats ou coloque no GitHub).
- WATCH_CHANNEL_IMAGES=true: **necessário para processar prints enviados como mensagens normais** no #liberar-acesso, sem /liberar. Antes, ative o **Message Content Intent** no Discord Developer Portal → Bot → Privileged Gateway Intents; o Discord pode exigir aprovação para alguns bots verificados. **Sem essa autorização, o bot pode não conectar**, portanto não ligue a variável antes de habilitar o intent.
- OCR_LANGUAGES=eng+por+spa: padrão do projeto, lê inglês, português e espanhol. Você pode usar os códigos fra, deu, ita, rus, jpn, kor, chi_sim, chi_tra, ara, pol, ind, tur e vie, limitando a quatro idiomas por vez. Pacotes maiores consomem RAM; em Render Free, comece com eng+por+spa.
- OCR_CACHE_PATH=/tmp/collins-ocr: cache de idiomas opcional. Se o Render reiniciar, o cache temporário pode ser perdido.
- OPENAI_API_KEY, OPENAI_VISION_MODEL e VISION_SECOND_PASS **não são usados na versão gratuita**.

O pacote de OCR e o motor WebAssembly podem baixar os modelos de idioma pela internet na primeira análise. **Isso não é uma API paga por mensagem**, mas o download depende da disponibilidade da rede. O processamento pode demorar; o bot faz **uma análise por vez** e, quando está sobrecarregado, encaminha o print para revisão manual.

**Importante sobre “sem limite”:** o OCR não tem cobrança por quantidade de mensagens, mas o Render Free tem limites de CPU, memória, tráfego e horas de uso. Por isso não é correto prometer processamento ilimitado nem disponibilidade 24 horas. Para volume alto, é necessário hospedar o bot num servidor com recursos suficientes.

## Comandos

- /liberar print: envia um print pelo Discord.
- /pendentes: mostra os últimos pedidos e resultados, inclusive antigos, aprovados e recusados.
- /revisar id decisao: permite ao proprietário corrigir manualmente uma decisão automática errada; não é necessário para cada print.
- /meu-acesso: mostra se faltam o cargo ou permissões nos dois canais.
- /corrigir-meu-acesso: corrige o cargo e as permissões do proprietário.
- /stock: importa keys External FiveM válidas no privado do bot, apenas para o dono.
- /estoque: mostra saldo External FiveM.
- /painel: mantém um botão **Gerar Key Free External**.
- /key: gera key se o usuário tiver cargo e acesso aos dois canais.

Cada key dura **1 hora a partir da ativação/cadastro no FiveM**, não da entrega. O cooldown de 2 horas conta da emissão e não encurta a validade da key.

## Segurança e privacidade

- Um print é somente **indício visual**, não prova de inscrição. A aprovação automática verifica a aparência; a equipe pode corrigir o resultado manualmente.
- O OCR local não envia os pixels para uma API de IA paga. O bot ainda recebe e armazena referências dos prints do Discord e registra apenas o resultado resumido da leitura no Supabase.
- A licença External FiveM é protegida por vínculo de HWID no banco, mas o servidor de autenticação do aplicativo precisa verificar o hash em cada login.
- O usuário nunca fornece senha Google ou YouTube. Não exponha tokens, credenciais, HWIDs em texto puro ou keys em mensagens públicas.

## Deploy

Node.js >=22, instalar com **npm ci --ignore-scripts** e executar **npm start**. O GitHub Actions valida sintaxe e testes unitários com **npm test**. Implantação em Render exige conectar o repositório correto e configurar as variáveis acima.

O repositório atualizado e os backups no Google Drive não implantam automaticamente a nova versão no Discord. No momento de uma publicação, confira os logs e teste um print real com a conta de um moderador.


## Correção de segurança: key somente após comprovante aprovado

A partir de 09/12/2026, **o cargo Discord e as permissões dos canais não bastam**. O bot deve confirmar também que existe um pedido na tabela privada `keyfree_private.requests` com:
- o ID Discord do solicitante;
- `bucket='external_fivem'`;
- `status='approved'`;
- `resolved_at` preenchido após revisão da equipe.

Sem os quatro requisitos, o botão de geração e `/key` retornam **ACESSO NEGADO** sem entregar chaves. O proprietário também não tem exceção; o cargo não é mais atribuído automaticamente ao iniciar o bot. `/corrigir-meu-acesso` só pode restaurar o cargo se o pedido já estiver aprovado.

Uma proteção adicional em PostgreSQL impede que processos antigos emitam novas keys para usuários sem aprovação: há gatilhos em `keyfree_private.stock` e `keyfree_private.claims`. Instalações existentes precisam executar `migrations/20261209_verified_claim_and_resend_limit.sql` (migração já aplicada no Supabase conectado).

**Cliques repetidos não enviam novamente a key ativa.** Se o usuário já recebeu uma key, o botão informa que ela continua válida. Para recuperar uma DM perdida, procure a equipe. Novas keys seguem com validade de **1 hora após a ativação** e intervalo de **2 horas** a partir da emissão anterior.

Um pedido pode ser aprovado automaticamente quando a leitura OCR é suficientemente clara e o @handle oficial está visível. A imagem **não representa prova real da inscrição**. A equipe ainda pode usar `/revisar` em casos recusados erroneamente. O banco continua exigindo um registro `approved` antes de emitir keys.

O banco foi protegido antes do deploy do bot. Se o Render ainda estiver rodando código antigo, ele poderá exibir uma mensagem de erro genérica diante de tentativas bloqueadas, mas o banco não permitirá a nova emissão sem aprovação.

## Correção: print enviado e bot não responde

Se já existe um pedido `pending` no Supabase, novas imagens agora recebem uma resposta. O bot informa o **número do pedido** quando o usuário tenta reenviar no intervalo de 1 minuto. Depois desse intervalo, pode **substituir o print no mesmo pedido** e executar uma nova leitura OCR, sem duplicar solicitações. A imagem antiga não pode sobrescrever o resultado da nova análise se ambas forem processadas simultaneamente.

Arquivos inválidos, prints reutilizados por outras solicitações e erros de OCR também geram uma resposta explicativa no canal quando o bot tem permissão de enviar mensagens.

O usuário deve enviar PNG/JPEG/WebP com até 5 MB no #liberar-acesso. Para mensagens comuns, habilite Message Content Intent no aplicativo Discord e `WATCH_CHANNEL_IMAGES=true` no Render. Se nada for respondido, confirme o deploy do último commit, o status do bot, as permissões **Ver canal / Enviar mensagens / Ver histórico** e os logs do Render.

**Importante:** um print com o texto Inscrito não comprova uma inscrição real. A análise automática apenas auxilia a equipe. O proprietário pode consultar o histórico com `/pendentes`; pedidos nítidos são aceitos automaticamente. Prints duvidosos são encerrados com uma explicação e podem ser reenviados. Uma key só pode ser entregue após o banco registrar `approved` e o bot atribuir o cargo.

## Revisão automática de todas as imagens, antigas e novas

A partir desta revisão, **nenhum print deve ficar indefinidamente parado em status `pending`**. O bot:

1. Analisa cada imagem nova no canal #liberar-acesso e pelo comando `/liberar` sem precisar de `/revisar`.
2. **Aprova visualmente** apenas se o OCR reconhecer o @handle `@CollinsStore-t1r`, o estado inscrito sem contradições e leitura de confiança suficiente (>=80%).
3. Só registra `approved` **após entregar o cargo Discord com sucesso**, mantendo a exigência de cargo e acesso aos canais para gerar keys.
4. Para prints ilegíveis, incertos, com outro canal, erro de OCR ou imagem vencida, registra `rejected`, explica o motivo e pede uma nova imagem. Não aprova qualquer print apenas para eliminar pendências.
5. Na inicialização, e novamente a cada 15 segundos, busca até seis pedidos antigos que estão `pending` há mais de 90 segundos, relê a imagem e conclui o processamento. O resultado é informado por DM quando possível.
6. Cada OCR tem limite de 30 segundos para não deixar pedidos presos. O resultado visual, motivo e método ficam registrados em `visual_evidence` do Supabase.
7. O comando `/pendentes` apresenta os últimos 15 resultados, e o proprietário pode corrigir uma rejeição com `/revisar`.

**Limites:** a leitura é local e gratuita por imagem, mas limitada pelos recursos do Render. O texto do botão pode ser forjado e o sistema não confirma a inscrição real no YouTube. Se o bot estiver offline ou o Render não estiver usando o commit atualizado, o processamento automático não funciona. O bot precisa de permissão **Gerenciar Cargos**, posição de cargo adequada, `WATCH_CHANNEL_IMAGES=true` e Message Content Intent ativada.

## Aprovação manual pelo dono

- **Na imagem**: clique com o botão direito na mensagem original da pessoa em **#liberar-acesso** → **Apps** → **Verificar print**. Somente o proprietário configurado no `OWNER_ID` pode aprovar.
- **Pelo ID**: use `/verificar id:<ID do usuário ou mensagem>` dentro do servidor. Uma mensagem encontrada em #liberar-acesso valida a própria foto; um ID de usuário usa o comprovante mais recente da pessoa.
- Se o watcher estiver desligado, o menu de contexto pode registrar a imagem válida antes de aprovar. Não aceita mensagens sem imagem.
- O bot atribui o **cargo**, grava `approved` no banco, reage com ✅ no print e responde **✅ PRINT APROVADO**, exibindo **Aprovado por: @responsável**. Sem acesso à mensagem antiga, informa que não foi possível marcá-la.
- Não entrega key diretamente. A pessoa ainda precisa passar pelas regras do botão de geração, duração e cooldown.
- Para marcar a imagem o bot precisa de **Ver canal**, **Ler histórico**, **Enviar mensagens** e **Adicionar reações**. Para aprovar precisa de **Gerenciar Cargos** e cargo acima do cargo liberado.

### OCR automático

O OCR tenta ler página completa, texto esparso e regiões do cabeçalho. Se não reconhecer canal e botão, retorna como inconclusivo para revisão manual; não declara que a foto é falsa. Nenhum OCR de screenshot garante 100% de acerto, e uma imagem não comprova a inscrição real diretamente com o YouTube.

### Comando /verificar visível ao proprietário

O comando `/verificar` e o menu **Apps → Verificar print** não exigem mais o filtro Discord **Gerenciar Servidor** para aparecer. Somente o proprietário definido em `OWNER_ID` pode executá-los; outras pessoas recebem acesso negado. Use `/verificar id:16` para o pedido #16, ou informe um ID de usuário ou de mensagem. É necessário atualizar o bot no Render para republicar os comandos no Discord.

### Respostas temporárias no #liberar-acesso

As respostas públicas do checker, tanto as análises de imagem quanto o aviso **✅ PRINT APROVADO**, são apagadas **15 segundos** após serem enviadas. A mensagem original do usuário e a reação ✅ permanecem no canal. Comandos com respostas privadas, como `/verificar` e `/liberar`, continuam privados; o Discord não permite tornar uma resposta comum a uma imagem *ephemeral*. O prazo de exclusão depende do bot continuar online. O registro da aprovação fica salvo no Supabase.

## Mensagens temporárias em todos os canais

Todas as mensagens **normais enviadas pelo Collins Bot** em canais do servidor (inclusive "✅ Sua verificação já foi aprovada", erros e avisos) somem depois de **15 segundos**, não apenas as respostas do OCR. O bot remove mensagens antigas suas até o limite da varredura do histórico ao reiniciar. Mensagens por DM sobre aprovações e recusas também são excluídas após 15 segundos. A key enviada por DM permanece disponível enquanto aguarda ativação e é apagada após o vencimento de 1 hora contado da ativação, desde que o bot tenha acesso à DM.

O único post público permanente do bot é o **painel com o botão Gerar Key Free External**, necessário para emitir keys. O print enviado pelo usuário, o cargo, a reação ✅ e os registros no banco permanecem. Respostas de slash commands continuam privadas (ephemeral).

## Reimportar keys usadas e vencidas

No privado do bot, envie novamente suas keys no comando `/stock`. Uma key que **já passou pelo estoque** pode voltar a ficar disponível **assim que vencer sua validade de 1 hora**, mesmo que o usuário que a recebeu ainda esteja no intervalo de 2 horas para gerar outra. Esse intervalo **continua registrado e obrigatório para o usuário**; a reposição não altera o registro de cooldown. A key não pode estar revogada, vinculada a uma conta ou ter uma utilização ainda ativa. A operação limpa a atribuição antiga, redefine o vencimento e recoloca a key no estoque em transação. O comando informa quantas foram **devolvidas**, quantas ainda estão válidas/em uso e quantas são inválidas. Não recria keys revogadas ou que estejam vinculadas a alguém. **A key reutilizada já foi conhecida por um usuário anterior**, por isso não há isolamento de segredo entre usuários; só reutilize se esse risco for aceitável.

### Limpeza reforçada de mensagens

O bot verifica **#liberar-acesso a cada 5 segundos** e os demais canais a cada **30 segundos**, apagando somente suas próprias mensagens com mais de **15 segundos**, exceto o painel fixo de geração. Na inicialização ele também confere até cinco páginas recentes por canal. Esta rotina não depende do temporizador original nem de receber eventos das próprias mensagens. O Discord não oferece mensagens efêmeras para replies comuns, portanto a solução é apagá-las após o prazo; mensagens privadas de comandos continuam efêmeras. Respostas antigas que estejam fora do histórico buscado não são atingidas pela varredura.

## Reparação automática do cargo após aprovação

Se um pedido está `approved` no Supabase mas o membro não recebeu mais o cargo, o bot **consulta o membro diretamente no Discord, atribui o cargo e consulta de novo** para confirmar. Isso acontece em novos prints, `/liberar`, `/meu-acesso`, antes de gerar uma key e na inicialização para até 100 aprovações recentes/registradas. Se faltar **Gerenciar Cargos**, a posição do cargo do bot não estiver acima do cargo liberado, ou os canais estiverem sem permissão, a resposta avisa que o banco está aprovado mas o acesso não foi concluído; não afirma sucesso. Depois do deploy, confira `/meu-acesso` para ver os quatro itens de acesso. Nenhuma key é gerada enquanto faltar o cargo ou a visibilidade dos canais.

## Antifraude automático de prints, sem API paga

O checker agora exige, antes de aprovar automaticamente, formato estático PNG/JPEG/WebP reconhecido, @handle oficial, botão **Inscrito**, sinais de interface do YouTube e verificação de reutilização entre contas. Ele compara o SHA-256 dos arquivos e também uma assinatura do conteúdo comprimido da imagem, ignorando metadados. Isso impede reaproveitar exatamente a mesma captura de outra conta, mesmo mudando nome do arquivo ou alguns metadados.

Se o conteúdo textual e o tamanho forem quase iguais aos de outra conta, ou metadados mencionarem ferramentas de edição, o bot **não concede cargo automaticamente** e exige revisão manual. Esses sinais **não provam** adulteração, porque telas do mesmo canal podem ser parecidas e editores também têm usos legítimos. O próprio usuário ainda pode reenviar sua foto. O responsável pode usar `/verificar` ou o menu Discord para aprovar após checagem humana. Fotos sem contexto YouTube ou resultados inconclusivos não liberam o cargo. Capturas estáticas não garantem que a inscrição seja real e nenhum algoritmo consegue detectar toda edição.

## Validade começa na ativação da key, não na entrega

Ao importar a key para o `/stock` e ao entregar por DM, o sistema **não inicia a validade**. A key fica reservada, aguardando o cadastro no sistema FiveM. O trigger `collins_private.activate_license_on_registration` define `expires_at` apenas no primeiro registro; nesse instante começa **1 hora**. Um segundo trigger atualiza a data de vencimento do claim do Discord, preservando o cooldown de **2 horas a partir da entrega**. Keys ainda não ativadas permanecem reservadas e não podem ser recicladas por tempo. A DM da key não será apagada antes da ativação; ela é removida depois do vencimento real pelo processo de limpeza do bot. A migração também corrige reservas antigas ainda sem cadastro, sem alterar licenças já vinculadas a contas.
