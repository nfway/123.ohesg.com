import rawInstitutions from '../data/institutions/institutions.json';
import rawCategories from '../data/institutions/categories.json';
import rawRelations from '../data/institutions/relations.json';

export interface InstitutionCategory {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  info: string;
  color: string;
  accent: string;
  containerColor: string;
  onContainerColor: string;
  icon: string;
}

export type EntityKind = 'organization' | 'standard' | 'regulation';

export interface Institution {
  categoryId: string;
  entityKind?: EntityKind;
  sourceCategoryId?: string;
  name: string;
  longName?: string;
  longNameZh?: string;
  established?: string;
  website?: string;
  founders?: string;
  targetReporter?: string;
  targetAudience?: string;
  e?: string;
  s?: string;
  g?: string;
  industrySpecificLens?: string;
  geographicalFocus?: string;
  ratingModelMethodology?: string;
  dataProvisionType?: string;
  slug: string;
  aboutZh?: string;
  cnLink?: string;
  newsInstrument?: string;
  status?: string;
  statusLabel?: string;
  mergedInto?: string;
  mergedYear?: string;
  addedIn?: string;
  industries?: string[];
}

export interface RelationNode {
  id: string;
  label: string;
  kind: string;
  year?: string;
  via?: string;
  note?: string;
  scope?: string;
  parent?: string;
}

export interface RelationGroup {
  id: string;
  title: string;
  subtitle?: string;
  kind: string;
  summary: string;
  nodes: RelationNode[];
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return cp >= 0x20 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return cp >= 0x20 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
}

function stripHtmlTags(text?: string): string {
  if (!text) return '';
  return decodeHtmlEntities(text.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

const profileModules = import.meta.glob<{ default: InstitutionGeoProfile }>(
  '../data/institutions/profiles/*.json',
  { eager: true }
);

const profileBySlug = new Map<string, InstitutionGeoProfile>();
for (const mod of Object.values(profileModules)) {
  const p = mod?.default;
  if (p && p.slug) profileBySlug.set(p.slug, p);
}

export const institutionCategories = rawCategories as InstitutionCategory[];
function normalizeFounders(text?: string): string | undefined {
  if (!text) return text;
  return text
    .split(/\r?\n/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('、');
}

export const institutions: Institution[] = (rawInstitutions as Institution[]).map((item) => {
  const profile = profileBySlug.get(item.slug);
  return {
    ...item,
    longName: profile?.longName?.trim() || item.longName,
    longNameZh: profile?.longNameZh?.trim() || item.longNameZh,
    founders: normalizeFounders(item.founders),
    aboutZh: stripHtmlTags(item.aboutZh),
  };
});
export const relationGroups = ((rawRelations as { groups: RelationGroup[] }).groups ||
  []) as RelationGroup[];

const categoryById = new Map<string, InstitutionCategory>(
  institutionCategories.map((c) => [c.id, c])
);

const institutionBySlug = new Map<string, Institution>(
  institutions.map((item) => [item.slug, item])
);

const institutionByKey = new Map<string, Institution>();
for (const item of institutions) {
  institutionByKey.set(item.name.toLowerCase(), item);
  institutionByKey.set(item.slug.toLowerCase(), item);
  const prefix = item.slug.split('-')[0].toLowerCase();
  if (!institutionByKey.has(prefix)) {
    institutionByKey.set(prefix, item);
  }
}

export const RELATION_NODE_SLUG_MAP: Record<string, string> = {
  issb: 'issb-2021',
  esrs: 'esrs-2026',
  efrag: 'efrag-2001',
  cdsb: 'cdsb-4',
  tcfd: 'tcfd-3',
  sasb: 'sasb-6',
  iirc: 'iirc-2',
  vrf: 'vrf-2021',
  fsb: 'fsb-2009',
  ec: 'ec-1958',
  mof: 'mof-cn-1949',
  cdp: 'cdp-21',
  msci: 'msci-9',
  sbti: 'sbti-29',
  'sbti-flag': 'sbti-flag-2022',
  tnfd: 'tnfd-2021',
  sbtn: 'sbtn-2019',
  tisfd: 'tisfd-2024',
  tpt: 'tpt-2022',
  itpn: 'itpn-2024',
  gfanz: 'gfanz-2021',
  nzba: 'nzba-2021',
  nzaoa: 'nzaoa-2019',
  nzam: 'nzam-2020',
  fit: 'fit-2024',
  paii: 'iigcc-2001',
  pcaf: 'pcaf-2015',
  icma: 'icma-1969',
  slbp: 'icma-slbp-2020',
  ctb: 'icma-ctb-2025',
  cbi: 'cbi-2009',
  cbs: 'cbs-v43-2025',
  'cbi-res': 'cbi-resilience-2025',
};

export function resolveRelationNodeSlug(node: Pick<RelationNode, 'id' | 'label'>): string | null {
  if (!node) return null;
  const mapped = RELATION_NODE_SLUG_MAP[node.id];
  if (mapped && institutionBySlug.has(mapped)) return mapped;
  const hit =
    institutionByKey.get((node.id || '').toLowerCase()) ||
    institutionByKey.get((node.label || '').toLowerCase());
  return hit ? hit.slug : null;
}

export function getInstitutionCategory(id: string): InstitutionCategory | undefined {
  return categoryById.get(id);
}

export function getInstitutionsByCategory(categoryId: string): Institution[] {
  return institutions
    .filter((item) => item.categoryId === categoryId)
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function getInstitutionBySlug(slug: string): Institution | undefined {
  return institutionBySlug.get(slug);
}

export function getEntityKind(inst: Institution): EntityKind {
  return inst.entityKind === 'standard' || inst.entityKind === 'regulation'
    ? inst.entityKind
    : 'organization';
}

export function getEntityKindLabel(kind: EntityKind): string {
  const labels: Record<EntityKind, string> = {
    organization: '机构',
    standard: '标准',
    regulation: '法规',
  };
  return labels[kind];
}

export function getInstitutionStatusInfo(inst: Institution): {
  cls: string;
  label: string;
  isChanged: boolean;
} {
  if (inst.status === 'merged-into') {
    const target = inst.mergedInto || '相关体系';
    const year = inst.mergedYear ? `（${inst.mergedYear}）` : '';
    return {
      cls: 'status-badge--merged',
      label: inst.statusLabel || `已并入 ${target}${year}`,
      isChanged: true,
    };
  }
  if (inst.status === 'task-transferred') {
    const target = inst.mergedInto || '相关体系';
    const year = inst.mergedYear ? `（${inst.mergedYear}）` : '';
    return {
      cls: 'status-badge--transferred',
      label: inst.statusLabel || `职能已移交${target ? ` ${target}` : ''}${year}`,
      isChanged: true,
    };
  }
  if (inst.status === 'ceased') {
    return {
      cls: 'status-badge--ceased',
      label: inst.statusLabel || '已停止独立运作',
      isChanged: true,
    };
  }
  const activeDefault =
    inst.entityKind === 'standard' || inst.entityKind === 'regulation'
      ? '现行有效'
      : '活跃运作中';
  return {
    cls: 'status-badge--active',
    label: inst.statusLabel || activeDefault,
    isChanged: false,
  };
}

export function formatInstitutionNewsLink(newsInstrument?: string): string | null {
  if (!newsInstrument || !newsInstrument.trim()) return null;
  const clean = newsInstrument.trim().split("/").filter(Boolean).join("/");
  return `https://news.ohesg.com/instruments/${clean}/`;
}

export function formatInstitutionCnLink(cnLink?: string): string | null {
  if (!cnLink) return null;
  if (/^https?:\/\//i.test(cnLink)) return cnLink;
  return `https://ohesg.com/tool${cnLink.startsWith('/') ? cnLink : `/${cnLink}`}`;
}

export function getDistinctSubtitle(inst: Institution): string {
  const longZh = (inst.longNameZh || '').trim();
  const longEn = (inst.longName || '').trim();
  if (longZh && longEn && longEn.toLowerCase() !== inst.name.trim().toLowerCase()) {
    return `${longEn} · ${longZh}`;
  }
  if (longZh) return longZh;
  if (longEn && longEn.toLowerCase() !== inst.name.trim().toLowerCase()) return longEn;
  return '';
}

export function findRelationGroupForInstitution(inst: Institution): RelationGroup | null {
  const slugPrefix = inst.slug.split('-')[0].toLowerCase();
  const nameKey = inst.name.toLowerCase();
  for (const group of relationGroups) {
    for (const node of group.nodes || []) {
      const resolved = resolveRelationNodeSlug(node);
      if (
        resolved === inst.slug ||
        (node.id || '').toLowerCase() === slugPrefix ||
        (node.label || '').toLowerCase() === nameKey
      ) {
        return group;
      }
    }
  }
  if (inst.slug === 'ifrs-foundation-2001' || inst.slug === 'ifrs-s1-2023' || inst.slug === 'ifrs-s2-2023') {
    return relationGroups.find((g) => g.id === 'ifrs-consolidation') || null;
  }
  return null;
}

export function getRelationKindLabel(kind: string): string {
  const map: Record<string, string> = {
    absorbed: '并入',
    transferred: '移交',
    aligned: '协作接入',
    hub: '核心吸纳方',
    system: '核心体系',
    'principles-maker': '原则制定方',
    principle: '原则集',
    certifier: '认证方',
    standard: '认证标准',
    umbrella: '伞形联盟',
    sub: '成员联盟',
    'sub-weak': '退出/调整',
    method: '核算方法学',
    'new-track': '新兴议题',
    certification: '认证体系',
    member: '成员联盟',
    track: '新兴议题',
  };
  return map[kind] || '关联节点';
}

export interface InstitutionGeoProfile {
  schemaVersion: number;
  slug: string;
  name: string;
  longName: string;
  longNameZh: string;
  status: 'active' | 'merged-into' | 'task-transferred' | 'ceased';
  archetype:
    | 'active-standard-cert'
    | 'merged-or-transferred'
    | 'regulator-policy'
    | 'rating-data'
    | 'assurance-alliance';
  lastVerified: string;
  lineageSummary?: string;
  seoTitle: string;
  metaDescription: string;
  tldr: string;
  wikidataOrSameAs: string[];
  esgTopics: {
    e: string[];
    s: string[];
    g: string[];
  };
  coreStandards: Array<{
    name: string;
    version: string;
    scope: string;
    mandatory: string;
    url: string;
  }>;
  chinaRelevance: {
    summary: string;
    points: Array<{ title: string; detail: string }>;
  };
  workflow: {
    title: string;
    steps: Array<{ step: number; name: string; detail: string }>;
  };
  comparison: {
    title: string;
    columns: string[];
    rows: string[][];
    takeaway: string;
  };
  faqs: Array<{ q: string; a: string }>;
  relatedSlugs: string[];
  sources: Array<{
    title: string;
    url: string;
    type:
      | 'official-standard'
      | 'official-notice'
      | 'official-directory'
      | 'official-portal'
      | 'official-report';
  }>;
}

export function getInstitutionProfile(slug: string): InstitutionGeoProfile | undefined {
  return profileBySlug.get(slug);
}

export function getSourceTypeLabel(type: string): string {
  const map: Record<string, string> = {
    'official-standard': '官方标准',
    'official-notice': '官方公告',
    'official-directory': '官方名录',
    'official-portal': '官方门户',
    'official-report': '官方报告',
  };
  return map[type] || '权威来源';
}
