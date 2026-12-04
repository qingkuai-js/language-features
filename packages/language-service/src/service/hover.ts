import type { Hover } from "vscode-languageserver-types"
import type { CompileResult } from "../../../../types/common"
import type { HoverTipResult } from "../../../../types/communication"
import type { GetCssConfigFunc, GetScriptHoverFunc } from "../types/service"

import {
    findTagNameRanges,
    findEventModifier,
    findTemplateNodeAt,
    findTemplateAttribute
} from "../util/qingkuai"
import {
    findTagData,
    htmlDirectives,
    getDocumentation,
    findTagAttributeData,
    getDirectiveDocumentation
} from "../data/element"
import { PositionFlag } from "qingkuai/compiler"
import { markdownCodeBlockStartRE } from "../regular"
import { eventModifiers } from "../data/event-modifier"
import { MarkupKind } from "vscode-languageserver-types"
import { createStyleSheetAndDocument } from "../util/css"
import { htmlEntities, htmlEntitiesKeys } from "../data/entity"
import { isIndexesInvalid } from "../../../../shared-util/qingkuai"
import { isEmptyString, isUndefined } from "../../../../shared-util/assert"

export async function doHover(
    cr: CompileResult,
    offset: number,
    isTestingEnv: boolean,
    getCssConfig: GetCssConfigFunc,
    getScriptHover: GetScriptHoverFunc
): Promise<Hover | null> {
    const source = cr.document.getText()
    const currentNode = findTemplateNodeAt(cr.templateNodes, offset)
    if (!currentNode) {
        return null
    }

    if (cr.isPositionFlagSetAtIndex(PositionFlag.InScript, offset)) {
        const tsHoverTip = await getScriptHover!(cr.filePath, cr.getInterIndex(offset))
        if (!tsHoverTip) {
            return null
        }

        const hover = convertScriptHover(cr, tsHoverTip)
        if (hover && cr.isPositionFlagSetAtIndex(PositionFlag.ContextIdentifier, offset)) {
            hover.contents = {
                kind: "markdown",
                value: prefixReadonlyBinding(tsHoverTip.content)
            }
        }
        return hover
    }

    if (cr.isPositionFlagSetAtIndex(PositionFlag.InStyle, offset)) {
        const [languageService, ...params] = createStyleSheetAndDocument(cr, offset)
        return languageService.doHover(...params, await getCssConfig(cr.uri))
    }

    // HTML标签悬停提示
    const nodeEndIndex = currentNode.loc.end.index
    const nodeStartIndex = currentNode.loc.start.index
    const tagNameRanges = findTagNameRanges(currentNode, offset)
    const tagTip = cr.config?.extensionConfig?.htmlHoverTip.includes("tag")
    if (tagTip && !isUndefined(tagNameRanges.start)) {
        const onEndTagName = !!tagNameRanges.end && offset >= tagNameRanges.end[0]
        const hoverRange = cr.getVscodeRange(...tagNameRanges[onEndTagName ? "end" : "start"]!)
        if (!isTestingEnv && currentNode.componentTag) {
            const tagNameStart = tagNameRanges.start[0]
            const relativeIndex = offset - (onEndTagName ? tagNameRanges.end![0] : tagNameStart)
            const tsHoverTip = await getScriptHover!(
                cr.filePath,
                cr.getInterIndex(tagNameStart + relativeIndex)
            )
            const hover = tsHoverTip && convertScriptHover(cr, tsHoverTip)
            if (!hover) {
                return null
            }
            if (onEndTagName) {
                const endTagNameStart = tagNameRanges.end![0]
                const startOffset = cr.getSourceIndex(tsHoverTip.range[0]) - tagNameStart
                const endOffset = cr.getSourceIndex(tsHoverTip.range[1]) - tagNameStart
                hover.range = cr.getVscodeRange(
                    endTagNameStart + startOffset,
                    endTagNameStart + endOffset
                )
            }
            return hover
        }

        const tagData = findTagData(currentNode.tag)
        if (isUndefined(tagData)) {
            return null
        }
        return {
            range: hoverRange,
            contents: getDocumentation(tagData)
        }
    }

    // HTML属性名悬停提示
    const attribute = findTemplateAttribute(offset, currentNode)
    if (attribute) {
        let attributeName = attribute.name.raw
        const nameEndIndex = attribute.name.loc.end.index
        const nameStartIndex = attribute.name.loc.start.index
        const attrTip = cr.config?.extensionConfig?.htmlHoverTip.includes("attribute")

        if (offset < nameStartIndex || offset >= nameEndIndex) {
            return null
        }

        // 指令名的提示单独处理
        if (attrTip && attributeName[0] === "#") {
            attributeName = attributeName.slice(1)
            for (const item of htmlDirectives) {
                if (attributeName === item.name) {
                    return {
                        range: cr.getVscodeRange(nameStartIndex, nameEndIndex),
                        contents: getDirectiveDocumentation(item, true)
                    }
                }
            }
            return null
        }

        if (!isTestingEnv && currentNode.componentTag) {
            const tsHoverTip = await getScriptHover!(
                cr.filePath,
                cr.getInterIndex(nameStartIndex + 1)
            )
            return tsHoverTip ? convertScriptHover(cr, tsHoverTip) : null
        }

        // slot 标签除 name 外的属性都属于插槽上下文，与组件属性一样交给 TS 悬停
        if (!isTestingEnv && currentNode.tag === "slot") {
            if (!/^[@&]|^!?name$/.test(attributeName)) {
                const tsHoverTip = await getScriptHover!(
                    cr.filePath,
                    cr.getInterIndex(nameStartIndex + 1)
                )
                return tsHoverTip ? convertScriptHover(cr, tsHoverTip) : null
            }
        }

        if (!attrTip) {
            return null
        }

        // 动态/引用属性名去掉前方的!/&从数据查找提示消息
        if (/[!&]/.test(attributeName[0])) {
            attributeName = attributeName.slice(1)
        }

        // 事件名称将@替换为on从数据中查找提示消息，注意以下两点处理细节：
        // 1. 如果当前事件名中含有事件修饰符，则将事件名的结束为止缩小到第一个修饰符之前
        // 2. 如果当前指针放置的位置处于事件修饰符范围内，此时应该返回此事件修饰符的提示信息
        if (attributeName[0] === "@") {
            const firstModifierStartIndex = attributeName.indexOf("|")
            if (
                firstModifierStartIndex === -1 ||
                offset < firstModifierStartIndex + nameStartIndex
            ) {
                if (firstModifierStartIndex === -1) {
                    attributeName = "on" + attributeName.slice(1)
                } else {
                    attributeName = "on" + attributeName.slice(1, firstModifierStartIndex)
                }
            } else {
                const modifier = findEventModifier(source, offset, [nameStartIndex, nameEndIndex])
                if (isUndefined(modifier) || source[offset] === "|") {
                    return null
                }
                for (const item of eventModifiers) {
                    if (item.name === modifier.name) {
                        return {
                            contents: {
                                kind: "markdown",
                                value: item.description
                            },
                            range: cr.getVscodeRange(...modifier.range)
                        }
                    }
                }
                return null
            }
        }

        const attrData = findTagAttributeData(currentNode.tag, attributeName)
        if (isUndefined(attrData)) {
            return null
        }
        return {
            contents: getDocumentation(attrData),
            range: cr.getVscodeRange(nameStartIndex, nameEndIndex)
        }
    }

    // HTML实体字符悬停提示
    if (
        offset < nodeEndIndex &&
        offset >= nodeStartIndex &&
        isEmptyString(currentNode.tag) &&
        cr.config?.extensionConfig?.htmlHoverTip.includes("entity")
    ) {
        let startIndex = offset
        let endIndex = offset + 1
        const validRE = /[a-zA-Z\d;]/

        // 找到当前position是否处于实体字符范围内
        while (
            endIndex < nodeEndIndex &&
            source[endIndex - 1] !== ";" &&
            validRE.test(source[endIndex])
        ) {
            endIndex++
        }
        while (startIndex > nodeStartIndex && validRE.test(source[startIndex])) {
            startIndex--
        }

        if (source[startIndex] === "&") {
            const expectKey = source.slice(startIndex + 1, endIndex)
            for (const key of htmlEntitiesKeys) {
                if (key === expectKey) {
                    const entityItem = htmlEntities[key]
                    const unicodeStr = entityItem
                        .codePointAt(0)!
                        .toString(16)
                        .toUpperCase()
                        .padStart(4, "0")
                    return {
                        range: cr.getVscodeRange(startIndex, endIndex),
                        contents: {
                            kind: MarkupKind.Markdown,
                            value: `Character entity representing: ${entityItem}\n\nUnicode equivalent: U+${unicodeStr}`
                        }
                    }
                }
            }
        }
    }
    return null
}

function convertScriptHover(cr: CompileResult, tsHoverTip: HoverTipResult): Hover | null {
    const sourceStart = cr.getSourceIndex(tsHoverTip.range[0])
    const sourceEnd = cr.getSourceIndex(tsHoverTip.range[1])
    if (isIndexesInvalid(sourceStart, sourceEnd)) {
        return null
    }
    return {
        contents: {
            kind: "markdown",
            value: tsHoverTip.content
        },
        range: cr.getVscodeRange(sourceStart, sourceEnd)
    }
}

function prefixReadonlyBinding(content: string) {
    return content.replace(markdownCodeBlockStartRE, match => `${match}(readonly binding) `)
}
