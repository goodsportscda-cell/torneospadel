import { useEffect, useRef, useState } from "react";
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
  return sets.length > 0 ? sets.join(" · ") : null;
}

function formatScheduleText(match?: MasterMatchDB): string {
  if (!match) return "HORARIO A CONFIRMAR";
  const diaObj = MASTER_DIAS.find((d) => d.key === match.dia);
  const parts: string[] = [];
  if (diaObj) parts.push(diaObj.shortLabel.toUpperCase());
  if (match.hora) parts.push(`${match.hora} HS`);
  if (match.cancha) parts.push(`CANCHA ${match.cancha}`);
  return parts.length > 0 ? parts.join(" • ") : "HORARIO A CONFIRMAR";
}

function MasterLogoFallback() {
  return (
    <div className="relative flex flex-col items-center justify-center py-2 select-none" style={{ width: 340 }}>
      <div
        style={{
          color: "#E10600",
          fontSize: 64,
          lineHeight: 0.85,
          letterSpacing: "-0.02em",
        }}
        className="font-black uppercase w-full text-center"
      >
        GOOD
      </div>
      <div
        style={{
          color: "transparent",
          WebkitTextStroke: "2.5px #E10600",
          fontSize: 60,
          lineHeight: 0.9,
          letterSpacing: "0.02em",
        }}
        className="font-black uppercase w-full text-center"
      >
        PADEL
      </div>
      <div className="relative flex items-center justify-end w-full pr-3 -mt-6">
        <span
          style={{
            color: "#FFFFFF",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontStyle: "italic",
            fontSize: 52,
            transform: "rotate(-8deg)",
            textShadow: "0 4px 16px rgba(0,0,0,0.85)",
          }}
          className="absolute left-3 -top-5 font-bold"
        >
          Master
        </span>
        <span
          style={{
            color: "#FFFFFF",
            fontSize: 52,
            lineHeight: 0.9,
            letterSpacing: "0.04em",
          }}
          className="font-black"
        >
          2026
        </span>
      </div>
    </div>
  );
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
      {/* Etiqueta del partido en Amarillo #FFD700 */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span
          style={{ color: "#FFD700" }}
          className="text-[13px] font-black uppercase tracking-[0.14em]"
        >
          {label}
        </span>
        {isFinal && (
          <span
            style={{
              backgroundColor: "#E10600",
              color: "#FFD700",
              border: "1px solid #FFD700",
            }}
            className="px-2 py-0.5 rounded text-[11px] font-black uppercase tracking-widest flex items-center gap-1"
          >
            🏆 CAMPEÓN
          </span>
        )}
      </div>

      {/* Parejas */}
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
              style={{ color: localTeam ? "#FFFFFF" : "#888888" }}
              className="text-[14px] font-extrabold uppercase tracking-wide truncate"
            >
              {localText}
            </span>
          </div>
          {localWon && <Trophy className="w-4 h-4 shrink-0" style={{ color: "#FFD700" }} />}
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
              style={{ color: visitTeam ? "#FFFFFF" : "#888888" }}
              className="text-[14px] font-extrabold uppercase tracking-wide truncate"
            >
              {visitText}
            </span>
          </div>
          {visitWon && <Trophy className="w-4 h-4 shrink-0" style={{ color: "#FFD700" }} />}
        </div>
      </div>

      {/* Resultado o programación */}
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
            style={{ color: "#A3A3A3" }}
            className="text-[11px] font-bold tracking-wider uppercase truncate"
          >
            {schedStr}
          </span>
        )}
      </div>
    </div>
  );
}

export function useTransparentMasterLogo(src: string) {
  const [cleanSrc, setCleanSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          if (!cancelled) setCleanSrc(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          if (r < 60 && g < 60 && b < 60) {
            const maxC = Math.max(r, g, b);
            const redExcess = r - Math.max(g, b);

            if (redExcess > 18) {
              // Borde suavizado de letras rojas sobre fondo oscuro
              data[i + 3] = Math.min(255, Math.round((redExcess / 45) * 255));
            } else if (maxC <= 42) {
              // Fondo oscuro/gris neutro (#1e1e1e) -> 100% transparente
              data[i + 3] = 0;
            } else {
              // Suavizado progresivo en bordes blancos/grises (43..59)
              data[i + 3] = Math.round(((maxC - 42) / (60 - 42)) * 255);
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const dataUrl = canvas.toDataURL("image/png");
        if (!cancelled) setCleanSrc(dataUrl);
      } catch {
        if (!cancelled) setCleanSrc(src);
      }
    };
    img.onerror = () => {
      if (!cancelled) setFailed(true);
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  return { cleanSrc, failed };
}

function PosterCanvas({
  categoriaLabel,
  matches,
  teams,
  clubNombre,
  clubLogoUrl,
  cleanMasterLogo,
  masterLogoFailed,
}: Omit<Props, "open" | "onOpenChange"> & {
  cleanMasterLogo: string | null;
  masterLogoFailed: boolean;
}) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const byNum = new Map(matches.map((m) => [m.numero_partido, m]));

  const leftClubLogo = clubLogoUrl || goodPadelLogo;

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
      {/* Fondo con gradiente radial oscuro y líneas geométricas deportivas */}
      <div
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(225, 6, 0, 0.12) 0%, rgba(10, 10, 10, 0) 68%)",
        }}
        className="absolute inset-0 pointer-events-none"
      />
      <svg
        width="1080"
        height="1920"
        viewBox="0 0 1080 1920"
        className="absolute inset-0 pointer-events-none"
      >
        <line x1="-100" y1="360" x2="1180" y2="120" stroke="rgba(225,6,0,0.14)" strokeWidth="2" />
        <line x1="-100" y1="1760" x2="1180" y2="1520" stroke="rgba(225,6,0,0.14)" strokeWidth="2" />
        <line x1="80" y1="0" x2="80" y2="1920" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
        <line x1="1000" y1="0" x2="1000" y2="1920" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
      </svg>

      {/* HEADER */}
      <header className="relative z-10 px-12 pt-10 pb-4 flex flex-col items-center text-center">
        {/* Esquinas: Izquierda únicamente Good Sports | Derecha únicamente Padel ID */}
        <div className="w-full flex items-center justify-between mb-2">
          <img
            src={leftClubLogo}
            alt={clubNombre || "Good Sports"}
            crossOrigin="anonymous"
            className="h-20 w-20 object-contain rounded-full border border-[#262626] bg-black p-1"
          />
          <img
            src={padelIdLogo}
            alt="Padel ID"
            crossOrigin="anonymous"
            className="h-20 w-20 object-cover rounded-xl border border-[#262626]"
          />
        </div>

        {/* Centro superior: LOGO OFICIAL DEL MASTER (~340px con fondo limpio transparente + fallback tipográfico) */}
        <div className="flex items-center justify-center">
          {masterLogoFailed ? (
            <MasterLogoFallback />
          ) : cleanMasterLogo ? (
            <img
              src={cleanMasterLogo}
              alt="Good Padel Master 2026"
              crossOrigin="anonymous"
              style={{
                width: 340,
                height: "auto",
              }}
              className="object-contain"
            />
          ) : (
            <div style={{ width: 340, height: 220 }} />
          )}
        </div>

        {/* Sub-línea debajo del logo */}
        <div className="text-base font-extrabold uppercase tracking-[0.24em] mt-1">
          <span style={{ color: "#FFFFFF" }}>3 AL 6 DE DICIEMBRE</span>
          <span style={{ color: "#E10600" }} className="mx-2.5">•</span>
          <span style={{ color: "#E10600" }}>SEDE GOOD SPORTS</span>
        </div>

        {/* Título principal de categoría */}
        <h1
          style={{ color: "#FFFFFF" }}
          className="text-5xl font-black uppercase tracking-wider leading-tight mt-4"
        >
          CATEGORÍA: {categoriaLabel.toUpperCase()}
        </h1>

        {/* Línea descriptiva */}
        <div className="mt-3 flex items-center gap-3">
          <span style={{ backgroundColor: "#E10600" }} className="h-[3px] w-14 inline-block" />
          <span
            style={{ color: "#FFD700" }}
            className="text-base font-black uppercase tracking-[0.26em]"
          >
            CUADRO FINAL • DESDE CUARTOS
          </span>
          <span style={{ backgroundColor: "#E10600" }} className="h-[3px] w-14 inline-block" />
        </div>
      </header>

      {/* BRACKET DE COMPETICIÓN (Centro - 3 Columnas) */}
      <main className="relative z-10 flex-1 px-10 py-2 flex items-center justify-center">
        <div className="relative w-full h-[1080px]">
          {/* Conectores SVG rojos #E10600 de 2px continuos */}
          <svg
            width="1000"
            height="1080"
            viewBox="0 0 1000 1080"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* QF1 & QF2 -> SF1 */}
            <path
              d="M 310 165 L 335 165 L 335 415 L 310 415 M 335 290 L 355 290"
              fill="none"
              stroke="#E10600"
              strokeWidth="2"
            />
            {/* QF3 & QF4 -> SF2 */}
            <path
              d="M 310 685 L 335 685 L 335 935 L 310 935 M 335 810 L 355 810"
              fill="none"
              stroke="#E10600"
              strokeWidth="2"
            />
            {/* SF1 & SF2 -> FINAL */}
            <path
              d="M 650 290 L 675 290 L 675 810 L 650 810 M 675 550 L 695 550"
              fill="none"
              stroke="#E10600"
              strokeWidth="2"
            />
          </svg>

          {/* Encabezados de Columnas en Amarillo #FFD700 */}
          <div className="grid grid-cols-3 gap-10 mb-3">
            <div style={{ color: "#FFD700" }} className="text-sm font-black uppercase tracking-[0.22em] text-center">
              CUARTOS DE FINAL
            </div>
            <div style={{ color: "#FFD700" }} className="text-sm font-black uppercase tracking-[0.22em] text-center">
              SEMIFINALES
            </div>
            <div style={{ color: "#FFD700" }} className="text-sm font-black uppercase tracking-[0.22em] text-center">
              GRAN FINAL
            </div>
          </div>

          {/* 3 Columnas */}
          <div className="grid grid-cols-3 gap-10 h-[1020px] items-stretch">
            <div className="flex flex-col justify-between py-2">
              <PlacaMatchCard match={byNum.get(1)} teamMap={teamMap} label="CUARTOS 1" />
              <PlacaMatchCard match={byNum.get(2)} teamMap={teamMap} label="CUARTOS 2" />
              <PlacaMatchCard match={byNum.get(3)} teamMap={teamMap} label="CUARTOS 3" />
              <PlacaMatchCard match={byNum.get(4)} teamMap={teamMap} label="CUARTOS 4" />
            </div>

            <div className="flex flex-col justify-around py-14">
              <PlacaMatchCard match={byNum.get(5)} teamMap={teamMap} label="SEMIFINAL 1" />
              <PlacaMatchCard match={byNum.get(6)} teamMap={teamMap} label="SEMIFINAL 2" />
            </div>

            <div className="flex flex-col justify-center">
              <PlacaMatchCard match={byNum.get(7)} teamMap={teamMap} label="FINAL MASTER" isFinal />
            </div>
          </div>
        </div>
      </main>

      {/* PIE DE PLACA / ZÓCALO */}
      <footer
        style={{
          backgroundColor: "#000000",
          borderTop: "2px solid #E10600",
        }}
        className="relative z-10 px-12 py-8 flex items-center justify-between"
      >
        <div className="text-xl font-black uppercase tracking-[0.2em]">
          <span style={{ color: "#FFFFFF" }}>GOODSPORTS</span>
          <span style={{ color: "#E10600" }} className="mx-3">•</span>
          <span style={{ color: "#FFFFFF" }}>CARMEN DE ARECO</span>
        </div>

        <div
          style={{ color: "#E10600" }}
          className="text-base font-black uppercase tracking-[0.22em]"
        >
          POWERED BY <span style={{ color: "#FFFFFF" }}>PADEL ID</span>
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
  const { cleanSrc: cleanMasterLogo, failed: masterLogoFailed } = useTransparentMasterLogo(
    "/assets/logo-master.png"
  );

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
                cleanMasterLogo={cleanMasterLogo}
                masterLogoFailed={masterLogoFailed}
              />
            </div>
          </div>
        </div>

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
