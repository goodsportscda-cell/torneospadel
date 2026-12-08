import { supabase } from "@/integrations/supabase/client";

export const SEASON_2026 = 2026;
export const SEASON_2027 = 2027;

export type ClubSeasonStatus = {
  activeSeason: number;
  schemaReady: boolean;
  count2026: number;
  count2027: number;
  archived2026Count: number;
};

export function getTorneoSeason(torneo: {
  temporada?: number | null;
  fecha_inicio?: string | null;
}): number {
  if (typeof torneo.temporada === "number" && Number.isFinite(torneo.temporada)) {
    return torneo.temporada;
  }
  if (torneo.fecha_inicio) {
    const yr = new Date(torneo.fecha_inicio).getFullYear();
    if (Number.isFinite(yr) && yr > 2000) return yr;
  }
  return SEASON_2026;
}

export function isTorneoArchived(
  torneo: {
    archivado?: boolean | null;
    temporada?: number | null;
    fecha_inicio?: string | null;
  },
  activeSeason: number,
): boolean {
  return Boolean(torneo.archivado) || getTorneoSeason(torneo) < activeSeason;
}

export async function fetchClubActiveSeason(clubId?: string | null): Promise<number> {
  if (!clubId) return new Date().getFullYear();
  try {
    const { data, error } = await (supabase as any)
      .from("clubes")
      .select("temporada_activa")
      .eq("id", clubId)
      .maybeSingle();
    if (error) return new Date().getFullYear();
    const val = Number(data?.temporada_activa);
    return Number.isFinite(val) && val >= 2024 ? val : new Date().getFullYear();
  } catch {
    return new Date().getFullYear();
  }
}

export async function fetchClubSeasonStatus(clubId: string): Promise<ClubSeasonStatus> {
  let activeSeason = SEASON_2026;
  let schemaReady = true;

  const { data: clubRow, error: clubErr } = await (supabase as any)
    .from("clubes")
    .select("temporada_activa")
    .eq("id", clubId)
    .maybeSingle();

  if (clubErr) {
    schemaReady = false;
  } else if (clubRow?.temporada_activa) {
    activeSeason = Number(clubRow.temporada_activa);
  }

  const { data: torneosRows, error: torneosErr } = await (supabase as any)
    .from("torneos")
    .select("id, fecha_inicio, temporada, archivado")
    .eq("club_id", clubId);

  if (torneosErr) {
    schemaReady = false;
    const { data: fallbackRows } = await supabase
      .from("torneos")
      .select("id, fecha_inicio")
      .eq("club_id", clubId);
    const list = fallbackRows ?? [];
    const c2026 = list.filter((t) => getTorneoSeason(t) === SEASON_2026).length;
    const c2027 = list.filter((t) => getTorneoSeason(t) === SEASON_2027).length;
    return {
      activeSeason,
      schemaReady,
      count2026: c2026,
      count2027: c2027,
      archived2026Count: 0,
    };
  }

  const rows = (torneosRows ?? []) as any[];
  const count2026 = rows.filter((t) => getTorneoSeason(t) === SEASON_2026).length;
  const count2027 = rows.filter((t) => getTorneoSeason(t) === SEASON_2027).length;
  const archived2026Count = rows.filter(
    (t) => getTorneoSeason(t) === SEASON_2026 && Boolean(t.archivado),
  ).length;

  return {
    activeSeason,
    schemaReady,
    count2026,
    count2027,
    archived2026Count,
  };
}

/**
 * Registra un ascenso de categoría post-Master 2026:
 * - Actualiza la categoría actual del jugador.
 * - Guarda el registro histórico en `ascensos` (año 2026) con puntos_origen = 0 para no trasladar puntaje a 2027.
 * - Limpia cualquier fila previa de ranking en 2027 para que arranque exactamente en 0 puntos.
 */
export async function registerPostMasterPromotion(params: {
  clubId: string;
  jugadorId: string;
  categoriaOrigenId: string;
  categoriaDestinoId: string;
  notas?: string;
}) {
  const { clubId, jugadorId, categoriaOrigenId, categoriaDestinoId, notas } = params;
  if (categoriaOrigenId === categoriaDestinoId) {
    throw new Error("La categoría de destino debe ser distinta a la actual.");
  }

  const { error: jugErr } = await supabase
    .from("jugadores")
    .update({ categoria_id: categoriaDestinoId })
    .eq("id", jugadorId);
  if (jugErr) throw jugErr;

  const { error: ascErr } = await supabase.from("ascensos").insert({
    club_id: clubId,
    jugador_id: jugadorId,
    categoria_origen_id: categoriaOrigenId,
    categoria_destino_id: categoriaDestinoId,
    anio: SEASON_2026,
    puntos_origen: 0,
    notas: notas?.trim() || "Ascenso post-Master 2026 (arranque en 0 puntos en Temporada 2027)",
  } as any);
  if (ascErr) throw ascErr;

  // Asegurar que no queden puntos arrastrados en 2027 (sin tocar el archivo 2026)
  const { error: cleanErr } = await supabase
    .from("ranking_jugadores")
    .delete()
    .eq("jugador_id", jugadorId)
    .eq("anio", SEASON_2027);
  if (cleanErr) throw cleanErr;
}

/**
 * Cierra la Temporada 2026 (archivado lógico) y activa la Temporada 2027 con rankings en 0.
 * No borra partidos, resultados, llaves ni el historial/ranking de 2026.
 */
export async function archive2026AndActivate2027(clubId: string) {
  // 1. Marcar temporada_activa = 2027 en el club
  const { error: clubErr } = await (supabase as any)
    .from("clubes")
    .update({ temporada_activa: SEASON_2027 })
    .eq("id", clubId);
  if (clubErr) {
    throw new Error(
      "Falta ejecutar la migración SQL de temporadas en Supabase (20261208120000_season_2027_transition.sql): " +
        clubErr.message,
    );
  }

  // 2. Archivar lógicamente todos los torneos/desafíos de 2026 del club
  const { data: torneosClub, error: tReadErr } = await (supabase as any)
    .from("torneos")
    .select("id, fecha_inicio, temporada")
    .eq("club_id", clubId);
  if (tReadErr) throw tReadErr;

  const ids2026 = (torneosClub ?? [])
    .filter((t: any) => getTorneoSeason(t) <= SEASON_2026)
    .map((t: any) => t.id as string);

  if (ids2026.length > 0) {
    const { error: archErr } = await (supabase as any)
      .from("torneos")
      .update({ temporada: SEASON_2026, archivado: true })
      .in("id", ids2026);
    if (archErr) throw archErr;
  }

  // 3. Garantizar que los rankings de 2027 de las categorías del club arranquen en 0
  const { data: cats } = await supabase
    .from("categorias")
    .select("id")
    .eq("club_id", clubId);
  const catIds = (cats ?? []).map((c) => c.id);
  if (catIds.length > 0) {
    await supabase
      .from("ranking_jugadores")
      .delete()
      .eq("anio", SEASON_2027)
      .in("categoria_id", catIds);
  }
}
