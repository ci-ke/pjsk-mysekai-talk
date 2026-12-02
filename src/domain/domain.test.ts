import { describe, expect, it } from "vitest";
import catalogJson from "../../public/data/catalog-cn.json";
import { createBlueprintEntries, getEntrySummary } from "./catalog";
import { filterBlueprintEntries, sortBlueprintEntries } from "./filters";
import { formatTimestamp } from "./format";
import { parseUserJson, normalizeTalkStatuses, UserDataError } from "./userData";
import type { Catalog, FilterState } from "../types";

const catalog = catalogJson as Catalog;

const minimalCatalog: Catalog = {
  schemaVersion: 1,
  lang: "cn",
  blueprints: [
    {
      id: 10,
      craftTargetId: 100,
      isEnableSketch: true,
      isObtainedByConvert: false,
      fixtureId: 100,
      fixtureName: "测试床",
    },
  ],
  fixtures: [
    {
      id: 100,
      mysekaiFixtureType: "fixture",
      name: "测试床",
      mysekaiFixtureMainGenreId: 2,
      mysekaiFixtureSubGenreId: 2,
      mysekaiSettableLayoutType: "floor",
      assetbundleName: "test_bed",
    },
  ],
  talkGroups: [
    {
      id: 7,
      fixtureIds: [100],
      talkIds: [200, 201],
      characterUnitIds: [1],
      talks: [],
    },
  ],
  characters: [
    {
      id: 1,
      name: "测试角色",
      unitVariants: [{ id: 1, gameCharacterId: 1, unit: "light_sound", colorCode: "#fff" }],
    },
  ],
  characterUnits: [{ id: 1, gameCharacterId: 1, unit: "light_sound", colorCode: "#fff" }],
  genres: { main: [{ id: 2, name: "家具" }], sub: [{ id: 2, name: "床" }] },
  unitNames: { light_sound: "Leo/need" },
};

const baseFilters: FilterState = {
  ownership: "all",
  talk: "all",
  search: "",
  mainGenreId: null,
  subGenreId: null,
  characterUnitIds: [],
};

describe("user data normalization", () => {
  it("parses compact blueprint and talk records", () => {
    const progress = parseUserJson({
      updatedResources: {
        now: 1784251024484,
        userMysekaiBlueprints: [
          { mysekaiBlueprintId: 10, obtainedAt: 1 },
          { mysekaiBlueprintId: 20, obtainedAt: 2 },
        ],
        userMysekaiCharacterTalks: [
          [200, false],
          [201, true],
          [200, true],
        ],
      },
    }, "compact.json");

    expect(progress.sourceFileName).toBe("compact.json");
    expect(progress.ownedBlueprintIds).toEqual(new Set([10, 20]));
    expect(progress.blueprintObtainedAt).toEqual(new Map([[10, 1], [20, 2]]));
    expect(progress.fixtureLastObtainedAt).toEqual(new Map());
    expect(progress.talkReadById.get(200)).toBe(true);
    expect(progress.talkReadById.get(201)).toBe(true);
    expect(progress.talkDataAvailable).toBe(true);
  });

  it("parses blueprint and fixture acquisition timestamps", () => {
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [
          { mysekaiBlueprintId: 10, obtainedAt: 1000 },
          { mysekaiBlueprintId: 20, obtainedAt: 2000 },
          { mysekaiBlueprintId: 30 },
        ],
        userMysekaiFixtures: [
          { mysekaiFixtureId: 100, lastObtainedAt: 1500, quantity: 1 },
        ],
      },
    });

    expect(progress.blueprintObtainedAt.get(10)).toBe(1000);
    expect(progress.blueprintObtainedAt.get(20)).toBe(2000);
    expect(progress.blueprintObtainedAt.has(30)).toBe(false);
    expect(progress.fixtureLastObtainedAt.get(100)).toBe(1500);
  });

  it("parses object talk records and nested read histories", () => {
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [{ mysekaiBlueprintId: 1 }],
        userMysekaiGateCharacterVisit: {
          mysekaiCharacterTalkWithReadHistories: [
            { mysekaiCharacterTalkId: 300, isRead: 1 },
            { mysekaiCharacterTalkId: 301, isRead: false },
          ],
        },
      },
    });

    expect(progress.talkReadById).toEqual(new Map([[300, true], [301, false]]));
    expect(progress.talkDataAvailable).toBe(true);
  });

  it("rejects JSON without blueprint data", () => {
    expect(() => parseUserJson({ updatedResources: {} })).toThrow(UserDataError);
    expect(normalizeTalkStatuses({ "12": true, "13": false })).toEqual(
      new Map([[12, true], [13, false]])
    );
  });
});

describe("time formatting", () => {
  it("uses local time and appends the local UTC offset", () => {
    const timestamp = Date.UTC(2026, 0, 1, 0, 0);
    const text = formatTimestamp(timestamp);
    expect(text).toMatch(/202[56]\/\d{2}\/\d{2} \d{2}:\d{2}（UTC[+-]\d+(:\d{2})?）$/);
    // 本地时间与 UTC 的差值应和括号内偏移一致
    const offset = -new Date(timestamp).getTimezoneOffset();
    const sign = offset >= 0 ? "+" : "-";
    const hours = Math.floor(Math.abs(offset) / 60);
    expect(text).toContain(`UTC${sign}${hours}`);
  });
});

describe("catalog and filters", () => {
  it("maps blueprint target IDs to fixtures and calculates read state", () => {
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [{ mysekaiBlueprintId: 10 }],
        userMysekaiCharacterTalks: [[200, true], [201, false]],
      },
    });
    const entries = createBlueprintEntries(minimalCatalog, progress);
    expect(entries[0].fixture?.id).toBe(100);
    expect(entries[0].owned).toBe(true);
    expect(entries[0].talkGroups[0].readState).toBe("read");
    expect(entries[0].talkGroups[0].readCount).toBe(1);
  });

  it("filters by owned status, character, and talk status", () => {
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [],
        userMysekaiCharacterTalks: [[200, false], [201, false]],
      },
    });
    const entries = createBlueprintEntries(minimalCatalog, progress);
    const result = filterBlueprintEntries(entries, {
      ...baseFilters,
      ownership: "unowned",
      talk: "unread",
      characterUnitIds: [1],
    });
    expect(result).toHaveLength(1);
    expect(result[0].talkGroups[0].talkIds).toEqual([200, 201]);
  });

  it("allRead matches entries whose every talk group is read", () => {
    const twoGroupCatalog: Catalog = {
      ...minimalCatalog,
      talkGroups: [
        {
          id: 7,
          fixtureIds: [100],
          talkIds: [200, 201],
          characterUnitIds: [1],
          talks: [],
        },
        {
          id: 8,
          fixtureIds: [100],
          talkIds: [202, 203],
          characterUnitIds: [1],
          talks: [],
        },
      ],
    };

    // 每个组都处于已读状态（各组至少读了一条，与卡片 "xx / xx" 计数一致）→ 命中
    const groupLevelRead = createBlueprintEntries(
      twoGroupCatalog,
      parseUserJson({
        updatedResources: {
          userMysekaiBlueprints: [],
          userMysekaiCharacterTalks: [[200, true], [202, true]],
        },
      })
    );
    expect(filterBlueprintEntries(groupLevelRead, { ...baseFilters, talk: "allRead" })).toHaveLength(1);

    // 一个组已读、另一个组一条都没读 → 不命中
    const partial = createBlueprintEntries(
      twoGroupCatalog,
      parseUserJson({
        updatedResources: {
          userMysekaiBlueprints: [],
          userMysekaiCharacterTalks: [[200, true], [201, true], [202, false], [203, false]],
        },
      })
    );
    expect(filterBlueprintEntries(partial, { ...baseFilters, talk: "allRead" })).toHaveLength(0);

    // 两个组都完整读完 → 命中
    const complete = createBlueprintEntries(
      twoGroupCatalog,
      parseUserJson({
        updatedResources: {
          userMysekaiBlueprints: [],
          userMysekaiCharacterTalks: [[200, true], [201, true], [202, true], [203, true]],
        },
      })
    );
    expect(filterBlueprintEntries(complete, { ...baseFilters, talk: "allRead" })).toHaveLength(1);
  });

  it("matches talk groups of any selected character when multiple are chosen", () => {
    const multiCharCatalog: Catalog = {
      ...minimalCatalog,
      characters: [
        ...minimalCatalog.characters,
        { id: 2, name: "测试角色二", unitVariants: [{ id: 2, gameCharacterId: 2, unit: "light_sound", colorCode: "#222" }] },
      ],
      characterUnits: [
        ...minimalCatalog.characterUnits,
        { id: 2, gameCharacterId: 2, unit: "light_sound", colorCode: "#222" },
      ],
      talkGroups: [
        ...minimalCatalog.talkGroups,
        { id: 9, fixtureIds: [100], talkIds: [204], characterUnitIds: [2], talks: [] },
      ],
    };
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [],
        userMysekaiCharacterTalks: [[200, true], [201, true], [204, true]],
      },
    });
    const entries = createBlueprintEntries(multiCharCatalog, progress);
    // 多选角色 1 和 2：两个角色各自的对话组都应保留
    const result = filterBlueprintEntries(entries, {
      ...baseFilters,
      characterUnitIds: [1, 2],
    });
    expect(result).toHaveLength(1);
    expect(result[0].talkGroups).toHaveLength(2);
    // 只选角色 2：仅保留其对话组
    const onlyTwo = filterBlueprintEntries(entries, {
      ...baseFilters,
      characterUnitIds: [2],
    });
    expect(onlyTwo[0].talkGroups).toHaveLength(1);
    expect(onlyTwo[0].talkGroups[0].talkIds).toEqual([204]);
  });

  it("summarizes unique talk IDs", () => {
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [{ mysekaiBlueprintId: 10 }],
        userMysekaiCharacterTalks: [[200, true], [201, true]],
      },
    });
    const summary = getEntrySummary(createBlueprintEntries(minimalCatalog, progress));
    expect(summary).toMatchObject({
      totalBlueprints: 1,
      totalRealBlueprints: 1,
      ownedBlueprints: 1,
      totalGroups: 1,
      readGroups: 1,
      unknownGroups: 0,
    });
  });

  it("uses blueprint acquisition time and falls back to fixture time for virtual entries", () => {
    const fixture = minimalCatalog.fixtures[0];
    const timeCatalog: Catalog = {
      ...minimalCatalog,
      blueprints: [
        { ...minimalCatalog.blueprints[0], id: 10, fixtureId: 100 },
        { ...minimalCatalog.blueprints[0], id: -900002, fixtureId: 100, isVirtual: true, fixtureName: "大门" },
      ],
      fixtures: [fixture],
      talkGroups: [],
    };
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [{ mysekaiBlueprintId: 10, obtainedAt: 3000 }],
        userMysekaiFixtures: [{ mysekaiFixtureId: 100, lastObtainedAt: 5000 }],
      },
    });
    const entries = createBlueprintEntries(timeCatalog, progress);
    // 蓝图持有：优先蓝图获取时间
    expect(entries[0]).toMatchObject({ obtainedAt: 3000, obtainedAtSource: "blueprint" });
    // 无需蓝图：回退到家具获取时间
    expect(entries[1]).toMatchObject({ obtainedAt: 5000, obtainedAtSource: "fixture" });
  });

  it("sorts by acquisition time with missing times always last", () => {
    const fixture = minimalCatalog.fixtures[0];
    const timeCatalog: Catalog = {
      ...minimalCatalog,
      blueprints: [10, 20, 30, 40].map((id) => ({
        ...minimalCatalog.blueprints[0],
        id,
        fixtureId: id,
      })),
      fixtures: [10, 20, 30, 40].map((id) => ({ ...fixture, id })),
      talkGroups: [],
    };
    const progress = parseUserJson({
      updatedResources: {
        userMysekaiBlueprints: [
          { mysekaiBlueprintId: 10, obtainedAt: 1000 },
          { mysekaiBlueprintId: 20, obtainedAt: 3000 },
          { mysekaiBlueprintId: 30, obtainedAt: 2000 },
        ],
      },
    });
    const entries = createBlueprintEntries(timeCatalog, progress);
    const ids = (direction: "asc" | "desc") =>
      sortBlueprintEntries(entries, "obtained", direction).map((entry) => entry.blueprint.id);

    expect(ids("desc")).toEqual([20, 30, 10, 40]);
    expect(ids("asc")).toEqual([10, 30, 20, 40]);
  });

  it("contains the generated simplified-Chinese catalog", () => {
    expect(catalog.blueprints.length).toBeGreaterThan(800);
    expect(catalog.fixtures.length).toBe(catalog.blueprints.length);
    expect(catalog.talkGroups.length).toBeGreaterThan(1000);
    expect(catalog.characters.some((character) => character.name.includes("初音"))).toBe(true);
  });
});
