import type { Location } from "vscode-languageserver-types"
import type { CompileResult } from "../../../../types/common"
import type { FindScriptReferencesFunc } from "../types/service"

import { URI } from "vscode-uri"
import { PositionFlag } from "qingkuai/compiler"
import { excuteCssCommonHandler } from "../util/css"
import { isIndexesInvalid } from "../../../../shared-util/qingkuai"
import { findTemplateNodeAt, findTagNameRanges } from "../util/qingkuai"

export async function findReferences(
    cr: CompileResult,
    offset: number,
    findScriptReferences: FindScriptReferencesFunc
): Promise<Location[] | null> {
    if (cr.isPositionFlagSetAtIndex(PositionFlag.InStyle, offset)) {
        return excuteCssCommonHandler("findReferences", cr, offset)
    }

    let slotName: string | undefined
    const extraLocations: Location[] = []
    const surroundingNode = findTemplateNodeAt(cr.templateNodes, offset)
    if (surroundingNode?.tag === "slot") {
        const nameAttribute = cr.getTemplateNodeContext(surroundingNode).attributesMap.name
        if (
            (nameAttribute &&
                offset >= nameAttribute.loc.start.index &&
                offset < nameAttribute.loc.end.index) ||
            findTagNameRanges(surroundingNode, offset).start
        ) {
            slotName = nameAttribute?.value.raw ?? "default"
            const firstNode = cr.getSlotTemplateNodes(slotName)[0] ?? surroundingNode
            const firstNodeContext = cr.getTemplateNodeContext(firstNode)
            offset = firstNodeContext.attributesMap.name
                ? firstNodeContext.attributesMap.name.loc.start.index
                : firstNode.loc.start.index + 1
            extraLocations.push(...getSlotOutletLocations(cr, slotName))
        }
    } else if (surroundingNode?.isEmbedded && /[jt]s$/.test(surroundingNode.tag)) {
        const tagNameRanges = findTagNameRanges(surroundingNode, offset)
        if (!tagNameRanges.start) {
            return null
        }
        offset = tagNameRanges.start[0]
    }

    let references: Location[] = []
    const interIndex = cr.getInterIndex(offset)
    if (!isIndexesInvalid(interIndex)) {
        const resolved = await findScriptReferences(cr.filePath, interIndex)
        if (resolved?.length) {
            references = resolved.map(item => {
                return {
                    range: item.range,
                    uri: URI.file(item.fileName).toString()
                } satisfies Location
            })
        }
    }
    if ((references.push(...extraLocations), !references.length)) {
        return null
    }

    // 同名出口既可能来自虚拟位置的源映射，也可能来自补充位置；两者的范围可能相差首尾字符，因此单行范围按区间重叠去重
    const isSameLocation = (a: Location, b: Location) => {
        if (a.uri !== b.uri) {
            return false
        }
        const [aStart, aEnd, bStart, bEnd] = [
            a.range.start,
            a.range.end,
            b.range.start,
            b.range.end
        ]

        if (aStart.line === aEnd.line && bStart.line === bEnd.line) {
            return (
                aStart.line === bStart.line &&
                aStart.character < bEnd.character &&
                bStart.character < aEnd.character
            )
        }
        return (
            aStart.line === bStart.line &&
            aStart.character === bStart.character &&
            aEnd.line === bEnd.line &&
            aEnd.character === bEnd.character
        )
    }

    const uniqueReferences: Location[] = []
    for (const item of references) {
        if (
            !uniqueReferences.some(existing => {
                return isSameLocation(existing, item)
            })
        ) {
            uniqueReferences.push(item)
        }
    }
    return uniqueReferences
}

// 同名插槽可能分布在互斥分支中，而 slots 类型键只能映射到其中一个出口，因此把这些出口显式补充到引用结果中
function getSlotOutletLocations(cr: CompileResult, name: string): Location[] {
    return cr.getSlotTemplateNodes(name).map(node => {
        const nameAttribute = cr.getTemplateNodeContext(node).attributesMap.name
        return {
            uri: cr.document.uri,
            range: nameAttribute
                ? cr.getVscodeRange(nameAttribute.loc)
                : cr.getVscodeRange(node.loc.start.index + 1, node.loc.start.index + 5)
        } satisfies Location
    })
}
