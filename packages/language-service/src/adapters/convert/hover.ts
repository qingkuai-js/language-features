import type TS from "typescript"

import type { TypescriptAdapter } from "../adapter"
import type { AdapterTsProject } from "../../types/adapter"
import type { HoverTipResult, TPICCommonRequestParams } from "../../../../../types/communication"

import { ts } from "../state"
import { LSU_AND_DOT } from "../../constants"
import { intrinsicMethodDisplayRE } from "../../regular"
import { mdCodeBlockGen } from "../../../../../shared-util/docs"
import { constants as qingkuaiConstants } from "qingkuai/compiler"
import { convertDisplayPartsToPlainTextWithLink } from "./documentation"
import { debugAssert, isUndefined } from "../../../../../shared-util/assert"
import { getDeclaredFileName, getNodeAtPositionWithin, isInTopScope } from "../ts-ast"

export function getAndConvertHoverTip(
    adapter: TypescriptAdapter,
    { fileName, pos }: TPICCommonRequestParams
): HoverTipResult | null {
    const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(fileName)
    const program = adapter.getDefaultProgram(fileInfo.path)!
    if (!debugAssert(program)) {
        return null
    }

    let idStatusDisplay = ""
    const typeChecker = program.getTypeChecker()
    const config = adapter.getQingkuaiConfig(fileInfo.path)
    const languageService = adapter.getDefaultLanguageService(fileInfo.path)!
    const node = getNodeAtPositionWithin(program.getSourceFile(fileName)!, pos)
    const declaredFileName = node ? getDeclaredFileName(node, typeChecker) : ""
    const isFromLSPackage = declaredFileName === fileInfo.qingkuaiPackagePath

    if (node && ts.isIdentifier(node)) {
        const nodeRange = fileInfo.getSourceRange(node)

        // 顶部作用域标识符显示响应式状态
        if (config?.hoverTipReactiveStatus && fileInfo.idDescriptions[node.text]) {
            const symbol = typeChecker.getSymbolAtLocation(node)
            if (
                symbol &&
                symbol.declarations &&
                !(symbol.flags & ts.SymbolFlags.Alias) &&
                symbol.declarations.some(decl => isInTopScope(decl))
            ) {
                const statusInfo = fileInfo.idDescriptions[node.text]
                idStatusDisplay = ` // - ${statusInfo} -`
            }
        }

        if (node.text.startsWith(qingkuaiConstants.PRESERVED_IDPREFIX)) {
            if (!nodeRange) {
                return null
            }
            return {
                content: "any",
                range: nodeRange
            }
        }

        // qingkuai/language-service 中的工具方法显示为 any
        if (
            node.parent &&
            isFromLSPackage &&
            ts.isPropertyAccessExpression(node.parent) &&
            node.parent.expression.getText() === qingkuaiConstants.LSC.UTIL
        ) {
            if (!nodeRange) {
                return null
            }
            return {
                content: "any",
                range: nodeRange
            }
        }
    }

    const ret = languageService.getQuickInfoAtPosition(fileName, pos)
    if (isUndefined(ret)) {
        return null
    }

    const { start, length } = ret.textSpan
    const range = fileInfo.getSourceRange([start, start + length])
    if (!range) {
        return null
    }

    let display = convertDisplayPartsToPlainTextWithLink(ret.displayParts).replace(LSU_AND_DOT, "")
    const documentation = convertDisplayPartsToPlainTextWithLink(ret.documentation)
    if (node && isFromLSPackage) {
        display = display.replace(intrinsicMethodDisplayRE, m => {
            return m.startsWith("\n") ? "" : "function"
        })
    }

    return {
        range,
        content: mdCodeBlockGen("ts", display + idStatusDisplay) + "\n" + documentation
    }
}

export function proxyGetQuickInfoAtPosition(_: TypescriptAdapter, project: AdapterTsProject) {
    const languageService = project.getLanguageService()
    const getQuickInfoAtPosition = languageService.getQuickInfoAtPosition
    languageService.getQuickInfoAtPosition = (fileName, position) => {
        const originalRet = getQuickInfoAtPosition.call(languageService, fileName, position)
        if (originalRet?.displayParts) {
            originalRet.displayParts = filterDisplayParts(originalRet.displayParts)
        }
        if (originalRet?.documentation) {
            originalRet.documentation = filterDisplayParts(originalRet.documentation)
        }
        return originalRet
    }
}

function filterDisplayParts(target: TS.SymbolDisplayPart[] | undefined) {
    return target?.filter((item, index) => {
        switch (item.text) {
            case qingkuaiConstants.LSC.UTIL:
            case qingkuaiConstants.LSC.COMPONENT:
            case qingkuaiConstants.PRESERVED_IDPREFIX:
            case qingkuaiConstants.LSC.GET_TYPE_DELAY_MARKING: {
                return false
            }
            case ".": {
                return target[index - 1].text !== qingkuaiConstants.LSC.UTIL
            }
            default: {
                return true
            }
        }
    })
}
