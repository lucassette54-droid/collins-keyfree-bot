# Lotes e validades + exclusão segura por produto

## Agrupamento de geração

Cada chamada em **Gerar novas keys** cria um identificador UUID para todas as keys daquele pedido e grava a validade original. A aba **Lotes e validades** organiza pilhas por **produto + prazo original**: Diário (24 h), Semanal (7 d), Mensal (30 d), Trimestral (90 d), Anual (365 d) e outras durações. Cada pilha expande seus lotes, mostra o dia de criação, o total de keys, disponíveis, ativadas, ativas, vencidas e banidas, com a primeira e a última data de vencimento das keys ativadas.

**Keys anteriores à atualização:** o banco não registrava o identificador do lote. O painel exibe agrupamentos históricos estimados por produto, prazo atual e dia de criação, claramente identificados. Keys não ativadas não possuem vencimento: ele começa na ativação.

A visão de lotes consulta agregações no servidor, sem depender da listagem individual limitada a 2.000 keys por produto. São exibidos até 5.000 grupos recentes; o painel avisa quando há mais grupos.

## Excluir todas as keys de uma aba

1. Abra **Licenças** e escolha **um** produto. Na aba **Todas** não há exclusão total.
2. Clique **Excluir todas • Produto**.
3. Confira a prévia exata (keys, contas vinculadas e resets) obtida do banco.
4. Baixe um backup completo cifrado e guarde a chave KEY_ENC_SECRET fora do Render.
5. Digite a frase exata de confirmação, marque o aviso e confirme uma segunda vez.
6. O servidor verifica se o total não mudou e apaga **somente aquele produto** dentro de uma transação, na ordem: pedidos HWID, contas, keys. Depois grava a auditoria sem remover dados de outros produtos.

**Aviso:** contas vinculadas também são excluídas, interrompendo seus logins. A operação não pode ser desfeita diretamente. Apenas um backup recuperado para um banco vazio permite restauração. Não execute durante alterações ativas de contas ou sem avisar seus clientes. Publicar o recurso **não executa nenhuma exclusão**.

## Backup e migração

O backup cifrado AES-256-GCM passa a incluir identificador de lote e prazo original. Backups anteriores à atualização continuam aceitos: entram como chaves históricas sem ID original e com prazo preservado. Não guarde backups, credenciais ou tokens administrativos no GitHub público.
