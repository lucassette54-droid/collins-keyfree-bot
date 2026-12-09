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
