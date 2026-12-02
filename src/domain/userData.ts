import type { UserProgress } from "../types";

export class UserDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserDataError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asFiniteNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function asBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number" && (value === 0 || value === 1)) return value === 1;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "y"].includes(normalized)) return true;
    if (["false", "0", "no", "n"].includes(normalized)) return false;
  }
  return null;
}

function findFirstProperty(
  root: unknown,
  keys: string[],
  maxDepth = 4
): { found: boolean; value: unknown } {
  const queue: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];
  const visited = new Set<object>();

  while (queue.length) {
    const current = queue.shift()!;
    if (isRecord(current.value)) {
      if (visited.has(current.value)) continue;
      visited.add(current.value);
      for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(current.value, key)) {
          return { found: true, value: current.value[key] };
        }
      }
      if (current.depth < maxDepth) {
        for (const value of Object.values(current.value)) {
          if (isRecord(value) || Array.isArray(value)) {
            queue.push({ value, depth: current.depth + 1 });
          }
        }
      }
    }
  }

  return { found: false, value: undefined };
}

export function extractUpdatedResources(input: unknown): Record<string, unknown> {
  const direct = findFirstProperty(input, ["updatedResources"], 3);
  if (isRecord(direct.value)) return direct.value;

  const candidate = findFirstProperty(
    input,
    ["userMysekaiBlueprints", "userMysekaiCharacterTalks"],
    4
  );
  if (isRecord(candidate.value)) return candidate.value;
  if (isRecord(input)) return input;

  throw new UserDataError("JSON 顶层不是对象，无法读取 My SEKAI 数据。");
}

interface NormalizedBlueprints {
  ids: Set<number>;
  /** 蓝图 ID → 蓝图获取时间（毫秒时间戳） */
  obtainedAt: Map<number, number>;
}

function normalizeBlueprints(value: unknown): NormalizedBlueprints {
  const ids = new Set<number>();
  const obtainedAt = new Map<number, number>();
  if (!Array.isArray(value)) return { ids, obtainedAt };

  for (const item of value) {
    const rawId = isRecord(item) ? item.mysekaiBlueprintId ?? item.id : item;
    const id = asFiniteNumber(rawId);
    if (id === null) continue;
    ids.add(id);

    if (isRecord(item)) {
      const time = asFiniteNumber(item.obtainedAt ?? item.lastObtainedAt ?? item.createdAt);
      if (time !== null && time > 0) obtainedAt.set(id, time);
    }
  }
  return { ids, obtainedAt };
}

/** 家具记录里的最后获取时间；同一家具重复获得会刷新该时间。 */
function normalizeFixtureLastObtainedAt(value: unknown): Map<number, number> {
  const result = new Map<number, number>();
  if (!Array.isArray(value)) return result;

  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = asFiniteNumber(item.mysekaiFixtureId ?? item.fixtureId ?? item.id);
    const time = asFiniteNumber(item.lastObtainedAt ?? item.obtainedAt);
    if (id !== null && time !== null && time > 0) result.set(id, time);
  }
  return result;
}

function addTalkStatus(map: Map<number, boolean>, id: number, status: boolean) {
  map.set(id, Boolean(map.get(id) || status));
}

function normalizeTalkValue(value: unknown, map: Map<number, boolean>) {
  if (Array.isArray(value)) {
    for (const item of value) {
      if (Array.isArray(item)) {
        const id = asFiniteNumber(item[0]);
        const status = asBoolean(item[1]);
        if (id !== null && status !== null) addTalkStatus(map, id, status);
      } else if (isRecord(item)) {
        normalizeTalkValue(item, map);
      }
    }
    return;
  }

  if (isRecord(value)) {
    const id = asFiniteNumber(
      value.mysekaiCharacterTalkId ?? value.characterTalkId ?? value.talkId ?? value.id
    );
    const status = asBoolean(value.isRead ?? value.read ?? value.isUnlocked ?? value.unlocked);
    if (id !== null && status !== null) {
      addTalkStatus(map, id, status);
      return;
    }

    // 兼容 {"123": true} 形式的简化数据。
    for (const [key, itemStatus] of Object.entries(value)) {
      const mapId = asFiniteNumber(key);
      const mapStatus = asBoolean(itemStatus);
      if (mapId !== null && mapStatus !== null) addTalkStatus(map, mapId, mapStatus);
    }
  }
}

export function normalizeTalkStatuses(value: unknown): Map<number, boolean> {
  const result = new Map<number, boolean>();
  normalizeTalkValue(value, result);
  return result;
}

export function parseUserJson(
  input: unknown,
  sourceFileName?: string
): UserProgress {
  if (!isRecord(input)) {
    throw new UserDataError("JSON 顶层不是对象，无法读取数据。");
  }

  // 自动识别格式：mysekai 顶层有 updatedResources，suite 顶层无 updatedResources 但有 userMysekaiCharacterTalks
  const isMysekai = "updatedResources" in input;
  const isSuite = !isMysekai && "userMysekaiCharacterTalks" in input;

  if (isMysekai) {
    return parseMysekaiFormat(input, sourceFileName);
  }
  if (isSuite) {
    return parseSuiteFormat(input, sourceFileName);
  }
  throw new UserDataError(
    "无法识别数据格式。JSON 顶层缺少 updatedResources（My SEKAI 抓包）或 userMysekaiCharacterTalks（Suite 响应）。"
  );
}

function parseMysekaiFormat(input: Record<string, unknown>, sourceFileName?: string): UserProgress {
  const resources = extractUpdatedResources(input);
  const blueprintSource = findFirstProperty(resources, ["userMysekaiBlueprints"], 2);
  const fixtureSource = findFirstProperty(resources, ["userMysekaiFixtures"], 2);
  const talkSource = findFirstProperty(resources, ["userMysekaiCharacterTalks"], 2);
  const historySource = findFirstProperty(
    resources,
    ["mysekaiCharacterTalkWithReadHistories"],
    4
  );

  if (!blueprintSource.found) {
    throw new UserDataError(
      "找不到 userMysekaiBlueprints。请上传 My SEKAI 抓包 JSON，而不是普通 Suite 或其他接口数据。"
    );
  }

  const talkValue = talkSource.found ? talkSource.value : historySource.value;
  const talkDataAvailable = talkSource.found || historySource.found;
  // Haruki 公开接口在响应顶层额外带 upload_time，作为 updatedResources.now 的兜底。
  const updatedAt = asFiniteNumber(resources.now ?? resources.updatedAt ?? input.upload_time);
  const blueprints = normalizeBlueprints(blueprintSource.value);

  return {
    ownedBlueprintIds: blueprints.ids,
    blueprintObtainedAt: blueprints.obtainedAt,
    fixtureLastObtainedAt: normalizeFixtureLastObtainedAt(fixtureSource.value),
    talkReadById: normalizeTalkStatuses(talkValue),
    blueprintDataAvailable: true,
    talkDataAvailable,
    sourceFileName,
    updatedAt: updatedAt ?? undefined,
    detectedFormat: "mysekai",
  };
}

function parseSuiteFormat(input: Record<string, unknown>, sourceFileName?: string): UserProgress {
  const talkValue = input.userMysekaiCharacterTalks;
  const talkDataAvailable = talkValue !== undefined;
  // Haruki 公开接口的 suite 子集用 upload_time 记录上传时间。
  const updatedAt = asFiniteNumber(input.now ?? input.upload_time);

  return {
    ownedBlueprintIds: new Set(),
    blueprintObtainedAt: new Map(),
    fixtureLastObtainedAt: new Map(),
    talkReadById: normalizeTalkStatuses(talkValue),
    blueprintDataAvailable: false,
    talkDataAvailable,
    sourceFileName,
    updatedAt: updatedAt ?? undefined,
    detectedFormat: "suite",
  };
}

export function parseUserJsonText(
  text: string,
  sourceFileName?: string
): UserProgress {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new UserDataError("文件不是有效的 JSON，无法解析。");
  }
  return parseUserJson(parsed, sourceFileName);
}
