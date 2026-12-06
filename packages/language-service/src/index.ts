import { getIdentifierDescriptionsMap } from "./util/qingkuai"
import { debounce, generatePromiseAndResolver } from "../../../shared-util/sundry"

export type {
    AdapterFS,
    AdapterPath,
    CompileResult,
    PromiseWithState,
    QingkuaiConfiguration,
    AttributeCompletionItem,
    ComponentTagCompletionItem
} from "../../../types/common"

export type {
    GetCssConfigFunc,
    InsertSnippetFunc,
    GetScriptHoverFunc,
    PrettierAndPlugins,
    ResolveFilePathFunc,
    GetCompileResultFunc,
    GetScriptNavTreeFunc,
    DoResolveCodeLensFunc,
    GetCodeLensConfigFunc,
    ScriptCompletionDetail,
    RenameInScriptBlockFunc,
    GetScriptInlayHintsFunc,
    FindScriptReferencesFunc,
    GetScriptDiagnosticsFunc,
    GetScriptCompletionsFunc,
    FindScriptDefinitionsFunc,
    HandleConfigParsingMessage,
    GetAttributeCompletionsFunc,
    GetDeclaredSlotLocationFunc,
    GetScriptBlockSignatureFunc,
    GetScriptImplementationsFunc,
    FindScriptTypeDefinitionsFunc,
    GetScriptCompletionDetailFunc,
    GetComponentTagCompletionsFunc,
    PrepareRenameInScriptBlockFunc
} from "./types/service"

export type { GeneralFunc } from "../../../types/util"
export type { Logger } from "../../../shared-util/log"
export type { CompileIntermidiateFunc } from "./types/service"
export type { ShowReferencesCommandParams } from "./types/service"
export type { TsPluginQingkuaiConfig } from "../../../types/common"
export type { ResolveModuleNameLiteralsFunc } from "./types/adapter"
export type { InsertSnippetParams } from "../../../types/communication"
export type { AdapterTsProject, AdapterTsProjectService } from "./types/adapter"

export {
    SIGNATURE_TRIGGER_CHARS,
    COMPLETION_TRIGGER_CHARS,
    SIGNATURE_RETRIGGER_CHARS
} from "./constants"
export { doHover } from "./service/hover"
export { format } from "./service/format"
export { ConfigParsingMessageKind } from "./enums"
export { getInlayHint } from "./service/inlay-hint"
export { getDiagnostic } from "./service/diagnostic"
export { findReferences } from "./service/reference"
export { getSignatureHelp } from "./service/signature"
export { createLogger } from "../../../shared-util/log"
export { createConfigResolver } from "./service/config"
export { findComponentTagRanges } from "./util/qingkuai"
export { rename, prepareRename } from "./service/rename"
export { ProjectKind } from "../../../shared-util/constant"
export { doComplete } from "./service/complete/completions"
export { findImplementations } from "./service/implementation"
export { getCodeLens, resolveCodeLens } from "./service/code-lens"
export { resolveScriptBlockCompletion } from "./service/complete/resolve"
export { getDocumentColors, getColorPresentations } from "./service/color"
export { findDefinitions, findTypeDefinitions } from "./service/definition"

export const util = { debounce, generatePromiseAndResolver, getIdentifierDescriptionsMap }
