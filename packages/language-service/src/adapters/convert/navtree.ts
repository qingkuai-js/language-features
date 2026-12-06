import type TS from "typescript"

import { META_TYPE_ID } from "../../constants"
import { TypescriptAdapter } from "../adapter"

export function getNavigationTree(
    adapter: TypescriptAdapter,
    fileName: string
): TS.NavigationTree | null {
    const filePath = adapter.getNormalizedPath(fileName)
    const languageService = adapter.getDefaultLanguageService(filePath)!
    if (!languageService) {
        return null
    }

    const tree = languageService.getNavigationTree(filePath)
    if (!tree?.childItems?.length) {
        return tree
    }

    // Meta 契约类型及其直接成员只被编译器生成的类型代码引用，这些引用映射不回源码，
    // 需要过滤掉这些类型及其直接成员，否则会导致镜头列表中出现大量无效镜头
    return {
        ...tree,
        childItems: tree.childItems.filter(item => {
            return !(
                item.text === META_TYPE_ID &&
                (item.kind === "interface" || item.kind === "type")
            )
        })
    }
}
