import type { Location } from "vscode-languageserver-types"
import type { CompileResult } from "../../../../types/common"
import type { FindScriptReferencesFunc } from "../types/service"

import { URI } from "vscode-uri"
import { PositionFlag } from "qingkuai/compiler"
import { isRangeOverlapped } from "../util/sundry"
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
            const outletNodes = cr.getSlotTemplateNodes(slotName)
            const firstNode = outletNodes[0] ?? surroundingNode
            const firstNameAttribute = cr.getTemplateNodeContext(firstNode).attributesMap.name
            offset = firstNameAttribute?.value.raw
                ? firstNameAttribute.loc.start.index
                : firstNode.loc.start.index + 1
            for (const node of outletNodes.slice(1)) {
                const outletNameAttribute = cr.getTemplateNodeContext(node).attributesMap.name
                extraLocations.push({
                    uri: cr.document.uri,
                    range: outletNameAttribute?.value.raw
                        ? cr.getVscodeRange(outletNameAttribute.loc)
                        : cr.getVscodeRange(node.loc.start.index + 1, node.loc.start.index + 5)
                } satisfies Location)
            }
        }
    } else if (surroundingNode?.isEmbedded && /[jt]s$/.test(surroundingNode.tag)) {
        const tagNameRanges = findTagNameRanges(surroundingNode, offset)
        if (!tagNameRanges.start) {
            return null
        }
        offset = tagNameRanges.start[0]
    } else if (surroundingNode?.componentTag) {
        const tagNameRanges = findTagNameRanges(surroundingNode, offset)
        if (tagNameRanges.start && tagNameRanges.end && offset >= tagNameRanges.end[0]) {
            offset = tagNameRanges.start[0] + (offset - tagNameRanges.end[0])
        }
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

    // 声明契约时原生引用已经包含同名出口，手工补充的出口位置按重叠区间去重
    return references.filter((location, index) => {
        return !references.slice(0, index).some(item => {
            return item.uri === location.uri && isRangeOverlapped(item.range, location.range)
        })
    })
}
