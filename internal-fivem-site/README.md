# Collins Internal FiveM · Portal de keys separado

Portal **exclusivo de licenças INTERNAL FIVEM**, construído como serviço independente do `collins-key-service` External. Inclui página responsiva, cadastro por key, login com senha e hash de dispositivo, ativação de validade só no cadastro e emissão de novas keys via script administrativo.

## Arquivos e separação

- `public/` interface portuguesa em tons escuros e dourados, sem bibliotecas externas.
- `src/auth.mjs` verifica **sempre** `product='fivem'` e **rejeita** labels `EXTERNAL FIVEM%`.
- `internal_key_private.accounts` conta e senha exclusiva do novo site, **não usa** `collins_private.accounts` que pode conter acessos antigos/External.
- `sql/001_internal_isolation.sql` cria a tabela privada, aplica restrições e inicia a validade na primeira ativação.
- `scripts/issue-key.mjs` gera keys novas com label `INTERNAL FIVEM`; a key em texto puro é exibida **uma única vez**.
- Compatível com `/v1/register` e `/v1/login` usados no `license_client.h` do loader enviado.

## Pré-requisitos

Node 22+, PostgreSQL do Supabase, host HTTPS. Defina `DATABASE_URL` no **servidor**. Não exponha esse segredo nem uma chave service_role ao navegador. Copie `.env.example`, configure variáveis no Render e rode `npm ci && npm start`.

### Supabase

1. Execute `sql/001_internal_isolation.sql` **somente uma vez**, revisando primeiro com o administrador do banco.
2. Mantenha `internal_key_private` fora da Data API e sem grants `anon`/`authenticated`.
3. Conexão de banco da API deve ter acesso apenas às tabelas necessárias. Use conexão TLS.
4. Keys antigas Internal já vinculadas em `collins_private.accounts` **não são reaproveitadas**. A migração desses usuários exige compatibilidade com o antigo formato de hash de senha; o novo cadastro começa isolado.

### Deploy no Render

Crie **outro Web Service**, separado do External, apontando para o projeto/diretório `internal-fivem-site`:

- Build command: `npm ci`
- Start command: `npm start`
- Root Directory: `internal-fivem-site` (se o código estiver no monorepo).
- Environment: `DATABASE_URL`, `NODE_ENV=production`, `TRUST_PROXY=true`.
- Nenhum domínio ou senha do External deve ser reutilizado no frontend.

### Loader Windows

O ZIP original contém `license_client.h`, que envia o hash de dispositivo para `/v1/login` e `/v1/register`, mas aponta para `collins-key-service.onrender.com` (External). Depois que o novo serviço Internal tiver URL própria, altere **somente o host do loader INTERNAL**:

```cpp
static constexpr wchar_t kHost[] = L"SEU-NOVO-HOST-INTERNAL.onrender.com";
```

Não modifique o loader External. Não inclua `https://` em `kHost` porque o WinHTTP já usa HTTPS. A interface web não consegue ler o HWID do Windows, portanto o campo de hash de dispositivo pede o identificador SHA-256 exibido pelo loader; o loader o fornece automaticamente.

### Endpoints

`POST /v1/register`: `{ "username": "usuario", "password": "senha-segura", "device": "<sha256-64hex>", "key": "INT-..." }`. Em sucesso, HTTP **201** e `{ "ok": true, "product": "internal_fivem", "expiresAt": "ISO" }`.

`POST /v1/login`: `{ "username": "usuario", "password": "senha-segura", "device": "<sha256-64hex>" }`. Em sucesso, HTTP **200** e `{ "ok": true, "product": "internal_fivem", "expiresAt": "ISO" }`.

`GET /health`: `{ "ok": true, "service": "internal_fivem" }`.

### Gerar novas keys Internal

Execute **somente no console administrativo** `npm run issue:key` com `DATABASE_URL` configurada. Não há rota pública para criar keys. A key entra em `collins_private.licenses` com `product='fivem'`, `label='INTERNAL FIVEM'`, `expires_at=NULL` e duração de 1 hora após ativação.

## Segurança e ressalvas

- Senhas em `scrypt` com sal aleatório; consultas SQL parametrizadas; bloqueio de tentativas por IP; bind do primeiro dispositivo em SHA-256.
- O Internal recusa explicitamente qualquer key External ou Free Fire; o filtro também existe no trigger do Supabase.
- **O site External permanece inalterado.** Para garantir a separação nos **dois sentidos**, o backend External deve também rejeitar keys Internal. Não é possível verificar ou corrigir esse backend apenas com o loader.zip.
- Não reclassifique as licenças antigas nem recicle as que estão vinculadas a contas. As 4 contas Internal antigas em `collins_private.accounts` exigem plano de migração específico.
- A identidade de dispositivo baseada em MachineGuid e senhas exige tratamento cuidadoso; HTTPS é obrigatório em produção.
- A aparência web é funcional, mas a produção depende de aplicar a migração, instalar dependências e configurar o serviço independente. O ZIP não hospeda o site sozinho.

## Testes

`npm test` executa testes de senha, categoria, validação de dispositivo, fluxo de cadastro e login e separação de produtos, usando banco simulado. Faça **teste de integração no Supabase de staging** antes de mudar produção.
