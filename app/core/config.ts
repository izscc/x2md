import { constants, copyFileSync, mkdirSync } from "node:fs";
import { homedir, platform } from "node:os";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { readJsonStateSync, writeJsonStateSync } from "./state-store.ts";
import { allowlistedConfig, safePublicConfig } from "./config-schema.ts";
import { CONFIG_VERSION, migrateConfig } from "./config-migrations.ts";

export const VERSION = "4.2.11";
export const MIN_EXTENSION_VERSION = "4.2.11";
export const LOCAL_API_PORT = 9527;

export type X2MDConfig = Record<string, unknown> & {
  config_version: number;
  save_paths: string[];
  custom_save_paths: Array<{ name: string; path: string }>;
  filename_format: string;
  max_filename_length: number;
  video_save_path: string;
  enable_video_download: boolean;
  video_duration_threshold: number;
  show_site_save_icon: boolean;
  show_x_profile_capture_button: boolean;
  auto_translate_x_article_title: boolean;
  enable_save_notification: boolean;
  auto_tags_enabled: boolean;
  default_tags: string[];
  tag_rules: Record<string, unknown>;
  front_matter_template: string;
  custom_front_matter_template: string;
  local_api_token: string;
  install_secret: string;
  require_local_api_token: boolean;
  download_images: boolean;
  image_attachment_path: string;
  image_embed_style: "markdown" | "obsidian";
  profile_capture_range: string;
  profile_capture_custom_days: number;
  profile_capture_save_path: string;
  setup_completed: boolean;
  duplicate_policy: "skip" | "update" | "always_new";
  setup_steps: Record<string, boolean>;
  setup_sample_history_id: string;
};

const HOME = homedir();

export function cliArg(name: string): string | undefined {
  const key = `--${name}`;
  for (let i = 2; i < process.argv.length; i += 1) {
    const arg = process.argv[i];
    if (arg === key) return process.argv[i + 1];
    if (arg.startsWith(`${key}=`)) return arg.slice(key.length + 1);
  }
  return undefined;
}

export const DEFAULT_CONFIG: X2MDConfig = {
  config_version: CONFIG_VERSION,
  save_paths: [join(HOME, "Desktop", "X2MD", "MD")],
  custom_save_paths: [],
  filename_format: "{summary}",
  max_filename_length: 100,
  video_save_path: join(HOME, "Desktop", "X2MD", "Videos"),
  enable_video_download: true,
  video_duration_threshold: 5,
  show_site_save_icon: true,
  show_x_profile_capture_button: true,
  auto_translate_x_article_title: true,
  enable_save_notification: false,
  auto_tags_enabled: true,
  default_tags: [],
  tag_rules: {},
  front_matter_template: "default",
  custom_front_matter_template: "",
  local_api_token: "",
  install_secret: "",
  require_local_api_token: false,
  download_images: false,
  image_attachment_path: "X2MD-attachments",
  image_embed_style: "markdown",
  profile_capture_range: "today",
  profile_capture_custom_days: 7,
  profile_capture_save_path: "",
  setup_completed: false,
  duplicate_policy: "skip",
  setup_steps: {},
  setup_sample_history_id: "",
};

function boolValue(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  const text = String(value).trim().toLowerCase();
  if (["false", "0", "no", "off"].includes(text)) return false;
  if (["true", "1", "yes", "on"].includes(text)) return true;
  return Boolean(value);
}

function numberValue(value: unknown, fallback: number, min = 1, max = Number.POSITIVE_INFINITY): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min) return fallback;
  return Math.min(n, max);
}

export function getAppDir(): string {
  const fromCli = cliArg("app-dir");
  if (fromCli) return fromCli;
  if (process.env.X2MD_APP_DIR) return process.env.X2MD_APP_DIR;
  if (platform() === "darwin") return join(HOME, "Library", "Application Support", "X2MD");
  if (platform() === "win32") return join(process.env.APPDATA || HOME, "X2MD");
  return join(HOME, ".x2md");
}

export function configPath(appDir = getAppDir()): string {
  return join(appDir, "config.json");
}

export function profileStatePath(appDir = getAppDir()): string {
  return join(appDir, "profile_capture_state.json");
}

export function logPath(appDir = getAppDir()): string {
  return join(appDir, "x2md.log");
}

export function normalizeConfigWithWarnings(raw: Record<string, unknown> = {}, initialWarnings: string[] = []): { config: X2MDConfig; warnings: string[]; migrated: boolean; fromVersion: number } {
  const migration = migrateConfig(raw);
  const warnings = [...initialWarnings, ...migration.warnings];
  const clean = allowlistedConfig(migration.config, warnings);
  const cfg = { ...DEFAULT_CONFIG, ...clean, config_version: CONFIG_VERSION } as X2MDConfig;
  const oldConfigHasSavePath = clean.setup_completed === undefined && Array.isArray(clean.save_paths) && clean.save_paths.some((path) => String(path || "").trim());
  cfg.save_paths = Array.isArray(cfg.save_paths) ? cfg.save_paths.map((path) => String(path).trim()).filter(Boolean) : [...DEFAULT_CONFIG.save_paths];
  cfg.video_save_path = String(cfg.video_save_path || "").trim() || DEFAULT_CONFIG.video_save_path;
  cfg.profile_capture_save_path = String(cfg.profile_capture_save_path || "").trim();
  cfg.custom_save_paths = normalizeCustomSavePaths(cfg);
  cfg.max_filename_length = numberValue(cfg.max_filename_length, DEFAULT_CONFIG.max_filename_length, 20, 180);
  cfg.video_duration_threshold = numberValue(cfg.video_duration_threshold, DEFAULT_CONFIG.video_duration_threshold, 1, 1440);
  cfg.profile_capture_custom_days = numberValue(cfg.profile_capture_custom_days, DEFAULT_CONFIG.profile_capture_custom_days);
  cfg.profile_capture_range = ["today", "month", "days", "all"].includes(String(cfg.profile_capture_range))
    ? String(cfg.profile_capture_range)
    : DEFAULT_CONFIG.profile_capture_range;
  cfg.setup_completed = cfg.save_paths.length > 0 && (oldConfigHasSavePath || boolValue(cfg.setup_completed, DEFAULT_CONFIG.setup_completed));
  cfg.enable_video_download = boolValue(cfg.enable_video_download, DEFAULT_CONFIG.enable_video_download);
  cfg.enable_save_notification = boolValue(cfg.enable_save_notification, DEFAULT_CONFIG.enable_save_notification);
  cfg.auto_tags_enabled = boolValue(cfg.auto_tags_enabled, DEFAULT_CONFIG.auto_tags_enabled);
  cfg.default_tags = Array.isArray(cfg.default_tags) ? normalizeTagList(cfg.default_tags) : [...DEFAULT_CONFIG.default_tags];
  cfg.tag_rules = cfg.tag_rules && typeof cfg.tag_rules === "object" ? cfg.tag_rules as Record<string, unknown> : { ...DEFAULT_CONFIG.tag_rules };
  cfg.front_matter_template = ["default", "minimal", "dataview-full", "custom"].includes(String(cfg.front_matter_template)) ? String(cfg.front_matter_template) : DEFAULT_CONFIG.front_matter_template;
  cfg.custom_front_matter_template = String(cfg.custom_front_matter_template || "");
  cfg.local_api_token = String(cfg.local_api_token || "").trim() || randomUUID();
  cfg.install_secret = String(cfg.install_secret || "").trim() || randomUUID();
  cfg.require_local_api_token = boolValue(cfg.require_local_api_token, DEFAULT_CONFIG.require_local_api_token);
  cfg.download_images = boolValue(cfg.download_images, DEFAULT_CONFIG.download_images);
  cfg.image_attachment_path = String(cfg.image_attachment_path || "").trim() || DEFAULT_CONFIG.image_attachment_path;
  cfg.image_embed_style = String(cfg.image_embed_style) === "obsidian" ? "obsidian" : "markdown";
  cfg.show_site_save_icon = boolValue(cfg.show_site_save_icon, DEFAULT_CONFIG.show_site_save_icon);
  cfg.show_x_profile_capture_button = boolValue(cfg.show_x_profile_capture_button, DEFAULT_CONFIG.show_x_profile_capture_button);
  cfg.auto_translate_x_article_title = boolValue(cfg.auto_translate_x_article_title, DEFAULT_CONFIG.auto_translate_x_article_title);
  cfg.duplicate_policy = ["skip", "update", "always_new"].includes(String(cfg.duplicate_policy)) ? cfg.duplicate_policy : "skip";
  cfg.setup_steps = cfg.setup_steps && typeof cfg.setup_steps === "object" && !Array.isArray(cfg.setup_steps)
    ? Object.fromEntries(Object.entries(cfg.setup_steps).filter(([, value]) => value === true))
    : {};
  cfg.setup_sample_history_id = String(cfg.setup_sample_history_id || "");
  const fallbackChecks: Array<[string, boolean]> = [
    ["save_paths", clean.save_paths !== undefined && !Array.isArray(clean.save_paths)],
    ["custom_save_paths", clean.custom_save_paths !== undefined && !Array.isArray(clean.custom_save_paths)],
    ["max_filename_length", clean.max_filename_length !== undefined && (!Number.isFinite(Number(clean.max_filename_length)) || Number(clean.max_filename_length) < 20)],
    ["video_duration_threshold", clean.video_duration_threshold !== undefined && (!Number.isFinite(Number(clean.video_duration_threshold)) || Number(clean.video_duration_threshold) < 1 || Number(clean.video_duration_threshold) > 1440)],
    ["profile_capture_range", clean.profile_capture_range !== undefined && !["today", "month", "days", "all"].includes(String(clean.profile_capture_range))],
    ["image_embed_style", clean.image_embed_style !== undefined && !["markdown", "obsidian"].includes(String(clean.image_embed_style))],
    ["duplicate_policy", clean.duplicate_policy !== undefined && !["skip", "update", "always_new"].includes(String(clean.duplicate_policy))],
  ];
  for (const [key, invalid] of fallbackChecks) if (invalid) warnings.push(`invalid ${key}; using schema default`);
  return { config: cfg, warnings, migrated: migration.changed, fromVersion: migration.fromVersion };
}

export function normalizeConfig(raw: Record<string, unknown> = {}): X2MDConfig {
  return normalizeConfigWithWarnings(raw).config;
}

export function publicConfig(cfg: Record<string, unknown>): Record<string, unknown> {
  return safePublicConfig(cfg);
}

function normalizeTagList(value: unknown): string[] {
  const source = Array.isArray(value) ? value : [];
  return Array.from(new Set(source.map((item) => String(item || "").trim().replace(/^#/, "")).filter(Boolean)));
}

export function ensureConfiguredDirs(cfg: X2MDConfig): void {
  const dirs = [
    ...cfg.save_paths,
    ...cfg.custom_save_paths.map((item) => item.path),
    cfg.video_save_path,
    cfg.profile_capture_save_path,
  ].filter(Boolean);
  for (const dir of dirs) {
    try {
      mkdirSync(dir, { recursive: true });
    } catch {
      // ponytail: bad user paths should not prevent config loading; save/open will surface errors later.
    }
  }
}

export function loadConfig(appDir = getAppDir()): X2MDConfig {
  const sentinel = Symbol("missing");
  const raw = readJsonStateSync<Record<string, unknown> | typeof sentinel>(appDir, "config", () => sentinel);
  const source = raw === sentinel ? {} : raw;
  const result = normalizeConfigWithWarnings(source);
  const cfg = result.config;
  const rewrite = raw === sentinel || result.migrated || JSON.stringify(source) !== JSON.stringify(cfg);
  if (raw !== sentinel && rewrite) {
    try {
      copyFileSync(configPath(appDir), `${configPath(appDir)}.v${result.fromVersion}.bak`, constants.COPYFILE_EXCL);
    } catch (error: any) {
      if (error?.code !== "EEXIST") throw error;
    }
  }
  if (rewrite) writeJsonStateSync(appDir, "config", cfg);
  for (const warning of result.warnings) console.warn(`[x2md config] ${warning}`);
  ensureConfiguredDirs(cfg);
  return cfg;
}

export function saveConfig(cfg: Record<string, unknown>, appDir = getAppDir()): X2MDConfig {
  const result = normalizeConfigWithWarnings(cfg);
  const normalized = result.config;
  writeJsonStateSync(appDir, "config", normalized);
  for (const warning of result.warnings) console.warn(`[x2md config] ${warning}`);
  ensureConfiguredDirs(normalized);
  return normalized;
}

export function normalizeCustomSavePaths(cfg: Record<string, unknown>): Array<{ name: string; path: string }> {
  const entries = Array.isArray(cfg.custom_save_paths) ? cfg.custom_save_paths : [];
  const normalized: Array<{ name: string; path: string }> = [];
  const names = new Set<string>();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const name = String(item.name ?? "").trim();
    const path = String(item.path ?? "").trim();
    if (name && path && !names.has(name)) {
      names.add(name);
      normalized.push({ name, path });
    }
  }
  return normalized;
}

export function resolveSavePathsForRequest(cfg: Record<string, unknown>, data: Record<string, unknown>): [string[], boolean] {
  const targetPath = String(data.custom_save_path ?? "").trim();
  const targetName = String(data.custom_save_path_name ?? "").trim();
  if (targetName && !targetPath) throw new Error("自定义保存路径无效或未在设置中配置");
  if (!targetPath) return [Array.isArray(cfg.save_paths) ? cfg.save_paths.map(String) : [], false];

  for (const entry of normalizeCustomSavePaths(cfg)) {
    if (entry.path === targetPath && (!targetName || entry.name === targetName)) return [[entry.path], true];
  }
  throw new Error("自定义保存路径无效或未在设置中配置");
}
