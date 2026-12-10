import type TS from "typescript"

import type { Pair, TsNormalizedPath } from "../../../../types/common"

export interface DiffResult {
    start: number
    end: number
    content: string
}

export interface ExtractedSlotName {
    name: string
    sourceRange?: Pair<number>
}

export interface MetaType {
    type: TS.Type
    start: number
    end: number
}

export interface ComponentMemberRange {
    range: Pair<number>
    member: string
    attribute?: string
    componentFilePath?: string
}

export interface ExtractedSlotContext {
    property: {
        name: string
        sourceRange?: Pair<number>
    }
    valueType: string
}

export interface ExtractedSlotOutlet {
    name: string
    calleeEnd: number
    nameRange?: Pair<number>
    context: TS.ObjectLiteralExpression
}

export interface ExtractedSlotDeclaration {
    optional: boolean
    sourceRange: Pair<number>
    contextType?: TS.Type
}

export interface GlobalTypeItem {
    type: TS.Type
    isExternal: boolean
    constraints: string[]
    genericNames: string[]
}

export interface SetStateOptions {
    ts: typeof TS
}

export interface FileReferenceOptions {
    recursive?: boolean
    justOpening?: boolean
}

export interface FileInsertionItem {
    content: string
    sourceRange?: Pair<number>
}

export interface AutoImportCompletionEntryData {
    fileName?: string
    exportName?: string
    moduleSpecifier?: string
}

export type LSDiagnostic = TS.Diagnostic & {
    url?: string
    isSourceLoc?: boolean
}

export type ResolveModuleNameLiteralsFunc = Exclude<
    TS.CompilerHost["resolveModuleNameLiterals"],
    undefined
>

export interface AdapterTsProjectService {
    readonly serverMode: TS.LanguageServiceMode
    openFiles: Map<TS.Path, TsNormalizedPath | undefined>
    toPath(fileName: string): TS.Path
    getDefaultProjectForFile(
        fileName: TsNormalizedPath,
        ensureProject: boolean
    ): AdapterTsProject | undefined
    forEachProject?(callback: (project: TS.server.Project) => void): void
}

export interface AdapterTsProject {
    getScriptFileNames(): string[]
    getLanguageService(ensureSynchronized?: boolean): TS.LanguageService
    getScriptKind?: TS.LanguageServiceHost["getScriptKind"]
    getScriptVersion?: TS.LanguageServiceHost["getScriptVersion"]
    getScriptSnapshot?: TS.LanguageServiceHost["getScriptSnapshot"]
    resolveModuleNameLiterals?: TS.LanguageServiceHost["resolveModuleNameLiterals"]
}
