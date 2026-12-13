import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../lib/esm/ocd-codegen.js', import.meta.url))

function generateData(schemaEntries) {
    const root = mkdtempSync(join(tmpdir(), 'oci-data-source-'))
    const schema = join(root, 'schema.json')
    writeFileSync(schema, JSON.stringify(schemaEntries))
    const destination = join(root, 'terraform')
    mkdirSync(join(destination, 'resources', 'generated'), { recursive: true })
    execFileSync(process.execPath, [cli, 'generate', 'oci-terraform-js', '-s', schema, '-d', destination])
    const read = (name) => readFileSync(join(destination, 'resources', 'generated', `${name}.ts`), 'utf8')
    return { root, read }
}

test('locked resources read the correctly pluralized OCI data source', (t) => {
    const { root, read } = generateData({
        compute_capacity_topology: { tf_resource: 'oci_core_compute_capacity_topology', attributes: {} },
        console_history: { tf_resource: 'oci_core_console_history', attributes: {} },
        vcn: { tf_resource: 'oci_core_vcn', attributes: {} },
        address: { tf_resource: 'oci_core_address', attributes: {} },
    })
    t.after(() => rmSync(root, { recursive: true, force: true }))
    assert.match(read('OciComputeCapacityTopology'), /data "oci_core_compute_capacity_topologies"/)
    assert.match(read('OciConsoleHistory'), /data "oci_core_console_histories"/)
    assert.match(read('OciVcn'), /data "oci_core_vcns"/)
    assert.match(read('OciAddress'), /data "oci_core_addresses"/)
})

test('locked customer secret keys are read by user, not compartment', (t) => {
    const { root, read } = generateData({
        customer_secret_key: { tf_resource: 'oci_identity_customer_secret_key', attributes: {} },
    })
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const data = read('OciCustomerSecretKey').split('generateData(resource:')[1].split('locals {')[0]
    assert.match(data, /user_id = "\$\{resource\.userId\}"/)
    assert.doesNotMatch(data, /compartment_id/)
})
