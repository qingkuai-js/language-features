import type { CompileResult } from "../../../../types/common"
import type { GetScriptDiagnosticsFunc } from "../types/service"
import type { TextDocument } from "vscode-languageserver-textdocument"
import type { Diagnostic, DiagnosticRelatedInformation } from "vscode-languageserver-types"

import { URI } from "vscode-uri"
import { stringifyRange } from "../util/sundry"
import { KeyframeWillNotBeScoped } from "../messages/warn"
import { createStyleSheetAndDocument, walkStyleSheet } from "../util/css"
import { DiagnosticSeverity, DiagnosticTag } from "vscode-languageserver-types"

export async function getDiagnostic(
    cr: CompileResult,
    getScriptDiagnostics: GetScriptDiagnosticsFunc
): Promise<Diagnostic[]> {
    for (const node of cr.templateNodes) {
        if (
            node.tag !== "!" ||
            !node.children[0]?.content.length ||
            !node.children[0].content[0].value.trimStart().startsWith("@qk-nocheck")
        ) {
            continue
        }
        return []
    }

    // 用于避免在相同的位置放至信息及代码均相同的ts诊断结果
    const existingTsDiagnostics = new Set<string>()

    // 将ts语言服务的诊断信息添加到诊断结果
    const extendDiagnostic = (item: Diagnostic) => {
        const stringifiedRange = stringifyRange(item.range)
        const existingKey = `${stringifiedRange}:${item.message}(${item.code})`
        if (!existingTsDiagnostics.has(existingKey)) {
            existingTsDiagnostics.add(existingKey)
            diagnostics.push(item)
        }
    }

    // qingkuai编译器诊断结果（错误：1xxx，警告：9xxx）
    const diagnostics: Diagnostic[] = cr.messages.map(({ type, value }) => {
        return {
            source: "qk",
            code: value.code,
            message: value.message,
            range: cr.getVscodeRange(value.loc.start.index, value.loc.end.index),
            severity: type === "error" ? DiagnosticSeverity.Error : DiagnosticSeverity.Warning
        }
    })

    // 添加样式块的诊断信息
    cr.styleDescriptors.forEach(descriptor => {
        const [languageService, document, _, styleSheet] = createStyleSheetAndDocument(
            cr,
            descriptor.loc.start.index
        )
        diagnostics.push(
            ...checkStyleBlock(document, styleSheet),
            ...languageService.doValidation(document, styleSheet)
        )
    })

    // 处理javascript/typescript语言服务的诊断结果
    for (const item of await getScriptDiagnostics(cr.filePath)) {
        const tags: DiagnosticTag[] = []
        const relatedInformation: DiagnosticRelatedInformation[] = []
        if (item.deprecated) {
            tags.push(DiagnosticTag.Deprecated)
        }
        if (item.unnecessary) {
            tags.push(DiagnosticTag.Unnecessary)
        }
        for (const relatedInfo of item.relatedInformations) {
            relatedInformation.push({
                message: relatedInfo.message,
                location: {
                    range: relatedInfo.range,
                    uri: URI.file(relatedInfo.filePath).toString()
                }
            })
        }
        extendDiagnostic({
            ...item,
            tags,
            relatedInformation,
            codeDescription: item.url
                ? {
                      href: item.url
                  }
                : undefined,
            severity: transTsDiagnosticSeverity(item.kind)
        })
    }
    return diagnostics
}

// typescript诊断结果类型转换为vscode需要的对应类型
function transTsDiagnosticSeverity(n: number) {
    switch (n) {
        case 0:
            return DiagnosticSeverity.Warning
        case 1:
            return DiagnosticSeverity.Error
        case 2:
            return DiagnosticSeverity.Hint
        default:
            return DiagnosticSeverity.Information
    }
}

function checkStyleBlock(document: TextDocument, styleSheet: any) {
    const ret: Diagnostic[] = []
    walkStyleSheet(styleSheet, node => {
        if (node.type === 52) {
            const [code, message] = KeyframeWillNotBeScoped()
            ret.push({
                range: {
                    start: document.positionAt(node.offset),
                    end: document.positionAt(node.offset + 10)
                },
                code,
                message,
                source: "qk",
                severity: DiagnosticSeverity.Warning
            })
        }
    })
    return ret
}
