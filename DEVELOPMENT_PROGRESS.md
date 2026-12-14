# DEVELOPMENT_PROGRESS — Reestruturação Domínio dos Distritos

Última atualização: 2026-12-13

## FASE 1 — Auditoria Completa (CONCLUÍDA)

### Sistemas já existentes e funcionais (preservados)
- **Motor Gráfico & Mapa (`src/engine/PixiCityEngine.ts`, `mapGenerator.ts`, `coastalWall.ts`):** perspectiva isométrica PixiJS 8, biomas, sombras solares dinâmicas + AO, ciclo automático dia/noite com iluminação aditiva, água costeira/praias/ondas, viewport culling de árvores e construções, `terrainVersion` O(1) sem engasgos ao construir.
- **Câmera & Mobile (`CityCanvas.tsx`, `PixiCityEngine.ts`, `MainActivity.java`, `graphicsSettings.ts`, `haptics.ts`):** pan/zoom suave, teclado/mouse/toque/pinça, tela cheia, modo cinematográfico (H), modo horizontal Android (`sensorLandscape`), botão Voltar inteligente, auto-save ao minimizar, perfil mobile 60 FPS e sprites otimizados (-71,8 MB).
- **Construções & Obras (`buildings.ts`, `constructionStages.ts`, `PropertyPanel.tsx`):** 7 estágios de obra, níveis de evolução, valorização, rotação e movimentação.
- **Ruas & Tráfego (`roadNetwork.ts`, `trafficMotion.ts`, `railway.ts`, `vesselNavigation.ts`):** conexão automática, semáforos, pedestres, carros (1 por casa), ônibus, trens, barcos e veículos de emergência.
- **Infraestrutura (`infrastructureEngine.ts`, `infrastructureConfig.ts`, `InfrastructureCenterPanel.tsx`):** produção, consumo, sobrecarga e camadas visuais de energia, água, esgoto, lixo e telecomunicações.
- **População & Economia (`populationEngine.ts`, `economy.ts`, `economyCatalog.ts`, `EconomyLedgerModal.tsx`):** agentes/famílias, empregos, satisfação, impostos R/C/I, empréstimo municipal, histórico e fluxo de caixa.
- **Notícias & Desastres em Tempo Real (`cityNews.ts`, `DistritoNewsTicker.tsx`, `CityNewspaperModal.tsx`):** clima vivo, alerta de radar de meteoro, destruição real de casas/prédios/ruas, progressão de incêndio até desabamento e escombros.

### Problemas e lacunas encontrados na auditoria
1. **Alertas sobre prédios no mapa (`PixiCityEngine.ts` `renderBuildingAlerts`):** ainda desenhavam rótulos de texto largos (`"Sem Energia"`, `"Sem Água"`) poluindo o mapa quando vários prédios ficam sem recurso.
2. **Persistência parcial (`saveSystem.ts`):** `activePolicyIds`, `municipalLoanDebt`, `departmentBudgets`, `dayNightMode`, `disastersEnabled` e `newsFeed` não estavam sendo incluídos no snapshot de salvamento/restauração.
3. **Secretarias Municipais & Aprovação Popular (`CityHallModal.tsx`, `useGameStore.ts`, `economy.ts`):** faltava orçamento ajustável por secretaria (Saúde, Educação, Segurança, Infraestrutura, Meio Ambiente) com impacto financeiro real na folha municipal e índice calculado de aprovação popular.
4. **Causalidade no Distrito News (`cityNews.ts`):** notícias diárias eram rotacionadas por módulo do dia; devem priorizar diagnósticos reais da cidade (falta de energia/água, desemprego alto, dívida pública, superávit ou alta aprovação).
5. **Scripts antigos de verificação (`scripts/verify-*.ts`):** alguns importavam módulos sem extensão `.ts` sob Node ESM nativo. Criar suíte integrada limpa `scripts/verify-master-systems.ts`.

---

## Plano de Execução Progressiva

- [x] **FASE 1** — Auditoria completa e registro em `DEVELOPMENT_PROGRESS.md`
- [x] **FASE 2-3** — Substituir avisos de texto no mapa por ícones compactos (⚡/💧/🚰/🗑️/🛣️) em `PixiCityEngine.ts`
- [x] **FASE 5-6** — Integrar despesas e impacto de felicidade das secretarias na economia real (`municipalDepartments.ts` + `useGameStore.ts`)
- [x] **FASE 7-8** — Secretarias Municipais + Orçamento por Secretaria (50%–150%) + Aprovação Popular no `CityHallModal.tsx` + Distrito News 100% causal (`cityNews.ts`)
- [x] **FASE 9-10** — Persistência completa no `saveSystem` / `SaveDataV1` (`departmentBudgets`, `dayNightMode`, `disastersEnabled`, `activePolicyIds`, `municipalLoanDebt`) + suíte integrada `scripts/verify-master-systems.ts` + `oxlint` / `tsc` / `vite build` / Release Android `v1.0.8`
