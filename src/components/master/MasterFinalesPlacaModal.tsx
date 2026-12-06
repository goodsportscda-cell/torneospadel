import { useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Calendar, Clock, Download, Image as ImageIcon, Loader2, MapPin, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MasterMatchDB, MasterTeamDB } from "@/lib/masterService";
import { useTransparentMasterLogo } from "@/components/master/MasterLlavePlacaModal";
import padelIdLogo from "@/assets/new-padel-id-logo.jpg";

export type PlacaFinalesMode = "completa" | "turno1" | "turno2";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  matches: MasterMatchDB[];
  teams: MasterTeamDB[];
  categoryLabelById: Map<string, string>;
  clubNombre?: string;
  clubLogoUrl?: string | null;
};

type FinalMatchItem = {
  match: MasterMatchDB;
  categoriaLabel: string;
  localText: string;
  visitText: string;
  localWon: boolean;
  visitWon: boolean;
  scoreStr: string | null;
  canchaLabel: string;
};

type TimeSlotGroup = {
  horaKey: string;
  displayHora: string;
  items: FinalMatchItem[];
};

const DOMINGO_MASTER_DIA = "2026-12-06";

function capitalizeWords(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function formatPlayerClean(nombre?: string | null, apellido?: string | null): string {
  const ap = capitalizeWords(apellido || "");
  const nom = (nombre || "").trim();
  if (!ap && !nom) return "Por definir";
  const initial = nom ? `${nom.charAt(0).toUpperCase()}.` : "";
  if (!ap) return capitalizeWords(nom);
  return initial ? `${ap}, ${initial}` : ap;
}

function formatTeamClean(team?: MasterTeamDB | null, refFallback?: string | null): string {
  if (!team) {
    if (refFallback && refFallback.trim()) {
      return capitalizeWords(refFallback.replace(/SF/gi, "Semi "));
    }
    return "Por definir";
  }
  const p1 = formatPlayerClean(team.jugador1?.nombre, team.jugador1?.apellido);
  const p2 = team.jugador2
    ? formatPlayerClean(team.jugador2.nombre, team.jugador2.apellido)
    : team.jugador2_nombre_manual
      ? capitalizeWords(team.jugador2_nombre_manual)
      : "Invitado";
  return `${p1} / ${p2}`;
}

function formatScoreCompact(match: MasterMatchDB): string | null {
  const sets = [
    match.set1_local !== null && match.set1_visitante !== null
      ? `${match.set1_local}-${match.set1_visitante}`
      : null,
    match.set2_local !== null && match.set2_visitante !== null
      ? `${match.set2_local}-${match.set2_visitante}`
      : null,
    match.set3_local !== null && match.set3_visitante !== null
      ? `${match.set3_local}-${match.set3_visitante}`
      : null,
  ].filter(Boolean);
  return sets.length > 0 ? sets.join(" · ") : null;
}

function buildSundayFinalsGroups(
  matches: MasterMatchDB[],
  teams: MasterTeamDB[],
  categoryLabelById: Map<string, string>,
): TimeSlotGroup[] {
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const sundayFinals = matches
    .filter((m) => m.ronda === "final" && m.dia === DOMINGO_MASTER_DIA)
    .sort((a, b) => {
      const hA = a.hora || "99:99";
      const hB = b.hora || "99:99";
      if (hA !== hB) return hA.localeCompare(hB);
      const cA = a.cancha ?? 99;
      const cB = b.cancha ?? 99;
      if (cA !== cB) return cA - cB;
      const catA = categoryLabelById.get(a.categoria_id) || "";
      const catB = categoryLabelById.get(b.categoria_id) || "";
      return catA.localeCompare(catB);
    });

  const grouped = new Map<string, FinalMatchItem[]>();
  for (const m of sundayFinals) {
    const horaKey = m.hora || "99:99";
    const localTeam = m.team_local_id ? teamMap.get(m.team_local_id) : undefined;
    const visitTeam = m.team_visitante_id ? teamMap.get(m.team_visitante_id) : undefined;
    const item: FinalMatchItem = {
      match: m,
      categoriaLabel: categoryLabelById.get(m.categoria_id) ?? "Categoría",
      localText: formatTeamClean(localTeam, m.ref_local),
      visitText: formatTeamClean(visitTeam, m.ref_visitante),
      localWon: Boolean(m.ganador_team_id && m.ganador_team_id === m.team_local_id),
      visitWon: Boolean(m.ganador_team_id && m.ganador_team_id === m.team_visitante_id),
      scoreStr: formatScoreCompact(m),
      canchaLabel: m.cancha ? `Cancha ${m.cancha}` : "A confirmar",
    };
    const arr = grouped.get(horaKey) ?? [];
    arr.push(item);
    grouped.set(horaKey, arr);
  }

  return Array.from(grouped.entries()).map(([horaKey, items]) => ({
    horaKey,
    displayHora: horaKey === "99:99" ? "Horario a confirmar" : `${horaKey} HS`,
    items,
  }));
}

function FinalCard({
  item,
  compact,
}: {
  item: FinalMatchItem;
  compact: boolean;
}) {
  const isFinished = item.match.estado === "finalizado" && Boolean(item.match.ganador_team_id);

  return (
    <div
      style={{
        background:
          "linear-gradient(155deg, rgba(24,24,28,0.96) 0%, rgba(14,14,17,0.98) 100%)",
        border: "1px solid rgba(255,255,255,0.10)",
        boxShadow: "0 14px 32px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06)",
      }}
      className={
        compact
          ? "relative rounded-2xl px-5 py-4 flex flex-col justify-between overflow-hidden"
          : "relative rounded-3xl px-7 py-6 flex flex-col justify-between overflow-hidden"
      }
    >
      {/* Acento superior rojo/dorado */}
      <div
        style={{
          background: "linear-gradient(90deg, #E10600 0%, #FFD700 100%)",
        }}
        className="absolute top-0 left-0 right-0 h-[3px]"
      />

      {/* Cabecera: Categoría + Cancha */}
      <div className={compact ? "flex items-center justify-between gap-2 mb-3" : "flex items-center justify-between gap-3 mb-5"}>
        <div className="flex items-center gap-2 min-w-0">
          <Trophy
            className={compact ? "w-4 h-4 shrink-0" : "w-5 h-5 shrink-0"}
            style={{ color: "#FFD700" }}
          />
          <span
            style={{ color: "#FFFFFF" }}
            className={
              compact
                ? "text-[20px] font-black uppercase tracking-wide truncate"
                : "text-[24px] font-black uppercase tracking-wide truncate"
            }
          >
            {item.categoriaLabel}
          </span>
        </div>

        <span
          style={{
            backgroundColor: "rgba(225, 6, 0, 0.16)",
            border: "1px solid rgba(225, 6, 0, 0.55)",
            color: "#FF4D47",
          }}
          className={
            compact
              ? "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-black uppercase tracking-wider shrink-0"
              : "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[15px] font-black uppercase tracking-wider shrink-0"
          }
        >
          <MapPin className={compact ? "w-3.5 h-3.5" : "w-4 h-4"} />
          {item.canchaLabel}
        </span>
      </div>

      {/* Enfrentamiento */}
      <div className={compact ? "space-y-2" : "space-y-3"}>
        <div
          style={{
            backgroundColor: item.localWon ? "rgba(255, 215, 0, 0.10)" : "rgba(255,255,255,0.035)",
            border: item.localWon
              ? "1px solid rgba(255, 215, 0, 0.45)"
              : "1px solid rgba(255,255,255,0.07)",
          }}
          className={
            compact
              ? "rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
              : "rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
          }
        >
          <span
            style={{
              color: item.localText === "Por definir" ? "#8E8E98" : "#FFFFFF",
            }}
            className={
              compact
                ? "text-[18px] font-extrabold leading-tight truncate"
                : "text-[22px] font-extrabold leading-tight truncate"
            }
          >
            {item.localText}
          </span>
          {item.localWon && (
            <Trophy className="w-4 h-4 shrink-0" style={{ color: "#FFD700" }} />
          )}
        </div>

        <div className="flex items-center justify-center gap-3">
          <div style={{ backgroundColor: "rgba(255,255,255,0.12)" }} className="h-px flex-1" />
          <span
            style={{ color: "#FFD700" }}
            className={
              compact
                ? "text-[11px] font-black uppercase tracking-[0.28em]"
                : "text-[13px] font-black uppercase tracking-[0.28em]"
            }
          >
            VS
          </span>
          <div style={{ backgroundColor: "rgba(255,255,255,0.12)" }} className="h-px flex-1" />
        </div>

        <div
          style={{
            backgroundColor: item.visitWon ? "rgba(255, 215, 0, 0.10)" : "rgba(255,255,255,0.035)",
            border: item.visitWon
              ? "1px solid rgba(255, 215, 0, 0.45)"
              : "1px solid rgba(255,255,255,0.07)",
          }}
          className={
            compact
              ? "rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
              : "rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
          }
        >
          <span
            style={{
              color: item.visitText === "Por definir" ? "#8E8E98" : "#FFFFFF",
            }}
            className={
              compact
                ? "text-[18px] font-extrabold leading-tight truncate"
                : "text-[22px] font-extrabold leading-tight truncate"
            }
          >
            {item.visitText}
          </span>
          {item.visitWon && (
            <Trophy className="w-4 h-4 shrink-0" style={{ color: "#FFD700" }} />
          )}
        </div>
      </div>

      {/* Resultado si ya finalizó */}
      {isFinished && item.scoreStr && (
        <div
          style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}
          className="mt-2.5 pt-2 flex items-center justify-between"
        >
          <span
            style={{ color: "#FFD700" }}
            className="text-[11px] font-black uppercase tracking-[0.18em]"
          >
            CAMPEONES
          </span>
          <span
            style={{ color: "#FFFFFF" }}
            className="text-[13px] font-black tracking-wider"
          >
            {item.scoreStr}
          </span>
        </div>
      )}
    </div>
  );
}

function FinalesPosterCanvas({
  groups,
  mode,
  clubNombre,
  clubLogoUrl,
  cleanMasterLogo,
  masterLogoFailed,
}: {
  groups: TimeSlotGroup[];
  mode: PlacaFinalesMode;
  clubNombre?: string;
  clubLogoUrl?: string | null;
  cleanMasterLogo: string | null;
  masterLogoFailed: boolean;
}) {
  const compact = mode === "completa" || groups.length > 2;
  const modeLabel =
    mode === "completa"
      ? "CRONOGRAMA OFICIAL · 8 FINALES (18:30 A 21:30 HS)"
      : mode === "turno1"
        ? "TURNO 1 · FINALES 18:30 & 19:30 HS"
        : "TURNO 2 · FINALES 20:30 & 21:30 HS";

  return (
    <div
      style={{
        width: 1080,
        height: 1920,
        backgroundColor: "#070709",
        fontFamily: "'Inter', 'Montserrat', system-ui, -apple-system, sans-serif",
      }}
      className="relative overflow-hidden flex flex-col justify-between text-white select-none"
    >
      {/* Fondo atmosférico deportivo */}
      <div
        style={{
          background:
            "radial-gradient(ellipse 75% 42% at 50% 10%, rgba(225, 6, 0, 0.24) 0%, rgba(225, 6, 0, 0.05) 50%, rgba(7, 7, 9, 0) 80%)",
        }}
        className="absolute inset-0 pointer-events-none"
      />
      <div
        style={{
          background:
            "radial-gradient(ellipse 65% 32% at 50% 92%, rgba(255, 215, 0, 0.10) 0%, rgba(7, 7, 9, 0) 75%)",
        }}
        className="absolute inset-0 pointer-events-none"
      />
      {/* Líneas diagonales sutiles */}
      <div
        style={{
          backgroundImage:
            "repeating-linear-gradient(125deg, rgba(225, 6, 0, 0.045) 0px, rgba(225, 6, 0, 0.045) 1px, transparent 1px, transparent 48px)",
        }}
        className="absolute inset-0 pointer-events-none"
      />

      {/* HEADER */}
      <div className={compact ? "relative z-10 px-12 pt-10 pb-4 flex flex-col items-center text-center" : "relative z-10 px-12 pt-14 pb-6 flex flex-col items-center text-center"}>
        <div className="flex items-center justify-center gap-3 mb-3">
          {clubLogoUrl && (
            <img
              src={clubLogoUrl}
              alt={clubNombre || "Goodsports"}
              className="w-9 h-9 rounded-full object-cover border border-white/20"
              crossOrigin="anonymous"
            />
          )}
          <span
            style={{ color: "#E5E5E5" }}
            className="text-[16px] font-black uppercase tracking-[0.34em]"
          >
            {clubNombre || "GOODSPORTS"} · MASTER DICIEMBRE 2026
          </span>
        </div>

        {!masterLogoFailed && cleanMasterLogo ? (
          <img
            src={cleanMasterLogo}
            alt="Good Padel Master 2026"
            style={{ height: compact ? 132 : 168, width: "auto" }}
            className="object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.9)]"
          />
        ) : (
          <div className="py-2 text-center">
            <div style={{ color: "#E10600" }} className="text-[52px] font-black leading-none tracking-tight">
              GOOD PADEL
            </div>
            <div style={{ color: "#FFFFFF" }} className="text-[36px] font-black tracking-widest">
              MASTER 2026
            </div>
          </div>
        )}

        {/* Título de jornada */}
        <div className="mt-4 flex flex-col items-center gap-2.5">
          <div
            style={{
              background: "linear-gradient(90deg, #E10600 0%, #B80500 100%)",
              boxShadow: "0 10px 28px rgba(225, 6, 0, 0.38)",
            }}
            className="inline-flex items-center gap-3 rounded-full px-8 py-2.5 border border-red-400/30"
          >
            <Calendar className="w-5 h-5 text-white" />
            <span className="text-[22px] font-black uppercase tracking-[0.18em] text-white">
              FINALES · DOMINGO 6/12
            </span>
          </div>

          <span
            style={{ color: "#FFD700" }}
            className="text-[16px] font-black uppercase tracking-[0.24em]"
          >
            {modeLabel}
          </span>
        </div>
      </div>

      {/* CUERPO: TANDAS POR HORARIO */}
      <div
        className={
          compact
            ? "relative z-10 flex-1 px-11 py-2 flex flex-col justify-center gap-5"
            : "relative z-10 flex-1 px-12 py-6 flex flex-col justify-center gap-10"
        }
      >
        {groups.length === 0 ? (
          <div
            style={{
              border: "1px dashed rgba(255,255,255,0.2)",
              backgroundColor: "rgba(255,255,255,0.03)",
            }}
            className="rounded-3xl p-12 text-center"
          >
            <p style={{ color: "#FFD700" }} className="text-[24px] font-black uppercase tracking-wider">
              Sin finales programadas para el Domingo
            </p>
            <p style={{ color: "#9CA3AF" }} className="text-[17px] mt-2">
              Asigná día Domingo 6/12 y horario a las finales desde el Cronograma para visualizarlas acá.
            </p>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.horaKey} className={compact ? "space-y-2.5" : "space-y-4"}>
              {/* Encabezado de tanda horaria */}
              <div className="flex items-center gap-4">
                <div
                  style={{
                    backgroundColor: "#FFD700",
                    color: "#09090B",
                    boxShadow: "0 4px 16px rgba(255, 215, 0, 0.25)",
                  }}
                  className={
                    compact
                      ? "inline-flex items-center gap-2 rounded-xl px-4 py-1.5 text-[20px] font-black uppercase tracking-wider shrink-0"
                      : "inline-flex items-center gap-2.5 rounded-xl px-5 py-2 text-[24px] font-black uppercase tracking-wider shrink-0"
                  }
                >
                  <Clock className={compact ? "w-5 h-5" : "w-6 h-6"} />
                  {group.displayHora}
                </div>
                <div
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(255,215,0,0.45) 0%, rgba(225,6,0,0.35) 55%, rgba(255,255,255,0.04) 100%)",
                  }}
                  className="h-[2px] flex-1"
                />
                <span
                  style={{ color: "#A1A1AA" }}
                  className="text-[13px] font-bold uppercase tracking-[0.2em] shrink-0"
                >
                  {group.items.length} {group.items.length === 1 ? "FINAL" : "FINALES"}
                </span>
              </div>

              {/* Tarjetas de la tanda (2 por franja horaria) */}
              <div
                className={
                  group.items.length === 1
                    ? "grid grid-cols-1 gap-4"
                    : compact
                      ? "grid grid-cols-2 gap-4"
                      : "grid grid-cols-1 gap-5"
                }
              >
                {group.items.map((item) => (
                  <FinalCard key={item.match.id} item={item} compact={compact} />
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* FOOTER */}
      <div
        style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}
        className="relative z-10 mx-12 py-6 flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <div style={{ backgroundColor: "#E10600" }} className="w-2.5 h-2.5 rounded-full" />
          <span
            style={{ color: "#D4D4D8" }}
            className="text-[15px] font-extrabold uppercase tracking-[0.22em]"
          >
            GOODSPORTS · MASTER DICIEMBRE 2026
          </span>
        </div>

        <div className="flex items-center gap-2.5 opacity-90">
          <span
            style={{ color: "#71717A" }}
            className="text-[12px] font-bold uppercase tracking-[0.2em]"
          >
            POWERED BY
          </span>
          <img
            src={padelIdLogo}
            alt="Padel ID"
            className="w-7 h-7 rounded-md object-cover border border-white/15"
          />
          <span
            style={{ color: "#FFFFFF" }}
            className="text-[15px] font-black tracking-[0.12em] uppercase"
          >
            PADEL ID
          </span>
        </div>
      </div>
    </div>
  );
}

export function MasterFinalesPlacaModal({
  open,
  onOpenChange,
  matches,
  teams,
  categoryLabelById,
  clubNombre,
  clubLogoUrl,
}: Props) {
  const [mode, setMode] = useState<PlacaFinalesMode>("completa");
  const [downloading, setDownloading] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);
  const { cleanSrc: cleanMasterLogo, failed: masterLogoFailed } =
    useTransparentMasterLogo("/assets/logo-master.png");

  const allSundayGroups = useMemo(
    () => buildSundayFinalsGroups(matches, teams, categoryLabelById),
    [matches, teams, categoryLabelById],
  );

  const visibleGroups = useMemo(() => {
    if (mode === "completa") return allSundayGroups;
    const hasEarly = allSundayGroups.some((g) => g.horaKey < "20:00");
    const hasLate = allSundayGroups.some((g) => g.horaKey >= "20:00" && g.horaKey !== "99:99");
    if (hasEarly && hasLate) {
      return mode === "turno1"
        ? allSundayGroups.filter((g) => g.horaKey < "20:00")
        : allSundayGroups.filter((g) => g.horaKey >= "20:00");
    }
    return mode === "turno1" ? allSundayGroups.slice(0, 2) : allSundayGroups.slice(2, 4);
  }, [allSundayGroups, mode]);

  const totalFinalsCount = useMemo(
    () => visibleGroups.reduce((acc, g) => acc + g.items.length, 0),
    [visibleGroups],
  );

  const handleDownload = async () => {
    if (!captureRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(captureRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        width: 1080,
        height: 1920,
        backgroundColor: "#070709",
      });
      const link = document.createElement("a");
      const suffix =
        mode === "completa" ? "completa" : mode === "turno1" ? "turno-1" : "turno-2";
      link.download = `placa-master-finales-domingo-${suffix}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Placa de Finales PNG descargada en alta resolución.");
    } catch (err) {
      console.error("Error exportando placa de finales:", err);
      toast.error("No se pudo generar la placa PNG. Intentá nuevamente.");
    } finally {
      setDownloading(false);
    }
  };

  const previewScale = 0.31;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[94vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-red-600" />
            Placa Gráfica — Finales Domingo 6/12
          </DialogTitle>
          <DialogDescription>
            Formato Story 9:16 (1080×1920 px) listo para compartir en Instagram o WhatsApp ({totalFinalsCount}{" "}
            {totalFinalsCount === 1 ? "final" : "finales"} en vista).
          </DialogDescription>
        </DialogHeader>

        {/* Selector de modo */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "completa" ? "default" : "outline"}
            onClick={() => setMode("completa")}
            className="font-bold"
          >
            Placa Completa (8 Finales)
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "turno1" ? "default" : "outline"}
            onClick={() => setMode("turno1")}
            className="font-bold"
          >
            Turno 1 (18:30 y 19:30)
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "turno2" ? "default" : "outline"}
            onClick={() => setMode("turno2")}
            className="font-bold"
          >
            Turno 2 (20:30 y 21:30)
          </Button>
        </div>

        {/* Previsualización escalada */}
        <div className="flex justify-center py-2">
          <div
            style={{
              width: Math.round(1080 * previewScale),
              height: Math.round(1920 * previewScale),
            }}
            className="relative overflow-hidden rounded-xl border shadow-2xl bg-[#070709]"
          >
            <div
              style={{
                transform: `scale(${previewScale})`,
                transformOrigin: "top left",
              }}
            >
              <FinalesPosterCanvas
                groups={visibleGroups}
                mode={mode}
                clubNombre={clubNombre}
                clubLogoUrl={clubLogoUrl}
                cleanMasterLogo={cleanMasterLogo}
                masterLogoFailed={masterLogoFailed}
              />
            </div>
          </div>
        </div>

        {/* Lienzo oculto a tamaño real 1080x1920 para exportación */}
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: "-99999px",
            top: 0,
            width: 1080,
            height: 1920,
            pointerEvents: "none",
          }}
        >
          <div ref={captureRef}>
            <FinalesPosterCanvas
              groups={visibleGroups}
              mode={mode}
              clubNombre={clubNombre}
              clubLogoUrl={clubLogoUrl}
              cleanMasterLogo={cleanMasterLogo}
              masterLogoFailed={masterLogoFailed}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="gap-2 font-bold bg-[#E10600] hover:bg-[#c20500] text-white"
          >
            {downloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generando PNG...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" /> Descargar Placa (PNG)
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
