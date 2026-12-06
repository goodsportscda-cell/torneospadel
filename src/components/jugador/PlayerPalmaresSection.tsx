import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Award, Calendar, Image as ImageIcon, Loader2, Trophy } from "lucide-react";
import { CampeonPlacaModal, type PlayerFinalTitle } from "@/components/jugador/CampeonPlacaModal";

type Props = {
  jugadorId: string;
  clubNombre?: string;
  clubLogoUrl?: string | null;
};

function capitalizeWords(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function formatJugadorShort(j?: { nombre?: string | null; apellido?: string | null } | null): string {
  if (!j) return "Jugador";
  const ap = capitalizeWords(j.apellido || "");
  const nom = (j.nombre || "").trim();
  const initial = nom ? `${nom.charAt(0).toUpperCase()}.` : "";
  if (!ap) return capitalizeWords(nom) || "Jugador";
  return initial ? `${ap}, ${initial}` : ap;
}

function formatFechaBonita(raw?: string | null): string {
  if (!raw) return "";
  const datePart = raw.slice(0, 10);
  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return raw;
  return `${d}/${m}/${y}`;
}

export function PlayerPalmaresSection({ jugadorId, clubNombre, clubLogoUrl }: Props) {
  const [loading, setLoading] = useState(true);
  const [titles, setTitles] = useState<PlayerFinalTitle[]>([]);
  const [selectedTitle, setSelectedTitle] = useState<PlayerFinalTitle | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!jugadorId) {
      setTitles([]);
      setLoading(false);
      return;
    }

    const loadPalmares = async () => {
      setLoading(true);
      try {
        const [{ data: myIns }, { data: myMasterTeams }] = await Promise.all([
          supabase
            .from("inscripciones")
            .select("id, torneo_id")
            .or(`jugador1_id.eq.${jugadorId},jugador2_id.eq.${jugadorId}`),
          (supabase as any)
            .from("master_teams")
            .select("id, edition_id, categoria_id")
            .or(`jugador1_id.eq.${jugadorId},jugador2_id.eq.${jugadorId}`),
        ]);

        const allTitles: { sortKey: string; item: PlayerFinalTitle }[] = [];

        // 1. Finales de torneos regulares
        const myInsIds = (myIns ?? []).map((i) => i.id);
        if (myInsIds.length > 0) {
          const insFilter = myInsIds.join(",");
          const { data: finalsLlave } = await supabase
            .from("partidos_llave")
            .select("id, pareja_local_id, pareja_visitante_id, ganador_id, fecha_hora, llave_id")
            .eq("ronda", "final")
            .eq("estado", "finalizado")
            .not("ganador_id", "is", null)
            .or(`pareja_local_id.in.(${insFilter}),pareja_visitante_id.in.(${insFilter})`);

          if (finalsLlave && finalsLlave.length > 0) {
            const inscIds = new Set<string>();
            const llaveIds = new Set<string>();
            const matchIds = finalsLlave.map((m) => m.id);
            finalsLlave.forEach((m) => {
              if (m.pareja_local_id) inscIds.add(m.pareja_local_id);
              if (m.pareja_visitante_id) inscIds.add(m.pareja_visitante_id);
              if (m.llave_id) llaveIds.add(m.llave_id);
            });

            const [{ data: inscRows }, { data: llaveRows }, { data: setRows }] = await Promise.all([
              supabase
                .from("inscripciones")
                .select("id, jugador1_id, jugador2_id, torneo_id")
                .in("id", Array.from(inscIds)),
              supabase
                .from("llaves")
                .select("id, torneo_id")
                .in("id", Array.from(llaveIds)),
              supabase
                .from("sets_partido")
                .select("partido_llave_id, numero_set, games_local, games_visitante")
                .in("partido_llave_id", matchIds),
            ]);

            const torneoIds = new Set<string>();
            (llaveRows ?? []).forEach((l) => torneoIds.add(l.torneo_id));
            (inscRows ?? []).forEach((i) => torneoIds.add(i.torneo_id));

            const jugIds = new Set<string>();
            (inscRows ?? []).forEach((i) => {
              if (i.jugador1_id) jugIds.add(i.jugador1_id);
              if (i.jugador2_id) jugIds.add(i.jugador2_id);
            });

            const [{ data: torneosRows }, { data: jugRows }] = await Promise.all([
              torneoIds.size > 0
                ? supabase
                    .from("torneos")
                    .select("id, nombre, fecha_inicio, categoria_id")
                    .in("id", Array.from(torneoIds))
                : Promise.resolve({ data: [] as any[] }),
              jugIds.size > 0
                ? (supabase as any)
                    .from("jugadores_publicos")
                    .select("id, nombre, apellido")
                    .in("id", Array.from(jugIds))
                : Promise.resolve({ data: [] as any[] }),
            ]);

            const catIds = Array.from(
              new Set((torneosRows ?? []).map((t: any) => t.categoria_id).filter(Boolean)),
            );
            const { data: catRows } =
              catIds.length > 0
                ? await supabase.from("categorias").select("id, nombre").in("id", catIds)
                : { data: [] as any[] };

            const inscMap = new Map((inscRows ?? []).map((i) => [i.id, i]));
            const llaveMap = new Map((llaveRows ?? []).map((l) => [l.id, l]));
            const torneoMap = new Map((torneosRows ?? []).map((t: any) => [t.id, t]));
            const catMap = new Map((catRows ?? []).map((c: any) => [c.id, c.nombre]));
            const jugMap = new Map<string, { id: string; nombre: string; apellido: string }>(
              (jugRows ?? []).map((j: any) => [j.id, j]),
            );

            const setsByMatch = new Map<string, any[]>();
            (setRows ?? []).forEach((s) => {
              if (!s.partido_llave_id) return;
              const arr = setsByMatch.get(s.partido_llave_id) ?? [];
              arr.push(s);
              setsByMatch.set(s.partido_llave_id, arr);
            });

            for (const m of finalsLlave) {
              const soyLocal = m.pareja_local_id ? myInsIds.includes(m.pareja_local_id) : false;
              const miInscId = soyLocal ? m.pareja_local_id : m.pareja_visitante_id;
              const rivalInscId = soyLocal ? m.pareja_visitante_id : m.pareja_local_id;
              if (!miInscId) continue;

              const miInsc = inscMap.get(miInscId);
              const rivalInsc = rivalInscId ? inscMap.get(rivalInscId) : undefined;
              const llave = llaveMap.get(m.llave_id);
              const torneoId = llave?.torneo_id || miInsc?.torneo_id;
              const torneo = torneoId ? torneoMap.get(torneoId) : undefined;

              const formatInsc = (ins?: { jugador1_id: string; jugador2_id: string }) => {
                if (!ins) return null;
                return `${formatJugadorShort(jugMap.get(ins.jugador1_id))} / ${formatJugadorShort(jugMap.get(ins.jugador2_id))}`;
              };

              const matchSets = (setsByMatch.get(m.id) ?? []).sort(
                (a, b) => a.numero_set - b.numero_set,
              );
              const marcador =
                matchSets.length > 0
                  ? matchSets
                      .map((s) =>
                        soyLocal
                          ? `${s.games_local}-${s.games_visitante}`
                          : `${s.games_visitante}-${s.games_local}`,
                      )
                      .join(" · ")
                  : null;

              const isCampeon = m.ganador_id === miInscId;
              const rawDate = m.fecha_hora || torneo?.fecha_inicio || "";

              allTitles.push({
                sortKey: rawDate || "0000-00-00",
                item: {
                  id: `torneo-${m.id}`,
                  origen: "torneo",
                  tituloRol: isCampeon ? "CAMPEÓN" : "SUBCAMPEÓN",
                  torneoNombre: torneo?.nombre || "Torneo Oficial",
                  categoriaLabel:
                    (torneo?.categoria_id && catMap.get(torneo.categoria_id)) || "Categoría",
                  fechaLabel: formatFechaBonita(rawDate),
                  parejaDestacada: formatInsc(miInsc) || "Pareja",
                  parejaRival: formatInsc(rivalInsc),
                  marcador,
                  clubNombre,
                  clubLogoUrl,
                },
              });
            }
          }
        }

        // 2. Finales del Master 2026
        const myTeamIds = (myMasterTeams ?? []).map((t: any) => t.id as string);
        if (myTeamIds.length > 0) {
          const teamFilter = myTeamIds.join(",");
          const { data: masterFinals } = await (supabase as any)
            .from("master_matches")
            .select("*")
            .eq("ronda", "final")
            .eq("estado", "finalizado")
            .not("ganador_team_id", "is", null)
            .or(`team_local_id.in.(${teamFilter}),team_visitante_id.in.(${teamFilter})`);

          if (masterFinals && masterFinals.length > 0) {
            const teamIds = new Set<string>();
            const editionIds = new Set<string>();
            const catIds = new Set<string>();
            masterFinals.forEach((m: any) => {
              if (m.team_local_id) teamIds.add(m.team_local_id);
              if (m.team_visitante_id) teamIds.add(m.team_visitante_id);
              if (m.edition_id) editionIds.add(m.edition_id);
              if (m.categoria_id) catIds.add(m.categoria_id);
            });

            const [{ data: teamRows }, { data: edRows }, { data: catRows }] = await Promise.all([
              (supabase as any)
                .from("master_teams")
                .select("id, jugador1_id, jugador2_id, jugador2_nombre_manual")
                .in("id", Array.from(teamIds)),
              (supabase as any)
                .from("master_editions")
                .select("id, nombre, fecha_fin")
                .in("id", Array.from(editionIds)),
              supabase
                .from("categorias")
                .select("id, nombre")
                .in("id", Array.from(catIds)),
            ]);

            const jugIds = new Set<string>();
            (teamRows ?? []).forEach((t: any) => {
              if (t.jugador1_id) jugIds.add(t.jugador1_id);
              if (t.jugador2_id) jugIds.add(t.jugador2_id);
            });
            const { data: jugRows } =
              jugIds.size > 0
                ? await (supabase as any)
                    .from("jugadores_publicos")
                    .select("id, nombre, apellido")
                    .in("id", Array.from(jugIds))
                : { data: [] as any[] };

            const teamMap = new Map<string, any>((teamRows ?? []).map((t: any) => [t.id, t]));
            const edMap = new Map<string, any>((edRows ?? []).map((e: any) => [e.id, e]));
            const catMap = new Map<string, string>((catRows ?? []).map((c: any) => [c.id, c.nombre]));
            const jugMap = new Map<string, any>((jugRows ?? []).map((j: any) => [j.id, j]));

            const formatMasterTeam = (t?: any) => {
              if (!t) return null;
              const j1 = formatJugadorShort(jugMap.get(t.jugador1_id));
              const j2 = t.jugador2_id
                ? formatJugadorShort(jugMap.get(t.jugador2_id))
                : t.jugador2_nombre_manual
                  ? capitalizeWords(t.jugador2_nombre_manual)
                  : "Invitado";
              return `${j1} / ${j2}`;
            };

            for (const m of masterFinals) {
              const soyLocal = m.team_local_id ? myTeamIds.includes(m.team_local_id) : false;
              const miTeamId = soyLocal ? m.team_local_id : m.team_visitante_id;
              const rivalTeamId = soyLocal ? m.team_visitante_id : m.team_local_id;
              if (!miTeamId) continue;

              const ed = edMap.get(m.edition_id);
              const rawDate = m.dia || ed?.fecha_fin || "2026-12-06";
              const sets = [
                m.set1_local !== null && m.set1_visitante !== null
                  ? soyLocal
                    ? `${m.set1_local}-${m.set1_visitante}`
                    : `${m.set1_visitante}-${m.set1_local}`
                  : null,
                m.set2_local !== null && m.set2_visitante !== null
                  ? soyLocal
                    ? `${m.set2_local}-${m.set2_visitante}`
                    : `${m.set2_visitante}-${m.set2_local}`
                  : null,
                m.set3_local !== null && m.set3_visitante !== null
                  ? soyLocal
                    ? `${m.set3_local}-${m.set3_visitante}`
                    : `${m.set3_visitante}-${m.set3_local}`
                  : null,
              ].filter(Boolean);

              const isCampeon = m.ganador_team_id === miTeamId;

              allTitles.push({
                sortKey: rawDate,
                item: {
                  id: `master-${m.id}`,
                  origen: "master",
                  tituloRol: isCampeon ? "CAMPEÓN" : "SUBCAMPEÓN",
                  torneoNombre: ed?.nombre || "Good Padel Master 2026",
                  categoriaLabel: catMap.get(m.categoria_id) || "Master",
                  fechaLabel: formatFechaBonita(rawDate),
                  parejaDestacada: formatMasterTeam(teamMap.get(miTeamId)) || "Pareja",
                  parejaRival: formatMasterTeam(teamMap.get(rivalTeamId)),
                  marcador: sets.length > 0 ? sets.join(" · ") : null,
                  clubNombre,
                  clubLogoUrl,
                },
              });
            }
          }
        }

        allTitles.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
        if (!cancelled) {
          setTitles(allTitles.map((entry) => entry.item));
        }
      } catch (err) {
        console.error("Error cargando palmarés del jugador:", err);
        if (!cancelled) setTitles([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPalmares();
    return () => {
      cancelled = true;
    };
  }, [jugadorId, clubNombre, clubLogoUrl]);

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />
            Títulos y Palmarés
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando finales disputadas...
            </div>
          ) : titles.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              Todavía no registrás finales disputadas. Cuando juegues o ganes una final en el club,
              acá vas a poder descargar tu placa de Campeón o Subcampeón.
            </p>
          ) : (
            <div className="grid gap-2.5">
              {titles.map((t) => {
                const isCampeon = t.tituloRol === "CAMPEÓN";
                return (
                  <div
                    key={t.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          className={
                            isCampeon
                              ? "bg-amber-500 text-slate-950 hover:bg-amber-500 font-black text-[10px] gap-1"
                              : "bg-slate-200 text-slate-900 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100 font-black text-[10px] gap-1"
                          }
                        >
                          {isCampeon ? (
                            <Trophy className="h-3 w-3" />
                          ) : (
                            <Award className="h-3 w-3" />
                          )}
                          {t.tituloRol}
                        </Badge>
                        <span className="text-xs font-bold text-foreground truncate">
                          {t.torneoNombre}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {t.categoriaLabel}
                        </Badge>
                      </div>

                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-medium text-foreground">{t.parejaDestacada}</span>
                        {t.marcador && (
                          <span className="font-semibold text-primary">({t.marcador})</span>
                        )}
                        {t.fechaLabel && (
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <Calendar className="h-3 w-3" /> {t.fechaLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedTitle(t)}
                      className="gap-1.5 font-bold shrink-0 border-amber-500/40 hover:bg-amber-500/10"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-amber-500" />
                      Generar Placa
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <CampeonPlacaModal
        open={Boolean(selectedTitle)}
        onOpenChange={(open) => !open && setSelectedTitle(null)}
        titleItem={selectedTitle}
      />
    </>
  );
}
