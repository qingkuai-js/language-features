import type TS from "typescript"

import { ts } from "./state"
import { isUndefined } from "../../../../shared-util/assert"
import { constants as qingkuaiConstants } from "qingkuai/compiler"

export function findAncestorUntil(
    node: TS.Node,
    callback: (node: TS.Node) => boolean
): TS.Node | undefined {
    while (!callback(node)) {
        node = node.parent

        if (!node) {
            return undefined
        }
    }
    return node
}

export function getKindName(node: TS.Node) {
    return ts.SyntaxKind[node.kind]
}

export function getSymbolAtPositionWithin(
    node: TS.Node,
    pos: number,
    typeChecker: TS.TypeChecker
): TS.Symbol | undefined {
    const foundNode = getNodeAtPositionWithin(node, pos)
    return foundNode && typeChecker.getSymbolAtLocation(foundNode)
}

// 判断某个节点是否处于当前文件的顶部作用域
export function isInTopScope(node: TS.Node): boolean {
    switch (node.parent.kind) {
        case undefined:
        case ts.SyntaxKind.SourceFile: {
            return true
        }
        case ts.SyntaxKind.Block:
        case ts.SyntaxKind.CaseBlock:
        case ts.SyntaxKind.ModuleBlock:
        case ts.SyntaxKind.ForStatement:
        case ts.SyntaxKind.ForInStatement:
        case ts.SyntaxKind.ForOfStatement:
        case ts.SyntaxKind.ClassStaticBlockDeclaration: {
            return false
        }
        default: {
            return !ts.isParameter(node) && isInTopScope(node.parent)
        }
    }
}

// 查找指定位置的节点
export function findNodeAtPosition(
    sourceFile: TS.SourceFile,
    position: number
): TS.Node | undefined {
    const find = (node: TS.Node): TS.Node | undefined => {
        if (position >= node.getStart() && position < node.getEnd()) {
            return ts.forEachChild(node, find) || node
        }
        return undefined
    }
    return find(sourceFile)
}

export function getAliasedSymbol(typeChecker: TS.TypeChecker, node: TS.Node) {
    const symbol = typeChecker.getSymbolAtLocation(node)
    return symbol && typeChecker.getAliasedSymbol(symbol)
}

export function isComponentFuncReturns(node: TS.Node): boolean {
    return !!findAncestorUntil(node, node => {
        if (!ts.isReturnStatement(node) || !node.parent) {
            return false
        }

        const parent = node.parent
        if (!ts.isBlock(parent) || !parent.parent) {
            return false
        }

        const grandParent = parent.parent
        if (!ts.isArrowFunction(grandParent) || !grandParent.parent) {
            return false
        }

        const declaration = grandParent.parent
        return (
            ts.isVariableDeclaration(declaration) &&
            ts.isIdentifier(declaration.name) &&
            declaration.name.text === qingkuaiConstants.LSC.COMPONENT
        )
    })
}

export function isRestParameter(node: TS.Node | undefined): boolean {
    return !!node && ts.isParameter(node) && !!node.dotDotDotToken
}

export function getDeclaredFileName(node: TS.Node, typeChecker: TS.TypeChecker) {
    if (!ts.isIdentifier(node)) {
        return ""
    }

    const symbol = typeChecker?.getSymbolAtLocation(node)
    if (!symbol || !(symbol.flags & ts.SymbolFlags.Alias)) {
        return ""
    }

    const aliasSymbol = typeChecker!.getAliasedSymbol(symbol)
    return aliasSymbol?.declarations?.[0].getSourceFile().fileName ?? ""
}

// 通过组件类型找到组件函数声明所在的组件文件
export function getComponentDeclaredFileName(
    expression: TS.Expression,
    typeChecker: TS.TypeChecker
) {
    const type = typeChecker.getTypeAtLocation(expression)
    if (
        !type ||
        !(type.flags & ts.TypeFlags.Object) ||
        !((type as TS.ObjectType).objectFlags & ts.ObjectFlags.Reference)
    ) {
        return
    }

    const renderType = typeChecker.getTypeArguments(type as TS.TypeReference)[0]
    return renderType?.getCallSignatures()[0]?.declaration?.getSourceFile().fileName
}

// 判断对象字面量是否是 confirmComponent 返回的函数收到的选项对象
export function isConfirmComponentArgument(objectLiteral: TS.ObjectLiteralExpression) {
    const call = objectLiteral.parent
    if (!ts.isCallExpression(call) || call.arguments[0] !== objectLiteral) {
        return false
    }

    const callee = call.expression
    if (!ts.isCallExpression(callee)) {
        return false
    }

    const access = callee.expression
    return (
        ts.isPropertyAccessExpression(access) &&
        ts.isIdentifier(access.expression) &&
        access.name.text === "confirmComponent" &&
        access.expression.text === qingkuaiConstants.LSC.UTIL
    )
}

// 遍历所有后代节点
export function walkTsNode(node: TS.Node | undefined, callback: (node: TS.Node) => void) {
    if (!isUndefined(node)) {
        callback(node)
        ts.forEachChild(node, cn => {
            walkTsNode(cn, callback)
        })
    }
}

// 从指定节点中查找指定位置的节点（深度优先遍历）
export function getNodeAtPositionWithin(node: TS.Node, pos: number): TS.Node | undefined {
    const [start, end] = [node.getStart(), node.getEnd()]
    if (pos < start || pos > end) {
        return undefined
    }

    for (const child of node.getChildren()) {
        if (child.getStart() > pos) {
            break
        }
        if (child.getEnd() <= pos) {
            continue
        }

        const foundInChild = getNodeAtPositionWithin(child, pos)
        if (foundInChild) {
            return foundInChild
        }
    }
    return node
}

// 判断某个节点是否处于组件函数顶部作用域
export function isInComponentFunctionTopScope(node: TS.Node): boolean {
    return !!ts.findAncestor(node, ancestor => {
        return node !== ancestor && ts.isFunctionDeclaration(ancestor) && isInTopScope(ancestor)
    })
}
