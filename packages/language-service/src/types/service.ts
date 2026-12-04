import type TS from "typescript"
import type Prettier from "prettier"
import type { CompileIntermediateResult } from "qingkuai/compiler"

import type {
    HoverTipResult,
    SignatureHelpParams,
    RenameLocationItem,
    InsertSnippetParams,
    GetCompletionsResult,
    FindDefinitionsResult,
    FindReferenceResultItem,
    ResolveCompletionParams,
    GetDiagnosticResultItem,
    GetInlayHintResultItem,
    FindDefinitionsResultItem
} from "../../../../types/communication"
import type {
    Pair,
    MaybePromise,
    CompileResult,
    QingkuaiConfiguration,
    TsPluginQingkuaiConfig,
    AttributeCompletionItem,
    ComponentTagCompletionItem
} from "../../../../types/common"
import type { QingkuaiFileInfo } from "../adapters/file"
import type { ConfigParsingMessageKind } from "../enums"
import type { HoverSettings } from "vscode-css-languageservice"
import type { CompletionTriggerKind } from "vscode-languageserver"
import type { ProjectKind } from "../../../../shared-util/constant"
import type { QingkuaiCommandTypes } from "../../../../types/command"
import type { CompletionItem, Position, SignatureHelp } from "vscode-languageserver-types"

export type TsGetDiagsMethod =
    "getSemanticDiagnostics" | "getSyntacticDiagnostics" | "getSuggestionDiagnostics"

export interface CodeLensData {
    fileName: string
    interIndex: number
    position: Position
    type: CodeLensKind
}

export interface CodeLensConfig {
    referencesCodeLens?: {
        enabled: boolean
        showOnAllFunctions: boolean
    }
    implementationsCodeLens?: {
        enabled: boolean
        showOnInterfaceMethods: boolean
    }
}

export interface TextEditWithPosRange {
    range: Pair<number>
    newText: string
}

export interface ConfigParsingMessage {
    value: string
    kind: ConfigParsingMessageKind
}

export type ConfigCacheEntry = {
    files: string[]
    config: QingkuaiConfiguration
    configPath?: string
}

export type ConfigFileContent = QingkuaiConfiguration & {
    extends?: unknown
}

export type CompletionData = ResolveCompletionParams & {
    kind: "script"
    projectKind: ProjectKind
}

export type ScriptCompletionDetail = Omit<
    TS.CompletionEntryDetails,
    "documentation" | "codeActions" | "displayParts"
> & {
    detail: string
    documentation?: string
    codeActions?: (Omit<TS.CodeAction, "changes"> & {
        effects: TS.FileTextChanges[]
        currentFileChanges: TextEditWithPosRange[]
    })[]
}

export type GetCodeLensConfigFunc = (
    uri: string,
    languageId: string
) => MaybePromise<CodeLensConfig>

export type GetScriptHoverFunc = (
    fileName: string,
    pos: number
) => MaybePromise<HoverTipResult | null>

export type GetAttributeCompletionsFunc = (
    fileName: string,
    pos: number
) => MaybePromise<AttributeCompletionItem[] | null>

export type GetScriptBlockSignatureFunc = (
    fileName: string,
    pos: number,
    isRetrigger: boolean,
    triggerCharacter: SignatureHelpParams["triggerCharacter"]
) => MaybePromise<SignatureHelp | null>

export type PrepareRenameInScriptBlockFunc = (
    cr: CompileResult,
    pos: number
) => MaybePromise<Pair<number> | null>

export type FindScriptDefinitionsFunc = (
    cr: CompileResult,
    pos: number
) => MaybePromise<FindDefinitionsResult | null>

export type GetDeclaredSlotLocationFunc = (
    fileName: string,
    slotName: string
) => MaybePromise<Pair<number> | null>

export type GetScriptCompletionsFunc = (
    fileName: string,
    pos: number,
    triggerCharacter: string,
    triggerKind: CompletionTriggerKind | undefined
) => MaybePromise<GetCompletionsResult | null>

export type RenameInScriptBlockFunc = (
    fileName: string,
    pos: number
) => MaybePromise<RenameLocationItem[] | null>

export type GetScriptCompletionDetailFunc = (
    item: CompletionItem
) => MaybePromise<ScriptCompletionDetail | null>

export type FindScriptReferencesFunc = (
    fileName: string,
    offset: number
) => MaybePromise<FindReferenceResultItem[] | null>

export type GetScriptImplementationsFunc = (
    fileName: string,
    pos: number
) => MaybePromise<FindReferenceResultItem[] | null>

export type DoResolveCodeLensFunc = (
    fileName: string,
    pos: number,
    type: "reference" | "implementation"
) => MaybePromise<FindReferenceResultItem[] | null>

export type FindScriptTypeDefinitionsFunc = (
    fileName: string,
    pos: number
) => MaybePromise<FindDefinitionsResultItem[] | null>

export type GetComponentTagCompletionsFunc = (
    fileName: string
) => MaybePromise<ComponentTagCompletionItem[]>

export type LSMessage = [number, string, string?]
export type CodeLensKind = "implementation" | "reference" | "assignment"
export type PrettierAndPlugins = [typeof Prettier, ...Array<string | Prettier.Plugin>]

export type InsertSnippetFunc = (item: string | InsertSnippetParams) => void
export type GetUserPreferencesFunc = (fileName: string) => TS.UserPreferences
export type GetQingkuaiConfigFunc = (fileName: string) => TsPluginQingkuaiConfig
export type GetCompileResultFunc = (path: string) => MaybePromise<CompileResult>
export type GetFormattingOptionsFunc = (fileName: string) => TS.FormatCodeSettings
export type ShowReferencesCommandParams = QingkuaiCommandTypes.ShowReferencesParams
export type CompileIntermidiateFunc = (path: string) => CompileIntermediateResult
export type GetCssConfigFunc = (uri: string) => MaybePromise<HoverSettings | undefined>
export type ResolveFilePathFunc = (cr: CompileResult, path: string) => MaybePromise<string>
export type GetScriptNavTreeFunc = (fileName: string) => MaybePromise<TS.NavigationTree | null>
export type UpdateQingkuaiFileContentFunc = (fileInfo: QingkuaiFileInfo, newContent: string) => void
export type GetScriptDiagnosticsFunc = (fileName: string) => MaybePromise<GetDiagnosticResultItem[]>
export type GetScriptInlayHintsFunc = (fileName: string) => MaybePromise<GetInlayHintResultItem[]>

export type HandleConfigParsingMessage = (filePath: string, message: ConfigParsingMessage) => void
