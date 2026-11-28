# Minha Agenda

Agenda de tarefas de trabalho e estudos. Tem lista, calendário, prioridades e filtros por categoria e matéria. Funciona no PC e no celular.

- Sem configuração, roda no **modo local**: as tarefas ficam só no navegador onde você usa.
- Com o Supabase configurado, as tarefas **sincronizam** entre aparelhos. Cada conta vê só as próprias tarefas.

## 1. Publicar no GitHub Pages

1. Em https://github.com/new, crie um repositório (ex.: `agenda`). Pode ser público: as tarefas não ficam no repositório.
2. Neste computador, na pasta `agenda`:
   ```
   git remote add origin https://github.com/SEU_USUARIO/agenda.git
   git push -u origin main
   ```
   O Git abre uma janela para você entrar na sua conta do GitHub.
3. No repositório: **Settings > Pages > Build and deployment > Source: Deploy from a branch**, branch `main`, pasta `/ (root)`, **Save**.
4. Em 1 a 2 minutos o site fica em `https://SEU_USUARIO.github.io/agenda/`.

## 2. Ligar a sincronização (Supabase, grátis)

1. Crie uma conta e um projeto em https://supabase.com.
2. **SQL Editor > New query**: cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. **Authentication > URL Configuration**: em *Site URL*, coloque o endereço do seu site (`https://SEU_USUARIO.github.io/agenda/`).
4. **Project Settings > API**: copie a *Project URL* e a *anon public key* para o `config.js`.
5. Faça commit e push do `config.js`. Abra o site, clique em **Criar conta**, confirme pelo e-mail e entre.

A *anon key* pode ficar pública. Quem protege as tarefas são as regras de segurança (RLS) criadas pelo `schema.sql`. **Nunca** coloque a chave `service_role` no site.

Se você já usou o modo local antes, use **Exportar backup** antes de ligar o Supabase. Depois de entrar, use **Importar backup**.

## Provas do Classroom

O botão **Adicionar provas do Classroom** cria as provas e entregas de 01/12 a 15/12/2026. Ele não duplica tarefas que já existem.
