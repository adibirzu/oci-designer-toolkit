#!/usr/bin/env node
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaults = {
  schema: 'ocd/packages/codegen-cli/schema/oci/tf-schema.json',
  map: 'ocd/packages/codegen/src/importer/data/OciResourceMap.ts',
  output: 'docs/product/oci-service-catalog-gap-report.json',
};
const paths = Object.fromEntries(Object.entries(defaults).map(([key, path]) => [key, resolve(root, path)]));
try {
  for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i].slice(2);
    if (!process.argv[i].startsWith('--') || !(key in paths) || !process.argv[i + 1]) throw new Error('Usage: node scripts/oci-catalog-gap-report.mjs [--schema path] [--map path] [--output path]');
    paths[key] = resolve(process.argv[i + 1]);
  }
  let resources;
  try {
    const schema = JSON.parse(readFileSync(paths.schema, 'utf8'));
    resources = schema?.provider_schemas?.['registry.terraform.io/hashicorp/oci']?.resource_schemas;
    if (!resources || typeof resources !== 'object' || Array.isArray(resources) || !Object.keys(resources).length || Object.entries(resources).some(([name, value]) => !/^oci_[a-z0-9_]+$/.test(name) || !value || typeof value !== 'object' || !value.block || typeof value.block !== 'object' || Array.isArray(value.block))) throw new Error('invalid OCI resource_schemas');
  } catch (error) { throw new Error(`Invalid schema ${paths.schema}: ${error.message}`); }
  let mapped;
  try {
    const source = readFileSync(paths.map, 'utf8');
    const section = source.match(/export const resourceMap: OcdResourceMap = \{([\s\S]*?)\n};?/);
    if (!section) throw new Error('resourceMap declaration missing');
    mapped = new Set();
    for (const line of section[1].split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//')) continue;
      const entry = trimmed.match(/^"(oci_[a-z0-9_]+)":\s*"[a-z0-9_]+",?\s*(?:\/\/.*)?$/);
      if (!entry || mapped.has(entry[1])) throw new Error(`invalid resourceMap entry: ${trimmed}`);
      mapped.add(entry[1]);
    }
    if (!mapped.size) throw new Error('empty resourceMap');
  } catch (error) { throw new Error(`Invalid map ${paths.map}: ${error.message}`); }
  const families = {
    discovery: ['core', 'identity', 'identity_domains', 'organizations', 'security', 'cloud_guard', 'logging', 'monitoring'],
    importExport: ['core', 'identity', 'containerengine', 'database', 'load_balancer', 'network_load_balancer', 'objectstorage', 'file_storage', 'dns'],
    dependency: ['core', 'identity', 'identity_domains', 'kms', 'vault', 'objectstorage'],
  };
  const matches = (type, list) => Number(list.some(family => type.startsWith(`oci_${family}_`)));
  const gaps = Object.keys(resources).filter(type => !mapped.has(type)).map(type => ({
    type, discovery: matches(type, families.discovery), importExport: matches(type, families.importExport), dependency: matches(type, families.dependency),
  })).sort((a, b) => b.discovery - a.discovery || b.importExport - a.importExport || b.dependency - a.dependency || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0));
  const report = {
    description: 'Provider resource types absent from the curated resourceMap. Scores are binary service-family heuristics, not measured demand or admission decisions.',
    schema: defaults.schema, map: defaults.map,
    ranking: { order: ['discovery', 'importExport', 'dependency', 'type'], direction: 'Scores descending; type ascending by Unicode code point.', families },
    providerResourceCount: Object.keys(resources).length, mappedProviderResourceCount: Object.keys(resources).filter(type => mapped.has(type)).length, gapCount: gaps.length, gaps,
  };
  const temporary = `${paths.output}.${process.pid}.tmp`;
  try { writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' }); renameSync(temporary, paths.output); }
  finally { try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
} catch (error) { console.error(error.message); process.exitCode = 1; }
