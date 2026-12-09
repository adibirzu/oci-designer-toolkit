import React, { useReducer, useState } from 'react'
import OcdDocument from '../components/OcdDocument'
import { OcdConsoleConfig } from '../components/OcdConsoleConfiguration'
import { createIntakeDocument, initialIntakeState, intakeReducer, intakeSources, IntakeSource, placeIntake, prepareIntake } from './GuidedIntake'

interface Props {
    initialSource?: IntakeSource
    onClose: () => void
    setOcdDocument: (document: OcdDocument) => void
    ocdConsoleConfig: OcdConsoleConfig
    setOcdConsoleConfig: (config: OcdConsoleConfig) => void
    setActiveFile: (file: { name: string; modified: boolean }) => void
}

export default function GuidedIntakeDialog({ initialSource, onClose, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig, setActiveFile }: Props): JSX.Element {
    const [state, dispatch] = useReducer(intakeReducer, initialSource ? intakeReducer(initialIntakeState, { type: 'select', source: initialSource }) : initialIntakeState)
    const [files, setFiles] = useState<File[]>([])
    const [busy, setBusy] = useState(false)
    const [placementError, setPlacementError] = useState('')
    const selectSource = (source: IntakeSource) => { setFiles([]); setPlacementError(''); dispatch({ type: 'select', source }) }
    const preview = async () => {
        if (!state.source || !files.length || busy) return
        const source = state.source
        setBusy(true)
        try {
            const uploads = await Promise.all(files.map(async file => ({ name: file.name, content: await file.text() })))
            dispatch({ type: 'preview', preview: prepareIntake(source, uploads) })
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unable to read files.'
            dispatch({ type: 'failure', message: message.startsWith(`${intakeSources[source].label}:`) ? message : `${intakeSources[source].label}: ${message}` })
            setFiles([])
        } finally { setBusy(false) }
    }
    const confirm = () => {
        try {
            placeIntake(state, (result) => {
                const document = createIntakeDocument(result, ocdConsoleConfig.config.defaultAutoArrangeStyle ?? 'dynamic-columns')
                const config = OcdConsoleConfig.clone(ocdConsoleConfig)
                config.config.displayPage = 'designer'
                setOcdDocument(document)
                setActiveFile({ name: result.source === 'design' ? result.filename : '', modified: result.source !== 'design' })
                setOcdConsoleConfig(config)
                onClose()
            })
        } catch (error) { setPlacementError(error instanceof Error ? error.message : 'Unable to place design.') }
    }
    return <div role='dialog' aria-modal='true' aria-label='Architecture intake' style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <section style={{ background: 'var(--ocd-background-color, white)', color: 'var(--ocd-text-color, #222)', padding: '1.5rem', borderRadius: 8, maxWidth: 560, width: '90%', maxHeight: '90vh', overflow: 'auto' }}>
            <h2>Architecture intake</h2>
            {state.step === 'select' ? <>
                <p>Choose a source and select files to preview before replacing the current design.</p>
                {state.error && <p role='alert'>{state.error}</p>}
                <fieldset disabled={busy}><legend>Source</legend>
                    {(Object.keys(intakeSources) as IntakeSource[]).map(source => <label key={source} style={{ display: 'block' }}><input type='radio' name='intake-source' checked={state.source === source} onChange={() => selectSource(source)} /> {intakeSources[source].label}</label>)}
                </fieldset>
                {state.source ? <div key={state.source}>
                    <p>{state.source === 'design' ? 'Design files (.okit or OKIT JSON).' : state.source === 'terraform' ? 'Terraform files (.tf) or a directory containing .tf files.' : state.source === 'lz' ? 'Generated Landing Zone JSON files (.json).' : 'Uncompressed draw.io diagrams (.drawio or .xml).'}</p>
                    <label>{intakeSources[state.source].label} files <input type='file' accept={intakeSources[state.source].accept} multiple={intakeSources[state.source].multiple} onChange={event => setFiles(Array.from(event.target.files ?? []))} /></label>
                    {state.source === 'terraform' && <label style={{ display: 'block' }}>Terraform directory <input type='file' multiple ref={node => { if (node) node.setAttribute('webkitdirectory', '') }} onChange={event => setFiles(Array.from(event.target.files ?? []).filter(file => file.name.toLowerCase().endsWith('.tf')))} /></label>}
                    <p>{files.length ? `${files.length} file${files.length === 1 ? '' : 's'} selected` : 'No files selected.'}</p>
                </div> : <p>Select a source to choose files.</p>}
                <button type='button' onClick={preview} disabled={!state.source || !files.length || busy}>{busy ? 'Validating…' : 'Preview'}</button>
            </> : <>
                <p>{intakeSources[state.preview!.source].label} preview</p>
                <p>{state.preview!.filename}: {state.preview!.resourceCount} {state.preview!.resourceCount === 1 ? 'resource' : 'resources'}</p>
                <p>Confirm to replace the current design.</p>
                {placementError && <p role='alert'>{placementError}</p>}
                <button type='button' onClick={confirm}>Replace current design</button>{' '}
                <button type='button' onClick={() => { setFiles([]); dispatch({ type: 'back' }) }}>Back to sources</button>
            </>}{' '}<button type='button' onClick={onClose} disabled={busy}>Cancel</button>
        </section>
    </div>
}
