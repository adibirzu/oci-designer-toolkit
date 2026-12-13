/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import { OcdUtils } from "@ocd/core"
import { OcdResource, OcdTag } from "@ocd/model"
import { buildDetails } from '../data/OcdBuildDetails.js'

/** Codegen metadata override for availability_domain (see codegen OciMetadataOverrides.ts). */
export const AD_NAME_LOCAL_FORMAT = 'local.ad-$s_name'

interface ResourcePropertyCondition extends OcdUtils.ResourcePropertyCondition {}

export class OcdTerraformResource {
    indentation = ['', '    ', '        ', '            ', '                ']
    idTFResourceMap: Record<string, string> = {}
    terraformResourceName: string = ''
    ocdTags: OcdTag[] = [
        {
            id: "",
            key: "ocd_version",
            value: buildDetails.version
        },
        {
            id: "",
            key: "OKIT-Open-Cloud-Designer-Version",
            value: buildDetails.version
        }
    ]
    constructor(idTFResourceMap={}) {
        this.idTFResourceMap = idTFResourceMap
    }
    isVariable = (data: string | undefined): boolean => data !== undefined && data.startsWith('var.')
    formatVariable = (data: string | undefined): string | undefined => data
    isGenerateAttribute = (name: string, value: string | number | boolean | undefined, required: boolean) => {
        if (required) return true
        else if (Array.isArray(value) && value.length > 0) return true
        else if (typeof value === 'string' && this.isVariable(value)) return true
        else if (value !== undefined && typeof value === 'string' && value.trim() !== '') return true
        else if (value !== undefined && typeof value === 'number' && value !== 0) return true
        else if (value !== undefined && typeof value === 'boolean') return true
        else return false
    }
    generateMetadataAttribute = (name: string, value: string | undefined, required: boolean, formatString: string, level=0) => {
        if (this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value)}`
        if (formatString === AD_NAME_LOCAL_FORMAT) return this.generateAvailabilityDomainAttribute(name, value, required, level)
        else if (required) return `${this.indentation[level]}${name} = ${formatString.replace('$s', value as string)}`
        else if (value && value !== '') return `${this.indentation[level]}${name} = ${formatString.replace('$s', value as string)}`
        else return `${this.indentation[level]}# ${name} = "${value}"`
    }
    /** Numeric AD indexes use the exported ad-N_name locals; any other value is a literal AD name. */
    generateAvailabilityDomainAttribute = (name: string, value: string | undefined, required: boolean, level=0) => {
        const trimmed = value?.trim() ?? ''
        if (/^\d+$/.test(trimmed)) return `${this.indentation[level]}${name} = ${AD_NAME_LOCAL_FORMAT.replace('$s', trimmed)}`
        if (trimmed !== '') return `${this.indentation[level]}${name} = ${JSON.stringify(trimmed)}`
        if (required) return `${this.indentation[level]}# TODO: ${name} is required but not set`
        return `${this.indentation[level]}# ${name} = ""`
    }
    generateReferenceAttribute = (name: string, value: string | undefined, required: boolean, level=0, element: string = 'id') => {
        if (this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value)}`
        // Resolve the referenced resource's terraform name; only emit a local.* reference when it
        // is actually part of this export. Emitting local.undefined_* produces invalid HCL that
        // fails `terraform validate`, so guard against a missing mapping (see generateReferenceListAttribute).
        const mapped = value !== undefined && value !== '' ? this.idTFResourceMap[value] : undefined
        if (mapped !== undefined) return `${this.indentation[level]}${name} = local.${mapped}_${element}`
        else if (value?.startsWith('ocid1.')) return `${this.indentation[level]}${name} = ${JSON.stringify(value)}`
        else if (required) return `${this.indentation[level]}# TODO: ${name} references a resource not present in this export (${value})`
        else return `${this.indentation[level]}# ${name} = "${value}"`
    }
    generateTextAttribute = (name: string, value: string | undefined, required: boolean, level=0) => {
        if (this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value)}`
        else if (required) return `${this.indentation[level]}${name} = "${value}"`
        else if (value && value.trim() !== '') return `${this.indentation[level]}${name} = "${value}"`
        else return `${this.indentation[level]}# ${name} = "${value}"`
    }
    generateBase64EncodedTextAttribute = (name: string, value: string | undefined, required: boolean, level=0) => {
        const data = value ? value.replaceAll('\n', '\\n').replaceAll('"', '\\"') : ''
        if (this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value)}`
        else if (required) return `${this.indentation[level]}${name} = base64encode("${data}")`
        else if (value && value.trim() !== '') return `${this.indentation[level]}${name} = base64encode("${data}")`
        else return `${this.indentation[level]}# ${name} = base64encode("${data}")`
    }
    generateBooleanAttribute = (name: string, value: string | boolean | undefined, required: boolean, level=0) => {
        if (typeof value === 'string' && this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value)}`
        else if (required) return `${this.indentation[level]}${name} = ${value}`
        else if (typeof value === 'boolean') return `${this.indentation[level]}${name} = ${value}`
        else return `${this.indentation[level]}# ${name} = ${value}`
    }
    generateNumberAttribute = (name: string, value: string | number | undefined, required: boolean, level=0) => {
        if (typeof value === 'string' && this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value)}`
        else if (required) return `${this.indentation[level]}${name} = ${value}`
        // else if (value !== undefined && typeof value === 'number') return `${this.indentation[level]}${name} = ${value}`
        else if (value !== undefined && typeof value === 'number' && value !== 0) return `${this.indentation[level]}${name} = ${value}`
        else if (value !== undefined && typeof value === 'string' && value !== '') return `${this.indentation[level]}${name} = ${parseInt(value)}`
        else return `${this.indentation[level]}# ${name} = ${value}`
    }
    generateReferenceListAttribute = (name: string, value: string | string[] | undefined, required: boolean, level=0) => {
        if (!Array.isArray(value) && this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value as string)}`
        else if (Array.isArray(value) && (required || value.length > 0)) {
            // Unresolved references (declared in another file) arrive as undefined entries; skip them.
            const present = value.flatMap((v: string | undefined) => {
                if (typeof v !== 'string' || v === '') return []
                const mapped = this.idTFResourceMap[v]
                return mapped !== undefined ? [`local.${mapped}_id`] : v.startsWith('ocid1.') ? [JSON.stringify(v)] : []
            })
            if (value.length > 0 && present.length === 0) {
                const prefix = required ? '# TODO:' : '#'
                return `${this.indentation[level]}${prefix} ${name} references resource(s) not present in this export (${value.join(', ')})`
            }
            return `${this.indentation[level]}${name} = [${present.join(', ')}]`
        }
        else return `${this.indentation[level]}# ${name} = "${value}"`
    }
    generateStringListAttribute = (name: string, value: string | string[] | undefined, required: boolean, level=0) => {
        if (!Array.isArray(value) && this.isVariable(value)) return `${this.indentation[level]}${name} = ${this.formatVariable(value as string)}`
        else if (required && Array.isArray(value)) return `${this.indentation[level]}${name} = [${value.map((v: string) => `"${v}"`)}]`
        else if (Array.isArray(value) && value.length > 0) return `${this.indentation[level]}${name} = [${value.map((v: string) => `"${v}"`)}]`
        else return `${this.indentation[level]}# ${name} = "${value}"`
    }

    isPropertyAssignConditionTrue = (conditional: boolean, condition: ResourcePropertyCondition | ResourcePropertyCondition[], resource: Record<string, any>, rootResource: OcdResource): boolean => {
        return OcdUtils.isPropertyConditionTrue(conditional, condition, resource, rootResource)
    }
}

export default OcdTerraformResource
