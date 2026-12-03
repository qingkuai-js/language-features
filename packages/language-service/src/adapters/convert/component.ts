import type TS from "typescript"

import type { TypescriptAdapter } from "../adapter"
import type { CompAttrCompletionItem } from "../../../../../types/common"
import type { TPICCommonRequestParams } from "../../../../../types/communication"

import { getNodeAtPositionWithin } from "../ts-ast"
import { debugAssert } from "../../../../../shared-util/assert"

export function getAndConvertCompAttrCompletions(
    adapter: TypescriptAdapter,
    params: TPICCommonRequestParams
): CompAttrCompletionItem[] | null {
    const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(params.fileName)
    const program = adapter.getDefaultProgram(fileInfo.path)!
    const sourceFile = program?.getSourceFile(params.fileName)!
    if (!debugAssert(sourceFile)) {
        return null
    }

    const node = getNodeAtPositionWithin(sourceFile, params.pos)
    const options = node && findComponentOptionsObject(adapter.ts, node)
    if (!options) {
        return null
    }

    const typeChecker = program.getTypeChecker()
    const metaType = typeChecker.getContextualType(options)
    if (
        !metaType ||
        metaType.flags & adapter.ts.TypeFlags.Any ||
        !(metaType.flags & adapter.ts.TypeFlags.Object)
    ) {
        return []
    }
    return extractCompAttrs(adapter.ts, metaType, sourceFile, typeChecker)
}

function extractCompAttrs(
    ts: typeof TS,
    metaType: TS.Type,
    sourceFile: TS.SourceFile,
    typeChecker: TS.TypeChecker
): CompAttrCompletionItem[] {
    const kinds = [
        ["Props", "props"],
        ["Refs", "refs"]
    ] as const
    const attributes: CompAttrCompletionItem[] = []
    for (const [kind, member] of kinds) {
        const memberSymbol = typeChecker.getPropertyOfType(metaType, member)
        if (!memberSymbol) {
            continue
        }

        const memberType = typeChecker.getTypeOfSymbolAtLocation(memberSymbol, sourceFile)
        if (!(memberType.flags & ts.TypeFlags.Object)) {
            continue
        }

        for (const property of typeChecker.getPropertiesOfType(memberType)) {
            const propertyType = typeChecker.getTypeOfSymbolAtLocation(property, sourceFile)
            const attributeItem: CompAttrCompletionItem = {
                kind,
                name: property.name,
                stringCandidates: [],
                type: typeChecker.typeToString(propertyType),
                optional: !!(property.flags & ts.SymbolFlags.Optional),
                mayBeEvent: kind === "Props" && isMayBeEventType(propertyType),
                couldBeString: !!(propertyType.flags & ts.TypeFlags.StringLike)
            }
            if (propertyType.isUnion()) {
                propertyType.types.forEach(t => {
                    if (t.flags & ts.TypeFlags.StringLiteral) {
                        attributeItem.stringCandidates.push(JSON.parse(typeChecker.typeToString(t)))
                    }
                    attributeItem.couldBeString ||= !!(t.flags & ts.TypeFlags.StringLike)
                })
            } else if (propertyType.flags & ts.TypeFlags.StringLiteral) {
                attributeItem.stringCandidates.push(
                    JSON.parse(typeChecker.typeToString(propertyType))
                )
            }
            if (hasPlainPropertyName(ts, property)) {
                attributes.push(attributeItem)
            }
        }
    }
    return attributes
}

function hasPlainPropertyName(ts: typeof TS, symbol: TS.Symbol) {
    const declarations = symbol.declarations
    if (!declarations?.length) {
        return true
    }
    return declarations.some(declaration => {
        if (!("name" in declaration)) {
            return false
        }
        switch ((declaration.name as any).kind) {
            case ts.SyntaxKind.Identifier:
            case ts.SyntaxKind.StringLiteral:
            case ts.SyntaxKind.NumericLiteral: {
                return true
            }
            default: {
                return false
            }
        }
    })
}

// 找到 confirmComponent(<tag>)({ ... }) 的选项对象字面量
function findComponentOptionsObject(ts: typeof TS, node: TS.Node) {
    for (let current: TS.Node | undefined = node; current;) {
        const parent: TS.Node | undefined = current.parent
        if (
            parent &&
            ts.isCallExpression(parent) &&
            ts.isCallExpression(current) &&
            parent.expression === current
        ) {
            const options = parent.arguments[0]
            if (options && ts.isObjectLiteralExpression(options)) {
                return options
            }
            return undefined
        }
        current = parent
    }
    return undefined
}

function isMayBeEventType(type: TS.Type): boolean {
    if (type.isClass()) {
        return false
    }
    if (type.isUnion()) {
        return type.types.some(item => isMayBeEventType(item))
    }
    return !!(type.getCallSignatures().length || type.symbol?.name === "Function")
}
