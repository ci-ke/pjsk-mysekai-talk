export type UnitKey =
  | "light_sound"
  | "idol"
  | "street"
  | "theme_park"
  | "school_refusal"
  | "piapro"
  | string;

export interface BlueprintRecord {
  id: number;
  craftTargetId: number;
  isEnableSketch: boolean;
  isObtainedByConvert: boolean;
  fixtureId: number | null;
  fixtureName: string | null;
  isVirtual?: boolean;
}

export interface FixtureRecord {
  id: number;
  mysekaiFixtureType: string;
  name: string;
  mysekaiFixtureMainGenreId: number | null;
  mysekaiFixtureSubGenreId: number | null;
  mysekaiSettableLayoutType: string | null;
  assetbundleName: string;
}

export interface TalkAssetRecord {
  id: number;
  assetbundleName: string;
  lua: string;
}

export interface TalkGroupRecord {
  id: number;
  fixtureIds: number[];
  talkIds: number[];
  characterUnitIds: number[];
  hasHiddenTalks?: boolean;
  talks: TalkAssetRecord[];
}

export interface CharacterUnitRecord {
  id: number;
  gameCharacterId: number;
  unit: UnitKey;
  colorCode: string | null;
}

export interface CharacterRecord {
  id: number;
  name: string;
  unitVariants: CharacterUnitRecord[];
}

export interface GenreRecord {
  id: number;
  name: string;
}

export type Lang = "cn" | "jp" | "tw" | "en" | "kr";

export interface Catalog {
  schemaVersion: number;
  lang: Lang;
  blueprints: BlueprintRecord[];
  fixtures: FixtureRecord[];
  talkGroups: TalkGroupRecord[];
  characters: CharacterRecord[];
  characterUnits: CharacterUnitRecord[];
  genres: {
    main: GenreRecord[];
    sub: GenreRecord[];
  };
  unitNames: Record<string, string>;
}

export type ReadState = "unknown" | "unread" | "read";

export interface EnrichedTalkGroup extends TalkGroupRecord {
  readCount: number;
  totalCount: number;
  readState: ReadState;
  visibleTalkIds: number[];
  readTalkIds: number[];
}

export interface BlueprintEntry {
  blueprint: BlueprintRecord;
  fixture: FixtureRecord | null;
  owned: boolean;
  ownershipKnown: boolean;
  isVirtual: boolean;
  talkGroups: EnrichedTalkGroup[];
  allTalkGroups: EnrichedTalkGroup[];
  mainGenreName: string;
  subGenreName: string;
  /** 获取时间（毫秒时间戳）。蓝图持有者取蓝图获取时间，无需蓝图/缺少蓝图时间时回退到家具获取时间 */
  obtainedAt?: number;
  /** 获取时间来源 */
  obtainedAtSource?: "blueprint" | "fixture";
}

export interface UserProgress {
  ownedBlueprintIds: Set<number>;
  /** 蓝图 ID → 蓝图获取时间（毫秒时间戳） */
  blueprintObtainedAt: Map<number, number>;
  /** 家具 ID → 家具最后获取时间（毫秒时间戳） */
  fixtureLastObtainedAt: Map<number, number>;
  talkReadById: Map<number, boolean>;
  blueprintDataAvailable: boolean;
  talkDataAvailable: boolean;
  sourceFileName?: string;
  updatedAt?: number;
  detectedFormat?: DataSourceFormat;
}

export type OwnershipFilter = "all" | "owned" | "unowned" | "realOnly" | "noBlueprint";
export type TalkFilter = "all" | "hasTalks" | "read" | "unread" | "allRead";
export type DataSourceFormat = "mysekai" | "suite" | "dual";
export type SortBy = "id" | "name" | "progress" | "obtained";
export type SortDirection = "asc" | "desc";

export interface FilterState {
  ownership: OwnershipFilter;
  talk: TalkFilter;
  search: string;
  mainGenreId: number | null;
  subGenreId: number | null;
  /** 选中的角色（characterUnit id 列表，可多选） */
  characterUnitIds: number[];
}

export interface EntrySummary {
  totalBlueprints: number;
  totalRealBlueprints: number;
  ownedBlueprints: number;
  totalGroups: number;
  readGroups: number;
  unknownGroups: number;
}
