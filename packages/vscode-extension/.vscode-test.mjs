import nodeFs from "node:fs"
import nodeOs from "node:os"
import nodeUrl from "node:url"
import nodePath from "node:path"

import { defineConfig } from "@vscode/test-cli"

const runPrefix = "qk-e2e-"
const tempRoot = nodeOs.tmpdir()
const extRoot = nodePath.dirname(nodeUrl.fileURLToPath(import.meta.url))

for (const name of nodeFs.readdirSync(tempRoot)) {
    if (!name.startsWith(runPrefix)) {
        continue
    }
    const full = nodePath.join(tempRoot, name)
    if (Date.now() - nodeFs.statSync(full).mtimeMs > 2 * 60 * 60 * 1000) {
        nodeFs.rmSync(full, { recursive: true, force: true })
    }
}

const workspaceDir = nodeFs.mkdtempSync(nodePath.join(tempRoot, runPrefix + "ws-"))
const userDataDir = nodeFs.mkdtempSync(nodePath.join(tempRoot, runPrefix + "user-"))
nodeFs.symlinkSync(
    nodePath.join(extRoot, "../../node_modules"),
    nodePath.join(workspaceDir, "node_modules"),
    process.platform === "win32" ? "junction" : "dir"
)
nodeFs.cpSync(nodePath.join(extRoot, "tests/e2e/_workspace"), workspaceDir, {
    recursive: true
})

if (process.env.QK_E2E_TSCONFIG) {
    // 组件补全用例包含 JS 模式的 qk 组件，按原生规则导入 JS 模块需要开启 allowJs
    nodeFs.writeFileSync(
        nodePath.join(workspaceDir, "tsconfig.json"),
        JSON.stringify({ compilerOptions: { allowJs: true } }, null, 4) + "\n",
        "utf-8"
    )
}

// 退出时清理本次调用创建的两个目录，不影响并发运行的其他实例。
const cleanupOwnTempDirs = () => {
    for (const dir of [workspaceDir, userDataDir]) {
        try {
            nodeFs.rmSync(dir, {
                recursive: true,
                force: true,
                maxRetries: 3
            })
        } catch {}
    }
}

for (const [signal, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143]
]) {
    process.on(signal, () => {
        cleanupOwnTempDirs()
        process.exit(code)
    })
}
process.on("exit", cleanupOwnTempDirs)

export default defineConfig({
    mocha: {
        ui: "bdd",
        color: true,
        timeout: 240000,
        forbidOnly: true,
        require: [nodePath.join(extRoot, "tests/e2e/utils/global-setup.js")]
    },
    launchArgs: [
        workspaceDir,
        "--disable-workspace-trust",
        "--disable-updates",
        `--user-data-dir=${userDataDir}`
    ],
    label: "e2e",
    version: "1.140.0",
    files: "tests/e2e/**/*.test.js",
    extensionDevelopmentPath: extRoot
})
