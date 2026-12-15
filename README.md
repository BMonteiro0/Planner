# Planner

Planner pessoal em tema escuro que reúne calendário (Teams + Google Calendar), progresso de cursos e um atalho para o app financeiro. A estrutura de módulos permite adicionar novas funcionalidades depois.

Visual: Opção A ("Modern + Clean"). Títulos em IBM Plex Serif, texto em Roboto, números em JetBrains Mono, cor principal `#553F83`.

## Rodando localmente

Requer Node.js 20+.

```bash
npm install
cp .env.example .env.local   # depois preencha os valores
npm run dev                  # http://localhost:5173
```

Outros comandos: `npm run build` (gera `dist/`), `npm run preview`, `npm run lint`.

### Usando este PC como servidor

```bash
npm start   # gera a versão otimizada e serve em http://localhost:5173
```

Neste PC, use `http://localhost:5173`. Os logins da Microsoft e do Google só aceitam os endereços cadastrados neles, e só aceitam `localhost` ou HTTPS.

### Acesso pelo Tailscale (PC e celular)

Com o Planner rodando, publique-o só dentro da sua rede Tailscale, com HTTPS:

```bash
tailscale serve --bg 5173
tailscale serve status    # mostra o endereço https://<nome-do-pc>.<tailnet>.ts.net
```

- Use `serve`, nunca `funnel`: o `funnel` abre o app para a internet.
- O Vite já aceita endereços `.ts.net` (`allowedHosts` em `vite.config.ts`).
- Cadastre também o endereço `.ts.net` nos provedores: `https://<nome-do-pc>.<tailnet>.ts.net/redirect.html` na Microsoft (SPA) e `https://<nome-do-pc>.<tailnet>.ts.net` nas origens JavaScript do Google.
- Os cursos ficam no PC: o que você cadastra no celular aparece no computador, e vice-versa. A tela recarrega ao voltar para o app e a cada minuto.

## O que já funciona

| Módulo | Situação |
| --- | --- |
| Início | Agenda de hoje e amanhã, aulas do dia, semana, cursos em andamento, atalho financeiro |
| Calendário | Visão de mês (com painel do dia) e de semana; conecta Microsoft (Teams/Outlook) e Google Calendar, somente leitura |
| Aulas | Grade da faculdade: aulas de hoje (com a atual e a próxima), grade da semana, importação por PDF ou foto e edição |
| Cursos | Cadastro, abas Em andamento / Quero fazer / Concluídos, progresso de 0 a 100% |
| Financeiro | Link para o seu app, definido em `VITE_FINANCE_URL` |
| Módulos | Lista dos módulos ativos e dos próximos |

Os cursos ficam salvos neste PC, em `data/courses.json` (fora do git), pela API `/api/courses` que o próprio Vite serve em `npm run dev` e `npm start` (`server/courses-api.ts`). Assim o PC e o celular veem a mesma lista. A cada gravação a versão anterior fica em `data/courses.backup.json`. Os calendários são lidos ao vivo, direto da Microsoft e do Google.

A grade de aulas fica em `data/classes.json` (`server/classes-api.ts`). Para importar, envie o PDF da tela de horários do Sistema Alunos ou uma foto/print dela: o PDF é lido pelo texto (`pdfjs-dist`) e a foto por OCR (`tesseract.js`, com o idioma português vindo de `node_modules`, sem nada sair do PC). O texto é interpretado em `server/classes-parser.ts`, e você confere e corrige as aulas antes de salvar. Os horários do dia são 7:15–8:45, 9:00–10:30 e 10:45–12:15; o local `CAMPUS I A-02 BL-D SL-101` aparece como "Bloco D · Sala 101 / Campus I · Área 02".

## Configurando a sincronização de calendários

### Microsoft Teams / Outlook

As reuniões do Teams ficam no calendário do Outlook, lido pelo Microsoft Graph.

1. Acesse o [portal do Microsoft Entra](https://entra.microsoft.com) › **App registrations** › **New registration**.
2. Em **Supported account types**, escolha a opção que inclui contas de trabalho e pessoais (ou só o seu tenant).
3. Em **Redirect URI**, escolha a plataforma **Single-page application (SPA)** e informe `http://localhost:5173/redirect.html`.
4. Em **API permissions**, confirme `User.Read` e adicione `Calendars.Read` (Microsoft Graph, delegated).
5. Copie o **Application (client) ID** para `VITE_MS_CLIENT_ID` no `.env.local`.

> Algumas empresas exigem que o administrador aprove apps de terceiros. Se o login mostrar "precisa de aprovação do administrador", peça ao TI ou use um tenant próprio.

### Google Calendar

1. No [Google Cloud Console](https://console.cloud.google.com), crie um projeto e ative a **Google Calendar API**.
2. Configure a **tela de consentimento OAuth**. Enquanto o app estiver em modo de teste, adicione seu e-mail como usuário de teste.
3. Em **Credentials** › **Create credentials** › **OAuth client ID**, escolha o tipo **Web application**.
4. Em **Authorized JavaScript origins**, adicione `http://localhost:5173`.
5. Copie o **Client ID** para `VITE_GOOGLE_CLIENT_ID` no `.env.local`.

O acesso ao Google dura cerca de 1 hora por sessão. Quando expira, o Planner mostra **Reconectar**.

Ao publicar o app em outro endereço, adicione esse endereço nos dois provedores (redirect URI na Microsoft, origem JavaScript no Google).

## Estrutura

```
src/
  modules/registry.ts        módulos do menu (adicione novos aqui)
  pages/                     uma página por módulo
  features/calendar/         contexto, tipos e provedores (microsoft.ts, google.ts)
  features/courses/store.ts  dados dos cursos (cliente da API)
  features/classes/          grade de aulas: horários, formatação do local e cliente da API
  components/                Sidebar, Icon, EventList, ClassList
server/
  courses-api.ts             API dos cursos, grava em data/courses.json
  classes-api.ts             API das aulas, grava em data/classes.json e lê PDF/foto
  classes-parser.ts          interpreta o texto da grade (PDF ou OCR)
  index.css                  tokens de design e estilos
redirect.html                página de retorno do login da Microsoft
```

### Adicionando um módulo

1. Crie a página em `src/pages/MeuModuloPage.tsx`.
2. Adicione uma entrada em `src/modules/registry.ts` (`kind: 'internal'`, `path`, `icon`).
3. Registre a rota em `src/App.tsx`.
