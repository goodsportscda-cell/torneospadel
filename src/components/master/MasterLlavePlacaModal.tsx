import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Download, Image as ImageIcon, Loader2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MASTER_DIAS } from "@/lib/master2026";
import type { MasterMatchDB, MasterTeamDB } from "@/lib/masterService";
import padelIdLogo from "@/assets/new-padel-id-logo.jpg";
import goodPadelLogo from "@/assets/good-padel-logo.png";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoriaLabel: string;
  matches: MasterMatchDB[];
  teams: MasterTeamDB[];
  clubNombre?: string;
  clubLogoUrl?: string | null;
};

function formatPlayerShort(nombre?: string | null, apellido?: string | null): string {
  const ap = (apellido || "").trim().toUpperCase();
  const nom = (nombre || "").trim().toUpperCase();
  if (!ap && !nom) return "POR DEFINIR";
  if (!nom) return ap;
  return `${nom.charAt(0)}. ${ap}`;
}

function formatTeamUpper(team?: MasterTeamDB | null): string {
  if (!team) return "";
  const p1 = formatPlayerShort(team.jugador1?.nombre, team.jugador1?.apellido);
  const p2 = team.jugador2
    ? formatPlayerShort(team.jugador2.nombre, team.jugador2.apellido)
    : team.jugador2_nombre_manual
      ? team.jugador2_nombre_manual.trim().toUpperCase()
      : "INVITADO";
  return `${p1} / ${p2}`;
}

function getFallbackLabel(ref: string | null | undefined, ronda: string): string {
  if (!ref) return "POR DEFINIR";
  const upper = ref.toUpperCase();
  if (upper.includes("QF")) return upper.replace("GANADOR QF", "GANADOR 4TOS ");
  if (upper.includes("SF")) return upper.replace("GANADOR SF", "GANADOR SEMI ");
  if (ronda === "final") return "GANADOR SEMI";
  return upper;
}

function formatMatchScore(match?: MasterMatchDB): string | null {
  if (!match) return null;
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
  return sets.length > 0 ? sets.join("  ·  ") : null;
}

function formatScheduleText(match?: MasterMatchDB): string {
  if (!match) return "HORARIO A CONFIRMAR";
  const diaObj = MASTER_DIAS.find((d) => d.key === match.dia);
  const parts: string[] = [];
  if (diaObj) parts.push(diaObj.shortLabel.toUpperCase());
  if (match.hora) parts.push(`${match.hora} HS`);
  if (match.cancha) parts.push(`CANCHA ${match.cancha}`);
  return parts.length > 0 ? parts.join(" · ") : "HORARIO A CONFIRMAR";
}

function PlacaMatchCard({
  match,
  teamMap,
  label,
  isFinal = false,
}: {
  match?: MasterMatchDB;
  teamMap: Map<string, MasterTeamDB>;
  label: string;
  isFinal?: boolean;
}) {
  const localTeam = match?.team_local_id ? teamMap.get(match.team_local_id) : undefined;
  const visitTeam = match?.team_visitante_id ? teamMap.get(match.team_visitante_id) : undefined;

  const localText = localTeam
    ? formatTeamUpper(localTeam)
    : getFallbackLabel(match?.ref_local, match?.ronda || "");
  const visitText = visitTeam
    ? formatTeamUpper(visitTeam)
    : getFallbackLabel(match?.ref_visitante, match?.ronda || "");

  const localWon = Boolean(match?.ganador_team_id && match.ganador_team_id === match.team_local_id);
  const visitWon = Boolean(match?.ganador_team_id && match.ganador_team_id === match.team_visitante_id);
  const scoreStr = formatMatchScore(match);
  const schedStr = formatScheduleText(match);

  return (
    <div
      style={{
        backgroundColor: "#141414",
        border: isFinal ? "2px solid #E10600" : "1.5px solid #262626",
        boxShadow: isFinal ? "0 0 28px rgba(225, 6, 0, 0.25)" : "0 8px 20px rgba(0, 0, 0, 0.45)",
      }}
      className="rounded-xl px-4 py-3.5 flex flex-col justify-between w-full"
    >
      {/* Top tag */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span
          style={{ color: "#E10600" }}
          className="text-[13px] font-black uppercase tracking-[0.14em]"
        >
          {label}
        </span>
        {isFinal && (
          <span
            style={{ backgroundColor: "#E10600", color: "#FFFFFF" }}
            className="px-2 py-0.5 rounded text-[11px] font-black uppercase tracking-widest flex items-center gap-1"
          >
            <Trophy className="w-3 h-3" /> CAMPEÓN
          </span>
        )}
      </div>

      {/* Teams */}
      <div className="space-y-2">
        <div
          style={{
            backgroundColor: localWon ? "rgba(225, 6, 0, 0.16)" : "#0D0D0D",
            borderLeft: localWon ? "3px solid #E10600" : "3px solid #2A2A2A",
          }}
          className="rounded-md px-3 py-2 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              style={{
                backgroundColor: localTeam ? "#E10600" : "#222222",
                color: "#FFFFFF",
              }}
              className="w-6 h-6 rounded text-[11px] font-black flex items-center justify-center shrink-0"
            >
              {localTeam ? localTeam.seed : "-"}
            </span>
            <span
              style={{ color: localTeam ? "#FFFFFF" : "#777777" }}
              className="text-[15px] font-extrabold uppercase tracking-wide truncate"
            >
              {localText}
            </span>
          </div>
          {localWon && <Trophy className="w-4 h-4 shrink-0" style={{ color: "#FF1E1E" }} />}
        </div>

        <div
          style={{
            backgroundColor: visitWon ? "rgba(225, 6, 0, 0.16)" : "#0D0D0D",
            borderLeft: visitWon ? "3px solid #E10600" : "3px solid #2A2A2A",
          }}
          className="rounded-md px-3 py-2 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              style={{
                backgroundColor: visitTeam ? "#E10600" : "#222222",
                color: "#FFFFFF",
              }}
              className="w-6 h-6 rounded text-[11px] font-black flex items-center justify-center shrink-0"
            >
              {visitTeam ? visitTeam.seed : "-"}
            </span>
            <span
              style={{ color: visitTeam ? "#FFFFFF" : "#777777" }}
              className="text-[15px] font-extrabold uppercase tracking-wide truncate"
            >
              {visitText}
            </span>
          </div>
          {visitWon && <Trophy className="w-4 h-4 shrink-0" style={{ color: "#FF1E1E" }} />}
        </div>
      </div>

      {/* Bottom info: Score or Schedule */}
      <div
        style={{ borderTop: "1px solid #222222" }}
        className="mt-2.5 pt-2 flex items-center justify-between gap-2"
      >
        {scoreStr ? (
          <span
            style={{ color: "#FFFFFF" }}
            className="text-[13px] font-black tracking-widest uppercase"
          >
            FINAL: {scoreStr}
          </span>
        ) : (
          <span
            style={{ color: "#999999" }}
            className="text-[11px] font-bold tracking-wider uppercase truncate"
          >
            {schedStr}
          </span>
        )}
      </div>
    </div>
  );
}

function PosterCanvas({
  categoriaLabel,
  matches,
  teams,
  clubNombre,
  clubLogoUrl,
}: Omit<Props, "open" | "onOpenChange">) {
  const [masterLogoFailed, setMasterLogoFailed] = useState(false);
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const byNum = new Map(matches.map((m) => [m.numero_partido, m]));

  const masterLogoSrc = masterLogoFailed ? goodPadelLogo : "/assets/logo-master.png";

  return (
    <div
      style={{
        width: 1080,
        height: 1920,
        backgroundColor: "#0A0A0A",
        color: "#FFFFFF",
        fontFamily: "'Outfit', system-ui, -apple-system, sans-serif",
      }}
      className="relative overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Fondo con gradiente radial sutil y líneas geométricas deportivas rojas al 15% */}
      <div
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(225, 6, 0, 0.14) 0%, rgba(10, 10, 10, 0) 68%)",
        }}
        className="absolute inset-0 pointer-events-none"
      />
      <svg
        width="1080"
        height="1920"
        viewBox="0 0 1080 1920"
        className="absolute inset-0 pointer-events-none"
      >
        <line x1="-100" y1="320" x2="1180" y2="80" stroke="rgba(225,6,0,0.15)" strokeWidth="2" />
        <line x1="-100" y1="360" x2="1180" y2="120" stroke="rgba(225,6,0,0.08)" strokeWidth="1" />
        <line x1="-100" y1="1760" x2="1180" y2="1520" stroke="rgba(225,6,0,0.15)" strokeWidth="2" />
        <line x1="90" y1="0" x2="90" y2="1920" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
        <line x1="990" y1="0" x2="990" y2="1920" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
      </svg>

      {/* HEADER (Superior) */}
      <header className="relative z-10 px-12 pt-12 pb-6 flex flex-col items-center text-center">
        <div className="w-full flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <img
              src={masterLogoSrc}
              alt="Good Padel Master 2026"
              crossOrigin="anonymous"
              onError={() => setMasterLogoFailed(true)}
              className="h-24 w-24 object-contain rounded-xl bg-black/50 p-1.5 border border-[#222222]"
            />
            <div className="text-left">
              <div
                style={{ color: "#E10600" }}
                className="text-base font-black uppercase tracking-[0.28em]"
              >
                GOOD PADEL MASTER 2026
              </div>
              <div
                style={{ color: "#E5E5E5" }}
                className="text-sm font-bold uppercase tracking-[0.18em] mt-1"
              >
                3 AL 6 DE DICIEMBRE · SEDE OFICIAL
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {clubLogoUrl && (
              <img
                src={clubLogoUrl}
                alt={clubNombre || "Good Sports"}
                crossOrigin="anonymous"
                className="h-16 w-16 object-contain rounded-full border border-[#222222] bg-black p-1"
              />
            )}
            <img
              src={padelIdLogo}
              alt="Padel ID"
              crossOrigin="anonymous"
              className="h-16 w-16 object-cover rounded-xl border border-[#222222]"
            />
          </div>
        </div>

        {/* Título Principal */}
        <div
          style={{ color: "#E10600" }}
          className="text-2xl font-black uppercase tracking-[0.35em] mb-2"
        >
          MASTER FINAL
        </div>
        <h1
          style={{ color: "#FFFFFF" }}
          className="text-6xl font-black uppercase tracking-wider leading-none"
        >
          CATEGORÍA: {categoriaLabel.toUpperCase()}
        </h1>
        <div className="mt-4 flex items-center gap-3">
          <span style={{ backgroundColor: "#E10600" }} className="h-[3px] w-14 inline-block" />
          <span
            style={{ color: "#E5E5E5" }}
            className="text-lg font-extrabold uppercase tracking-[0.26em]"
          >
            CUADRO FINAL — DESDE CUARTOS
          </span>
          <span style={{ backgroundColor: "#E10600" }} className="h-[3px] w-14 inline-block" />
        </div>
      </header>

      {/* BRACKET DE COMPETICIÓN (Centro - 3 columnas conectadas de izquierda a derecha) */}
      <main className="relative z-10 flex-1 px-10 py-4 flex items-center justify-center">
        <div className="relative w-full h-[1180px]">
          {/* Líneas conectoras SVG en rojo #E10600, grosor 2px */}
          <svg
            width="1000"
            height="1180"
            viewBox="0 0 1000 1180"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* QF1 (y=170) & QF2 (y=440) -> SF1 (y=305) */}
            <path
              d="M 310 170 L 335 170 L 335 440 L 310 440 M 335 305 L 355 305"
              fill="none"
              stroke="#E10600"
              strokeWidth="2.5"
            />
            {/* QF3 (y=740) & QF4 (y=1010) -> SF2 (y=875) */}
            <path
              d="M 310 740 L 335 740 L 335 1010 L 310 1010 M 335 875 L 355 875"
              fill="none"
              stroke="#E10600"
              strokeWidth="2.5"
            />
            {/* SF1 (y=305) & SF2 (y=875) -> FINAL (y=590) */}
            <path
              d="M 650 305 L 675 305 L 675 875 L 650 875 M 675 590 L 695 590"
              fill="none"
              stroke="#E10600"
              strokeWidth="2.5"
            />
          </svg>

          {/* Encabezados de Columnas */}
          <div className="grid grid-cols-3 gap-10 mb-4">
            <div style={{ color: "#E10600" }} className="text-sm font-black uppercase tracking-[0.22em] text-center">
              CUARTOS DE FINAL
            </div>
            <div style={{ color: "#E10600" }} className="text-sm font-black uppercase tracking-[0.22em] text-center">
              SEMIFINALES
            </div>
            <div style={{ color: "#FF1E1E" }} className="text-sm font-black uppercase tracking-[0.22em] text-center">
              GRAN FINAL
            </div>
          </div>

          {/* 3 Columnas del Bracket */}
          <div className="grid grid-cols-3 gap-10 h-[1120px] items-stretch">
            {/* Columna 1: 4tos de Final */}
            <div className="flex flex-col justify-between py-2">
              <PlacaMatchCard match={byNum.get(1)} teamMap={teamMap} label="CUARTOS 1" />
              <PlacaMatchCard match={byNum.get(2)} teamMap={teamMap} label="CUARTOS 2" />
              <PlacaMatchCard match={byNum.get(3)} teamMap={teamMap} label="CUARTOS 3" />
              <PlacaMatchCard match={byNum.get(4)} teamMap={teamMap} label="CUARTOS 4" />
            </div>

            {/* Columna 2: Semifinales */}
            <div className="flex flex-col justify-around py-16">
              <PlacaMatchCard match={byNum.get(5)} teamMap={teamMap} label="SEMIFINAL 1" />
              <PlacaMatchCard match={byNum.get(6)} teamMap={teamMap} label="SEMIFINAL 2" />
            </div>

            {/* Columna 3: Final */}
            <div className="flex flex-col justify-center">
              <PlacaMatchCard match={byNum.get(7)} teamMap={teamMap} label="FINAL MASTER" isFinal />
            </div>
          </div>
        </div>
      </main>

      {/* FOOTER (Inferior) */}
      <footer
        style={{
          backgroundColor: "#000000",
          borderTop: "2px solid #E10600",
        }}
        className="relative z-10 px-12 py-8 flex items-center justify-between"
      >
        <div className="flex items-center gap-4">
          <span
            style={{ color: "#FFFFFF" }}
            className="text-2xl font-black uppercase tracking-[0.22em]"
          >
            {clubNombre?.toUpperCase() || "GOOD SPORTS"}
          </span>
          <span style={{ color: "#E10600" }} className="text-2xl font-black">
            ×
          </span>
          <span
            style={{ color: "#E5E5E5" }}
            className="text-xl font-extrabold uppercase tracking-[0.18em]"
          >
            PADEL ID
          </span>
        </div>

        <div className="text-right">
          <div
            style={{ color: "#E10600" }}
            className="text-xs font-black uppercase tracking-[0.22em]"
          >
            POWERED BY PADEL ID
          </div>
          <div
            style={{ color: "#999999" }}
            className="text-sm font-bold tracking-wider mt-1"
          >
            Sede Oficial • www.padelid.com • @padelid.ar
          </div>
        </div>
      </footer>
    </div>
  );
}

export function MasterLlavePlacaModal({
  open,
  onOpenChange,
  categoriaLabel,
  matches,
  teams,
  clubNombre = "GOOD SPORTS",
  clubLogoUrl,
}: Props) {
  const captureRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    if (!captureRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(captureRef.current, {
        quality: 1,
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: "#0A0A0A",
      });

      const safeCat = categoriaLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const link = document.createElement("a");
      link.download = `placa-master-2026-${safeCat}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Placa PNG descargada en alta resolución.");
    } catch (err) {
      console.error("Error exportando placa del Master:", err);
      toast.error("No se pudo generar la placa PNG. Intentá nuevamente.");
    } finally {
      setDownloading(false);
    }
  };

  // Escala visual dentro del modal (1080x1920 -> ~340x604)
  const previewScale = 0.31;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[94vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-red-600" />
            Placa Gráfica Master 2026 — {categoriaLabel}
          </DialogTitle>
          <DialogDescription>
            Formato Story / Afiche vertical 9:16 (1080×1920 px) con identidad Good Sports.
          </DialogDescription>
        </DialogHeader>

        {matches.length === 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            Aviso: Esta categoría aún no tiene llaves generadas; la placa mostrará los placeholders de Cuartos, Semis y Final.
          </div>
        )}

        {/* Previsualización escalada centrada */}
        <div className="flex justify-center py-2">
          <div
            style={{
              width: Math.round(1080 * previewScale),
              height: Math.round(1920 * previewScale),
            }}
            className="relative overflow-hidden rounded-xl border shadow-2xl bg-[#0A0A0A]"
          >
            <div
              style={{
                transform: `scale(${previewScale})`,
                transformOrigin: "top left",
              }}
            >
              <PosterCanvas
                categoriaLabel={categoriaLabel}
                matches={matches}
                teams={teams}
                clubNombre={clubNombre}
                clubLogoUrl={clubLogoUrl}
              />
            </div>
          </div>
        </div>

        {/* Nodo oculto a escala real 1080x1920 para captura limpia con html-to-image */}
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
            <PosterCanvas
              categoriaLabel={categoriaLabel}
              matches={matches}
              teams={teams}
              clubNombre={clubNombre}
              clubLogoUrl={clubLogoUrl}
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
