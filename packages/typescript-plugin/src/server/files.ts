import type {
    UpdateContentParams,
    ResolveFilePathParams,
    TPICCommonRequestParams,
    GetDeclaredSlotLocationParams
} from "../../../../types/communication"
import type { Pair } from "../../../../types/common"

import { resolveProjectKind } from "./project-kind"
import { refreshDiagnostics } from "./diagnostic/refresh"
import { tsPluginIpcServer, adapter, projectService } from "../state"
import { ProjectKind, TP_HANDLERS } from "../../../../shared-util/constant"

export function attachGetAttributeCompletions() {
    tsPluginIpcServer.onRequest<TPICCommonRequestParams>(
        TP_HANDLERS.GetAttributeCompletions,
        params => {
            return adapter.service.getAttributeCompletions(params)
        }
    )
}

export function attachGetDeclaredSlotLocation() {
    tsPluginIpcServer.onRequest<GetDeclaredSlotLocationParams, Pair<number> | null>(
        TP_HANDLERS.GetDeclaredSlotLocation,
        params => {
            const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(params.fileName)
            return fileInfo.declaredSlotRanges.get(params.slotName) ?? null
        }
    )
}

export function attachDocumentManager() {
    tsPluginIpcServer.onRequest(TP_HANDLERS.DidOpen, (fileName: string) => {
        const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(fileName)
        projectService.openClientFile(fileName)
        adapter.service.confirmTypes(fileInfo)
        fileInfo.isOpen = true
        resolveProjectKind(fileName)
    })

    tsPluginIpcServer.onRequest(TP_HANDLERS.DidClose, (fileName: string) => {
        if (adapter.fs.exist(fileName)) {
            projectService.closeClientFile(fileName)
        } else {
            adapter.forEachProject(project => {
                const scriptInfo = project.getScriptInfo(fileName)
                scriptInfo && project.removeFile(scriptInfo, true, true)
            })
        }
        adapter.service.ensureGetQingkuaiFileInfo(fileName).isOpen = false
    })
}

export function attachGetLanguageId() {
    tsPluginIpcServer.onRequest(TP_HANDLERS.GetLanguageId, (fileName: string) => {
        const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(fileName)
        return fileInfo.isTS ? "typescript" : "javascript"
    })
}

export function attachUpdateContent() {
    tsPluginIpcServer.onRequest<UpdateContentParams>(TP_HANDLERS.UpdateContent, params => {
        const previous = adapter.qingkuaiFileInfos.get(adapter.getNormalizedPath(params.fileName))

        // 如果语言类型发生变化，清空所有持有该文件的项目语义缓存，让旧 SourceFile 的引用归零后再按新 kind 解析
        if (previous && previous.isTS !== params.isTS) {
            const scriptInfo = projectService.getScriptInfo(params.fileName)
            for (const project of scriptInfo?.containingProjects ?? []) {
                ;(projectService as any).clearSemanticCache?.(project)
            }
        }

        const ret = adapter.service.updateQingkuaiFile(params)
        if (params.isTS) {
            resolveProjectKind(params.fileName, true)
        }
        return (refreshDiagnostics(false), ret)
    })
}

export function attachGetProjectKind() {
    tsPluginIpcServer.onRequest<string, ProjectKind>(TP_HANDLERS.GetProjectKind, fileName => {
        return resolveProjectKind(fileName)
    })
}

export function attachResolveFilePath() {
    tsPluginIpcServer.onRequest<ResolveFilePathParams>(TP_HANDLERS.ResolveFilePath, params => {
        return adapter.service.resolveFilePath(params)
    })
}
