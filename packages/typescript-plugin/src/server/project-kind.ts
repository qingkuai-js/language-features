import type TS from "typescript"

import { adapter, projectService } from "../state"
import { declarationFileRE, typescriptSourceRE } from "../regular"
import { ProjectKind } from "../../../../shared-util/constant"

const projectKinds = new Map<string, ProjectKind>()

// tsconfig/jsconfig 优先，无配置时出现 TS 源文件或 qk 的 lang-ts 脚本块即视为 TS
export function resolveProjectKind(fileName: string, qkScriptIsTS = false) {
    const project = projectService.getDefaultProjectForFile(
        adapter.getNormalizedPath(fileName),
        false
    )
    if (!project) {
        return ProjectKind.JS
    }

    const recordAndReturn = (kind: ProjectKind) => {
        return (projectKinds.set(key, kind), kind)
    }

    const key = project.getProjectName()
    const configFilePath = (project as TS.server.ConfiguredProject).getConfigFilePath?.()
    if (configFilePath) {
        if (configFilePath.endsWith("jsconfig.json")) {
            return recordAndReturn(ProjectKind.JS)
        } else {
            return recordAndReturn(ProjectKind.TS)
        }
    }
    if (qkScriptIsTS || projectKinds.get(key) === ProjectKind.TS) {
        return recordAndReturn(ProjectKind.TS)
    }
    for (const scriptFileName of project.getScriptFileNames()) {
        if (!declarationFileRE.test(scriptFileName) && typescriptSourceRE.test(scriptFileName)) {
            return recordAndReturn(ProjectKind.TS)
        }
    }
    return recordAndReturn(ProjectKind.JS)
}
