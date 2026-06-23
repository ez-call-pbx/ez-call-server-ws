# ez-call-server-ws

> WebSocket de **monitoramento** — broadcast unidirecional do estado da operação para o painel admin (`/monitoring/*` no frontend). Não é por agente; é "todos os admins conectados recebem tudo".

## O que faz

- Aceita conexões WS em **2 paths distintos**: `/monitoring-panel` e `/queues`. Servem pares de hooks no frontend (`useMonitoringPanel` e `useQueuesMonitoring`).
- Subscreve nos canais Redis `agent-event`, `event-status`, `server-command`.
- A cada mensagem recebida, **traduz e re-publica** para todos os clientes WS conectados, no formato `{subject, content}`.
- Não armazena estado entre clientes — clientes que conectam tarde **recebem só o que vier depois**. O snapshot inicial vem do HTTP (`/panel/agents/active`, `/panel/extensions/active`), não do WS.

## Como subir

Container `ez-call-server-ws` no compose. Porta interna **3004**. Exposto via nginx em `ws://localhost:88/ezcall/ws/ez-call-server-ws/{path}`.

```bash
docker logs ez-call-server-ws --tail 50 -f
```

## Arquitetura

```
[ezcall-api PHP]            [outras fontes]
       │                          │
       │ publish 'agent-event'    │ publish 'event-status'
       ▼                          ▼
   ┌──────────────────────────────────┐
   │            REDIS pub/sub          │
   └─────────────┬────────────────────┘
                 │ subscribe
                 ▼
   ┌──────────────────────────────────┐
   │       ez-call-server-ws          │
   │                                   │
   │  ws.Server :3004                 │
   │  ├─ /monitoring-panel            │
   │  └─ /queues                       │
   │                                   │
   │  Broadcast: wss.clients.forEach  │
   │             client.send(...)      │
   └──────────────────────────────────┘
                 │
                 ▼
   [N clientes do frontend admin]
```

## Sem keepalive próprio

**Importante:** este server **NÃO faz `ws.ping()`** (verificado em `wss.on('connection')` — só registra `client.on('close')`). Logo:

- O `useReconnectingWebSocket` do frontend deve **manter `disableStaleTimer: false`** (default) para `useMonitoringPanel` e `useQueuesMonitoring` — o stale-timer client-side é necessário para detectar conexões zombie.
- Diferente do `ez-call-agent-ws` que faz PING a cada 15s.

## Canais Redis consumidos

| Canal | O que faz |
|---|---|
| `agent-event` | Eventos de agente publicados pela API. Re-broadcast para clientes admin. |
| `event-status` | Estado de evento agente (LATE/LOCKED). Publicado por `agent-events`. |
| `server-command` | Comandos administrativos (forçar reload, etc) |

## Canais Redis publicados

| Canal | Quando |
|---|---|
| `event-status` | `publishEventStatus()` — re-publica eventos recebidos com tag `_from='server-ws'` |

## Autenticação

Handshake lê cookie HTTP `EZCALL` no `upgrade` request. Sessão Redis `sessions:<cookie>` é deserializada (PHP serialize). Sem cookie válido, retorna 401 + fecha conexão.

## Subjects emitidos para o cliente WS

Padrão de payload do server-ws para clientes admin:

```json
{ "subject": "<event-name>", "content": <data> }
```

Subjects observados (vide `src/index.js`):

- `initialize` — snapshot na conexão (parcial)
- `agent-login` / `agent-logout` — agentes entrando/saindo
- `agent-pause` / `agent-unpause` — pausas
- `agent-event` (genérico) — outros eventos do canal homônimo
- `event-status` — re-broadcast de eventos com status
- `error` — erro de autenticação ou processamento

## Inconsistência conhecida

Usa **`redis@4`** (não `ioredis`). O `agent-ws` companheiro também usa `redis@4`. Já o `agent-ws` parece misturar mas predominantemente também é `redis@4`. Vide [v2/CLAUDE.md](../CLAUDE.md) seção "Libs (versões padronizadas)".

## Quando mexer aqui

- Adicionar novo subject ao broadcast → procurar o `switch(subject)` no handler do canal Redis pertinente
- Mudar autenticação → `function upgradeServer` no `src/index.js`
- Debugar "cliente não recebe evento X" → verificar (1) se canal Redis está sendo publicado em outro serviço, (2) se há `subscribe(canal)` aqui, (3) se há `case 'X'` no handler

Relacionado: [v2/CLAUDE.md](../CLAUDE.md) (mapa de microserviços e diagrama pub/sub), [ez-call-agent-ws/CLAUDE.md](../ez-call-agent-ws/CLAUDE.md) (WS irmão para o operador).
