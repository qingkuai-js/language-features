import type {
    UpdateContentParams,
    ResolveFilePathParams,
    TPICCommonRequestParams
} from "../../../../types/communication"

import { refreshDiagnostics } from "./diagnostic/refresh"
import { TP_HANDLERS } from "../../../../shared-util/constant"
import { tsPluginIpcServer, adapter, projectService } from "../state"

export function attachGetCompAttrCompletions() {
    tsPluginIpcServer.onRequest<TPICCommonRequestParams>(
        TP_HANDLERS.GetCompAttrCompletions,
        params => {
            return adapter.service.getCompAttrCompletions(params)
        }
    )
}

export function attachDocumentManager() {
    tsPluginIpcServer.onRequest(TP_HANDLERS.DidOpen, (fileName: string) => {
        const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(fileName)
        projectService.openClientFile(fileName)
        adapter.service.confirmTypes(fileInfo)
        fileInfo.isOpen = true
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
        const ret = adapter.service.updateQingkuaiFile(params)
        return (refreshDiagnostics(false), ret)
    })
}

export function attachResolveFilePath() {
    tsPluginIpcServer.onRequest<ResolveFilePathParams>(TP_HANDLERS.ResolveFilePath, params => {
        return adapter.service.resolveFilePath(params)
    })
}
