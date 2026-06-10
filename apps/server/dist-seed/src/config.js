"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const dotenv_1 = __importDefault(require("dotenv"));
const fpaRoot = process.env.FPA_ROOT
    ? node_path_1.default.resolve(process.env.FPA_ROOT)
    : node_path_1.default.resolve(__dirname, '..', '..', '..');
const serverRoot = node_path_1.default.join(fpaRoot, 'apps', 'server');
const repoRoot = fpaRoot;
dotenv_1.default.config({ path: node_path_1.default.join(serverRoot, '.env') });
dotenv_1.default.config({ path: node_path_1.default.join(fpaRoot, '.env') });
function resolveFromServer(p) {
    return node_path_1.default.isAbsolute(p) ? p : node_path_1.default.resolve(serverRoot, p);
}
function resolveFromRepo(p) {
    return node_path_1.default.isAbsolute(p) ? p : node_path_1.default.resolve(repoRoot, p);
}
// Canonical image store — always under apps/server (not repo-root ./data/images).
function resolveDataDir() {
    const canonical = node_path_1.default.resolve(serverRoot, 'data', 'images');
    const fromEnv = process.env.DATA_DIR?.trim();
    const isProduction = process.env.NODE_ENV === 'production' || process.env.FPA_SKIP_POSTINSTALL === '1';
    if (isProduction) {
        if (fromEnv && node_path_1.default.resolve(resolveFromServer(fromEnv)) !== canonical) {
            // eslint-disable-next-line no-console
            console.warn(`[fpa] Ignoruję DATA_DIR z panelu hostingu (${fromEnv}) — używam ${canonical}`);
        }
        return canonical;
    }
    return node_path_1.default.resolve(fromEnv ? resolveFromServer(fromEnv) : canonical);
}
function resolveWebDist() {
    const candidates = [
        node_path_1.default.join(repoRoot, 'dist'),
        node_path_1.default.join(repoRoot, 'apps', 'web', 'dist'),
    ];
    for (const dir of candidates) {
        if (node_fs_1.default.existsSync(node_path_1.default.join(dir, 'index.html')))
            return dir;
    }
    return candidates[0];
}
exports.config = {
    port: Number(process.env.PORT) || 3000,
    jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
    dataDir: resolveDataDir(),
    taskSchemaPath: process.env.TASK_SCHEMA_PATH
        ? resolveFromServer(process.env.TASK_SCHEMA_PATH)
        : resolveFromRepo('config/task-schema.json'),
    webDist: resolveWebDist(),
    serverRoot,
    repoRoot,
    fpaRoot,
};
