import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Trophy,
  Settings,
  Save,
  Medal,
  Star,
  Eye,
  EyeOff,
  Globe,
  ExternalLink,
  ArrowUpCircle,
  Trash2,
  Share2,
  Check,
  Download,
  Loader2,
  Sparkles,
  Users,
  Ban,
  Award,
  RotateCcw,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  INSTANCIA_LABEL,
  type Instancia,
  recalcularTodosLosAscensos,
  calcularAscensosEncadenadosJugador,
  isAscenso,
  construirContextoAscensosYTorneos,
  aplicarReglasMaster,
  getCupoDefaultCategoria,
  isCategoriaSuma,
  getNumeroSumaCategoria,
  formatSumaModalidadLabel,
  actualizarMasterStatusJugador,
  TORNEOS_REQUERIDOS_MASTER,
  TORNEOS_TOTALES_ANIO,
  formatTorneosMasterBadge,
  normalizarFilasRankingConSincronizacion,
  fetchAllRankingRowsYear,
  calcularRankingTorneo,
  revertirRankingTorneo,
  guardarSnapshotRankingTorneo,
  auditarSincronizacionLlavesClub,
  isTorneoRankingRevertidoManual,
  GS_6TA_DAMAS_TORNEO_ID,
  GS_6TA_DAMAS_CAMPEON_INSCRIPCION_ID,
  GS_6TA_DAMAS_CAMPEONAS_JUGADOR_IDS,
  type TorneoSincronizacionAuditItem,
  type MasterStatus,
} from "@/lib/ranking";
import { type RankingRowUnified } from "@/hooks/useClubRanking";
import { MasterPlacaModal, type PlacaJugadorItem } from "@/components/ranking/MasterPlacaModal";
import { fetchClubActiveSeason, SEASON_2026 } from "@/lib/seasonService";
import { useAuth } from "@/hooks/useAuth";
import { useClubBrand } from "@/hooks/useClubBrand";
import padelIdLogo from "@/assets/new-padel-id-logo.jpg";

// Convierte una imagen importada a dataURL para incrustarla en el PDF
const loadImageAsDataURL = (src: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("No canvas ctx"));
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = reject;
    img.src = src;
  });

type DetalleTorneo = {
  torneo_id: string;
  torneo_nombre: string;
  fecha: string;
  numero_fecha: number | null;
  instancia: Instancia;
  puntos: number;
  multiplicador: number;
  puntos_base: number;
  ranking_publicado?: boolean | null;
};

type TorneoVisibilidadItem = {
  id: string;
  nombre: string;
  fecha_inicio: string;
  numero_fecha: number | null;
  categoria_id: string | null;
  categoria_nombre: string;
  genero: string | null;
  estado: string;
  ranking_publicado: boolean;
  jugadores_count: number;
};

type Ascenso = {
  id: string;
  jugador_id: string;
  categoria_origen_id: string;
  categoria_destino_id: string;
  puntos_origen: number;
  puntos_transferidos: number;
  anio: number;
  fecha: string;
  notas: string | null;
};

type Categoria = { id: string; nombre: string; genero: string; orden?: number | null };

const GENEROS = [
  { value: "todos", label: "Todos" },
  { value: "caballeros", label: "Caballeros" },
  { value: "damas", label: "Damas" },
  { value: "mixto", label: "Mixto" },
];

export default function Ranking() {
  const { clubId } = useAuth();
  const clubBrand = useClubBrand();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RankingRowUnified[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [aniosDisp, setAniosDisp] = useState<number[]>([]);
  const [cuposMaster, setCuposMaster] = useState<Record<string, number>>({});
  const [activeSeason, setActiveSeason] = useState<number>(new Date().getFullYear());

  const [filtroAnio, setFiltroAnio] = useState<number>(new Date().getFullYear());
  const [filtroCategoria, setFiltroCategoria] = useState<string>("todas");
  const [filtroTorneo, setFiltroTorneo] = useState<string>("todos");
  const [filtroGenero, setFiltroGenero] = useState<string>("todos");
  const [vistaModo, setVistaModo] = useState<"general" | "master">("general");
  const [busqueda, setBusqueda] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [placaOpen, setPlacaOpen] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const [torneosVisibilidad, setTorneosVisibilidad] = useState<TorneoVisibilidadItem[]>([]);
  const [visibilidadOpen, setVisibilidadOpen] = useState(false);
  const [updatingVisibilidad, setUpdatingVisibilidad] = useState(false);

  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [loadingSyncAudit, setLoadingSyncAudit] = useState(false);
  const [syncAuditItems, setSyncAuditItems] = useState<TorneoSincronizacionAuditItem[]>([]);
  const [processingSyncTorneoId, setProcessingSyncTorneoId] = useState<string | null>(null);

  const cargarAuditoriaSincronizacion = async () => {
    if (!clubId) return;
    setLoadingSyncAudit(true);
    try {
      const items = await auditarSincronizacionLlavesClub(clubId, filtroAnio);
      setSyncAuditItems(items);
    } finally {
      setLoadingSyncAudit(false);
    }
  };

  const handleAbrirSyncModal = () => {
    setSyncModalOpen(true);
    cargarAuditoriaSincronizacion();
  };

  const handleSincronizarTorneoConLlave = async (torneoId: string, torneoNombre: string) => {
    setProcessingSyncTorneoId(torneoId);
    try {
      const res = await calcularRankingTorneo(torneoId);
      if (!res.ok) {
        toast.error("Error al sincronizar: " + (res.error || "Desconocido"));
        return;
      }
      toast.success(`Puntos de "${torneoNombre}" sincronizados con la llave (respaldo guardado para revertir).`);
      await Promise.all([cargarRanking(), cargarAuditoriaSincronizacion()]);
    } finally {
      setProcessingSyncTorneoId(null);
    }
  };

  const handleRevertirTorneoRanking = async (torneoId: string, torneoNombre: string) => {
    setProcessingSyncTorneoId(torneoId);
    try {
      const res = await revertirRankingTorneo(torneoId);
      if (!res.ok) {
        toast.error("No se pudo revertir: " + (res.error || "Desconocido"));
        return;
      }
      toast.success(`Se revirtieron los puntos de "${torneoNombre}" a su estado anterior.`);
      await Promise.all([cargarRanking(), cargarAuditoriaSincronizacion()]);
    } finally {
      setProcessingSyncTorneoId(null);
    }
  };

  const handleRevertirTodasLasSincronizaciones = async () => {
    const revertibles = syncAuditItems.filter(
      (item) => item.tiene_snapshot_reversible && !item.esta_revertido_manual
    );
    if (revertibles.length === 0) {
      toast.info("No hay correcciones activas para revertir.");
      return;
    }
    setProcessingSyncTorneoId("ALL");
    try {
      let okCount = 0;
      for (const item of revertibles) {
        const res = await revertirRankingTorneo(item.torneo_id);
        if (res.ok) okCount++;
      }
      toast.success(`Se revirtieron ${okCount} torneo(s) a su estado anterior.`);
      await Promise.all([cargarRanking(), cargarAuditoriaSincronizacion()]);
    } finally {
      setProcessingSyncTorneoId(null);
    }
  };

  const obtenerUrlRankingPublico = async (): Promise<string | null> => {
    if (!clubId) {
      toast.error("Elegí un club antes de ver o compartir el ranking.");
      return null;
    }
    const { data: club, error } = await supabase
      .from("clubes")
      .select("id, slug")
      .eq("id", clubId)
      .maybeSingle();
    if (error || !club) {
      toast.error("No se pudo identificar el club para el ranking público.");
      return null;
    }
    const params = new URLSearchParams();
    params.set("club_id", club.id);
    if (filtroAnio !== new Date().getFullYear()) {
      params.set("anio", String(filtroAnio));
    }
    if (!esFiltroTorneoSuma && filtroCategoria !== "todas") {
      params.set("categoria", filtroCategoria);
    }
    if (filtroTorneo !== "todos") {
      params.set("torneo", filtroTorneo);
    }
    if (filtroGenero !== "todos") {
      params.set("genero", filtroGenero);
    }
    if (vistaModo === "master") {
      params.set("vista", "master");
    }
    const queryString = params.toString();
    const ruta = `/c/${club.slug}/ranking-publico`;
    return `${window.location.origin}${ruta}${queryString ? "?" + queryString : ""}`;
  };

  const copiarEnlacePublico = async () => {
    const url = await obtenerUrlRankingPublico();
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiado(true);
    toast.success("¡Enlace del ranking público copiado! Listo para compartir en WhatsApp.");
    setTimeout(() => setCopiado(false), 2000);
  };

  const abrirVistaPublica = async () => {
    const url = await obtenerUrlRankingPublico();
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const [exportingMaster, setExportingMaster] = useState(false);

  const exportarPDFMaster = async () => {
    if (!clubId) return;
    setExportingMaster(true);
    try {
      const [{ data: allCats }, { data: cupos }, { data: ascData }, { data: allPlayerCatsData }] =
        await Promise.all([
          supabase
            .from("categorias")
            .select("id, nombre, genero, orden")
            .eq("activa", true)
            .eq("club_id", clubId)
            .order("orden"),
          supabase.from("cupos_master").select("categoria_id, cupos"),
          supabase
            .from("ascensos")
            .select("jugador_id, categoria_origen_id, categoria_destino_id, created_at, fecha")
            .eq("anio", filtroAnio),
          (supabase as any)
            .from("jugador_categorias_publicas")
            .select("jugador_id, categoria_id, categoria_nombre, genero")
            .eq("club_id", clubId),
        ]);

      const cuposMap = new Map<string, number>();
      (cupos ?? []).forEach((c: { categoria_id: string; cupos: number }) =>
        cuposMap.set(c.categoria_id, c.cupos)
      );

      const masterCats = (allCats ?? []) as Categoria[];
      const catIds = masterCats.map((c) => c.id);

      const rankingAll = await fetchAllRankingRowsYear(filtroAnio, catIds);

      const {
        ascendidosDesde,
        coincideFilaConCategoria,
        obtenerMetricasMasterJugador,
      } = construirContextoAscensosYTorneos({
        categorias: masterCats,
        ascensos: (ascData ?? []) as any[],
        rankingRows: rankingAll,
        jugadorCategorias: (allPlayerCatsData ?? []) as any[],
      });

      type ClasificadoRowData = {
        jugador_id: string;
        apellido: string;
        nombre: string;
        club: string | null;
        puntos: number;
        torneos_jugados: number;
        torneos_en_categoria?: number;
        torneos_categoria_superior?: number;
      };

      type CatMasterData = {
        categoria: Categoria;
        cupos: number;
        clasificados: ClasificadoRowData[];
      };

      // Obtener datos de jugadores involucrados
      const allJugIds = Array.from(new Set(rankingAll.map((r) => r.jugador_id)));
      const jugMap = new Map<string, { id: string; nombre: string; apellido: string; club: string | null }>();
      for (let i = 0; i < allJugIds.length; i += 100) {
        const chunk = allJugIds.slice(i, i + 100);
        const { data: jugData } = await supabase
          .from("jugadores_publicos" as any)
          .select("id, nombre, apellido, club")
          .in("id", chunk);
        (jugData ?? []).forEach((j: any) => jugMap.set(j.id, j));
      }

      const masterData: CatMasterData[] = [];

      for (const cat of masterCats) {
        const defCupo = getCupoDefaultCategoria(cat.nombre);
        const cuposCount = cuposMap.get(cat.id) ?? defCupo;

        const catRows = rankingAll.filter((r) => coincideFilaConCategoria(r, cat.id));
        const ascendidosCat = ascendidosDesde.get(cat.id) ?? new Set<string>();

        const puntosMap = new Map<string, { ptsTorneos: number; ptsAscenso: number }>();
        catRows.forEach((r) => {
          const rowAscendidos = r.categoria_id ? ascendidosDesde.get(r.categoria_id) : undefined;
          if (ascendidosCat.has(r.jugador_id) || (rowAscendidos && rowAscendidos.has(r.jugador_id))) return;
          const cur = puntosMap.get(r.jugador_id) ?? { ptsTorneos: 0, ptsAscenso: 0 };
          if (isAscenso(r.instancia)) {
            cur.ptsAscenso = Math.max(cur.ptsAscenso, r.puntos);
          } else {
            cur.ptsTorneos += r.puntos;
          }
          puntosMap.set(r.jugador_id, cur);
        });

        const candidatos = Array.from(puntosMap.entries())
          .map(([jId, ptsObj]) => {
            const j = jugMap.get(jId);
            const m = obtenerMetricasMasterJugador(jId, cat.id);
            return {
              jugador_id: jId,
              apellido: j?.apellido ?? "?",
              nombre: j?.nombre ?? "?",
              club: j?.club ?? null,
              puntos: ptsObj.ptsTorneos + ptsObj.ptsAscenso,
              torneos_jugados: m.torneos_jugados,
              torneos_en_categoria: m.torneos_en_categoria,
              torneos_categoria_superior: m.torneos_categoria_superior,
              master_status: m.master_status,
            };
          })
          .sort((a, b) => b.puntos - a.puntos);

        const evaluados = aplicarReglasMaster(candidatos, cuposCount);
        const clasificados = evaluados.filter((e) => e.clasifica_master);

        if (clasificados.length > 0) {
          masterData.push({
            categoria: cat,
            cupos: cuposCount,
            clasificados,
          });
        }
      }

      const totalClasificados = masterData.reduce((acc, d) => acc + d.clasificados.length, 0);
      if (totalClasificados === 0) {
        toast.error(
          "No hay clasificados elegibles (mín. 4 torneos) para el año seleccionado."
        );
        return;
      }

      const jspdfMod = await import("jspdf");
      const jsPDF = jspdfMod.jsPDF;

      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const marginX = 12;
      const marginTop = 14;
      const headerOffset = 22;
      const marginBottom = 16;
      const colGap = 6;
      const colW = (pageW - marginX * 2 - colGap) / 2;
      const rowH = 5.2;
      const headerH = 9;

      let logoData: string | null = null;
      try {
        logoData = await loadImageAsDataURL(clubBrand.logoUrl ?? padelIdLogo);
      } catch (err) {
        console.warn("No se pudo cargar el logo", err);
      }

      const drawHeaderFooter = () => {
        if (logoData) {
          const logoH = 14;
          const logoW = 14;
          pdf.addImage(logoData, "PNG", marginX, marginTop - 4, logoW, logoH);
        }

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(15);
        pdf.setTextColor(0);
        pdf.text(`Clasificados al Master ${filtroAnio}`, pageW / 2, marginTop + 2, {
          align: "center",
        });
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.5);
        pdf.setTextColor(120);
        pdf.text(
          `Generado el ${new Date().toLocaleDateString("es-AR")} · ${totalClasificados} clasificados elegibles (4+ torneos) en ${masterData.length} categorías`,
          pageW / 2,
          marginTop + 7,
          { align: "center" }
        );
        pdf.setTextColor(0);

        pdf.setDrawColor(220);
        pdf.setLineWidth(0.3);
        pdf.line(marginX, marginTop + 11, pageW - marginX, marginTop + 11);

        const footerY = pageH - 8;
        pdf.setDrawColor(230);
        pdf.line(marginX, footerY - 5, pageW - marginX, footerY - 5);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8.5);
        pdf.setTextColor(227, 6, 19);
        pdf.text(clubBrand.nombre.toUpperCase(), marginX, footerY);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(120);
        pdf.text("Padel ID · Torneos y rankings", pageW / 2, footerY, { align: "center" });
        const pageNum = pdf.getCurrentPageInfo().pageNumber;
        const totalPages = pdf.getNumberOfPages();
        pdf.text(`Página ${pageNum} de ${totalPages}`, pageW - marginX, footerY, {
          align: "right",
        });
        pdf.setTextColor(0);
      };

      let col = 0;
      const startY = marginTop + headerOffset - 8;
      const colY = [startY, startY];

      const labelGenero = (g: string) =>
        g === "caballeros" ? "Caballeros" : g === "damas" ? "Damas" : "Mixto";

      const drawCategoria = (d: CatMasterData) => {
        const titulo = `${labelGenero(d.categoria.genero)} — ${d.categoria.nombre}`;
        const filas = d.clasificados.length;
        const altoCard = headerH + (filas === 0 ? 8 : filas * rowH) + 6;

        if (colY[col] + altoCard > pageH - marginBottom) {
          col += 1;
          if (col > 1) {
            pdf.addPage();
            col = 0;
            colY[0] = startY;
            colY[1] = startY;
          }
        }

        const x = marginX + col * (colW + colGap);
        const y = colY[col];

        pdf.setDrawColor(220);
        pdf.setLineWidth(0.2);
        pdf.roundedRect(x, y, colW, altoCard, 1.5, 1.5);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.text(titulo, x + 3, y + 6);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(120);
        const cuposText = `${filas}/${d.cupos}`;
        pdf.text(cuposText, x + colW - 3, y + 6, { align: "right" });
        pdf.setTextColor(0);

        pdf.setDrawColor(230);
        pdf.line(x + 3, y + headerH - 1, x + colW - 3, y + headerH - 1);

        if (filas === 0) {
          pdf.setFont("helvetica", "italic");
          pdf.setFontSize(8);
          pdf.setTextColor(140);
          pdf.text("Sin clasificados aún.", x + 3, y + headerH + 4);
          pdf.setTextColor(0);
        } else {
          pdf.setFontSize(8.5);
          d.clasificados.forEach((c, idx) => {
            const ry = y + headerH + 3 + idx * rowH;
            pdf.setFont("helvetica", "normal");
            pdf.setTextColor(140);
            pdf.text(`${idx + 1}.`, x + 3, ry, { align: "left" });
            pdf.setTextColor(0);
            pdf.setFont("helvetica", "bold");
            const nombre = `${c.apellido}, ${c.nombre} (${formatTorneosMasterBadge(c)})`;
            const maxNombreW = colW - 18;
            const nombreFit = pdf.splitTextToSize(nombre, maxNombreW)[0];
            pdf.text(nombreFit, x + 8, ry);
            pdf.setFont("helvetica", "bold");
            pdf.text(String(c.puntos), x + colW - 3, ry, { align: "right" });
          });
        }

        colY[col] += altoCard + 4;
      };

      masterData.forEach(drawCategoria);

      const totalPages = pdf.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        drawHeaderFooter();
      }

      pdf.save(`Master-${filtroAnio}.pdf`);
      toast.success("PDF del Master descargado correctamente");
    } catch (e) {
      console.error(e);
      toast.error("Error al generar el PDF del Master");
    } finally {
      setExportingMaster(false);
    }
  };

  const [puntosCfg, setPuntosCfg] = useState<
    { instancia: Instancia; puntos: number; orden: number }[]
  >([]);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);

  const [cupoOpen, setCupoOpen] = useState(false);
  const [cupoEdit, setCupoEdit] = useState<string>("");

  const [detalleOpen, setDetalleOpen] = useState(false);
  const [detalleJugador, setDetalleJugador] = useState<RankingRowUnified | null>(null);
  const [detalleData, setDetalleData] = useState<DetalleTorneo[]>([]);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [detalleAscensoNotas, setDetalleAscensoNotas] = useState<string | null>(null);

  // Ascensos
  const [ascensoOpen, setAscensoOpen] = useState(false);
  const [ascensoJugadorBusqueda, setAscensoJugadorBusqueda] = useState("");
  const [ascensoJugadores, setAscensoJugadores] = useState<
    {
      id: string;
      nombre: string;
      apellido: string;
      categoria_id: string | null;
      cat_nombre?: string;
    }[]
  >([]);
  const [ascensoJugadorId, setAscensoJugadorId] = useState<string>("");
  const [ascensoCatOrigen, setAscensoCatOrigen] = useState<string>("");
  const [ascensoCatDestino, setAscensoCatDestino] = useState<string>("");
  const [ascensoPuntosOrigen, setAscensoPuntosOrigen] = useState<number>(0);
  const [ascensoNotas, setAscensoNotas] = useState("");
  const [savingAscenso, setSavingAscenso] = useState(false);
  const [ascensosList, setAscensosList] = useState<
    (Ascenso & { jugador_nombre?: string; jugador_apellido?: string })[]
  >([]);

  const cargarTodo = async () => {
    if (!clubId) return;
    setLoading(true);
    const [{ data: cats }, { data: cfg }, { data: anios }, { data: cupos }, clubSeason] =
      await Promise.all([
        supabase
          .from("categorias")
          .select("id, nombre, genero, orden")
          .eq("activa", true)
          .eq("club_id", clubId),
        (supabase as any)
          .from("puntos_ranking")
          .select("instancia, puntos, orden")
          .eq("club_id", clubId)
          .order("orden"),
        supabase.from("ranking_jugadores").select("anio"),
        supabase.from("cupos_master").select("categoria_id, cupos"),
        fetchClubActiveSeason(clubId),
      ]);

    let loadedCats = (cats ?? []) as Categoria[];

    const expectedCats = [
      { nombre: "1ra", genero: "caballeros", orden: 1 },
      { nombre: "2da", genero: "caballeros", orden: 2 },
      { nombre: "3ra", genero: "caballeros", orden: 3 },
      { nombre: "4ta", genero: "caballeros", orden: 4 },
      { nombre: "5ta", genero: "caballeros", orden: 5 },
      { nombre: "6ta", genero: "caballeros", orden: 6 },
      { nombre: "7ma", genero: "caballeros", orden: 7 },
      { nombre: "8va", genero: "caballeros", orden: 8 },
      { nombre: "Suma 6", genero: "caballeros", orden: 9 },
      { nombre: "Suma 7", genero: "caballeros", orden: 10 },
      { nombre: "Suma 8", genero: "caballeros", orden: 11 },
      { nombre: "1ra", genero: "damas", orden: 12 },
      { nombre: "2da", genero: "damas", orden: 13 },
      { nombre: "3ra", genero: "damas", orden: 14 },
      { nombre: "4ta", genero: "damas", orden: 15 },
      { nombre: "5ta", genero: "damas", orden: 16 },
      { nombre: "6ta", genero: "damas", orden: 17 },
      { nombre: "7ma", genero: "damas", orden: 18 },
      { nombre: "8va", genero: "damas", orden: 19 },
      { nombre: "Suma 6", genero: "damas", orden: 20 },
      { nombre: "Suma 7", genero: "damas", orden: 21 },
      { nombre: "Suma 8", genero: "damas", orden: 22 },
    ];

    const categoriesToInsert = [];
    const categoriesToUpdate = [];

    for (const ec of expectedCats) {
      const existing = loadedCats.find(
        (lc) =>
          lc.nombre.toLowerCase() === ec.nombre.toLowerCase() && lc.genero === ec.genero
      );
      if (!existing) {
        categoriesToInsert.push({ ...ec, club_id: clubId });
      } else if (existing.orden !== ec.orden) {
        categoriesToUpdate.push({ id: existing.id, orden: ec.orden });
      }
    }

    if (categoriesToInsert.length > 0) {
      const { data: inserted } = await (supabase as any)
        .from("categorias")
        .insert(categoriesToInsert)
        .select("id, nombre, genero, orden");
      if (inserted) {
        loadedCats = [...loadedCats, ...inserted];
      }
    }

    for (const item of categoriesToUpdate) {
      await (supabase as any)
        .from("categorias")
        .update({ orden: item.orden })
        .eq("id", item.id);

      const idx = loadedCats.findIndex((lc) => lc.id === item.id);
      if (idx !== -1) {
        loadedCats[idx].orden = item.orden;
      }
    }

    loadedCats.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));

    setCategorias(loadedCats);
    setPuntosCfg(
      (cfg ?? []) as { instancia: Instancia; puntos: number; orden: number }[]
    );
    const anioSet = new Set<number>([clubSeason, SEASON_2026]);
    (anios ?? []).forEach((a: { anio: number }) => anioSet.add(a.anio));
    anioSet.add(new Date().getFullYear());
    setActiveSeason(clubSeason);
    if (!searchParams.get("anio")) {
      setFiltroAnio(clubSeason);
    }
    setAniosDisp(Array.from(anioSet).sort((a, b) => b - a));
    const cuposMap: Record<string, number> = {};
    (cupos ?? []).forEach((c: { categoria_id: string; cupos: number }) => {
      cuposMap[c.categoria_id] = c.cupos;
    });
    setCuposMaster(cuposMap);
    setLoading(false);
  };

  const esFiltroTorneoSuma = useMemo(() => {
    if (filtroTorneo.startsWith("modalidad:") && filtroTorneo.toLowerCase().includes("suma")) {
      return true;
    }
    if (filtroTorneo.startsWith("torneo:")) {
      const tId = filtroTorneo.slice("torneo:".length);
      const tObj = torneosVisibilidad.find((t) => t.id === tId);
      if (tObj && isCategoriaSuma(tObj.categoria_nombre)) return true;
    }
    if (filtroTorneo.startsWith("cat_torneo:")) {
      const cId = filtroTorneo.slice("cat_torneo:".length);
      const cat = categorias.find((c) => c.id === cId);
      if (cat && isCategoriaSuma(cat.nombre)) return true;
    }
    return false;
  }, [filtroTorneo, torneosVisibilidad, categorias]);

  // Si se activa una modalidad Suma en Torneo / Modalidad, Categoría del jugador pasa automáticamente a "todas"
  useEffect(() => {
    if (esFiltroTorneoSuma && filtroCategoria !== "todas") {
      setFiltroCategoria("todas");
    }
  }, [esFiltroTorneoSuma, filtroCategoria]);

  // Cupos al Master en la categoría o modalidad filtrada (si aplica)
  const categoriaSeleccionada = useMemo(() => {
    if (!esFiltroTorneoSuma && filtroCategoria !== "todas") {
      return categorias.find((c) => c.id === filtroCategoria) ?? null;
    }
    if (filtroTorneo && filtroTorneo !== "todos") {
      if (filtroTorneo.startsWith("modalidad:")) {
        const modKey = filtroTorneo.slice("modalidad:".length).toLowerCase().trim();
        const catIdsConTorneos = new Set(
          torneosVisibilidad.map((t) => t.categoria_id).filter(Boolean) as string[]
        );
        const candidates = categorias.filter(
          (c) =>
            c.nombre.toLowerCase().includes(modKey) &&
            (filtroGenero === "todos" || c.genero === filtroGenero)
        );
        return (
          candidates.find((c) => catIdsConTorneos.has(c.id)) ??
          candidates[0] ??
          categorias.find((c) => c.nombre.toLowerCase().includes(modKey)) ??
          null
        );
      }
      if (filtroTorneo.startsWith("cat_torneo:")) {
        const cId = filtroTorneo.slice("cat_torneo:".length);
        return categorias.find((c) => c.id === cId) ?? null;
      }
      if (filtroTorneo.startsWith("torneo:")) {
        const tId = filtroTorneo.slice("torneo:".length);
        const tObj = torneosVisibilidad.find((t) => t.id === tId);
        if (tObj?.categoria_id) {
          return categorias.find((c) => c.id === tObj.categoria_id) ?? null;
        }
      }
    }
    if (filtroCategoria !== "todas") {
      return categorias.find((c) => c.id === filtroCategoria) ?? null;
    }
    return null;
  }, [categorias, filtroCategoria, filtroTorneo, filtroGenero, torneosVisibilidad, esFiltroTorneoSuma]);

  const esSuma8 = useMemo(
    () => isCategoriaSuma(categoriaSeleccionada?.nombre) || esFiltroTorneoSuma,
    [categoriaSeleccionada, esFiltroTorneoSuma]
  );

  const sumaLabelActiva = useMemo(() => {
    if (filtroTorneo.startsWith("modalidad:")) {
      return formatSumaModalidadLabel(filtroTorneo.slice("modalidad:".length));
    }
    if (categoriaSeleccionada?.nombre && isCategoriaSuma(categoriaSeleccionada.nombre)) {
      return formatSumaModalidadLabel(categoriaSeleccionada.nombre);
    }
    return "Suma 7";
  }, [filtroTorneo, categoriaSeleccionada]);

  const numeroSumaActivo = useMemo(
    () => getNumeroSumaCategoria(sumaLabelActiva) ?? 7,
    [sumaLabelActiva]
  );

  const nombreCategoriaPlaca = useMemo(() => {
    if (esSuma8) return sumaLabelActiva;
    return categoriaSeleccionada?.nombre ?? "Categoría";
  }, [esSuma8, sumaLabelActiva, categoriaSeleccionada]);

  const cupoActual = useMemo(() => {
    if (esSuma8) {
      if (categoriaSeleccionada && cuposMaster[categoriaSeleccionada.id]) {
        return Math.min(cuposMaster[categoriaSeleccionada.id], 8);
      }
      return 8;
    }
    if (!categoriaSeleccionada) return null;
    const def = getCupoDefaultCategoria(categoriaSeleccionada.nombre);
    return cuposMaster[categoriaSeleccionada.id] ?? def;
  }, [categoriaSeleccionada, cuposMaster, esSuma8]);

  const cargarRanking = async () => {
    if (!clubId) return;
    const [{ data: clubCategories }, { data: clubTournaments }] = await Promise.all([
      supabase.from("categorias").select("id, nombre, genero").eq("club_id", clubId),
      supabase
        .from("torneos")
        .select(
          "id, nombre, fecha_inicio, numero_fecha, categoria_id, genero, estado, ranking_publicado, tipo, notas"
        )
        .eq("club_id", clubId),
    ]);
    const categoriasClub = (clubCategories ?? []) as Categoria[];
    const catById = new Map(categoriasClub.map((c) => [c.id, c]));
    const categoryIds = new Set(categoriasClub.map((category) => category.id));
    const tournamentIds = new Set(
      (clubTournaments ?? []).map((tournament) => tournament.id)
    );
    const torneosNotasMap = new Map<string, string | null>(
      ((clubTournaments ?? []) as any[]).map((t) => [t.id, t.notas ?? null])
    );

    // Traemos todas las filas del año para poder contar torneos de categoría origen en ascensos
    let rankingData: any[] = [];
    let isFetchingRanking = true;
    let rankingOffset = 0;
    const step = 1000;
    let includeMasterStatus = true;

    while (isFetchingRanking) {
      const cols = includeMasterStatus
        ? "jugador_id, puntos, torneo_id, inscripcion_id, categoria_id, genero, anio, instancia, master_status"
        : "jugador_id, puntos, torneo_id, inscripcion_id, categoria_id, genero, anio, instancia";

      const { data, error } = await (supabase as any)
        .from("ranking_jugadores")
        .select(cols)
        .eq("anio", filtroAnio)
        .order("id")
        .range(rankingOffset, rankingOffset + step - 1);

      if (error) {
        if (includeMasterStatus && String(error.message || "").includes("master_status")) {
          includeMasterStatus = false;
          continue;
        }
        toast.error("Error cargando ranking");
        return;
      }

      if (data && data.length > 0) {
        rankingData = rankingData.concat(data);
      }

      if (!data || data.length < step) {
        isFetchingRanking = false;
      } else {
        rankingOffset += step;
      }
    }

    // Si el Grand Slam 6ta Damas pertenece a este club, no está revertido manualmente y en la BD aún figura como subcampeon (400 pts),
    // guardamos el snapshot previo (400 pts) y persistimos la sincronización (campeon, 600 pts) en la BD automáticamente.
    if (
      tournamentIds.has(GS_6TA_DAMAS_TORNEO_ID) &&
      !isTorneoRankingRevertidoManual(
        GS_6TA_DAMAS_TORNEO_ID,
        torneosNotasMap.get(GS_6TA_DAMAS_TORNEO_ID)
      )
    ) {
      const needsDbSync = rankingData.some(
        (r) =>
          r.torneo_id === GS_6TA_DAMAS_TORNEO_ID &&
          (r.inscripcion_id === GS_6TA_DAMAS_CAMPEON_INSCRIPCION_ID ||
            GS_6TA_DAMAS_CAMPEONAS_JUGADOR_IDS.has(r.jugador_id)) &&
          (r.instancia !== "campeon" || Number(r.puntos) !== 600)
      );
      if (needsDbSync) {
        guardarSnapshotRankingTorneo(GS_6TA_DAMAS_TORNEO_ID).then(() => {
          supabase
            .from("ranking_jugadores")
            .update({ instancia: "campeon", puntos: 600 })
            .eq("torneo_id", GS_6TA_DAMAS_TORNEO_ID)
            .eq("inscripcion_id", GS_6TA_DAMAS_CAMPEON_INSCRIPCION_ID)
            .then(() => { });
        });
      }
    }

    rankingData = normalizarFilasRankingConSincronizacion(rankingData, torneosNotasMap);

    const allClubRankingData = rankingData.filter((row) =>
      isAscenso(row.instancia)
        ? categoryIds.has(row.categoria_id)
        : Boolean(row.torneo_id && tournamentIds.has(row.torneo_id))
    );

    // Contar jugadores con puntos por torneo en este año y armar la lista de visibilidad pública
    const countPorTorneo = new Map<string, number>();
    allClubRankingData.forEach((row) => {
      if (!isAscenso(row.instancia) && row.torneo_id) {
        countPorTorneo.set(row.torneo_id, (countPorTorneo.get(row.torneo_id) ?? 0) + 1);
      }
    });

    const visList: TorneoVisibilidadItem[] = ((clubTournaments ?? []) as any[])
      .filter((t) => {
        if (t.tipo && t.tipo !== "oficial") return false;
        const anioT = t.fecha_inicio ? new Date(t.fecha_inicio).getFullYear() : filtroAnio;
        if (anioT !== filtroAnio && !countPorTorneo.has(t.id)) return false;
        return t.estado === "finalizado" || countPorTorneo.has(t.id);
      })
      .map((t) => {
        const cat = t.categoria_id ? catById.get(t.categoria_id) : undefined;
        return {
          id: t.id,
          nombre: t.nombre,
          fecha_inicio: t.fecha_inicio,
          numero_fecha: t.numero_fecha ?? null,
          categoria_id: t.categoria_id ?? null,
          categoria_nombre: cat ? cat.nombre : "General",
          genero: t.genero ?? cat?.genero ?? null,
          estado: t.estado,
          ranking_publicado: t.ranking_publicado !== false,
          jugadores_count: countPorTorneo.get(t.id) ?? 0,
        };
      })
      .sort((a, b) => {
        const nfA = a.numero_fecha ?? 0;
        const nfB = b.numero_fecha ?? 0;
        if (nfB !== nfA) return nfB - nfA;
        if (a.fecha_inicio !== b.fecha_inicio) {
          return (b.fecha_inicio || "").localeCompare(a.fecha_inicio || "");
        }
        return a.nombre.localeCompare(b.nombre);
      });

    setTorneosVisibilidad(visList);

    // Cargar todos los ascensos del año y las categorías personales de los jugadores en el club
    const [{ data: ascensosAllData }, { data: allPlayerCatsData }] = await Promise.all([
      supabase
        .from("ascensos")
        .select(
          "jugador_id, categoria_origen_id, categoria_destino_id, created_at, fecha"
        )
        .eq("anio", filtroAnio),
      (supabase as any)
        .from("jugador_categorias_publicas")
        .select("jugador_id, categoria_id, categoria_nombre, genero")
        .eq("club_id", clubId),
    ]);

    const validAscensos = (ascensosAllData ?? []).filter(
      (a) =>
        categoryIds.has(a.categoria_origen_id) &&
        categoryIds.has(a.categoria_destino_id)
    );

    const {
      ascendidosDesde,
      coincideFilaConCategoria,
      obtenerCategoriaAgrupacionFila,
      obtenerMetricasMasterJugador,
    } = construirContextoAscensosYTorneos({
      categorias: categoriasClub,
      ascensos: validAscensos,
      rankingRows: allClubRankingData,
      jugadorCategorias: (allPlayerCatsData ?? []) as any[],
    });

    // Si hay un filtroTorneo activo ("modalidad:suma 7", "modalidad:suma 8", "modalidad:suma 6", "cat_torneo:<id>" o "torneo:<id>"),
    // restringir estrictamente TANTO los jugadores COMO las filas de puntos a la categoría de ese torneo/modalidad
    let jugadoresEnTorneoFiltro: Set<string> | null = null;
    let torneoEspecificoId: string | null = null;
    let categoriasTorneoFiltro: Set<string> | null = null;

    if (filtroTorneo && filtroTorneo !== "todos") {
      jugadoresEnTorneoFiltro = new Set<string>();
      categoriasTorneoFiltro = new Set<string>();
      if (filtroTorneo.startsWith("torneo:")) {
        torneoEspecificoId = filtroTorneo.slice("torneo:".length);
        const tObj = (clubTournaments ?? []).find((t: any) => t.id === torneoEspecificoId);
        if (tObj?.categoria_id) {
          categoriasTorneoFiltro.add(tObj.categoria_id);
        }
        allClubRankingData.forEach((r) => {
          if (!isAscenso(r.instancia) && r.torneo_id === torneoEspecificoId) {
            jugadoresEnTorneoFiltro!.add(r.jugador_id);
            if (r.categoria_id) categoriasTorneoFiltro!.add(r.categoria_id);
          }
        });
      } else if (filtroTorneo.startsWith("cat_torneo:")) {
        const targetCatTorneoId = filtroTorneo.slice("cat_torneo:".length);
        categoriasTorneoFiltro.add(targetCatTorneoId);
        allClubRankingData.forEach((r) => {
          if (!isAscenso(r.instancia) && r.categoria_id === targetCatTorneoId) {
            jugadoresEnTorneoFiltro!.add(r.jugador_id);
          }
        });
      } else if (filtroTorneo.startsWith("modalidad:")) {
        const modKey = filtroTorneo.slice("modalidad:".length).toLowerCase().trim();
        categoriasClub
          .filter((c) => c.nombre.toLowerCase().includes(modKey))
          .forEach((c) => categoriasTorneoFiltro!.add(c.id));
        allClubRankingData.forEach((r) => {
          if (
            !isAscenso(r.instancia) &&
            r.categoria_id &&
            categoriasTorneoFiltro!.has(r.categoria_id)
          ) {
            jugadoresEnTorneoFiltro!.add(r.jugador_id);
          }
        });
      }
    }

    const singleTorneoCatId =
      categoriasTorneoFiltro && categoriasTorneoFiltro.size === 1
        ? Array.from(categoriasTorneoFiltro)[0]
        : null;
    const tieneFiltroTorneoActivo =
      Boolean(categoriasTorneoFiltro && categoriasTorneoFiltro.size > 0) ||
      Boolean(torneoEspecificoId);
    const effectiveFiltroCategoria = tieneFiltroTorneoActivo
      ? singleTorneoCatId ?? "todas"
      : filtroCategoria !== "todas"
        ? filtroCategoria
        : "todas";

    // Filtrar para la vista seleccionada:
    // Si hay un torneo o modalidad Suma seleccionado en filtroTorneo, NO se cruza con filtroCategoria (Categoría del jugador)
    const data = allClubRankingData.filter((r) => {
      if (tieneFiltroTorneoActivo) {
        if (
          categoriasTorneoFiltro &&
          categoriasTorneoFiltro.size > 0 &&
          !Array.from(categoriasTorneoFiltro).some((cId) => coincideFilaConCategoria(r, cId))
        ) {
          return false;
        }
      } else if (filtroCategoria !== "todas") {
        if (!coincideFilaConCategoria(r, filtroCategoria)) {
          return false;
        }
      } else if (!coincideFilaConCategoria(r, "todas")) {
        return false;
      }
      if (filtroGenero !== "todos" && r.genero !== filtroGenero) return false;
      if (jugadoresEnTorneoFiltro && !jugadoresEnTorneoFiltro.has(r.jugador_id)) return false;
      if (torneoEspecificoId && !isAscenso(r.instancia) && r.torneo_id !== torneoEspecificoId) {
        return false;
      }
      return true;
    });

    // Agrupar por jugador usando la categoría efectiva del filtro
    const map = new Map<
      string,
      {
        primaryCatId: string | null;
        porCat: Map<string, { puntos: number; ptsAscenso: number }>;
      }
    >();

    (data ?? []).forEach((r) => {
      const catAscendidos = ascendidosDesde.get(r.categoria_id);
      if (catAscendidos && catAscendidos.has(r.jugador_id)) {
        return; // skip — ya ascendió de esta categoría
      }

      const catKey = obtenerCategoriaAgrupacionFila(r, effectiveFiltroCategoria);
      const cur = map.get(r.jugador_id) ?? {
        primaryCatId: catKey === "sin_categoria" ? null : catKey,
        porCat: new Map<string, { puntos: number; ptsAscenso: number }>(),
      };

      const catEntry = cur.porCat.get(catKey) ?? { puntos: 0, ptsAscenso: 0 };

      if (isAscenso(r.instancia)) {
        catEntry.ptsAscenso = Math.max(catEntry.ptsAscenso, r.puntos);
      } else {
        catEntry.puntos += r.puntos;
      }
      cur.porCat.set(catKey, catEntry);
      map.set(r.jugador_id, cur);
    });

    const ids = Array.from(map.keys());
    if (ids.length === 0) {
      setRows([]);
      return;
    }

    const chunkSize = 100;
    const chunks = [];
    for (let i = 0; i < ids.length; i += chunkSize) {
      chunks.push(ids.slice(i, i + chunkSize));
    }

    let jugadores: {
      id: string;
      nombre: string;
      apellido: string;
      club: string | null;
      categoria_id: string | null;
    }[] = [];
    try {
      const results = await Promise.all(
        chunks.map((chunk) =>
          supabase
            .from("jugadores_publicos" as any)
            .select("id, nombre, apellido, club, categoria_id")
            .in("id", chunk)
        )
      );

      for (const res of results) {
        if (res.data) {
          jugadores = [...jugadores, ...res.data];
        }
      }
    } catch (err) {
      console.error("Error fetching jugadores in chunks:", err);
    }

    const { data: playerCategories } = await (supabase as any)
      .from("jugador_categorias_publicas")
      .select("jugador_id, categoria_id, categoria_nombre, genero")
      .eq("club_id", clubId)
      .in("jugador_id", ids);
    const playerCategoryById = new Map<string, any>(
      (playerCategories ?? []).map((row: any) => [row.jugador_id, row])
    );

    const baseResult: RankingRowUnified[] = ids.map((id) => {
      const j = jugadores?.find((x) => x.id === id);
      const m = map.get(id)!;
      const playerCategory = playerCategoryById.get(id);

      let evalCatId: string | null =
        effectiveFiltroCategoria !== "todas" ? effectiveFiltroCategoria : m.primaryCatId;
      if (effectiveFiltroCategoria === "todas" && m.porCat.size > 0) {
        let bestPts = -1;
        m.porCat.forEach((entry, cId) => {
          const totalCat = entry.puntos + entry.ptsAscenso;
          if (totalCat > bestPts) {
            bestPts = totalCat;
            evalCatId = cId === "sin_categoria" ? null : cId;
          }
        });
      }

      const catStats = m.porCat.get(evalCatId ?? "sin_categoria") ??
        Array.from(m.porCat.values())[0] ?? { puntos: 0, ptsAscenso: 0 };

      const metricasMaster = obtenerMetricasMasterJugador(id, evalCatId);
      const evalCatInfo = evalCatId ? catById.get(evalCatId) : undefined;

      return {
        posicion: 0,
        jugador_id: id,
        puntos_totales: catStats.puntos + catStats.ptsAscenso,
        puntos_torneos: catStats.puntos,
        puntos_ascenso: catStats.ptsAscenso,
        torneos_jugados: metricasMaster.torneos_jugados,
        torneos_en_categoria: metricasMaster.torneos_en_categoria,
        torneos_categoria_anterior: metricasMaster.torneos_categoria_anterior,
        torneos_categoria_superior: metricasMaster.torneos_categoria_superior,
        es_ascendido: metricasMaster.es_ascendido,
        master_status: metricasMaster.master_status,
        categoria_ranking_id: evalCatId,
        jugador_nombre: j?.nombre ?? "?",
        jugador_apellido: j?.apellido ?? "?",
        jugador_club: j?.club ?? null,
        jugador_categoria_id: evalCatInfo?.id ?? playerCategory?.categoria_id ?? null,
        jugador_categoria_nombre: evalCatInfo?.nombre ?? playerCategory?.categoria_nombre ?? null,
        jugador_categoria_genero: evalCatInfo?.genero ?? playerCategory?.genero ?? null,
        desglose: [],
      };
    });

    baseResult.sort((a, b) => b.puntos_totales - a.puntos_totales);
    baseResult.forEach((r, i) => {
      r.posicion = i + 1;
    });

    const catEvalMaster =
      effectiveFiltroCategoria !== "todas"
        ? catById.get(effectiveFiltroCategoria)
        : categoriaSeleccionada;
    const esFiltroSuma =
      isCategoriaSuma(catEvalMaster?.nombre) ||
      (filtroTorneo.startsWith("modalidad:") && filtroTorneo.toLowerCase().includes("suma"));
    const cupoDefault = esFiltroSuma
      ? 8
      : getCupoDefaultCategoria(catEvalMaster?.nombre ?? null);
    const cupoEfectivo =
      (catEvalMaster?.id ? cuposMaster[catEvalMaster.id] : undefined) ??
      cupoActual ??
      cupoDefault;
    const result = aplicarReglasMaster(baseResult, cupoEfectivo);

    setRows(result);
  };

  useEffect(() => {
    if (!clubId) return;
    setRows([]);
    setCategorias([]);
    setAscensosList([]);
    setLoading(true);
    cargarTodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId]);

  useEffect(() => {
    if (!loading) cargarRanking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroAnio, filtroCategoria, filtroTorneo, filtroGenero, loading, clubId, cupoActual]);

  const handleCambiarMasterStatus = async (
    row: RankingRowUnified,
    newStatus: MasterStatus
  ) => {
    const catId =
      filtroCategoria !== "todas"
        ? filtroCategoria
        : row.categoria_ranking_id ?? row.jugador_categoria_id;
    if (!catId) {
      toast.error(
        "Seleccioná una categoría en el filtro superior para cambiar el estado del Master de este jugador."
      );
      return;
    }

    setUpdatingStatusId(row.jugador_id);
    const res = await actualizarMasterStatusJugador({
      jugadorId: row.jugador_id,
      categoriaId: catId,
      anio: filtroAnio,
      status: newStatus,
    });
    setUpdatingStatusId(null);

    if (!res.ok) {
      if (String(res.error || "").includes("master_status")) {
        toast.error(
          "Falta agregar la columna master_status en Supabase. Ejecutá el script SQL indicado."
        );
      } else {
        toast.error("No se pudo actualizar el estado: " + res.error);
      }
      return;
    }

    toast.success("Estado de Master actualizado");
    cargarRanking();
  };

  const filtradas = useMemo(() => {
    if (!busqueda.trim()) return rows;
    const q = busqueda.toLowerCase();
    return rows.filter(
      (r) =>
        r.jugador_nombre.toLowerCase().includes(q) ||
        r.jugador_apellido.toLowerCase().includes(q) ||
        (r.jugador_club ?? "").toLowerCase().includes(q)
    );
  }, [rows, busqueda]);

  const clasificadosMaster = useMemo(
    () => filtradas.filter((r) => r.clasifica_master),
    [filtradas]
  );

  const suplentesMaster = useMemo(
    () => filtradas.filter((r) => r.es_suplente_master),
    [filtradas]
  );

  const placaClasificados: PlacaJugadorItem[] = useMemo(
    () =>
      rows
        .filter((r) => r.clasifica_master)
        .map((r) => ({
          jugador_id: r.jugador_id,
          nombre: r.jugador_nombre,
          apellido: r.jugador_apellido,
          club: r.jugador_club,
          puntos: r.puntos_totales,
          torneos_jugados: r.torneos_jugados,
          torneos_en_categoria: r.torneos_en_categoria,
          torneos_categoria_superior: r.torneos_categoria_superior,
          posicion_general: r.posicion,
          posicion_master: r.posicion_master ?? r.posicion,
        })),
    [rows]
  );

  const placaSuplentes: PlacaJugadorItem[] = useMemo(
    () =>
      rows
        .filter((r) => r.es_suplente_master)
        .map((r) => ({
          jugador_id: r.jugador_id,
          nombre: r.jugador_nombre,
          apellido: r.jugador_apellido,
          club: r.jugador_club,
          puntos: r.puntos_totales,
          torneos_jugados: r.torneos_jugados,
          torneos_en_categoria: r.torneos_en_categoria,
          torneos_categoria_superior: r.torneos_categoria_superior,
          posicion_general: r.posicion,
          posicion_master: r.posicion_master ?? r.posicion,
          orden_suplente: r.orden_suplente,
        })),
    [rows]
  );

  const torneosOcultos = useMemo(
    () => torneosVisibilidad.filter((t) => !t.ranking_publicado),
    [torneosVisibilidad]
  );

  const handleTogglePublicarTorneo = async (torneoId: string, publicar: boolean) => {
    setUpdatingVisibilidad(true);
    const { error } = await supabase
      .from("torneos")
      .update({ ranking_publicado: publicar })
      .eq("id", torneoId);
    setUpdatingVisibilidad(false);

    if (error) {
      toast.error("Error al actualizar visibilidad: " + error.message);
      return;
    }

    setTorneosVisibilidad((prev) =>
      prev.map((t) => (t.id === torneoId ? { ...t, ranking_publicado: publicar } : t))
    );
    toast.success(
      publicar
        ? "Torneo publicado. Sus puntos ya son visibles para los jugadores en el Ranking Público."
        : "Torneo ocultado del Ranking Público (modo revisión para Admin)."
    );
  };

  const handlePublicarLoteTorneos = async (torneoIds: string[], publicar: boolean) => {
    if (torneoIds.length === 0) return;
    setUpdatingVisibilidad(true);
    const { error } = await supabase
      .from("torneos")
      .update({ ranking_publicado: publicar })
      .in("id", torneoIds);
    setUpdatingVisibilidad(false);

    if (error) {
      toast.error("Error al actualizar visibilidad: " + error.message);
      return;
    }

    const idsSet = new Set(torneoIds);
    setTorneosVisibilidad((prev) =>
      prev.map((t) => (idsSet.has(t.id) ? { ...t, ranking_publicado: publicar } : t))
    );
    toast.success(
      publicar
        ? `¡Listo! ${torneoIds.length} torneo(s) publicado(s) en el Ranking Público.`
        : `${torneoIds.length} torneo(s) puesto(s) en modo oculto / revisión.`
    );
  };

  const elegirCategoriaConTorneosPorDefecto = (): string | null => {
    const catIdsConTorneos = new Set(
      torneosVisibilidad.map((t) => t.categoria_id).filter(Boolean) as string[]
    );
    const catConTorneos = categorias.find((c) => catIdsConTorneos.has(c.id));
    if (catConTorneos) return catConTorneos.id;
    return categorias[0]?.id ?? null;
  };

  const handleAbrirPlaca = () => {
    if (filtroCategoria === "todas" && filtroTorneo === "todos") {
      const defaultCatId = elegirCategoriaConTorneosPorDefecto();
      if (defaultCatId) {
        setFiltroCategoria(defaultCatId);
        toast.info("Seleccionamos la primera categoría activa para generar la placa.");
      } else {
        toast.error("Seleccioná una categoría o modalidad primero para generar la placa.");
        return;
      }
    }
    setPlacaOpen(true);
  };

  const guardarPuntos = async () => {
    setSavingCfg(true);
    try {
      for (const p of puntosCfg) {
        const { error } = await (supabase as any)
          .from("puntos_ranking")
          .update({ puntos: p.puntos })
          .eq("instancia", p.instancia)
          .eq("club_id", clubId);
        if (error) throw error;
      }
      toast.success(
        "Puntos actualizados. Recalculá los torneos finalizados para aplicar."
      );
      setCfgOpen(false);
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar puntos");
    } finally {
      setSavingCfg(false);
    }
  };

  const updatePunto = (instancia: Instancia, valor: string) => {
    const num = parseInt(valor, 10);
    setPuntosCfg((prev) =>
      prev.map((p) =>
        p.instancia === instancia ? { ...p, puntos: isNaN(num) ? 0 : num } : p
      )
    );
  };

  const guardarCupo = async () => {
    if (filtroCategoria === "todas") return;
    const num = parseInt(cupoEdit, 10);
    if (isNaN(num) || num < 1) {
      toast.error("Ingresá un número válido");
      return;
    }
    const { error } = await (supabase as any)
      .from("cupos_master")
      .upsert(
        { categoria_id: filtroCategoria, cupos: num },
        { onConflict: "categoria_id" }
      );
    if (error) {
      toast.error("Error al guardar: " + error.message);
      return;
    }
    setCuposMaster((prev) => ({ ...prev, [filtroCategoria]: num }));
    toast.success("Cupos al Master actualizados");
    setCupoOpen(false);
  };

  const abrirDetalle = async (jugador: RankingRowUnified) => {
    setDetalleJugador(jugador);
    setDetalleOpen(true);
    setLoadingDetalle(true);
    setDetalleData([]);
    setDetalleAscensoNotas(null);
    try {
      const { data: playerAscensos } = await (supabase as any)
        .from("ascensos")
        .select("categoria_origen_id, categoria_destino_id, notas")
        .eq("jugador_id", jugador.jugador_id)
        .eq("anio", filtroAnio)
        .in(
          "categoria_origen_id",
          categorias.map((c) => c.id)
        )
        .in(
          "categoria_destino_id",
          categorias.map((c) => c.id)
        );
      const ascendidosDesdeIds = new Set(
        (playerAscensos ?? []).map((a: any) => a.categoria_origen_id)
      );
      const activeAscensos = (playerAscensos ?? []).filter((a: any) => {
        const isSuperseded = (playerAscensos ?? []).some(
          (b: any) => b.categoria_origen_id === a.categoria_destino_id
        );
        if (isSuperseded) return false;
        if (filtroCategoria !== "todas" && a.categoria_destino_id !== filtroCategoria) {
          const catFiltroObj = categorias.find((c) => c.id === filtroCategoria);
          const catDestObj = categorias.find((c) => c.id === a.categoria_destino_id);
          const esAscenso4taEnSuma =
            catFiltroObj &&
            catDestObj &&
            catFiltroObj.genero === catDestObj.genero &&
            isCategoriaSuma(catFiltroObj.nombre) &&
            catDestObj.nombre.toLowerCase().startsWith("4ta");
          if (!esAscenso4taEnSuma) return false;
        }
        return true;
      });
      const notasList = activeAscensos.map((a: any) => a.notas).filter(Boolean);
      setDetalleAscensoNotas(notasList.length > 0 ? notasList.join(" | ") : null);

      const targetCatForDetail =
        filtroCategoria !== "todas"
          ? filtroCategoria
          : jugador.categoria_ranking_id ?? null;

      let targetCatIdsForDetail: string[] | null = targetCatForDetail ? [targetCatForDetail] : null;
      if (targetCatForDetail) {
        const targetCatObj = categorias.find((c) => c.id === targetCatForDetail);
        const ascendioA4taMismoGenero = (playerAscensos ?? []).some((a: any) => {
          const destCat = categorias.find((c) => c.id === a.categoria_destino_id);
          return (
            destCat &&
            targetCatObj &&
            destCat.genero === targetCatObj.genero &&
            destCat.nombre.toLowerCase().startsWith("4ta") &&
            !ascendidosDesdeIds.has(destCat.id)
          );
        });
        if (
          targetCatObj &&
          ascendioA4taMismoGenero &&
          (targetCatObj.nombre.toLowerCase().startsWith("4ta") ||
            isCategoriaSuma(targetCatObj.nombre))
        ) {
          const cat4ta = categorias.find(
            (c) =>
              c.genero === targetCatObj.genero && c.nombre.toLowerCase().startsWith("4ta")
          );
          const catS7 = categorias.find(
            (c) =>
              c.genero === targetCatObj.genero && c.nombre.toLowerCase().includes("suma 7")
          );
          targetCatIdsForDetail = Array.from(
            new Set([targetCatForDetail, cat4ta?.id, catS7?.id].filter(Boolean) as string[])
          );
        }
      }

      let q = supabase
        .from("ranking_jugadores")
        .select("jugador_id, torneo_id, inscripcion_id, instancia, puntos, categoria_id")
        .eq("jugador_id", jugador.jugador_id)
        .eq("anio", filtroAnio)
        .in(
          "categoria_id",
          targetCatIdsForDetail && targetCatIdsForDetail.length > 0
            ? targetCatIdsForDetail
            : categorias.map((c) => c.id)
        );
      if (filtroGenero !== "todos") q = q.eq("genero", filtroGenero);
      const { data: rj, error } = await q;
      if (error) throw error;

      const rjFiltradosRaw = (rj ?? []).filter((r) => {
        return !ascendidosDesdeIds.has(r.categoria_id) && !isAscenso(r.instancia);
      });

      const torneoIds = Array.from(new Set(rjFiltradosRaw.map((r) => r.torneo_id)));
      let torneos: Array<{
        id: string;
        nombre: string;
        fecha_inicio: string | null;
        numero_fecha: number | null;
        multiplicador_puntos: number | null;
        ranking_publicado: boolean | null;
        notas?: string | null;
      }> = [];
      if (torneoIds.length > 0) {
        const { data: tData } = await supabase
          .from("torneos")
          .select("id, nombre, fecha_inicio, numero_fecha, multiplicador_puntos, ranking_publicado, notas")
          .in("id", torneoIds)
          .eq("club_id", clubId);
        if (tData) torneos = tData;
      }

      const notasMap = new Map<string, string | null>(
        torneos.map((t) => [t.id, t.notas ?? null])
      );
      const rjFiltrados = normalizarFilasRankingConSincronizacion(
        rjFiltradosRaw as any[],
        notasMap
      );

      const { data: puntosCfgData } = await (supabase as any)
        .from("puntos_ranking")
        .select("instancia, puntos")
        .eq("club_id", clubId);
      const puntosBaseMap = new Map<string, number>();
      (puntosCfgData ?? []).forEach((p: any) => puntosBaseMap.set(p.instancia, p.puntos));

      const detalle: DetalleTorneo[] = rjFiltrados.map((r) => {
        const t = torneos?.find((x) => x.id === r.torneo_id);
        const mult = Number(t?.multiplicador_puntos ?? 1) || 1;
        return {
          torneo_id: r.torneo_id,
          torneo_nombre: t?.nombre ?? "Torneo",
          fecha: t?.fecha_inicio ?? "",
          numero_fecha: t?.numero_fecha ?? null,
          instancia: r.instancia as Instancia,
          puntos: r.puntos,
          multiplicador: mult,
          puntos_base: puntosBaseMap.get(r.instancia) ?? 0,
          ranking_publicado: t?.ranking_publicado ?? true,
        };
      });
      detalle.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
      setDetalleData(detalle);
    } catch (e) {
      console.error(e);
      toast.error("Error cargando el detalle");
    } finally {
      setLoadingDetalle(false);
    }
  };

  const medalla = (pos: number) => {
    if (pos === 0) return <Medal className="h-4 w-4 text-primary" />;
    if (pos === 1) return <Medal className="h-4 w-4 text-muted-foreground" />;
    if (pos === 2) return <Medal className="h-4 w-4 text-accent-foreground" />;
    return <span className="text-xs text-muted-foreground w-4 text-center">{pos + 1}</span>;
  };

  // --- Ascensos ---
  const buscarJugadoresAscenso = async (q: string) => {
    setAscensoJugadorBusqueda(q);
    if (q.length < 2) {
      setAscensoJugadores([]);
      return;
    }
    const { data } = await (supabase as any)
      .from("jugadores_publicos")
      .select("id, nombre, apellido, categoria_id")
      .or(`nombre.ilike.%${q}%,apellido.ilike.%${q}%`)
      .limit(10);
    if (!data || data.length === 0) {
      setAscensoJugadores([]);
      return;
    }
    const catIds = [
      ...new Set(
        (data as any[]).filter((j) => j.categoria_id).map((j) => j.categoria_id!)
      ),
    ];
    const { data: catsJ } =
      catIds.length > 0
        ? await (supabase as any)
          .from("categorias_jugadores")
          .select("id, nombre")
          .in("id", catIds)
        : { data: [] };
    const catMap = new Map(((catsJ as any[]) ?? []).map((c) => [c.id, c.nombre]));
    setAscensoJugadores(
      (data as any[]).map((j) => ({
        ...j,
        cat_nombre: j.categoria_id ? catMap.get(j.categoria_id) ?? undefined : undefined,
      }))
    );
  };

  const seleccionarJugadorAscenso = async (j: {
    id: string;
    nombre: string;
    apellido: string;
    categoria_id: string | null;
  }) => {
    setAscensoJugadorId(j.id);
    setAscensoJugadorBusqueda(`${j.apellido}, ${j.nombre}`);
    setAscensoJugadores([]);

    const [{ data: rankData }, { data: ascPrev }] = await Promise.all([
      supabase
        .from("ranking_jugadores")
        .select("categoria_id, puntos, instancia, anio")
        .eq("jugador_id", j.id)
        .eq("anio", filtroAnio)
        .in(
          "categoria_id",
          categorias.map((category) => category.id)
        ),
      supabase
        .from("ascensos")
        .select("*")
        .eq("jugador_id", j.id)
        .eq("anio", filtroAnio)
        .in(
          "categoria_destino_id",
          categorias.map((category) => category.id)
        ),
    ]);

    const puntosXCat = new Map<string, number>();
    (rankData ?? []).forEach((r: any) => {
      if (!r.categoria_id || isAscenso(r.instancia)) return;
      puntosXCat.set(r.categoria_id, (puntosXCat.get(r.categoria_id) ?? 0) + r.puntos);
    });

    const { ascensosLimpios } = calcularAscensosEncadenadosJugador(
      (ascPrev ?? []) as any[],
      (rankData ?? []) as any[]
    );
    ascensosLimpios.forEach((a) => {
      puntosXCat.set(
        a.categoria_destino_id,
        (puntosXCat.get(a.categoria_destino_id) ?? 0) + a.puntos_transferidos
      );
    });

    let mejorCat = "";
    let mejorPts = 0;
    for (const [catId, pts] of puntosXCat) {
      if (pts > mejorPts) {
        mejorCat = catId;
        mejorPts = pts;
      }
    }

    if (mejorCat) {
      setAscensoCatOrigen(mejorCat);
      setAscensoPuntosOrigen(mejorPts);
    } else {
      setAscensoCatOrigen("");
      setAscensoPuntosOrigen(0);
    }
  };

  const guardarAscenso = async () => {
    if (!ascensoJugadorId || !ascensoCatOrigen || !ascensoCatDestino) {
      toast.error("Completá todos los campos");
      return;
    }
    if (ascensoCatOrigen === ascensoCatDestino) {
      toast.error("La categoría destino debe ser diferente a la origen");
      return;
    }
    setSavingAscenso(true);
    const ptsTransferidos = Math.floor(ascensoPuntosOrigen / 2);

    const { data: ascExistente } = await (supabase as any)
      .from("ascensos")
      .select("id")
      .eq("jugador_id", ascensoJugadorId)
      .eq("categoria_origen_id", ascensoCatOrigen)
      .eq("categoria_destino_id", ascensoCatDestino)
      .eq("anio", filtroAnio)
      .maybeSingle();

    let error = null;
    if (ascExistente) {
      const res = await (supabase as any)
        .from("ascensos")
        .update({
          puntos_origen: ascensoPuntosOrigen,
          puntos_transferidos: ptsTransferidos,
          notas: ascensoNotas || null,
        })
        .eq("id", (ascExistente as any).id);
      error = res.error;
    } else {
      const res = await (supabase as any).from("ascensos").insert({
        jugador_id: ascensoJugadorId,
        categoria_origen_id: ascensoCatOrigen,
        categoria_destino_id: ascensoCatDestino,
        puntos_origen: ascensoPuntosOrigen,
        puntos_transferidos: ptsTransferidos,
        anio: filtroAnio,
        notas: ascensoNotas || null,
      });
      error = res.error;
    }

    if (error) {
      toast.error("Error al guardar: " + error.message);
      setSavingAscenso(false);
      return;
    }

    await recalcularTodosLosAscensos(filtroAnio, clubId);

    toast.success(`Ascenso guardado. ${ptsTransferidos} puntos transferidos.`);
    setSavingAscenso(false);
    setAscensoOpen(false);
    resetAscensoForm();
    cargarRanking();
    cargarAscensos();
  };

  const resetAscensoForm = () => {
    setAscensoJugadorId("");
    setAscensoCatOrigen("");
    setAscensoCatDestino("");
    setAscensoPuntosOrigen(0);
    setAscensoNotas("");
    setAscensoJugadorBusqueda("");
    setAscensoJugadores([]);
  };

  const cargarAscensos = async () => {
    if (!clubId || categorias.length === 0) {
      setAscensosList([]);
      return;
    }
    const catIds = categorias.map((c) => c.id);
    const [{ data }, allRankYear] = await Promise.all([
      (supabase as any)
        .from("ascensos")
        .select("*")
        .eq("anio", filtroAnio)
        .in("categoria_origen_id", catIds)
        .in("categoria_destino_id", catIds)
        .order("fecha", { ascending: false }),
      fetchAllRankingRowsYear(filtroAnio, catIds),
    ]);
    if (!data || (data as any[]).length === 0) {
      setAscensosList([]);
      return;
    }

    const ascPorJugador = new Map<string, any[]>();
    (data as any[]).forEach((a: any) => {
      const list = ascPorJugador.get(a.jugador_id) ?? [];
      list.push(a);
      ascPorJugador.set(a.jugador_id, list);
    });

    const rkPorJugador = new Map<string, any[]>();
    (allRankYear ?? []).forEach((r: any) => {
      const list = rkPorJugador.get(r.jugador_id) ?? [];
      list.push(r);
      rkPorJugador.set(r.jugador_id, list);
    });

    const cleanedAscensos: any[] = [];
    let needsDbRepair = false;

    for (const [jId, pAscs] of ascPorJugador.entries()) {
      const pRk = rkPorJugador.get(jId) ?? [];
      const { ascensosLimpios, idsDuplicados } = calcularAscensosEncadenadosJugador(pAscs, pRk);
      if (idsDuplicados.length > 0) needsDbRepair = true;
      for (const calc of ascensosLimpios) {
        const orig = pAscs.find((x) => x.id === calc.id);
        if (
          orig &&
          (orig.puntos_origen !== calc.puntos_origen ||
            orig.puntos_transferidos !== calc.puntos_transferidos)
        ) {
          needsDbRepair = true;
        }
        cleanedAscensos.push({
          ...(orig ?? calc),
          puntos_origen: calc.puntos_origen,
          puntos_transferidos: calc.puntos_transferidos,
        });
      }
    }

    if (needsDbRepair) {
      recalcularTodosLosAscensos(filtroAnio, clubId).then(() => { });
    }

    cleanedAscensos.sort((a, b) =>
      String(b.fecha || b.created_at || "").localeCompare(String(a.fecha || a.created_at || ""))
    );

    const jugIds = Array.from(new Set(cleanedAscensos.map((a: any) => a.jugador_id)));
    const chunkSize = 100;
    const chunks = [];
    for (let i = 0; i < jugIds.length; i += chunkSize) {
      chunks.push(jugIds.slice(i, i + chunkSize));
    }

    let jugs: { id: string; nombre: string; apellido: string }[] = [];
    try {
      const results = await Promise.all(
        chunks.map((chunk) =>
          (supabase as any)
            .from("jugadores_publicos")
            .select("id, nombre, apellido")
            .in("id", chunk)
        )
      );

      for (const res of results) {
        if (res.data) {
          jugs = [...jugs, ...res.data];
        }
      }
    } catch (err) {
      console.error("Error fetching jugadores in chunks for ascensos:", err);
    }

    setAscensosList(
      cleanedAscensos.map((a: any) => {
        const j = jugs?.find((x) => x.id === a.jugador_id);
        return { ...a, jugador_nombre: j?.nombre, jugador_apellido: j?.apellido };
      })
    );
  };

  const eliminarAscenso = async (id: string) => {
    const { error } = await supabase.from("ascensos").delete().eq("id", id);
    if (error) {
      toast.error("Error: " + error.message);
      return;
    }
    await recalcularTodosLosAscensos(filtroAnio, clubId);
    toast.success("Ascenso eliminado");
    cargarAscensos();
    cargarRanking();
  };

  useEffect(() => {
    if (!loading) cargarAscensos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroAnio, loading, clubId, categorias]);

  const categoriasOrigenGenero = useMemo(() => {
    if (!ascensoCatOrigen) return categorias;
    const catOrigen = categorias.find((c) => c.id === ascensoCatOrigen);
    if (!catOrigen) return categorias;
    return categorias.filter((c) => c.genero === catOrigen.genero);
  }, [ascensoCatOrigen, categorias]);

  const renderBadgeEstadoMaster = (r: RankingRowUnified) => {
    const cupoLabel = cupoActual ?? (esSuma8 ? 8 : 16);
    if (r.estado_master_tipo === "baja") {
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-destructive/40 text-destructive bg-destructive/5 gap-1"
        >
          <Ban className="h-2.5 w-2.5" />
          Baja Master
        </Badge>
      );
    }
    if (r.estado_master_tipo === "clasificando" && r.posicion_master != null) {
      return (
        <Badge className="text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white border-none gap-1">
          <Star className="h-2.5 w-2.5 fill-current" />
          Clasificado #{r.posicion_master}/{cupoLabel}
        </Badge>
      );
    }
    if (r.estado_master_tipo === "suplente") {
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-amber-500/50 text-amber-600 dark:text-amber-400 bg-amber-500/10"
        >
          Suplente #{r.orden_suplente ?? ""}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-[10px] text-muted-foreground">
        Faltan torneos ({Math.min(r.torneos_jugados, TORNEOS_REQUERIDOS_MASTER)}/
        {TORNEOS_REQUERIDOS_MASTER})
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="h-6 w-6" />
            Ranking y Carrera al Master
          </h1>
          <p className="text-sm text-muted-foreground">
            Puntaje acumulado por jugador y gestión de clasificación al Master de Diciembre (mín.{" "}
            {TORNEOS_REQUERIDOS_MASTER} de {TORNEOS_TOTALES_ANIO} torneos).
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant={torneosOcultos.length > 0 ? "default" : "outline"}
            size="sm"
            onClick={() => setVisibilidadOpen(true)}
            className={
              torneosOcultos.length > 0
                ? "gap-1.5 font-bold bg-amber-600 hover:bg-amber-700 text-white border-none"
                : "gap-1.5 font-semibold"
            }
          >
            {torneosOcultos.length > 0 ? (
              <>
                <EyeOff className="h-4 w-4" />
                Publicar Ranking ({torneosOcultos.length} en revisión)
              </>
            ) : (
              <>
                <Eye className="h-4 w-4 text-emerald-500" />
                Visibilidad Pública
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={abrirVistaPublica}
            className="gap-1.5"
            title="Abrir el Ranking Público como lo ven los jugadores"
          >
            <ExternalLink className="h-4 w-4" />
            Ver Ranking Público
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleAbrirPlaca}
            className="gap-1.5 font-bold"
          >
            <Sparkles className="h-4 w-4" />
            Generar Placa Master
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportarPDFMaster}
            disabled={exportingMaster}
          >
            {exportingMaster ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Descargar PDF Master
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleAbrirSyncModal}
            className="gap-1.5 border-indigo-500/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 font-semibold"
            title="Auditar diferencias entre las Llaves y el Ranking o revertir correcciones aplicadas"
          >
            <RotateCcw className="h-4 w-4" />
            Sincronización Llaves / Revertir
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              resetAscensoForm();
              setAscensoOpen(true);
            }}
          >
            <ArrowUpCircle className="h-4 w-4" />
            Registrar ascenso
          </Button>
          <Dialog open={cfgOpen} onOpenChange={setCfgOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Settings className="h-4 w-4" />
                Tabla de puntos
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Puntos por instancia</DialogTitle>
                <DialogDescription>
                  Define cuántos puntos otorga cada instancia alcanzada en un torneo. La 4ta fecha
                  multiplica los puntos x2 (configurable por torneo). Después de cambiar los valores,
                  recalculá los torneos finalizados para aplicar la nueva tabla.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                {puntosCfg.map((p) => (
                  <div key={p.instancia} className="flex items-center gap-3">
                    <span className="flex-1 text-sm">{INSTANCIA_LABEL[p.instancia]}</span>
                    <Input
                      type="number"
                      min="0"
                      value={p.puntos}
                      onChange={(e) => updatePunto(p.instancia, e.target.value)}
                      className="w-24 h-8 text-right"
                    />
                    <span className="text-xs text-muted-foreground w-10">pts</span>
                  </div>
                ))}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCfgOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={guardarPuntos} disabled={savingCfg}>
                  <Save className="h-4 w-4" />
                  Guardar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {torneosOcultos.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-700 dark:text-amber-300">
                <EyeOff className="h-4 w-4 shrink-0" />
                <span>
                  Modo Revisión Admin: Hay {torneosOcultos.length} torneo(s) cerrado(s) ocultos para
                  los jugadores
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                En esta tabla de Admin ya estás viendo los puntos sumados para chequear todo. Los
                jugadores <strong>no ven estos puntos</strong> en el Ranking Público ni en su Perfil
                hasta que los publiques.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {torneosOcultos.map((t) => (
                  <Badge
                    key={t.id}
                    variant="outline"
                    className="text-[11px] bg-background/80 border-amber-500/40 text-amber-700 dark:text-amber-300"
                  >
                    {t.nombre}
                    {t.numero_fecha ? ` · Fecha ${t.numero_fecha}` : ""} ({t.categoria_nombre})
                  </Badge>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVisibilidadOpen(true)}
                className="gap-1.5 text-xs"
              >
                <Settings className="h-3.5 w-3.5" />
                Elegir por torneo
              </Button>
              <Button
                size="sm"
                disabled={updatingVisibilidad}
                onClick={() =>
                  handlePublicarLoteTorneos(
                    torneosOcultos.map((t) => t.id),
                    true
                  )
                }
                className="gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Eye className="h-3.5 w-3.5" />
                Publicar en Ranking Público
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Toggle de Vista: Ranking General vs Clasificados al Master */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-muted border">
          <Button
            type="button"
            size="sm"
            variant={vistaModo === "general" ? "default" : "ghost"}
            className="text-xs font-bold rounded-lg"
            onClick={() => setVistaModo("general")}
          >
            <Trophy className="h-3.5 w-3.5 mr-1.5" />
            Ranking General
          </Button>
          <Button
            type="button"
            size="sm"
            variant={vistaModo === "master" ? "default" : "ghost"}
            className="text-xs font-bold rounded-lg"
            onClick={() => {
              if (filtroCategoria === "todas" && filtroTorneo === "todos") {
                const defaultCatId = elegirCategoriaConTorneosPorDefecto();
                if (defaultCatId) setFiltroCategoria(defaultCatId);
              }
              setVistaModo("master");
            }}
          >
            <Star className="h-3.5 w-3.5 mr-1.5" />
            Clasificados al Master
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Filtros</CardTitle>
          <Button
            onClick={copiarEnlacePublico}
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-semibold hover:bg-primary/5 hover:text-primary transition-all active:scale-95"
          >
            {copiado ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
            {copiado ? "¡Enlace Copiado!" : "Copiar Enlace Público para Compartir"}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="text-xs text-muted-foreground">Año</label>
            <Select
              value={String(filtroAnio)}
              onValueChange={(v) => setFiltroAnio(Number(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {aniosDisp.map((a) => (
                  <SelectItem key={a} value={String(a)}>
                    {a < activeSeason ? `${a} (Archivo)` : a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">
              Categoría del jugador{esFiltroTorneoSuma ? " (Unificado por Suma)" : ""}
            </label>
            <Select
              value={esFiltroTorneoSuma ? "todas" : filtroCategoria}
              disabled={esFiltroTorneoSuma}
              onValueChange={(v) => {
                setFiltroCategoria(v);
                if (v !== "todas" && filtroTorneo !== "todos") {
                  setFiltroTorneo("todos");
                }
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas las categorías</SelectItem>
                {categorias
                  .filter((c) => !isCategoriaSuma(c.nombre))
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.genero === "caballeros"
                        ? "Cab."
                        : c.genero === "damas"
                          ? "Dam."
                          : "Mix."}{" "}
                      {c.nombre}
                    </SelectItem>
                  ))}
                {categorias
                  .filter((c) => isCategoriaSuma(c.nombre))
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.genero === "caballeros"
                        ? "Cab."
                        : c.genero === "damas"
                          ? "Dam."
                          : "Mix."}{" "}
                      {c.nombre}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Torneo / Modalidad</label>
            <Select
              value={filtroTorneo}
              onValueChange={(v) => {
                setFiltroTorneo(v);
                if (v !== "todos" && filtroCategoria !== "todas") {
                  setFiltroCategoria("todas");
                }
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todos los torneos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los torneos</SelectItem>
                <SelectItem value="modalidad:suma 6">Modalidad: Suma 6</SelectItem>
                <SelectItem value="modalidad:suma 7">Modalidad: Suma 7</SelectItem>
                <SelectItem value="modalidad:suma 8">Modalidad: Suma 8</SelectItem>
                {torneosVisibilidad.map((t) => (
                  <SelectItem key={t.id} value={`torneo:${t.id}`}>
                    {t.nombre} ({t.categoria_nombre})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Género</label>
            <Select value={filtroGenero} onValueChange={setFiltroGenero}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GENEROS.map((g) => (
                  <SelectItem key={g.value} value={g.value}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Buscar jugador</label>
            <Input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Nombre, apellido o club"
            />
          </div>
        </CardContent>
      </Card>

      {cupoActual !== null && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="py-3 space-y-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-sm">
                <Star className="h-4 w-4 text-primary" />
                <span>
                  Clasifican al <strong>Master de Diciembre</strong> los primeros{" "}
                  <strong>{cupoActual}</strong> jugadores elegibles de{" "}
                  {esSuma8 ? (
                    <>
                      la modalidad <strong>{sumaLabelActiva}</strong>
                    </>
                  ) : (
                    "esta categoría"
                  )}{" "}
                  (mínimo{" "}
                  <strong>
                    {TORNEOS_REQUERIDOS_MASTER}/{TORNEOS_TOTALES_ANIO} torneos
                  </strong>{" "}
                  jugados en el año).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="default" onClick={handleAbrirPlaca} className="gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Generar Placa Master
                </Button>
                <Dialog
                  open={cupoOpen}
                  onOpenChange={(o) => {
                    setCupoOpen(o);
                    if (o) setCupoEdit(String(cupoActual));
                  }}
                >
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline">
                      <Settings className="h-3.5 w-3.5" />
                      Editar cupos
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Cupos al Master</DialogTitle>
                      <DialogDescription>
                        ¿Cuántos jugadores elegibles de esta categoría clasifican al Master? Por
                        defecto son 16 en Categorías Puras y 8 en Suma 8 / Suma 7.
                      </DialogDescription>
                    </DialogHeader>
                    <Input
                      type="number"
                      min="1"
                      value={cupoEdit}
                      onChange={(e) => setCupoEdit(e.target.value)}
                    />
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setCupoOpen(false)}>
                        Cancelar
                      </Button>
                      <Button onClick={guardarCupo}>
                        <Save className="h-4 w-4" />
                        Guardar
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
            {esSuma8 && (
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 pt-1 border-t border-primary/10">
                <Users className="h-4 w-4 shrink-0" />
                <span>
                  Regla {sumaLabelActiva}: Los {cupoActual ?? 8} clasificados titulares eligen/invitan a
                  su compañero/a respetando que la suma de ambas categorías dé {numeroSumaActivo}.
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {vistaModo === "general" ? (
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <p className="p-6 text-sm text-muted-foreground">Cargando...</p>
            ) : filtradas.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                No hay puntos cargados con esos filtros. Finalizá un torneo y recalculá su ranking
                desde la página de Torneos.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Jugador</TableHead>
                    <TableHead className="hidden md:table-cell">Categoría</TableHead>
                    <TableHead className="text-center">Torneos (X/7)</TableHead>
                    <TableHead>Estado Master (Admin)</TableHead>
                    <TableHead className="text-right">Puntos</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtradas.map((r, idx) => {
                    const clasifica = Boolean(r.clasifica_master);
                    return (
                      <TableRow
                        key={r.jugador_id}
                        className={clasifica ? "bg-primary/5" : ""}
                      >
                        <TableCell>
                          <div className="flex items-center justify-center">
                            {medalla(idx)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium flex items-center gap-1.5 flex-wrap">
                            {r.jugador_apellido}, {r.jugador_nombre}
                            {clasifica && (
                              <Star className="h-3 w-3 text-primary fill-primary" />
                            )}
                          </div>
                          {r.jugador_club && (
                            <div className="text-xs text-muted-foreground">
                              {r.jugador_club}
                            </div>
                          )}
                          <div className="mt-1">{renderBadgeEstadoMaster(r)}</div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {r.jugador_categoria_nombre ? (
                            <Badge variant="secondary" className="shrink-0">
                              {r.jugador_categoria_genero === "caballeros"
                                ? "Cab."
                                : r.jugador_categoria_genero === "damas"
                                  ? "Dam."
                                  : "Mix."}{" "}
                              {r.jugador_categoria_nombre}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="inline-flex flex-col items-center">
                            <Badge
                              variant="outline"
                              className={`font-mono ${r.torneos_jugados >= TORNEOS_REQUERIDOS_MASTER
                                ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5"
                                : ""
                                }`}
                            >
                              {formatTorneosMasterBadge(r, TORNEOS_TOTALES_ANIO)}
                            </Badge>
                            {(r.torneos_categoria_superior ?? 0) > 0 && (
                              <span
                                className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5"
                                title="Incluye torneo(s) jugado(s) en categoría superior"
                              >
                                ({r.torneos_en_categoria} + {r.torneos_categoria_superior} cat. sup.)
                              </span>
                            )}
                            {(r.torneos_categoria_anterior ?? 0) > 0 && (
                              <span
                                className="text-[10px] text-muted-foreground mt-0.5"
                                title="Incluye torneos de su categoría anterior antes del ascenso"
                              >
                                ({r.torneos_en_categoria} + {r.torneos_categoria_anterior} ant.)
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={r.master_status ?? "auto"}
                            disabled={updatingStatusId === r.jugador_id}
                            onValueChange={(val) =>
                              handleCambiarMasterStatus(r, val as MasterStatus)
                            }
                          >
                            <SelectTrigger className="h-8 w-[170px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="auto">Auto</SelectItem>
                              <SelectItem value="ascendido_habilitado">
                                Ascendido (Habilitar)
                              </SelectItem>
                              <SelectItem value="clasificado_manual">
                                Forzar Clasificado
                              </SelectItem>
                              <SelectItem value="baja_master">
                                Baja / No Juega
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {r.puntos_totales}
                          {r.puntos_ascenso > 0 && (
                            <span
                              className="text-xs text-primary ml-1"
                              title="Incluye puntos por ascenso"
                            >
                              (+{r.puntos_ascenso})
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => abrirDetalle(r)}
                            title="Ver detalle"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : (
        /* VISTA ADMIN: CLASIFICADOS AL MASTER + SUPLENTES */
        <div className="space-y-4">
          <Card className="border-primary/20">
            <CardHeader className="pb-3 flex flex-row items-center justify-between flex-wrap gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Star className="h-4 w-4 text-primary fill-primary" />
                  Clasificados Titulares ({clasificadosMaster.length}/{cupoActual ?? 16})
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Jugadores habilitados dentro del cupo de la categoría sin alterar sus puntos del
                  Ranking General.
                </p>
              </div>
              <Button size="sm" onClick={handleAbrirPlaca} className="gap-1.5 font-bold">
                <Sparkles className="h-4 w-4" />
                Generar Placa Master
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {clasificadosMaster.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  Aún no hay jugadores clasificados en esta selección.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16 text-center">Cupo</TableHead>
                      <TableHead>Jugador</TableHead>
                      <TableHead className="text-center">Puesto Gral.</TableHead>
                      <TableHead className="text-center">Torneos</TableHead>
                      <TableHead>Estado Master</TableHead>
                      <TableHead className="text-right">Puntos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {clasificadosMaster.map((r, idx) => (
                      <TableRow key={r.jugador_id} className="bg-primary/5">
                        <TableCell className="text-center">
                          <Badge className="font-black">
                            #{r.posicion_master ?? idx + 1}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-bold">
                            {r.jugador_apellido}, {r.jugador_nombre}
                          </div>
                          {esSuma8 && (
                            <Badge
                              variant="outline"
                              className="mt-1 text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400"
                            >
                              + Compañero/a a confirmar ({sumaLabelActiva})
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs text-muted-foreground">
                          #{r.posicion}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="inline-flex flex-col items-center">
                            <Badge variant="outline" className="font-mono">
                              {formatTorneosMasterBadge(r, TORNEOS_TOTALES_ANIO)}
                            </Badge>
                            {(r.torneos_categoria_superior ?? 0) > 0 && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                                ({r.torneos_en_categoria} + {r.torneos_categoria_superior} cat. sup.)
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={r.master_status ?? "auto"}
                            disabled={updatingStatusId === r.jugador_id}
                            onValueChange={(val) =>
                              handleCambiarMasterStatus(r, val as MasterStatus)
                            }
                          >
                            <SelectTrigger className="h-8 w-[170px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="auto">Auto</SelectItem>
                              <SelectItem value="ascendido_habilitado">
                                Ascendido (Habilitar)
                              </SelectItem>
                              <SelectItem value="clasificado_manual">
                                Forzar Clasificado
                              </SelectItem>
                              <SelectItem value="baja_master">
                                Baja / No Juega
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right font-black text-primary">
                          {r.puntos_totales}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card className="border-dashed">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-500" />
                Suplentes Oficiales ({suplentesMaster.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {suplentesMaster.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground italic">
                  Sin suplentes habilitados en esta categoría.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-20 text-center">Orden</TableHead>
                      <TableHead>Jugador</TableHead>
                      <TableHead className="text-center">Torneos</TableHead>
                      <TableHead className="text-right">Puntos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {suplentesMaster.map((r, idx) => (
                      <TableRow key={r.jugador_id}>
                        <TableCell className="text-center">
                          <Badge variant="outline">
                            Sup. #{r.orden_suplente ?? idx + 1}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">
                          {r.jugador_apellido}, {r.jugador_nombre}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="inline-flex flex-col items-center">
                            <Badge variant="outline" className="font-mono">
                              {formatTorneosMasterBadge(r, TORNEOS_TOTALES_ANIO)}
                            </Badge>
                            {(r.torneos_categoria_superior ?? 0) > 0 && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                                ({r.torneos_en_categoria} + {r.torneos_categoria_superior} cat. sup.)
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {r.puntos_totales}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={visibilidadOpen} onOpenChange={setVisibilidadOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-primary" />
              Visibilidad de Torneos en el Ranking Público ({filtroAnio})
            </DialogTitle>
            <DialogDescription>
              Cuando cerrás un torneo, sus puntos se calculan acá en el panel de Admin para que los
              revises tranquilo, pero quedan <strong>ocultos para los jugadores</strong> hasta que
              los publiques. Podés publicar u ocultar cualquier torneo en cualquier momento.
            </DialogDescription>
          </DialogHeader>

          {torneosVisibilidad.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No hay torneos cerrados o con puntos calculados en {filtroAnio}.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap rounded-lg border bg-muted/30 p-3">
                <div className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {torneosVisibilidad.filter((t) => t.ranking_publicado).length}
                  </span>{" "}
                  publicado(s) ·{" "}
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {torneosOcultos.length}
                  </span>{" "}
                  oculto(s) en revisión
                </div>
                <div className="flex items-center gap-2">
                  {torneosOcultos.length > 0 && (
                    <Button
                      size="sm"
                      disabled={updatingVisibilidad}
                      onClick={() =>
                        handlePublicarLoteTorneos(
                          torneosOcultos.map((t) => t.id),
                          true
                        )
                      }
                      className="h-8 gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Publicar Todos ({torneosOcultos.length})
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={abrirVistaPublica}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir Ranking Público
                  </Button>
                </div>
              </div>

              <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                {torneosVisibilidad.map((t) => {
                  const generoLabel =
                    t.genero === "caballeros"
                      ? "Caballeros"
                      : t.genero === "damas"
                        ? "Damas"
                        : t.genero === "mixto"
                          ? "Mixto"
                          : "";
                  return (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${t.ranking_publicado
                        ? "bg-background"
                        : "border-amber-500/40 bg-amber-500/5"
                        }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm truncate">{t.nombre}</span>
                          {t.numero_fecha && (
                            <Badge variant="outline" className="text-[10px] h-5 px-1.5">
                              Fecha {t.numero_fecha}
                            </Badge>
                          )}
                          <Badge variant="secondary" className="text-[10px] h-5 px-1.5">
                            {generoLabel ? `${generoLabel} · ` : ""}
                            {t.categoria_nombre}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                          {t.fecha_inicio && (
                            <span>
                              {new Date(t.fecha_inicio).toLocaleDateString("es-AR")}
                            </span>
                          )}
                          <span>· {t.jugadores_count} registros de puntos</span>
                          {t.ranking_publicado ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                              · <Eye className="h-3 w-3" /> Visible para jugadores
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                              · <EyeOff className="h-3 w-3" /> Oculto (solo Admin)
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {t.ranking_publicado ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updatingVisibilidad}
                            onClick={() => handleTogglePublicarTorneo(t.id, false)}
                            className="h-8 gap-1.5 text-xs"
                          >
                            <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                            Ocultar
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            disabled={updatingVisibilidad}
                            onClick={() => handleTogglePublicarTorneo(t.id, true)}
                            className="h-8 gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Publicar
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setVisibilidadOpen(false)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={detalleOpen} onOpenChange={setDetalleOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {detalleJugador
                ? `${detalleJugador.jugador_apellido}, ${detalleJugador.jugador_nombre}`
                : "Detalle"}
            </DialogTitle>
            <DialogDescription>
              Desglose de puntos por torneo en {filtroAnio}
              {detalleJugador?.jugador_club ? ` · ${detalleJugador.jugador_club}` : ""}
            </DialogDescription>
          </DialogHeader>
          {loadingDetalle ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Cargando...</p>
          ) : detalleData.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No hay torneos cargados para este jugador con los filtros actuales.
            </p>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto">
              {detalleData.map((d, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-3 rounded-md border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm flex items-center gap-2 flex-wrap">
                      <span className="truncate">{d.torneo_nombre}</span>
                      {d.ranking_publicado === false && (
                        <Badge
                          variant="outline"
                          className="h-4 px-1.5 text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10 gap-1"
                        >
                          <EyeOff className="h-2.5 w-2.5" />
                          Oculto al público
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap mt-0.5">
                      {d.fecha && <span>{new Date(d.fecha).toLocaleDateString()}</span>}
                      {d.numero_fecha && (
                        <Badge variant="outline" className="h-4 px-1 text-[10px]">
                          Fecha {d.numero_fecha}
                        </Badge>
                      )}
                      <span>· {INSTANCIA_LABEL[d.instancia]}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-base">{d.puntos}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {d.puntos_base}
                      {d.multiplicador !== 1 && ` × ${d.multiplicador}`}
                    </div>
                  </div>
                </div>
              ))}
              {detalleJugador && detalleJugador.puntos_ascenso > 0 && (
                <div className="flex items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm flex items-center gap-1.5">
                      <ArrowUpCircle className="h-3.5 w-3.5 text-primary" />
                      Puntos por ascenso
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Transferidos de categoría anterior (50%)
                      {detalleAscensoNotas && (
                        <span className="block mt-1 font-medium text-primary">
                          Nota: {detalleAscensoNotas}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="font-bold text-base">{detalleJugador.puntos_ascenso}</div>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t font-semibold">
                <span>Total</span>
                <span>
                  {detalleData.reduce((acc, d) => acc + d.puntos, 0) +
                    (detalleJugador?.puntos_ascenso ?? 0)}{" "}
                  pts
                </span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Ascenso */}
      <Dialog
        open={ascensoOpen}
        onOpenChange={(o) => {
          setAscensoOpen(o);
          if (!o) resetAscensoForm();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowUpCircle className="h-5 w-5" />
              Registrar ascenso
            </DialogTitle>
            <DialogDescription>
              El jugador sube de categoría y se transfiere la mitad de sus puntos a la nueva
              categoría. Sus torneos jugados en la categoría anterior sumarán para el mínimo de 4/7
              del Master.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground">Buscar jugador</label>
              <Input
                value={ascensoJugadorBusqueda}
                onChange={(e) => buscarJugadoresAscenso(e.target.value)}
                placeholder="Nombre o apellido..."
              />
              {ascensoJugadores.length > 0 && (
                <div className="border rounded-md mt-1 max-h-40 overflow-y-auto">
                  {ascensoJugadores.map((j) => {
                    const catLabel = j.cat_nombre;
                    return (
                      <button
                        key={j.id}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-muted/50 flex justify-between"
                        onClick={() => seleccionarJugadorAscenso(j)}
                      >
                        <span>
                          {j.apellido}, {j.nombre}
                        </span>
                        {catLabel && (
                          <span className="text-muted-foreground text-xs">{catLabel}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {ascensoJugadorId && (
              <>
                <div>
                  <label className="text-xs text-muted-foreground">Categoría origen</label>
                  <Select
                    value={ascensoCatOrigen}
                    onValueChange={async (catId) => {
                      setAscensoCatOrigen(catId);
                      const { data: rd } = await supabase
                        .from("ranking_jugadores")
                        .select("puntos")
                        .eq("jugador_id", ascensoJugadorId)
                        .eq("categoria_id", catId)
                        .eq("anio", filtroAnio);
                      const totalT = (rd ?? []).reduce((acc, r) => acc + r.puntos, 0);
                      const { data: ap } = await supabase
                        .from("ascensos")
                        .select("puntos_transferidos")
                        .eq("jugador_id", ascensoJugadorId)
                        .eq("categoria_destino_id", catId)
                        .eq("anio", filtroAnio);
                      const totalA = (ap ?? []).reduce(
                        (acc, a) => acc + a.puntos_transferidos,
                        0
                      );
                      setAscensoPuntosOrigen(totalT + totalA);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      {categorias.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.genero === "caballeros"
                            ? "Cab."
                            : c.genero === "damas"
                              ? "Dam."
                              : "Mix."}{" "}
                          {c.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">
                    Categoría destino (a la que asciende)
                  </label>
                  <Select value={ascensoCatDestino} onValueChange={setAscensoCatDestino}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoriasOrigenGenero
                        .filter((c) => c.id !== ascensoCatOrigen)
                        .map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.genero === "caballeros"
                              ? "Cab."
                              : c.genero === "damas"
                                ? "Dam."
                                : "Mix."}{" "}
                            {c.nombre}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="rounded-md border p-3 bg-muted/30 space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground font-medium">
                      Puntos en categoría origen (Editables)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={ascensoPuntosOrigen}
                      onChange={(e) =>
                        setAscensoPuntosOrigen(Number(e.target.value) || 0)
                      }
                      className="h-8 font-bold text-sm bg-background"
                    />
                  </div>
                  <div className="flex justify-between text-sm text-primary font-medium border-t pt-1.5">
                    <span>Puntos transferidos a nueva categoría (50%)</span>
                    <span className="font-bold">
                      {Math.floor(ascensoPuntosOrigen / 2)} pts
                    </span>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Notas (opcional)</label>
                  <Input
                    value={ascensoNotas}
                    onChange={(e) => setAscensoNotas(e.target.value)}
                    placeholder="Ej: Ascenso por decisión del comité"
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAscensoOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={guardarAscenso}
              disabled={savingAscenso || !ascensoJugadorId}
            >
              <Save className="h-4 w-4" />
              Confirmar ascenso
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lista de ascensos */}
      {ascensosList.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowUpCircle className="h-4 w-4" />
              Ascensos registrados ({filtroAnio})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Jugador</TableHead>
                  <TableHead>De</TableHead>
                  <TableHead>A</TableHead>
                  <TableHead className="text-right">Pts transferidos</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ascensosList.map((a) => {
                  const catOr = categorias.find((c) => c.id === a.categoria_origen_id);
                  const catDe = categorias.find((c) => c.id === a.categoria_destino_id);
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.jugador_apellido}, {a.jugador_nombre}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {catOr?.nombre ?? "?"}
                      </TableCell>
                      <TableCell className="text-sm">{catDe?.nombre ?? "?"}</TableCell>
                      <TableCell className="text-right font-bold">
                        {a.puntos_transferidos}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => eliminarAscenso(a.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <MasterPlacaModal
        open={placaOpen}
        onOpenChange={setPlacaOpen}
        categoriaNombre={nombreCategoriaPlaca}
        categoriaGenero={
          categoriaSeleccionada?.genero ??
          (filtroGenero !== "todos" ? filtroGenero : "caballeros")
        }
        anio={filtroAnio}
        cupo={cupoActual ?? (esSuma8 ? 8 : 16)}
        clasificados={placaClasificados}
        suplentes={placaSuplentes}
        clubNombre={clubBrand.nombre}
        clubLogoUrl={clubBrand.logoUrl}
      />

      {/* Modal: Sincronización de Llaves y Reversión de Puntos */}
      <Dialog open={syncModalOpen} onOpenChange={setSyncModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-indigo-500" />
              Sincronización de Llaves y Reversión de Puntos ({filtroAnio})
            </DialogTitle>
            <DialogDescription>
              Revisa qué torneos tienen correcciones aplicadas o diferencias entre el cuadro eliminatorio (Llaves) y la tabla de puntos. Cada sincronización guarda automáticamente un respaldo previo para que puedas revertir en 1 clic si lo necesitás.
            </DialogDescription>
          </DialogHeader>

          {loadingSyncAudit ? (
            <div className="flex items-center justify-center py-10 gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Auditando llaves y respaldos de torneos...
            </div>
          ) : syncAuditItems.length === 0 ? (
            <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
              Todos los cuadros eliminatorios están sincronizados y no hay cambios pendientes.
            </div>
          ) : (
            <div className="space-y-3 py-2">
              {syncAuditItems.map((item) => {
                const isBusy =
                  processingSyncTorneoId === item.torneo_id ||
                  processingSyncTorneoId === "ALL";
                const generoLabel =
                  item.genero === "damas"
                    ? "Damas"
                    : item.genero === "caballeros"
                      ? "Caballeros"
                      : "Mixto";

                return (
                  <div
                    key={item.torneo_id}
                    className="rounded-lg border bg-card p-3.5 space-y-2.5 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm">{item.torneo_nombre}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {item.categoria_nombre} {generoLabel}
                          </Badge>
                          {item.multiplicador > 1 && (
                            <Badge className="text-[10px] bg-primary/15 text-primary border-primary/30">
                              x{item.multiplicador} pts
                            </Badge>
                          )}
                          {item.esta_revertido_manual ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-500/50 text-amber-600 dark:text-amber-400 bg-amber-500/10"
                            >
                              Revertido a estado anterior
                            </Badge>
                          ) : item.tiene_diferencias_con_llave ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-500/50 text-amber-600 dark:text-amber-400 bg-amber-500/10"
                            >
                              Pendiente de sincronizar con Llave
                            </Badge>
                          ) : (
                            <Badge className="text-[10px] bg-emerald-600 text-white border-none">
                              Sincronizado con Llave (Reversible)
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Fecha {item.numero_fecha ?? "—"} · Inicio: {item.fecha_inicio}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(item.tiene_diferencias_con_llave || item.esta_revertido_manual) && (
                          <Button
                            size="sm"
                            disabled={isBusy}
                            onClick={() =>
                              handleSincronizarTorneoConLlave(
                                item.torneo_id,
                                item.torneo_nombre
                              )
                            }
                            className="gap-1.5 h-8 text-xs font-semibold"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            Sincronizar con Llave
                          </Button>
                        )}
                        {item.tiene_snapshot_reversible && !item.esta_revertido_manual && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() =>
                              handleRevertirTorneoRanking(
                                item.torneo_id,
                                item.torneo_nombre
                              )
                            }
                            className="gap-1.5 h-8 text-xs border-destructive/40 text-destructive hover:bg-destructive/10"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" />
                            )}
                            Revertir al estado anterior
                          </Button>
                        )}
                      </div>
                    </div>

                    {item.diferencias.length > 0 && (
                      <div className="rounded-md bg-muted/40 border px-3 py-2 text-xs space-y-1">
                        {item.diferencias.map((d) => (
                          <div
                            key={d.jugador_id}
                            className="flex items-center justify-between gap-2 py-0.5"
                          >
                            <span className="font-medium">{d.jugador_nombre}</span>
                            {item.tiene_diferencias_con_llave ? (
                              <span className="text-muted-foreground">
                                En Ranking:{" "}
                                <strong>
                                  {INSTANCIA_LABEL[d.instancia_actual]} ({d.puntos_actuales} pts)
                                </strong>{" "}
                                → En Llave:{" "}
                                <strong className="text-primary">
                                  {INSTANCIA_LABEL[d.instancia_llave]} ({d.puntos_llave} pts)
                                </strong>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                Corregido a{" "}
                                <strong className="text-emerald-600 dark:text-emerald-400">
                                  {INSTANCIA_LABEL[d.instancia_actual]} ({d.puntos_actuales} pts)
                                </strong>{" "}
                                {item.torneo_id === GS_6TA_DAMAS_TORNEO_ID
                                  ? "(Antes: Subcampeón · 400 pts)"
                                  : d.puntos_llave !== d.puntos_actuales
                                    ? `(Antes: ${INSTANCIA_LABEL[d.instancia_llave]} · ${d.puntos_llave} pts)`
                                    : ""}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <DialogFooter className="flex flex-col sm:flex-row sm:justify-between gap-2">
            <div>
              {syncAuditItems.some(
                (i) => i.tiene_snapshot_reversible && !i.esta_revertido_manual
              ) && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={processingSyncTorneoId !== null}
                    onClick={handleRevertirTodasLasSincronizaciones}
                    className="gap-1.5"
                  >
                    {processingSyncTorneoId === "ALL" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    Revertir todas las correcciones
                  </Button>
                )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={cargarAuditoriaSincronizacion}
                disabled={loadingSyncAudit}
              >
                <RefreshCw className="h-4 w-4 mr-1" />
                Actualizar auditoría
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setSyncModalOpen(false)}>
                Cerrar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
