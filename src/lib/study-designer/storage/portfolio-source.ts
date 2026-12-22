import { apiJson } from "@/lib/api/client";
import { isServerMode } from "@/lib/deployment";
import { assigneesOf, type MemberFunctionDef } from "../member-functions";
import { protocolFacets, readFacets } from "../portfolio-facets";
import type { PortfolioRow } from "../portfolio-stats";
import type { StudyProtocol } from "../types";
import type { MemberFunctions } from "./server-protocols";

/**
 * Where the Statistics page reads its protocols. Client-only: the browser's own, their facets
 * worked out here. In server mode: every protocol's facets as the server keeps them
 * (`GET /protocols/facets`, `stats:read`), with their assignees; a protocol no page has sent
 * facets for yet has them worked out from its document when this account reads it, else it is
 * counted in `missing` (the admin's *Recompute* sends them).
 */
export interface Portfolio {
  rows: PortfolioRow[];
  missing: number;
}

interface FacetsRow {
  id: string;
  facets: unknown;
  createdAt: string;
  updatedAt: string;
  functions: MemberFunctions[];
}

function safeFacets(p: StudyProtocol) {
  try {
    return protocolFacets(p);
  } catch (err) {
    console.error("Working out a protocol's facets failed:", err);
    return null;
  }
}

export async function readPortfolio(projects: readonly StudyProtocol[], functions: readonly MemberFunctionDef[]): Promise<Portfolio> {
  if (!isServerMode()) {
    const rows = projects.flatMap((p) => {
      const facets = safeFacets(p);
      return facets ? [{ id: p.id, facets, assignees: [] }] : [];
    });
    return { rows, missing: projects.length - rows.length };
  }
  const byId = new Map(projects.map((p) => [p.id, p]));
  const listed = await apiJson<FacetsRow[]>("/protocols/facets");
  let missing = 0;
  const rows: PortfolioRow[] = [];
  for (const r of listed) {
    const doc = byId.get(r.id);
    const facets = readFacets(r.facets) ?? (doc ? safeFacets(doc) : null);
    if (!facets) {
      missing++;
      continue;
    }
    rows.push({ id: r.id, facets, assignees: assigneesOf(r.functions ?? [], functions).map(({ userId, displayName }) => ({ userId, displayName })) });
  }
  return { rows, missing };
}

/**
 * Server mode: works out every protocol's facets again from its document and sends them, for
 * those written before the statistics or by an older page. Returns how many were sent and failed.
 */
export async function recomputeFacets(projects: readonly StudyProtocol[]): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const p of projects) {
    const facets = safeFacets(p);
    try {
      if (!facets) throw new Error("no facets");
      await apiJson(`/protocols/${encodeURIComponent(p.id)}/facets`, { method: "PUT", json: { facets } });
      sent++;
    } catch {
      failed++;
    }
  }
  return { sent, failed };
}
