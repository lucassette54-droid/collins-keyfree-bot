# Collins Licenças | painel recuperado + 4 jogos isolados

Reconstruído a partir do HTML `Collins — Licenças.html` salvo pelo usuário e da estrutura do `remote.zip`. Os arquivos `admin.js`, `admin-tools.js` e `admin.css` **não estavam no HTML salvo**: estes scripts foram **reimplementados**, não recuperados literalmente. Nenhuma key/senha/token real foi copiada da página salva. As pastas `node_modules/` e executáveis `.exe` do `remote.zip` não entram neste código.

## Produtos separados

| Product scope | Jogo | Login |
|---|---|---|
| `admin` | painel central | `/admin` (token de proprietário via cookie HttpOnly) |
| `roblox_remote` | Remote / Roblox | `/v1/register`, `/v1/login`, `/v1/validate` |
| `freefire` | Free Fire | mesmas rotas, com escopo Free Fire |
| `fivem_internal` | FiveM Internal | mesmas rotas, com escopo Internal |
| `fivem_external` | FiveM External | mesmas rotas, com escopo External |

**Separação verdadeira:** cada serviço tem `PRODUCT_SCOPE` fixo no Render. O banco exige `keys.product`, `accounts.product`, `accounts.key_id UNIQUE`, `key_hash UNIQUE` global. Nenhuma rota permite indicar arbitrariamente o produto de outro jogo. O prazo é armazenado como `duration_seconds` e começa na **ativação do cadastro**, não na geração. Login exige senha e HWID, com reset HWID administrado pelo painel. A licença é revalidada no servidor antes de permitir acesso.

## Instalar no Render

Execute `sql/001_hub.sql` no Supabase conectado, sem alterar licenças antigas. Para cada serviço do mesmo repositório GitHub:

- Runtime Node 22 ou superior.
- Build: `cd license-hub && npm ci`
- Start: `cd license-hub && npm start`
- Variáveis: `DATABASE_URL` (URI privada completa do Postgres), `KEY_ENC_SECRET` (32 bytes hexadecimal, igual nos cinco serviços), `AUTH_SECRET` (>=32 caracteres, igual nos quatro serviços de jogo), `PRODUCT_SCOPE` (um dos cinco da tabela). O serviço administrativo também usa `ADMIN_TOKEN` (>=32 caracteres) e `ADMIN_SESSION_SECRET` (>=32 caracteres).
- `DB_SSL=require` por padrão; para um banco em rede privada compatível, ajustar conforme documentação oficial do provedor.
- A aplicação responde `/health` sem banco para diagnóstico, mas **cadastro, login e painel ADMIN não funcionam** sem as variáveis e o schema configurados.

Não coloque `DATABASE_URL`, `ADMIN_TOKEN`, `AUTH_SECRET` ou `KEY_ENC_SECRET` em GitHub, Drive, ZIP ou JavaScript de navegador.

## Painel administrativo recuperado

O HTML reaproveita a organização original: barra lateral, métricas, painel de Remote/Roblox, Free Fire, FiveM Internal, FiveM External, geração, consulta e exportação CSV. As funções de criar, listar, banir/desbanir, renomear, adicionar horas, definir vencimento, excluir chaves **não vinculadas**, liberar HWID, aprovar/recusar pedido de reset foram reconstruídas usando APIs autenticadas. Algumas funções antigas inseguras não foram reaproveitadas (exclusão destrutiva de keys já vinculadas, validade infinita).

## Integração com os loaders

O `loader.zip` de FiveM chama `POST /v1/register` com `username`, `password`, `device`, `key` e `POST /v1/login` com `username`, `password`, `device`, exatamente as rotas deste serviço. O `license_client.h` ainda aponta para **`collins-key-service.onrender.com`**. Para usar o serviço Internal, altere `kHost` para o host `collins-fivem-internal` criado no Render e recompile o loader. O Remote do `remote.zip` usa um cliente WebSocket `/agent` e um serviço próprio (`vcb-hpd3.onrender.com`) com autenticação adicional. **O executável Remote não passa a usar este serviço automaticamente**: é necessária a integração do protocolo e nova compilação. Seu painel novo já possui a aba Remote e a API de licenças, mas não substitui os endpoints WebSocket originais.

## Login assinado V2 (FiveM Internal)

O escopo `fivem_internal` também oferece `POST /v2/login`, que retorna uma resposta ECDSA P-256 assinada em formato IEEE-P1363. O valor `signedPayload` contém exatamente os bytes JSON cobertos pela assinatura; o cliente deve verificar esse texto, não reconstruir o JSON com serialização própria. `GET /v2/public-key` publica somente a chave pública SPKI correspondente e sua impressão digital SHA-256. A chave privada permanece exclusivamente em `LICENSE_SIGNING_PRIVATE_KEY` no Render.

Esse contrato V2 pertence ao **FiveM Internal**. Os outros produtos continuam usando o contrato V1 até que seus loaders sejam atualizados e recebam a respectiva configuração de assinatura. Um loader antigo que chama V1 ou contém outra chave pública não deve tratar a resposta como autenticada.

## Keys e contas antigas

Esta migração é **aditiva** e cria `collins_hub_private` vazia. Ela **não migra keys antigas** da `collins_private.licenses`, nem contas antigas e seus hashes de senha, porque copiar dados de maneira automática pode permitir acesso cruzado ou quebrar logins. O External anterior e o Remote anterior continuam independentes. Migração posterior exige revisão de protocolos e credenciais. Todo ZIP desta entrega é um pacote de **site + backend de licenças**, não o executável do jogo.

## Testes

`npm test` com Node >=22. O pacote não leva dependências instaladas. O `package-lock.json` fixa a versão do driver Postgres.

## Produtos novos e clientes Windows (dezembro 2026)

- `fivem_external`: FiveM External Free (produto preexistente, sem alterar keys antigas).
- `fivem_paid`: FiveM Pago, cliente Windows de `FiveMExternal.zip`, hospedado em `collins-licenses-fivem-paid.onrender.com`.
- `freefire_external`: Free Fire External, cliente Windows de `src-external-organizado (1).zip`, hospedado em `collins-licenses-freefire-external.onrender.com`.

As duas novas categorias têm escopos próprios no banco e `AUTH_SECRET` independente. Todos usam `/v1/login`, `/v1/register`, `/v1/validate`, `/v1/session/verify` e `/v1/device-reset-requests` (os últimos dois para compatibilidade com o cliente C++ WinHTTP). O produto é definido no ambiente Render, nunca confiado no corpo da requisição.

**Importante:** os dois ZIPs originais são projetos C++ para Windows, não serviços Node.js. A API de login roda no Node.js do Render. É preciso recompilar os clientes C++ modificados no Windows; executáveis antigos nos ZIPs ainda apontam ao domínio anterior. Não comite os projetos completos, executáveis e arquivos de build no repositório GitHub público.


## Novo produto: SPOOFER ROB RUN

O produto `spoofer_rob_run` é um escopo de licença independente dos produtos existentes. No painel administrativo, há uma nova entrada na lateral, um filtro de keys e opções nos formulários de geração, lotes, contas, pedidos de HWID e histórico. As chaves de outros produtos não são aceitas nesse escopo.

**Antes de publicar:**
1. Revisar e aprovar o pull request no GitHub.
2. Fazer backup da base atual e aplicar a atualização aditiva de `sql/001_hub.sql` usando o procedimento de migração já existente (o serviço administrativo usa `AUTO_MIGRATE_DB=true`).
3. Criar o serviço `collins-licenses-spoofer-rob-run` no Render (o `render.yaml` descreve o novo serviço, mas não o cria sozinho).
4. Configurar a conexão privada de banco e `AUTH_SECRET`, sem colocar segredos no GitHub.
5. Testar `/health`, cadastro, login, validação e isolamento de keys antes de apontar um cliente para o serviço.

A adição da categoria ao painel **não** recompila nem conecta automaticamente nenhum executável Spoofer. A integração do cliente requer uma alteração separada para usar a URL correta de API.
