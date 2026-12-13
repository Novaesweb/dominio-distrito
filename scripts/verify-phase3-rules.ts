import assert from 'node:assert/strict';
import {
  CITY_POLICIES,
  CITY_POLICY_MAP,
  computeCityPolicyModifiers,
} from '../src/data/cityPolicies.ts';

// 1. Catálogo de decretos completo e consistente
assert.equal(CITY_POLICIES.length, 6, 'Deve haver 6 decretos municipais cadastrados');
for (const p of CITY_POLICIES) {
  assert.ok(CITY_POLICY_MAP[p.id], `Decreto ${p.id} deve estar indexado em CITY_POLICY_MAP`);
  assert.ok(p.dailyCost >= 0, `Custo diário de ${p.id} não pode ser negativo`);
  assert.ok(p.effectsLabel.length > 0, `Decreto ${p.id} deve exibir efeitos claros`);
}

// 2. Estado vazio = neutro
const empty = computeCityPolicyModifiers([]);
assert.equal(empty.activeCount, 0);
assert.equal(empty.dailyCost, 0);
assert.equal(empty.happinessDelta, 0);
assert.equal(empty.taxMultiplier, 1);
assert.equal(empty.maintenanceMultiplier, 1);

// 3. Soma correta e proteção contra IDs inválidos
const combo = computeCityPolicyModifiers(['clean_energy', 'commerce_boost', 'inexistente']);
assert.equal(combo.activeCount, 2);
assert.equal(combo.dailyCost, 80);
assert.equal(combo.happinessDelta, 2);
assert.ok(Math.abs(combo.taxMultiplier - 1.12) < 1e-6);
assert.ok(Math.abs(combo.maintenanceMultiplier - 0.9) < 1e-6);

// 4. Todas ativas respeitam limites mínimos de multiplicadores
const all = computeCityPolicyModifiers(CITY_POLICIES.map((p) => p.id));
assert.equal(all.activeCount, 6);
assert.ok(all.taxMultiplier >= 0.5, 'Multiplicador de impostos respeita piso mínimo');
assert.ok(all.maintenanceMultiplier >= 0.65, 'Multiplicador de manutenção respeita piso mínimo');

console.log('verify-phase3-rules: ALL CHECKS PASSED');
