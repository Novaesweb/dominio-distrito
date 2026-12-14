import assert from 'node:assert/strict';
import {
  DEFAULT_DEPARTMENT_BUDGETS,
  computeDepartmentImpact,
  computePopularApproval,
} from '../src/data/municipalDepartments.ts';
import { buildDailyCityNews } from '../src/data/cityNews.ts';
import { CITY_POLICIES, computeCityPolicyModifiers } from '../src/data/cityPolicies.ts';
import { isNewerVersion } from '../src/data/appVersion.ts';

// 1. Secretarias Municipais — Orçamento 100% deve ter delta neutro
const neutral = computeDepartmentImpact(DEFAULT_DEPARTMENT_BUDGETS, 20);
assert.equal(neutral.averageFundingPct, 100);
assert.equal(neutral.dailyBudgetDelta, 0);
assert.equal(neutral.happinessDelta, 0);

// 2. Investimento 150% aumenta custo diário e felicidade
const highFunding = computeDepartmentImpact(
  { health: 150, education: 150, security: 150, infrastructure: 150, environment: 150 },
  20
);
assert.equal(highFunding.averageFundingPct, 150);
assert.ok(highFunding.dailyBudgetDelta > 0, 'Investimento 150% deve gerar custo extra');
assert.ok(highFunding.happinessDelta > 0, 'Investimento 150% deve elevar felicidade');

// 3. Corte 50% gera economia mas reduz felicidade
const cutFunding = computeDepartmentImpact(
  { health: 50, education: 50, security: 50, infrastructure: 50, environment: 50 },
  20
);
assert.ok(cutFunding.dailyBudgetDelta < 0, 'Corte 50% deve gerar economia');
assert.ok(cutFunding.happinessDelta < 0, 'Corte 50% deve reduzir felicidade');

// 4. Aprovação Popular reage a impostos, desemprego e desastres
const highApproval = computePopularApproval({
  happiness: 85,
  unemploymentRate: 4,
  avgTaxRate: 8,
  activeDisastersCount: 0,
  averageFundingPct: 120,
});
const lowApproval = computePopularApproval({
  happiness: 45,
  unemploymentRate: 28,
  avgTaxRate: 18,
  activeDisastersCount: 2,
  averageFundingPct: 60,
});
assert.ok(highApproval > lowApproval + 30, 'Aprovação deve refletir situação real da cidade');

// 5. Distrito News causal — falta de energia tem prioridade sobre notícias genéricas
const powerNews = buildDailyCityNews({
  day: 5,
  cityName: 'Porto Novo',
  population: 120,
  happiness: 75,
  weather: 'sunny',
  buildingCount: 15,
  netPerTick: 400,
  unsuppliedPower: 4,
});
assert.ok(powerNews.headline.includes('Energia'), 'Manchete deve reportar falta real de energia');
assert.equal(powerNews.urgent, true);

// 6. Distrito News causal — desemprego alto vira manchete econômica
const jobsNews = buildDailyCityNews({
  day: 6,
  cityName: 'Porto Novo',
  population: 80,
  happiness: 70,
  weather: 'sunny',
  buildingCount: 15,
  netPerTick: 100,
  unemploymentRate: 24,
});
assert.ok(jobsNews.headline.includes('desemprego'), 'Manchete deve reportar desemprego real');

// 7. Políticas municipais & semver do auto-updater
const positivePolicy = CITY_POLICIES.find((p) => p.happinessDelta > 0) ?? CITY_POLICIES[0];
const policyMods = computeCityPolicyModifiers([positivePolicy.id]);
assert.ok(policyMods.happinessDelta > 0);
assert.equal(isNewerVersion('1.0.8', '1.0.7'), true);
assert.equal(isNewerVersion('1.0.7', '1.0.7'), false);
assert.equal(isNewerVersion('1.0.6', '1.0.7'), false);

console.log('verify-master-systems: ALL 7 INTEGRATED CHECKS PASSED');
