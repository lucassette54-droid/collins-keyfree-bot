# Collins External — bot de keys

Bot Discord que entrega keys External por DM, com estoque cifrado, duração de uma hora, próximo pedido após duas horas da entrega, controle concorrente no Postgres e revisão manual. A análise automática é opcional: se OPENAI_API_KEY não estiver configurada ou o serviço falhar, o pedido fica pendente para revisão manual. Um print não comprova autenticidade nem titularidade de uma inscrição; análise automática pode errar. Dar uma key em troca de inscrição infringe os termos do YouTube; avalie esse risco antes de usar o fluxo.

## Comandos

- `/painel`: somente dono, publica instruções no canal configurado.
- `/key print:<imagem>`: no canal configurado, solicita análise. PNG/JPEG/WebP de até 5 MB.
- `/resgatar`: recupera key ainda válida ou resgata aprovação recente.
- `/stock arquivo:<txt>` ou `/stock keys:<texto>`: apenas dono e apenas na DM do bot; uma key External por linha. A key é reservada ao estoque e terá seu vencimento ajustado para uma hora quando entregue.
- `/pendentes`: somente dono, lista até três pedidos de revisão.
- `/revisar id:<id> decisao:<Aprovar|Recusar>`: somente dono; ao aprovar, a pessoa recebe instrução por DM para usar `/resgatar` em até 15 minutos.

IDs configurados: canal `1579604618659495936`, administrador `1360135039786029149`. A liberação por key não associa a key ao hardware; quem receber a key pode compartilhá-la. Se a DM falhar durante uma solicitação, o bot apresenta a key em resposta privada temporária. A key já emitida pode ser recuperada enquanto estiver válida. Prints e identificadores são armazenados para revisão; não compartilhe o painel administrativo. Após 15 minutos, um pedido aprovado não resgatado precisa ser refeito.

## Implantação

1. Aplique `schema.sql` no mesmo projeto Supabase usado pelo serviço de licenças. Ele cria `keyfree_private`; não apaga dados existentes. O usuário de banco do bot deve ter acesso a `keyfree_private` e às tabelas de licenças necessárias em `collins_private`. Mantenha a URL de conexão do banco em segredo.
2. Suba este diretório em um repositório GitHub. Não suba `.env`, tokens ou arquivos de estoque.
3. Crie um **Web Service** no Render e configure as variáveis diretamente na aba Environment: `DISCORD_TOKEN`, `DATABASE_URL` (URL do Postgres/pooler com TLS), e `STOCK_ENCRYPTION_KEY` (32 bytes aleatórios em base64; guarde essa chave com segurança e não a altere depois de inserir estoque). Opcional: `OPENAI_API_KEY` e `OPENAI_VISION_MODEL`. Para gerar `STOCK_ENCRYPTION_KEY` localmente: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
4. Sem `OPENAI_API_KEY`, todos os prints vão para revisão manual. Ao configurar uma API de visão, imagens são enviadas à OpenAI; isso pode gerar custos e precisa ser informado aos participantes. O padrão de modelo é `gpt-4.1-mini` e pode ser configurado.
5. O plano gratuito do Render pode hibernar o serviço, o que desconecta um bot de gateway; portanto, não garante disponibilidade contínua. Um worker pago é a opção para funcionamento contínuo.
6. Inicie o serviço, confira `/health`, convide o bot com escopos `bot` e `applications.commands`, e execute `/painel`. Discord precisa permitir enviar mensagens no canal e DMs aos usuários quando disponíveis.

O token do Discord compartilhado em conversa deve ser substituído no Discord Developer Portal e o novo inserido diretamente no Render. Nunca coloque tokens no código ou no GitHub. Teste com keys reservadas para testes; não publique nenhuma key real em canal público.

## Testes

`npm ci --ignore-scripts` seguido de `npm test`. Os testes unitários usam objetos de banco simulados; não substituem testes de integração em Postgres, Discord e Render. Execute um teste real controlado antes de anunciar o serviço.
