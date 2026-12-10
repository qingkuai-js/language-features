import type TS from "typescript"

import type {
    GetDiagnosticResultItem,
    TSDiagnosticRelatedInformation
} from "../../../../../types/communication"
import type { QingkuaiFileInfo } from "../file"
import type { TypescriptAdapter } from "../adapter"
import type { Pair } from "../../../../../types/common"
import type { Getter } from "../../../../../types/util"
import type { Range } from "vscode-languageserver-types"
import type { TsGetDiagsMethod } from "../../types/service"
import type { ComponentMemberRange, LSDiagnostic } from "../../types/adapter"

import {
    isNumber,
    isString,
    debugAssert,
    isNodeEnvironment,
    isQingkuaiFileName
} from "../../../../../shared-util/assert"
import { jsValidIdentifierRE } from "../../regular"
import { QingkuaiNotFound } from "../../messages/error"
import { stringify } from "../../../../../shared-util/sundry"
import { getNodeAtPositionWithin, isInTopScope } from "../ts-ast"
import { constants as qingkuaiConstants } from "qingkuai/compiler"
import { isIndexesInvalid } from "../../../../../shared-util/qingkuai"

export function getAndConvertDiagnostics(adapter: TypescriptAdapter, fileName: string) {
    const filePath = adapter.getNormalizedPath(fileName)
    const languageService = adapter.getDefaultLanguageService(filePath)!
    const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(filePath)
    if (!debugAssert(languageService)) {
        return []
    }

    const result: GetDiagnosticResultItem[] = []
    const diagnostics = [...fileInfo.lsDiagnostics]
    const program = adapter.getDefaultProgram(filePath)!
    const diagnosticMethods: TsGetDiagsMethod[] = ["getSyntacticDiagnostics"]

    // Semtic 模式下进行全部诊断，PartialSemantic/Syntactic 模式下只进行语法检查
    if (adapter.projectService.serverMode === adapter.ts.LanguageServiceMode.Semantic) {
        diagnosticMethods.push("getSemanticDiagnostics", "getSuggestionDiagnostics")
    }
    diagnosticMethods.forEach(m => diagnostics.push(...languageService[m](fileName)))

    // 类型导出被擦除后，其孤立的导入或类型声明会变成未使用，这类诊断在此忽略
    // 只匹配顶层标识符，避免误伤函数内部同名的真实未使用声明
    const sourceFile = program.getSourceFile(filePath)
    const isErasedExportUnusedDiagnostic = (diagnostic: LSDiagnostic) => {
        if (!sourceFile || !isNumber(diagnostic.start)) {
            return false
        }
        if (diagnostic.code !== 6133 && diagnostic.code !== 6196) {
            return false
        }

        const node = getNodeAtPositionWithin(sourceFile, diagnostic.start)
        return !!(
            node &&
            adapter.ts.isIdentifier(node) &&
            isInTopScope(node) &&
            fileInfo.erasedExportNames.has(node.text)
        )
    }
    const filteredDiagnostics = diagnostics.filter(
        diagnostic => !isErasedExportUnusedDiagnostic(diagnostic)
    )

    const correctLocDiagnostics = correctDiagnosticLoc(
        adapter.ts,
        fileInfo,
        filteredDiagnostics,
        () => {
            return program
        },
        () => {
            return program.getSourceFile(filePath)!
        },
        path => {
            return adapter.service.ensureGetQingkuaiFileInfo(path)
        }
    )
    for (const item of correctLocDiagnostics) {
        const sourceStart = item.start!
        const sourceEnd = sourceStart + item.length!
        const relatedInformations: TSDiagnosticRelatedInformation[] = []
        const locationConvertor = adapter.service.createLocationConvertor(filePath)
        const formattedMsg = formatTsDiatnosticMsg(item.messageText)
        for (const relatedInfo of item.relatedInformation ?? []) {
            let range: Range
            const relatedSourceFile = relatedInfo.file!
            const relatedSourceStart = relatedInfo.start!
            const relatedSourceEnd = relatedSourceStart + relatedInfo.length!
            const relatedFilePath = adapter.getNormalizedPath(relatedSourceFile.fileName)
            if (!isQingkuaiFileName(relatedFilePath ?? "")) {
                range = {
                    start: relatedSourceFile.getLineAndCharacterOfPosition(relatedSourceStart),
                    end: relatedSourceFile.getLineAndCharacterOfPosition(relatedSourceEnd)
                }
            } else {
                const relatedLocationConvertor =
                    adapter.service.createLocationConvertor(relatedFilePath)
                range = relatedLocationConvertor.languageServerRange.fromSourceStartAndEnd(
                    relatedSourceStart,
                    relatedSourceEnd
                )
            }
            relatedInformations.push({
                range,
                filePath: relatedFilePath,
                message: formatTsDiatnosticMsg(relatedInfo.messageText)
            })
        }
        result.push({
            message: formattedMsg.replaceAll(` Did you mean '${qingkuaiConstants.LSC.UTIL}'?`, ""),
            range: locationConvertor.languageServerRange.fromSourceStartAndEnd(
                sourceStart,
                sourceEnd
            ),
            url: item.url,
            code: item.code,
            relatedInformations,
            kind: item.category,
            source: item.source || "ts",
            deprecated: Boolean(item.reportsDeprecated),
            unnecessary: Boolean(item.reportsUnnecessary)
        })
    }
    return result
}

export function correctDiagnosticLoc(
    ts: typeof TS,
    fileInfo: QingkuaiFileInfo,
    diagnostics: LSDiagnostic[],
    getProgram: Getter<TS.Program>,
    getSourceFile: Getter<TS.SourceFile>,
    getFileInfo: (fileName: string) => QingkuaiFileInfo
) {
    const program = getProgram()
    const result: LSDiagnostic[] = []
    const isNodeEnv = isNodeEnvironment()
    const generatedSourceFile = getSourceFile()
    const compilerOptions = program.getCompilerOptions()
    if (isNodeEnv && (fileInfo.isTS || compilerOptions.checkJs)) {
        if (
            !ts.resolveModuleName("qingkuai", fileInfo.path, compilerOptions, ts.sys).resolvedModule
        ) {
            const [code, message] = QingkuaiNotFound()
            diagnostics.push({
                code,
                start: 0,
                length: 1,
                source: "qk",
                isSourceLoc: true,
                messageText: message,
                file: generatedSourceFile,
                category: ts.DiagnosticCategory.Error
            })
        }
    }

    for (let i = 0; i < diagnostics.length; i++) {
        const item = diagnostics[i]
        const start = item.start ?? 0
        const end = start + (item.length ?? 0)
        const relatedInformations: TS.DiagnosticRelatedInformation[] = []
        const sourceStart = item.isSourceLoc ? start : fileInfo.getSourceIndex(start)
        const sourceEnd = item.isSourceLoc ? end : fileInfo.getSourceIndex(end)
        enrichComponentDiagnostic(fileInfo, item, getFileInfo)

        if (
            isIndexesInvalid(sourceStart, sourceEnd) ||
            shouldDiagnosticBeIgnored(item, fileInfo, [sourceStart, sourceEnd])
        ) {
            continue
        }

        for (const relatedInfo of item.relatedInformation ?? []) {
            if (!relatedInfo.file) {
                continue
            }

            const relatedSourceFile = relatedInfo.file
            if (!relatedSourceFile) {
                continue
            }

            const start = relatedInfo.start ?? 0
            const end = start + (relatedInfo.length ?? 0)
            const relatedFileInfo = getFileInfo(relatedSourceFile.fileName)
            const relatedFilePath = ts.server.toNormalizedPath(relatedSourceFile.fileName)
            if (isQingkuaiFileName(relatedFilePath ?? "")) {
                const relatedSourceStart = relatedFileInfo.getSourceIndex(start)
                const relatedSourceEnd = relatedFileInfo.getSourceIndex(end)
                if (isIndexesInvalid(relatedSourceStart, relatedSourceEnd)) {
                    continue
                }
                relatedInfo.start = relatedSourceStart
                relatedInfo.length = relatedSourceEnd - relatedSourceStart
            }
            relatedInformations.push(relatedInfo)
        }
        result.push({
            ...item,
            start: sourceStart,
            length: sourceEnd - sourceStart
        })
    }
    return result
}

// 给组件成员块里的诊断补充成员路径前缀
function enrichComponentDiagnostic(
    fileInfo: QingkuaiFileInfo,
    diagnostic: LSDiagnostic,
    getFileInfo: (fileName: string) => QingkuaiFileInfo
) {
    if (diagnostic.isSourceLoc || !isNumber(diagnostic.start)) {
        return
    }

    let memberRange: ComponentMemberRange | undefined
    for (const item of fileInfo.componentMemberRanges) {
        if (item.range[0] > diagnostic.start) {
            break
        }
        if (diagnostic.start < item.range[1]) {
            memberRange = item
        }
    }
    if (!memberRange) {
        return
    }

    const { member, attribute, componentFilePath } = memberRange
    if (!componentFilePath || !isQingkuaiFileName(componentFilePath)) {
        return
    }

    const targetFileInfo = getFileInfo(componentFilePath)
    const memberTypeText = targetFileInfo?.metaMemberTypeTexts?.[member]
    if (!memberTypeText) {
        return
    }

    const path = attribute
        ? jsValidIdentifierRE.test(attribute)
            ? `${memberTypeText}.${attribute}`
            : `${memberTypeText}[${stringify(attribute)}]`
        : memberTypeText
    const messageText = diagnostic.messageText
    if (isString(messageText)) {
        diagnostic.messageText = `${path}: ${messageText}`
    } else if (messageText && isString(messageText.messageText)) {
        messageText.messageText = `${path}: ${messageText.messageText}`
    }
}

function shouldDiagnosticBeIgnored(
    diag: TS.Diagnostic,
    fileInfo: QingkuaiFileInfo,
    sourceRange: Pair<number>
) {
    switch (diag.code) {
        case 6133: {
            if (fileInfo.isPositionFlagSetAtIndex("IsAttributeStart", sourceRange[0])) {
                return true
            }
            break
        }
    }
}

function formatTsDiatnosticMsg(mt: string | TS.DiagnosticMessageChain, indentLevel = 0): string {
    const indentStr = "  ".repeat(indentLevel)
    if (isString(mt)) {
        return indentStr + mt
    }
    const nextMsg = mt.next?.reduce((p, c) => {
        return p + "\n" + indentStr + formatTsDiatnosticMsg(c, indentLevel + 1)
    }, "")
    return indentStr + mt.messageText + (nextMsg ?? "")
}
