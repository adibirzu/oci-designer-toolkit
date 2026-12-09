import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const script = resolve('scripts/oci-catalog-gap-report.mjs');
const schema = resolve('ocd/packages/codegen-cli/schema/oci/tf-schema.json');
const map = resolve('ocd/packages/codegen/src/importer/data/OciResourceMap.ts');
const run = (source, output) => spawnSync(process.execPath, [script, '--schema', source, '--map', map, '--output', output], { encoding: 'utf8' });

test('report is reproducible and includes only unmapped provider resources', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-report-'));
  try {
    const output = join(dir, 'report.json');
    const first = run(schema, output);
    assert.equal(first.status, 0, first.stderr);
    const bytes = readFileSync(output, 'utf8');
    const report = JSON.parse(bytes);
    const names = report.gaps.map(gap => gap.type);
    assert.ok(names.includes('oci_core_virtual_network'));
    for (const admitted of [
      'oci_core_capture_filter',
      'oci_core_compute_capacity_topology',
      'oci_core_console_history',
      'oci_identity_authentication_policy',
      'oci_identity_customer_secret_key',
    ]) assert.ok(!names.includes(admitted), admitted);
    assert.ok(!names.includes('oci_core_vcn'));
    assert.equal(new Set(names).size, names.length);
    for (let i = 1; i < report.gaps.length; i++) {
      const a = report.gaps[i - 1], b = report.gaps[i];
      const comparison = b.discovery - a.discovery || b.importExport - a.importExport || b.dependency - a.dependency || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0);
      assert.ok(comparison <= 0, `${a.type} precedes ${b.type}`);
    }
    const second = run(schema, output);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(readFileSync(output, 'utf8'), bytes);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('missing or malformed schema fails with its path and preserves report', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-report-'));
  try {
    const output = join(dir, 'report.json');
    const missing = join(dir, 'missing.json');
    const malformed = join(dir, 'malformed.json');
    writeFileSync(malformed, '{"provider_schemas":{}}');
    for (const source of [missing, malformed]) {
      writeFileSync(output, 'existing report\n');
      const result = run(source, output);
      assert.notEqual(result.status, 0);
      assert.ok(result.stderr.includes(source), result.stderr);
      assert.equal(readFileSync(output, 'utf8'), 'existing report\n');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ranking favors discovery, then import and dependency, before name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-report-'));
  try {
    const source = join(dir, 'schema.json'), output = join(dir, 'report.json');
    const types = ['oci_zeta_example', 'oci_database_example', 'oci_identity_example', 'oci_monitoring_example', 'oci_identity_zulu', 'oci_identity_alpha'];
    const resource_schemas = Object.fromEntries(types.map(type => [type, { block: {} }]));
    writeFileSync(source, JSON.stringify({ provider_schemas: { 'registry.terraform.io/hashicorp/oci': { resource_schemas } } }));
    const result = run(source, output);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(readFileSync(output)).gaps.map(gap => gap.type), ['oci_identity_alpha', 'oci_identity_example', 'oci_identity_zulu', 'oci_monitoring_example', 'oci_database_example', 'oci_zeta_example']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
