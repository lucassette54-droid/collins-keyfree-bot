# Collins Key Free External FiveM — OCR local gratuito

Bot Discord para **External FiveM**, com envio de prints, revisão de acesso por cargo e geração de keys por DM. **Não usa API de IA paga**, nem cobra por imagem. A imagem é lida por **Tesseract.js 6.0.1**, uma biblioteca de OCR de código aberto que roda no próprio servidor.

## Fluxo pelo Discord

1. O usuário envia um print da página de inscrição no canal **#liberar-acesso**. Com a opção de mensagem direta ligada, não precisa usar /liberar. Também é possível usar /liberar com um print anexado.
2. O bot tenta extrair texto **no servidor**. Acompanha a inscrição em diferentes idiomas (por exemplo Inscrito, Subscribed, Suscrito, Abonné, Abonniert, Iscritto). Para idiomas não latinos, os pacotes de idioma precisam estar habilitados no OCR.
3. O resultado é exibido num embed: **verde** (OCR aparentemente compatível), **vermelho** (botão ainda não inscrito), **amarelo** (inconclusivo) ou **cinza** (OCR indisponível). Quando há nome diferente ou o @handle não aparece com clareza, o resultado é **inconclusivo**.
4. Mesmo resultado verde **não comprova a inscrição real**. A imagem pode ser manipulada, o texto pode vir de outro lugar da tela e o OCR pode errar. A equipe confere o print e aprova o pedido com **/revisar** antes de liberar o cargo.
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
- /pendentes: lista pedidos para a equipe, com resultado do OCR.
- /revisar id decisao: aprova ou recusa o pedido e, em caso de aprovação, libera o cargo.
- /meu-acesso: mostra se faltam o cargo ou permissões nos dois canais.
- /corrigir-meu-acesso: corrige o cargo e as permissões do proprietário.
- /stock: importa keys External FiveM válidas no privado do bot, apenas para o dono.
- /estoque: mostra saldo External FiveM.
- /painel: mantém um botão **Gerar Key Free External**.
- /key: gera key se o usuário tiver cargo e acesso aos dois canais.
- /resgatar: tenta reenviar uma key ativa por DM.

Cada key dura uma hora. Outra pode ser gerada duas horas depois da emissão anterior, ou seja, uma hora após o vencimento normal.

## Segurança e privacidade

- Um print é somente **indício visual**, não prova de inscrição. A equipe mantém a decisão final.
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

Sem os quatro requisitos, o botão de geração, `/key` e `/resgatar` retornam **ACESSO NEGADO** sem entregar chaves. O proprietário também não tem exceção; o cargo não é mais atribuído automaticamente ao iniciar o bot. `/corrigir-meu-acesso` só pode restaurar o cargo se o pedido já estiver aprovado.

Uma proteção adicional em PostgreSQL impede que processos antigos emitam novas keys para usuários sem aprovação: há gatilhos em `keyfree_private.stock` e `keyfree_private.claims`. Instalações existentes precisam executar `migrations/20261209_verified_claim_and_resend_limit.sql` (migração já aplicada no Supabase conectado).

**Cliques repetidos não enviam novamente a key ativa.** Se o usuário já recebeu uma key, o botão informa que ela continua válida. Para recuperar uma DM perdida, há `/resgatar`, limitado a **1 reenvio por minuto** no banco. A emissão de novas keys continua com validade de **1 hora** e intervalo de **2 horas** a partir da geração anterior.

Um pedido só muda para aprovado quando a equipe executa `/revisar`. A leitura do print por OCR, mesmo exibindo verde, não representa aprovação real da inscrição. Não aceite o cargo como única prova.

O banco foi protegido antes do deploy do bot. Se o Render ainda estiver rodando código antigo, ele poderá exibir uma mensagem de erro genérica diante de tentativas bloqueadas, mas o banco não permitirá a nova emissão sem aprovação.

## Correção: print enviado e bot não responde

Se já existe um pedido `pending` no Supabase, novas imagens agora recebem uma resposta. O bot informa o **número do pedido** quando o usuário tenta reenviar no intervalo de 1 minuto. Depois desse intervalo, pode **substituir o print no mesmo pedido** e executar uma nova leitura OCR, sem duplicar solicitações. A imagem antiga não pode sobrescrever o resultado da nova análise se ambas forem processadas simultaneamente.

Arquivos inválidos, prints reutilizados por outras solicitações e erros de OCR também geram uma resposta explicativa no canal quando o bot tem permissão de enviar mensagens.

O usuário deve enviar PNG/JPEG/WebP com até 5 MB no #liberar-acesso. Para mensagens comuns, habilite Message Content Intent no aplicativo Discord e `WATCH_CHANNEL_IMAGES=true` no Render. Se nada for respondido, confirme o deploy do último commit, o status do bot, as permissões **Ver canal / Enviar mensagens / Ver histórico** e os logs do Render.

**Importante:** um print com o texto Inscrito não comprova uma inscrição real. A análise automática apenas auxilia a equipe. O proprietário pode conferir o pedido com `/pendentes` e, após revisar o print, decidir por `/revisar id:1 decisao:Aprovar` (com o número real do pedido). Nenhuma key é liberada sem aprovação registrada.
