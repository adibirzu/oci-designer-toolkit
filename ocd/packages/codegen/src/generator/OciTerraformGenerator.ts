/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import { terraformMetadataOverrides } from './data/OciMetadataOverrides.js'
import { commonElements, commonIgnoreElements, preserveOptionalValues } from './data/OciCommonResourceProperties.js'
import { OcdTerraformGenerator } from './OcdTerraformGenerator.js'

export class OciTerraformGenerator extends OcdTerraformGenerator {
    protected override schemaScopedCommonArguments = new Set([
        'authentication_policy',
        'console_history',
        'customer_secret_key',
    ])

    constructor () {
        super('Oci', commonElements, commonIgnoreElements)
        this.terraformMetadataOverrides = terraformMetadataOverrides
        this.ignoreAttributes = [...commonElements, ...commonIgnoreElements]
        this.preserveOptionalValues = preserveOptionalValues
    }
}

export default OciTerraformGenerator
// module.exports = { OciTerraformGenerator }
