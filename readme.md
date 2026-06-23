# Sistema de Transmissão de Chamadas e Status de Agentes de Call Center

Este projeto tem como objetivo transmitir em tempo real o status das chamadas e dos agentes de um call center. Ele permite que o painel de gerenciamento de agentes forneça informações importantes para a tomada de decisão, melhorando a eficiência e o atendimento ao cliente.

## Conexão ao Servidor Redis

O sistema se conecta ao servidor Redis e se inscreve nas publicações dos canais:

- **agent-event**: relacionado ao status dos agentes.
- **call-status**: relacionado ao status das chamadas.

Ao "ouvir" essas assinaturas (subscriptions), o sistema envia via WebSocket os status atualizados dos agentes e das chamadas. Dessa forma, as informações são transmitidas em tempo real para o painel de gerenciamento, permitindo monitoramento e análise imediata das operações do call center.

---

**Principais Funcionalidades:**

- **Transmissão em Tempo Real**: Atualizações instantâneas sobre o status dos agentes e das chamadas.
- **Integração com Redis**: Utiliza o Redis como intermediário para publicação e assinatura de eventos.
- **Comunicação via WebSocket**: Garante a entrega eficiente e rápida das informações para o painel de gerenciamento.
- **Melhoria na Tomada de Decisão**: Proporciona dados precisos para supervisores e gestores, auxiliando na otimização de recursos e atendimento ao cliente.

---

**Como Iniciar:**

1. Certifique-se de que o servidor Redis esteja instalado e configurado.
2. Clone este repositório em sua máquina local.
3. Instale as dependências necessárias executando `npm install`.
4. Inicie o aplicativo com `npm start`.
5. O aplicativo começará a escutar os eventos do Redis e transmitir as informações via WebSocket.

---

**Requisitos do Sistema:**

- Node.js v12 ou superior.
- Redis v5 ou superior.

---

**Contribuição:**

Contribuições são bem-vindas! Sinta-se à vontade para fazer um fork do projeto, implementar melhorias e enviar um pull request.

---

**Licença:**

Este projeto está licenciado sob os termos da [MIT License](LICENSE).
