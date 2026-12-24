import rawInstitutions from '../data/institutions/institutions.json';
import rawCategories from '../data/institutions/categories.json';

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

export interface Institution {
  categoryId: string;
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
  status?: string;
  mergedInto?: string;
  mergedYear?: string;
  addedIn?: string;
  industries?: string[];
}

export const institutionCategories = rawCategories as InstitutionCategory[];
export const institutions = rawInstitutions as Institution[];

const categoryById = new Map<string, InstitutionCategory>(
  institutionCategories.map((c) => [c.id, c])
);

export function getInstitutionCategory(id: string): InstitutionCategory | undefined {
  return categoryById.get(id);
}

export function getInstitutionsByCategory(categoryId: string): Institution[] {
  return institutions
    .filter((item) => item.categoryId === categoryId)
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function getInstitutionBySlug(slug: string): Institution | undefined {
  return institutions.find((item) => item.slug === slug);
}

export function formatInstitutionCnLink(cnLink?: string): string | null {
  if (!cnLink) return null;
  if (/^https?:\/\//i.test(cnLink)) return cnLink;
  if (cnLink.startsWith('/')) return `https://ohesg.com${cnLink}`;
  return `https://ohesg.com/tool/${cnLink.replace(/^\.\//, '')}`;
}
