import type TS from "typescript"

import type { TypescriptAdapter } from "../adapter"
import type { AttributeCompletionItem } from "../../../../../types/common"
import type { TPICCommonRequestParams } from "../../../../../types/communication"

import { getNodeAtPositionWithin } from "../ts-ast"
import { debugAssert } from "../../../../../shared-util/assert"
import { constants as qingkuaiConstants } from "qingkuai/compiler"

export function getAndConvertAttributeCompletions(
    adapter: TypescriptAdapter,
    params: TPICCommonRequestParams
): AttributeCompletionItem[] | null {
    const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(params.fileName)
    const program = adapter.getDefaultProgram(fileInfo.path)!
    const sourceFile = program?.getSourceFile(params.fileName)!
    if (!debugAssert(sourceFile)) {
        return null
    }

    const node = getNodeAtPositionWithin(sourceFile, params.pos)
    if (!node) {
        return null
    }

    const typeChecker = program.getTypeChecker()
    for (const [findFn, extractFn] of [
        [findComponentDataObject, extractComponentAttrs],
        [findSlotContextObject, extractSlotAttrs]
    ] as const) {
        const dataObject = findFn(adapter.ts, node)
        if (!dataObject) {
            continue
        }

        const contextType = typeChecker.getContextualType(dataObject)
        if (
            !contextType ||
            contextType.flags & adapter.ts.TypeFlags.Any ||
            !(contextType.flags & adapter.ts.TypeFlags.Object)
        ) {
            return []
        }
        return extractFn(adapter.ts, contextType, sourceFile, typeChecker)
    }
    return null
}

function extractComponentAttrs(
    ts: typeof TS,
    metaType: TS.Type,
    sourceFile: TS.SourceFile,
    typeChecker: TS.TypeChecker
): AttributeCompletionItem[] {
    return [
        ...extractMemberAttrs(
            ts,
            metaType,
            sourceFile,
            typeChecker,
            "props",
            "Props",
            isMayBeEventType
        ),
        ...extractMemberAttrs(ts, metaType, sourceFile, typeChecker, "refs", "Refs", () => false)
    ]
}

function extractMemberAttrs(
    ts: typeof TS,
    metaType: TS.Type,
    sourceFile: TS.SourceFile,
    typeChecker: TS.TypeChecker,
    member: "props" | "refs",
    kind: AttributeCompletionItem["kind"],
    isEventType: (type: TS.Type) => boolean
): AttributeCompletionItem[] {
    const memberSymbol = typeChecker.getPropertyOfType(metaType, member)
    if (!memberSymbol) {
        return []
    }

    const memberType = typeChecker.getTypeOfSymbolAtLocation(memberSymbol, sourceFile)
    if (!(memberType.flags & ts.TypeFlags.Object)) {
        return []
    }
    return extractAttrItems(ts, memberType, sourceFile, typeChecker, kind, isEventType)
}

function extractSlotAttrs(
    ts: typeof TS,
    contextType: TS.Type,
    sourceFile: TS.SourceFile,
    typeChecker: TS.TypeChecker
): AttributeCompletionItem[] {
    return extractAttrItems(ts, contextType, sourceFile, typeChecker, "Slots", () => false)
}

function extractAttrItems(
    ts: typeof TS,
    type: TS.Type,
    sourceFile: TS.SourceFile,
    typeChecker: TS.TypeChecker,
    kind: AttributeCompletionItem["kind"],
    isEventType: (type: TS.Type) => boolean
): AttributeCompletionItem[] {
    const attributes: AttributeCompletionItem[] = []
    for (const property of typeChecker.getPropertiesOfType(type)) {
        if (!hasPlainPropertyName(ts, property)) {
            continue
        }

        const propertyType = typeChecker.getTypeOfSymbolAtLocation(property, sourceFile)
        const attributeItem: AttributeCompletionItem = {
            kind,
            mayBeEvent: isEventType(propertyType),
            name: property.name,
            stringCandidates: [],
            type: typeChecker.typeToString(propertyType),
            optional: !!(property.flags & ts.SymbolFlags.Optional),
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
            attributeItem.stringCandidates.push(JSON.parse(typeChecker.typeToString(propertyType)))
        }
        attributes.push(attributeItem)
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

// 找到组件使用处的数据对象字面量，即 confirmComponent(<tag>)({ ... }) 的实参
function findComponentDataObject(ts: typeof TS, node: TS.Node) {
    for (let current: TS.Node | undefined = node; current;) {
        const parent: TS.Node | undefined = current.parent
        if (
            parent &&
            ts.isCallExpression(parent) &&
            ts.isCallExpression(current) &&
            parent.expression === current
        ) {
            const data = parent.arguments[0]
            if (data && ts.isObjectLiteralExpression(data)) {
                return data
            }
            return undefined
        }
        current = parent
    }
    return undefined
}

// 找到插槽上下文对象；仅当声明了插槽类型时存在（TS 为类型实参，JS 为箭头包装）
function findSlotContextObject(ts: typeof TS, node: TS.Node) {
    for (let current: TS.Node | undefined = node; current; current = current.parent) {
        if (!ts.isCallExpression(current)) {
            continue
        }
        if (!ts.isPropertyAccessExpression(current.expression)) {
            continue
        }
        if (current.expression.getText() !== qingkuaiConstants.LSC.GET_TYPE_DELAY_MARKING) {
            continue
        }

        const context = current.arguments[1]
        if (current.typeArguments?.length) {
            return context && ts.isObjectLiteralExpression(context) ? context : undefined
        }
        if (context && ts.isCallExpression(context)) {
            const callee = ts.isParenthesizedExpression(context.expression)
                ? context.expression.expression
                : context.expression
            const argument = context.arguments[0]
            if (ts.isArrowFunction(callee) && argument && ts.isObjectLiteralExpression(argument)) {
                return argument
            }
        }
        return undefined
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
