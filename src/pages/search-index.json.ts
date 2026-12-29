import type { APIRoute } from 'astro';
import { DIRECTORY_CATEGORIES } from '../data/directory';
import {
  RELATION_NODE_SLUG_MAP,
  institutionCategories,
  institutions,
  relationGroups,
} from '../lib/institutions';
import { BASE_PATH } from '../lib/site';

export const GET: APIRoute = () => {
  const payload = {
    basePath: BASE_PATH,
    directory: {
      categories: DIRECTORY_CATEGORIES,
    },
    categories: institutionCategories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      accent: c.accent,
      containerColor: c.containerColor,
      onContainerColor: c.onContainerColor,
    })),
    institutions: institutions.map((i) => ({
      slug: i.slug,
      name: i.name,
      longName: i.longName || '',
      longNameZh: i.longNameZh || '',
      categoryId: i.categoryId,
      entityKind: i.entityKind || 'organization',
      status: i.status || 'active',
      statusLabel: i.statusLabel || '',
      mergedInto: i.mergedInto || '',
      mergedYear: i.mergedYear || '',
      established: i.established || '',
      e: i.e || '',
      s: i.s || '',
      g: i.g || '',
      industries: i.industries || [],
      aboutZh: i.aboutZh || '',
    })),
    relations: {
      groups: relationGroups,
    },
    nodeSlugMap: RELATION_NODE_SLUG_MAP,
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
