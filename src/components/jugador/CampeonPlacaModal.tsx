import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Award, Calendar, Download, Image as ImageIcon, Loader2, Share2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTransparentMasterLogo } from "@/components/master/MasterLlavePlacaModal";
import padelIdLogo from "@/assets/new-padel-id-logo.jpg";

export type PlayerFinalTitle = {
  id: string;
  origen: "torneo" | "master";
  tituloRol: "CAMPEÓN" | "SUBCAMPEÓN";
  torneoNombre: string;
  categoriaLabel: string;
  fechaLabel: string;
  parejaDestacada: string;
  parejaRival?: string | null;
  marcador?: string | null;
  clubNombre?: string;
  clubLogoUrl?: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titleItem: PlayerFinalTitle | null;
};

function CampeonPosterCanvas({
  item,
  cleanMasterLogo,
  masterLogoFailed,
}: {
  item: PlayerFinalTitle;
  cleanMasterLogo: string | null;
  masterLogoFailed: boolean;
}) {
  const isCampeon = item.tituloRol === "CAMPEÓN";
  const accentHex = isCampeon ? "#FFD700" : "#E5E7EB";
  const badgeBg = isCampeon
    ? "linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)"
    : "linear-gradient(135deg, #E5E7EB 0%, #9CA3AF 100%)";
  const glowColor = isCampeon ? "rgba(255, 215, 0, 0.24)" : "rgba(225, 6, 0, 0.22)";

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
      {/* Iluminación radial deportiva */}
      <div
        style={{
          background: `radial-gradient(ellipse 80% 45% at 50% 18%, ${glowColor} 0%, rgba(225, 6, 0, 0.12) 48%, rgba(7, 7, 9, 0) 80%)`,
        }}
        className="absolute inset-0 pointer-events-none"
      />
      <div
        style={{
          background:
            "radial-gradient(ellipse 70% 35% at 50% 88%, rgba(225, 6, 0, 0.14) 0%, rgba(7, 7, 9, 0) 75%)",
        }}
        className="absolute inset-0 pointer-events-none"
      />
      <div
        style={{
          backgroundImage:
            "repeating-linear-gradient(130deg, rgba(225, 6, 0, 0.045) 0px, rgba(225, 6, 0, 0.045) 1px, transparent 1px, transparent 52px)",
        }}
        className="absolute inset-0 pointer-events-none"
      />

      {/* HEADER: Club + Torneo + Fecha */}
      <div className="relative z-10 px-14 pt-16 flex flex-col items-center text-center">
        <div className="flex items-center justify-center gap-3.5 mb-5">
          {item.clubLogoUrl && (
            <img
              src={item.clubLogoUrl}
              alt={item.clubNombre || "Goodsports"}
              className="w-11 h-11 rounded-full object-cover border border-white/20"
              crossOrigin="anonymous"
            />
          )}
          <span
            style={{ color: "#E5E5E5" }}
            className="text-[19px] font-black uppercase tracking-[0.34em]"
          >
            {item.clubNombre || "GOODSPORTS"}
          </span>
        </div>

        {item.origen === "master" && !masterLogoFailed && cleanMasterLogo ? (
          <img
            src={cleanMasterLogo}
            alt="Good Padel Master 2026"
            style={{ height: 175, width: "auto" }}
            className="object-contain drop-shadow-[0_12px_30px_rgba(0,0,0,0.9)] mb-4"
          />
        ) : null}

        <h2
          style={{ color: "#FFFFFF" }}
          className="text-[34px] font-black uppercase tracking-[0.14em] leading-tight max-w-[880px] break-words"
        >
          {item.torneoNombre}
        </h2>

        {item.fechaLabel && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-1.5">
            <Calendar className="w-4 h-4" style={{ color: "#E10600" }} />
            <span
              style={{ color: "#D4D4D8" }}
              className="text-[16px] font-bold uppercase tracking-[0.18em]"
            >
              {item.fechaLabel}
            </span>
          </div>
        )}
      </div>

      {/* CENTRO: Trofeo + Badge CAMPEÓN/SUBCAMPEÓN + Categoría + Pareja */}
      <div className="relative z-10 px-12 flex flex-col items-center text-center">
        {/* Ícono Trofeo con halo */}
        <div
          style={{
            background: isCampeon
              ? "radial-gradient(circle, rgba(255,215,0,0.22) 0%, rgba(255,215,0,0.03) 70%)"
              : "radial-gradient(circle, rgba(225,6,0,0.22) 0%, rgba(225,6,0,0.03) 70%)",
            border: `2px solid ${isCampeon ? "rgba(255,215,0,0.45)" : "rgba(255,255,255,0.22)"}`,
          }}
          className="w-36 h-36 rounded-full flex items-center justify-center mb-8 shadow-2xl"
        >
          {isCampeon ? (
            <Trophy className="w-20 h-20" style={{ color: "#FFD700" }} />
          ) : (
            <Award className="w-20 h-20" style={{ color: "#E5E7EB" }} />
          )}
        </div>

        {/* Badge CAMPEÓN / SUBCAMPEÓN */}
        <div
          style={{
            background: badgeBg,
            color: "#09090B",
            boxShadow: isCampeon
              ? "0 14px 40px rgba(255, 215, 0, 0.35)"
              : "0 14px 40px rgba(255, 255, 255, 0.16)",
          }}
          className="rounded-full px-12 py-4 mb-6"
        >
          <span className="text-[52px] font-black uppercase tracking-[0.16em] leading-none">
            {item.tituloRol}
          </span>
        </div>

        {/* Categoría */}
        <div className="mb-10 flex items-center gap-3">
          <div style={{ backgroundColor: "#E10600" }} className="w-10 h-1 rounded-full" />
          <span
            style={{ color: accentHex }}
            className="text-[30px] font-black uppercase tracking-[0.2em]"
          >
            {item.categoriaLabel}
          </span>
          <div style={{ backgroundColor: "#E10600" }} className="w-10 h-1 rounded-full" />
        </div>

        {/* Tarjeta de Pareja Destacada */}
        <div
          style={{
            background:
              "linear-gradient(160deg, rgba(24,24,30,0.96) 0%, rgba(12,12,15,0.98) 100%)",
            border: `1.5px solid ${isCampeon ? "rgba(255,215,0,0.45)" : "rgba(225,6,0,0.45)"}`,
            boxShadow: "0 24px 60px rgba(0,0,0,0.65)",
          }}
          className="relative w-full max-w-[900px] rounded-[32px] px-10 py-12 overflow-hidden"
        >
          <div
            style={{
              background: isCampeon
                ? "linear-gradient(90deg, #E10600 0%, #FFD700 50%, #E10600 100%)"
                : "linear-gradient(90deg, #E10600 0%, #E5E7EB 50%, #E10600 100%)",
            }}
            className="absolute top-0 left-0 right-0 h-1.5"
          />

          <div
            style={{ color: "#A1A1AA" }}
            className="text-[16px] font-extrabold uppercase tracking-[0.28em] mb-4"
          >
            {isCampeon ? "PAREJA CAMPEONA" : "PAREJA FINALISTA"}
          </div>

          <div
            style={{ color: "#FFFFFF" }}
            className="text-[44px] font-black uppercase leading-[1.15] tracking-wide break-words"
          >
            {item.parejaDestacada}
          </div>

          {(item.parejaRival || item.marcador) && (
            <div
              style={{ borderTop: "1px solid rgba(255,255,255,0.10)" }}
              className="mt-8 pt-6 flex flex-col items-center gap-3"
            >
              {item.marcador && (
                <div
                  style={{
                    backgroundColor: "rgba(225, 6, 0, 0.16)",
                    border: "1px solid rgba(225, 6, 0, 0.5)",
                    color: "#FFFFFF",
                  }}
                  className="rounded-full px-7 py-2 text-[24px] font-black tracking-[0.16em]"
                >
                  FINAL: {item.marcador}
                </div>
              )}

              {item.parejaRival && (
                <div
                  style={{ color: "#A1A1AA" }}
                  className="text-[20px] font-bold tracking-wide max-w-[780px] break-words"
                >
                  vs {item.parejaRival}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* FOOTER */}
      <div
        style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}
        className="relative z-10 mx-14 py-7 flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <div style={{ backgroundColor: "#E10600" }} className="w-2.5 h-2.5 rounded-full" />
          <span
            style={{ color: "#D4D4D8" }}
            className="text-[16px] font-extrabold uppercase tracking-[0.22em]"
          >
            {item.clubNombre || "GOODSPORTS"} · PALMARÉS OFICIAL
          </span>
        </div>

        <div className="flex items-center gap-2.5 opacity-95">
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
            className="text-[16px] font-black tracking-[0.12em] uppercase"
          >
            PADEL ID
          </span>
        </div>
      </div>
    </div>
  );
}

export function CampeonPlacaModal({ open, onOpenChange, titleItem }: Props) {
  const [busyAction, setBusyAction] = useState<"download" | "share" | null>(null);
  const captureRef = useRef<HTMLDivElement>(null);
  const { cleanSrc: cleanMasterLogo, failed: masterLogoFailed } =
    useTransparentMasterLogo("/assets/logo-master.png");

  if (!titleItem) return null;

  const generateDataUrl = async () => {
    if (!captureRef.current) throw new Error("Vista de placa no disponible");
    return toPng(captureRef.current, {
      cacheBust: true,
      pixelRatio: 2,
      width: 1080,
      height: 1920,
      backgroundColor: "#070709",
    });
  };

  const triggerDownload = (dataUrl: string) => {
    const slug = `${titleItem.tituloRol.toLowerCase()}-${titleItem.categoriaLabel
      .toLowerCase()
      .replace(/\s+/g, "-")}`;
    const link = document.createElement("a");
    link.download = `placa-${slug}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownload = async () => {
    setBusyAction("download");
    try {
      const dataUrl = await generateDataUrl();
      triggerDownload(dataUrl);
      toast.success("Placa PNG descargada en alta resolución.");
    } catch (err) {
      console.error("Error generando placa de campeón:", err);
      toast.error("No se pudo generar la placa PNG.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    setBusyAction("share");
    try {
      const dataUrl = await generateDataUrl();
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `placa-${titleItem.tituloRol.toLowerCase()}.png`, {
        type: "image/png",
      });

      if (typeof navigator !== "undefined" && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${titleItem.tituloRol} — ${titleItem.categoriaLabel}`,
          text: `${titleItem.parejaDestacada} · ${titleItem.torneoNombre}`,
        });
      } else {
        triggerDownload(dataUrl);
        toast.success("Imagen descargada para compartir en tus redes.");
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        console.error("Error compartiendo placa:", err);
        toast.error("No se pudo compartir la placa.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const previewScale = 0.30;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[94vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-amber-500" />
            Placa de {titleItem.tituloRol} — {titleItem.categoriaLabel}
          </DialogTitle>
          <DialogDescription>
            Formato Story 9:16 (1080×1920 px) generado en tu dispositivo para Instagram y WhatsApp.
          </DialogDescription>
        </DialogHeader>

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
              <CampeonPosterCanvas
                item={titleItem}
                cleanMasterLogo={cleanMasterLogo}
                masterLogoFailed={masterLogoFailed}
              />
            </div>
          </div>
        </div>

        {/* Lienzo oculto a tamaño real para exportación */}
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
            <CampeonPosterCanvas
              item={titleItem}
              cleanMasterLogo={cleanMasterLogo}
              masterLogoFailed={masterLogoFailed}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleShare()}
            disabled={busyAction !== null}
            className="gap-2 font-bold"
          >
            {busyAction === "share" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
            Compartir
          </Button>
          <Button
            onClick={() => void handleDownload()}
            disabled={busyAction !== null}
            className="gap-2 font-bold bg-[#E10600] hover:bg-[#c20500] text-white"
          >
            {busyAction === "download" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generando...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" /> Descargar PNG
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
