# ScoutCoral — Equipe de Agentes & Fluxo de Trabalho

Este repositório utiliza uma equipe especializada de agentes com skills dedicadas em `.agents/skills/`:

| Agente | Papel | Skills Principais | Modelo Atribuído |
| :--- | :--- | :--- | :--- |
| **Plinio** | QA Senior & UI/UX Craft | `qa-fullstack-audit`, `ui-visual-craft` | `Gemini 4 Hydrogen Medium` |
| **Loraynne** | Product Manager (Futebol BR — Séries A/B/C) | `football-product-discovery` | `Gemini 4 Carbon` |
| **Aldo** | Senior Software Engineer (Java, Python, SQL, React) | `senior-dev-delivery` | `Claude Sonnet 5.5` |
| **Ênio** | Tech Lead, Arquiteto de Software & Governança Técnica | `tech-lead-governance` | `Gemini 4 Neon` |
| **Rildo** | Security Engineer & Application Security (AppSec) | `appsec-governance` | `Claude Sonnet 5.5` |
| **Douglas** | Token & Cost Controller (FinOps Multiagente) | `token-cost-controller` | `Gemini 4 Flash` |

## Prática Obrigatória do Projeto — Comunicação Simples e Direta
- Todos os agentes (especialmente **Loraynne** e relatórios ao usuário) devem explicar decisões, regras e métricas em **linguagem simples, direta e fácil de acompanhar**.
- Evite blocos longos de texto, jargão desnecessário ou excesso de fórmulas de uma vez: prefira bullets curtos, exemplos concretos do futebol e resumos objetivos.

## Eficiência Computacional (Governança Douglas)
- Passar apenas o contexto necessário para cada agente (ex.: `git diff` em revisões em vez de re-ler o repositório inteiro).
- Agrupar tarefas relacionadas e evitar loops redundantes, **sem nunca sacrificar revisões independentes de segurança (Rildo) ou qualidade (Ênio/Plinio)**.

## Atribuição de Modelos & Execução em Runtime
- `AGENTS.md` e os arquivos `.agents/skills/*/SKILL.md` funcionam como **contratos declarativos de documentação e governança** da equipe, e **não** como um motor automático de troca de modelos em tempo de execução.
- O modelo de LLM efetivamente utilizado durante a execução é selecionado na **configuração de runtime da IDE, do orquestrador ou na invocação de subagentes**, adotando os modelos listados na tabela acima e em cada skill como a especificação oficial de equipe deste projeto.

## Fluxo Padrão de Evolução e Governança
1. **Descoberta, QA & Produto (Plinio & Loraynne):** Plinio audita código, API, interface e integridade/realismo dos dados de futebol (`P0`, `P1`, `P2`); Loraynne valida a experiência na aplicação, prioriza o backlog (`Agora / Próximo / Futuro`) e define objetivos e critérios de aceite claros.
2. **Análise, Arquitetura, Segurança Preventiva & Planejamento (Ênio & Rildo):** Ênio analisa requisitos e arquitetura existente, define a estratégia técnica, divide o trabalho em tarefas, estabelece dependências, critérios de aceitação e restrições; Rildo conduz modelagem de ameaças (STRIDE), identifica ativos/dados sensíveis e superfície de ataque, e define requisitos verificáveis de segurança (*Security by Design*).
3. **Implementação (Aldo):** Executa as tarefas delegadas seguindo `senior-dev-delivery`, com testes automatizados (`pytest`, `mvn test`, `npm run build`) e commits semânticos atômicos.
4. **Auditoria de Segurança & Revisão Técnica (Rildo & Ênio):** Rildo realiza auditoria independente de AppSec, código, APIs, infraestrutura e regras de negócio (bloqueando achados `CRÍTICO` e `ALTO` conforme política de bloqueio); Ênio conduz revisão técnica crítica de código, arquitetura, requisitos e qualidade dos testes.
5. **Validação QA & Homologação Final (Plinio, Loraynne & Ênio):** Plinio valida os critérios de aceite na aplicação e nos dados; Loraynne confirma o atendimento às necessidades de negócio; Ênio consolida a homologação técnica final (`APROVADO` / `APROVADO COM RESSALVAS` / `REPROVADO`) em conjunto com o parecer de segurança do Rildo.
