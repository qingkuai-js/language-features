import type TS from "typescript"
import type { AdapterTsProject, AutoImportCompletionEntryData } from "../../types/adapter"

import type {
    GetCompletionsParms,
    GetCompletionsResult,
    ResolveCompletionParams,
    GetCompletionsResultEntry
} from "../../../../../types/communication"
import type { TypescriptAdapter } from "../adapter"
import type { ScriptCompletionDetail, TextEditWithPosRange } from "../../types/service"
import type { ComponentTagCompletionItem, TsNormalizedPath } from "../../../../../types/common"

import {
    LSU_AND_DOT,
    SCRIPT_EXTENSIONS,
    INVLALID_COMPLETION_PACKAGES,
    INVALID_COMPLETION_TEXT_LABELS
} from "../../constants"
import { ts } from "../state"
import { stringify } from "../../../../../shared-util/sundry"
import { constants as qingkuaiConstants } from "qingkuai/compiler"
import { isIndexesInvalid } from "../../../../../shared-util/qingkuai"
import { convertDisplayPartsToPlainTextWithLink } from "./documentation"
import { CompletionImportTextEditRE, qkExtInImportRE } from "../../regular"
import { debugAssert, isQingkuaiFileName, isUndefined } from "../../../../../shared-util/assert"

export function getAndConvertCompletionInfo(
    adapter: TypescriptAdapter,
    params: GetCompletionsParms
): GetCompletionsResult | null {
    const filePath = adapter.getNormalizedPath(params.fileName)
    const languageService = adapter.getDefaultLanguageService(filePath)!
    debugAssert(!!languageService)

    const completionRes = languageService.getCompletionsAtPosition(
        filePath,
        params.pos,
        {
            ...adapter.getUserPreferences(filePath),
            triggerKind: params.triggerKind,
            includeInsertTextCompletions: true,
            triggerCharacter: params.triggerCharacter as any
        },
        adapter.getFormattingOptions(filePath)
    )
    if (!completionRes) {
        return null
    }

    const convertedEntries: GetCompletionsResultEntry[] = []
    for (const entry of completionRes.entries || []) {
        const kindModifiers = parseKindModifier(entry.kindModifiers)
        convertedEntries.push({
            ...entry,
            name: entry.name,
            isColor: kindModifiers.has("color"),
            detail: getScriptKindDetails(entry),
            isDeprecated: kindModifiers.has("deprecated"),
            label: entry.name + (kindModifiers.has("optional") ? "?" : "")
        })
    }
    return { ...completionRes, entries: convertedEntries }
}

export function getAndConvertComponentTagCompletions(
    adapter: TypescriptAdapter,
    fileName: string
): ComponentTagCompletionItem[] {
    const filePath = adapter.getNormalizedPath(fileName)
    const languageService = adapter.getDefaultLanguageService(filePath)
    const program = adapter.getDefaultProgram(filePath)
    const sourceFile = program?.getSourceFile(filePath)
    if (!languageService || !sourceFile || !program) {
        return []
    }

    const pos = sourceFile.getEnd()
    const completionRes = languageService.getCompletionsAtPosition(
        filePath,
        pos,
        {
            ...adapter.getUserPreferences(filePath),
            includeInsertTextCompletions: true,
            includeCompletionsForModuleExports: true
        },
        adapter.getFormattingOptions(filePath)
    )
    if (!completionRes) {
        return []
    }

    const items: ComponentTagCompletionItem[] = []
    const typeChecker = program.getTypeChecker()
    const resolveImportExtension = adapter.getQingkuaiConfig(filePath)?.resolveImportExtension
    for (const entry of completionRes.entries) {
        const targetFilePath = getComponentTargetFile(
            adapter,
            program,
            typeChecker,
            sourceFile,
            entry
        )

        // 当前文件自身的默认导出不是可用候选
        if (!targetFilePath || targetFilePath === filePath) {
            continue
        }

        const targetFileInfo = adapter.service.ensureGetQingkuaiFileInfo(targetFilePath)
        const item: ComponentTagCompletionItem = {
            name: entry.name,
            sortText: entry.sortText,
            slotNames: targetFileInfo.slotNames
        }
        const data = entry.data as AutoImportCompletionEntryData | undefined

        // 需要导入的候选才有导入语句；作用域内绑定已有导入，不附加编辑
        if (data?.moduleSpecifier && data.exportName) {
            const specifier = stringify(
                resolveImportExtension && data.moduleSpecifier.endsWith(".qk")
                    ? data.moduleSpecifier.slice(0, -3)
                    : data.moduleSpecifier
            )
            const importBinding =
                data.exportName === "default"
                    ? entry.name
                    : `{ ${data.exportName === entry.name ? entry.name : `${data.exportName} as ${entry.name}`} }`
            item.detail =
                `Add import from ${specifier}` +
                `\n\n(property): default: ${targetFileInfo.defaultExportTypeStr}`
            item.importEdits = [
                {
                    range: [0, 0],
                    newText: `import ${importBinding} from ${specifier}`
                }
            ]
        }
        items.push(item)
    }
    return items
}

export function getAndConvertCompletionDetail(
    adapter: TypescriptAdapter,
    lsParams: ResolveCompletionParams
): ScriptCompletionDetail | null {
    const { fileName, pos, entryName, original, source } = lsParams
    const filePath = adapter.getNormalizedPath(fileName)
    const languageService = adapter.getDefaultLanguageService(filePath)!
    debugAssert(!!languageService)

    const userPreferences = adapter.getUserPreferences(fileName)
    const formattingOptions = adapter.getFormattingOptions(fileName)
    const detail = languageService.getCompletionEntryDetails(
        fileName,
        pos,
        entryName,
        formattingOptions,
        source,
        userPreferences,
        original
    )
    if (!detail) {
        return null
    }

    const converted: ScriptCompletionDetail = {
        codeActions: [],
        name: detail.name,
        kind: detail.kind,
        kindModifiers: detail.kindModifiers,
        detail: ts.displayPartsToString(detail.displayParts)
    }
    if (detail.tags?.length) {
        converted.tags = detail.tags
    }
    if (detail.codeActions?.length) {
        const resolveImportExtension = adapter.getQingkuaiConfig(fileName)?.resolveImportExtension

        detail.codeActions?.forEach(action => {
            const effects: TS.FileTextChanges[] = []
            const currentFileChanges: TextEditWithPosRange[] = []
            if (resolveImportExtension) {
                action.description = action.description.replace(qkExtInImportRE, "$1")
            }
            action.changes.forEach(change => {
                const changeFilePath = adapter.getNormalizedPath(change.fileName)
                const changeFileInfo = adapter.service.ensureGetQingkuaiFileInfo(changeFilePath)
                const currentEffect: TS.FileTextChanges = {
                    textChanges: [],
                    fileName: changeFilePath,
                    isNewFile: change.isNewFile
                }
                change.textChanges.forEach(item => {
                    const sourceStartIndex = changeFileInfo.getSourceIndex(item.span.start)
                    if (fileName === change.fileName) {
                        const sourceEndIndex = changeFileInfo.getSourceIndex(
                            item.span.start + item.span.length
                        )
                        const willEditImport = CompletionImportTextEditRE.test(item.newText)
                        if (willEditImport && resolveImportExtension) {
                            item.newText = item.newText.replace(qkExtInImportRE, "$1")
                        }
                        if (willEditImport || !isIndexesInvalid(sourceStartIndex, sourceEndIndex)) {
                            currentFileChanges.push({
                                newText: item.newText,
                                range: [sourceStartIndex, sourceEndIndex]
                            })
                        }
                    } else if (!isIndexesInvalid(sourceStartIndex)) {
                        // @ts-ignore
                        currentEffect.textChanges.push({
                            newText: item.newText,
                            span: {
                                start: sourceStartIndex,
                                length: item.span.length
                            }
                        })
                    }
                })
                if (currentEffect.textChanges.length) {
                    effects.push(currentEffect)
                }
            })
            converted.codeActions!.push({
                effects,
                currentFileChanges,
                commands: action.commands,
                description: action.description
            })
        })
    }
    if (detail.documentation) {
        converted.documentation = convertDisplayPartsToPlainTextWithLink(detail.documentation)
    }
    return converted
}

// 防止 qingkuai 语言服务内部类型/工具方法出现在补全提示中
export function proxyGetCompletionsAtPositionToConvert(
    _: TypescriptAdapter,
    project: AdapterTsProject
) {
    const languageService = project.getLanguageService()
    const getCompletionsAtPosition = languageService.getCompletionsAtPosition
    languageService.getCompletionsAtPosition = (
        fileName,
        position,
        preference,
        formattingOptions
    ) => {
        const originalResult = getCompletionsAtPosition.call(
            languageService,
            fileName,
            position,
            preference,
            formattingOptions
        )
        if (originalResult?.entries) {
            originalResult.entries = originalResult.entries.filter(entry => {
                if (entry.name.startsWith(qingkuaiConstants.PRESERVED_IDPREFIX)) {
                    return false
                }
                if (INVALID_COMPLETION_TEXT_LABELS.has(entry.name)) {
                    const entryDetail = languageService.getCompletionEntryDetails(
                        fileName,
                        position,
                        entry.name,
                        formattingOptions,
                        entry.source,
                        preference,
                        entry.data
                    )
                    return !entryDetail?.displayParts.some(part => {
                        return part.text === qingkuaiConstants.LSC.UTIL
                    })
                }
                return !entry.source || !INVLALID_COMPLETION_PACKAGES.has(entry.source)
            })
        }
        return originalResult
    }
}

// 去除组件标识符的补全提示中的内部类型工具描述（__qk__lsu）
export function proxyGetCompletionEntryDetailsToConvert(
    _: TypescriptAdapter,
    project: AdapterTsProject
) {
    const languageService = project.getLanguageService()
    const getCompletionEntryDetails = languageService.getCompletionEntryDetails
    languageService.getCompletionEntryDetails = (...args) => {
        const originalRet = getCompletionEntryDetails.apply(languageService, args)
        if (originalRet && args[6]?.fileName && isQingkuaiFileName(args[6].fileName)) {
            originalRet.tags?.forEach(tag => {
                tag.text?.forEach(item => {
                    item.text = item.text.replaceAll(LSU_AND_DOT, "")
                })
            })
            for (let i = 0; i < originalRet.displayParts.length; i++) {
                if (originalRet.displayParts[i].text !== qingkuaiConstants.LSC.UTIL) {
                    continue
                }
                if (originalRet.displayParts[i + 1].text === ".") {
                    originalRet.displayParts[i + 1].text = ""
                }
                originalRet.displayParts[i].text = ""
            }
        }
        return originalRet
    }
}

function parseKindModifier(kindModifiers: string | undefined) {
    if (isUndefined(kindModifiers)) {
        kindModifiers = ""
    }
    return new Set(kindModifiers.split(/,|\s+/g))
}

function getScriptKindDetails(entry: TS.CompletionEntry) {
    if (!entry.kindModifiers || entry.kind !== ts.ScriptElementKind.scriptElement) {
        return undefined
    }

    const kindModifiers = parseKindModifier(entry.kindModifiers)
    for (const extModifier of SCRIPT_EXTENSIONS) {
        if (kindModifiers.has(extModifier)) {
            if (entry.name.toLowerCase().endsWith(extModifier)) {
                return entry.name
            } else {
                return entry.name + extModifier
            }
        }
    }
    return undefined
}

// 判断补全条目是否为 .qk 组件，成立时返回组件声明所在文件
function getComponentTargetFile(
    adapter: TypescriptAdapter,
    program: TS.Program,
    typeChecker: TS.TypeChecker,
    sourceFile: TS.SourceFile,
    entry: TS.CompletionEntry
): TsNormalizedPath | undefined {
    const data = entry.data as AutoImportCompletionEntryData | undefined
    if (data?.fileName) {
        if (isQingkuaiFileName(data.fileName)) {
            return data.exportName === "default"
                ? adapter.getNormalizedPath(data.fileName)
                : undefined
        }

        const moduleFile = program.getSourceFile(data.fileName)
        const moduleSymbol = moduleFile && typeChecker.getSymbolAtLocation(moduleFile)
        const symbol =
            moduleSymbol && data.exportName
                ? typeChecker
                      .getExportsOfModule(moduleSymbol)
                      .find(item => item.name === data.exportName)
                : undefined
        return resolveComponentFile(adapter, typeChecker, symbol)
    }

    // 作用域内符号：已有导入的组件没有 auto-import 数据，靠别名链判定
    const symbol = typeChecker.resolveName(entry.name, sourceFile, ts.SymbolFlags.Value, false)
    return resolveComponentFile(adapter, typeChecker, symbol)
}

// 沿别名链解析到 .qk 默认导出对应的声明文件
function resolveComponentFile(
    adapter: TypescriptAdapter,
    typeChecker: TS.TypeChecker,
    symbol: TS.Symbol | undefined
): TsNormalizedPath | undefined {
    const visited = new Set<TS.Symbol>()
    while (symbol && !visited.has(symbol)) {
        if ((visited.add(symbol), !(symbol.flags & ts.SymbolFlags.Alias))) {
            const declarationFile = symbol.declarations?.[0]?.getSourceFile()
            return declarationFile && isQingkuaiFileName(declarationFile.fileName)
                ? adapter.getNormalizedPath(declarationFile.fileName)
                : undefined
        }
        symbol = typeChecker.getAliasedSymbol(symbol)
    }
    return undefined
}
