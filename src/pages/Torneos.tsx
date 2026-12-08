import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchClubActiveSeason, getTorneoSeason, isTorneoArchived, SEASON_2026 } from "@/lib/seasonService";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Pencil, Trash2, Calendar as CalIcon, MapPin, Award, Link2, Globe, ExternalLink, Settings, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useQueryClient } from "@tanstack/react-query";
import { calcularRankingTorneo, recalcularTodosLosAscensos } from "@/lib/ranking";
import type { Database } from "@/integrations/supabase/types";
import { TorneoFranjasDialog } from "@/components/torneos/TorneoFranjasDialog";
import { CanchasAsignadasField } from "@/components/torneos/CanchasAsignadasField";

import {
  ESTADO_TORNEO_LABELS as ESTADO_LABELS,
  ESTADO_TORNEO_BADGE,
  ESTADO_TORNEO_ORDEN,
  type EstadoTorneo,
} from "@/lib/estadoTorneo";

type Torneo = Database["public"]["Tables"]["torneos"]["Row"];
type Categoria = Database["public"]["Tables"]["categorias"]["Row"];
type TipoTorneo = Database["public"]["Enums"]["tipo_torneo"];
type Genero = Database["public"]["Enums"]["genero_categoria"];

interface FormState {
  nombre: string;
  tipo: TipoTorneo;
  categoria_id: string;
  categoria_libre: string;
  genero: Genero | "";
  fecha_inicio: string;
  fecha_fin: string;
  sede: string;
  costo_inscripcion: string;
  premios: string;
  estado: EstadoTorneo;
  notas: string;
  numero_fecha: string;
  multiplicador_puntos: string;
  cupo_maximo: string;
  canchas_count: string;
  costo_fecha_jugador: string;
  costo_fecha_cancha: string;
  porcentaje_premios: string;
  desafio_semanas: string;
  ingresos_sponsors: string;
  gastos_trofeos: string;
  gastos_regalos: string;
  modalidad: string;
  datos_bancarios: string;
  canchas_asignadas: number[];
}

const emptyForm: FormState = {
  nombre: "",
  tipo: "oficial",
  categoria_id: "",
  categoria_libre: "",
  genero: "",
  fecha_inicio: "",
  fecha_fin: "",
  sede: "",
  costo_inscripcion: "",
  premios: "",
  estado: "inscripciones_abiertas",
  notas: "",
  numero_fecha: "",
  multiplicador_puntos: "1",
  cupo_maximo: "",
  canchas_count: "3",
  costo_fecha_jugador: "10000",
  costo_fecha_cancha: "22000",
  porcentaje_premios: "60",
  desafio_semanas: "8",
  ingresos_sponsors: "0",
  gastos_trofeos: "0",
  gastos_regalos: "0",
  modalidad: "individual",
  datos_bancarios: "",
  canchas_asignadas: [1, 2, 3],
};

function GestionFechasDialog({ torneos, fetchAll }: { torneos: any[]; fetchAll: () => void }) {
  const { clubId } = useAuth();
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const [loadingRecalcularFecha, setLoadingRecalcularFecha] = useState<number | null>(null);
  const [loadingPublicarFecha, setLoadingPublicarFecha] = useState<number | null>(null);

  const fechas = Array.from(new Set(torneos.filter(t => t.numero_fecha != null).map(t => t.numero_fecha))).sort((a, b) => b - a);

  const handleRecalcularFecha = async (fecha: number) => {
    try {
      setLoadingRecalcularFecha(fecha);
      const torneosFecha = torneos.filter(t => t.numero_fecha === fecha && t.estado === "finalizado");
      if (torneosFecha.length === 0) {
        toast.error("No hay torneos finalizados en esta fecha");
        return;
      }
      let successCount = 0;
      for (const t of torneosFecha) {
        // Pasamos true para saltar el recálculo de ascensos individual por cada torneo
        const res = await calcularRankingTorneo(t.id, true);
        if (res.ok) successCount++;
      }

      // Hacer el recálculo de ascensos UNA SOLA VEZ al final para todos
      if (torneosFecha.length > 0) {
        const anio = new Date(torneosFecha[0].fecha_inicio).getFullYear();
        await recalcularTodosLosAscensos(anio, clubId);
      }

      toast.success(`Ranking recalculado para ${successCount} torneos de la fecha ${fecha}`);
      queryClient.invalidateQueries({ queryKey: ["ranking"] });
    } finally {
      setLoadingRecalcularFecha(null);
    }
  };

  const handleTogglePublicar = async (fecha: number, currentEstado: boolean) => {
    try {
      setLoadingPublicarFecha(fecha);
      const nuevoEstado = !currentEstado;
      const torneosFecha = torneos.filter(t => t.numero_fecha === fecha);
      const ids = torneosFecha.map(t => t.id);
      const { error } = await supabase.from("torneos").update({ ranking_publicado: nuevoEstado }).in("id", ids);
      if (error) {
        toast.error("Error al actualizar la visibilidad: " + error.message);
      } else {
        toast.success(`Ranking de la fecha ${fecha} ${nuevoEstado ? 'publicado' : 'ocultado'}`);
        queryClient.invalidateQueries({ queryKey: ["ranking"] });
        fetchAll();
      }
    } finally {
      setLoadingPublicarFecha(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">Gestión de Fechas</Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Gestión Masiva por Fechas</DialogTitle>
          <DialogDescription>
            Recalcula el ranking o publica/oculta los resultados de una fecha completa.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4 max-h-[60vh] overflow-y-auto">
          {fechas.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center">No hay torneos con número de fecha asignado.</p>
          ) : (
            fechas.map(f => {
              const torneosFecha = torneos.filter(t => t.numero_fecha === f);
              const publicados = torneosFecha.some(t => t.ranking_publicado);

              return (
                <div key={f} className="flex items-center justify-between p-3 border rounded-md">
                  <div>
                    <h3 className="font-semibold text-sm">Fecha {f}</h3>
                    <p className="text-xs text-muted-foreground">{torneosFecha.length} torneos</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={loadingRecalcularFecha === f || loadingPublicarFecha === f} onClick={() => handleRecalcularFecha(f)}>
                      {loadingRecalcularFecha === f ? "Cargando..." : "Recalcular Ranking"}
                    </Button>
                    <Button
                      size="sm"
                      variant={publicados ? "default" : "outline"}
                      disabled={loadingPublicarFecha === f}
                      onClick={() => handleTogglePublicar(f, publicados)}
                      className={publicados ? "bg-green-600 hover:bg-green-700 text-white" : "text-muted-foreground"}
                    >
                      {loadingPublicarFecha === f ? "Cargando..." : (publicados ? "Publicado (Visible)" : "No publicado")}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function Torneos() {
  const { clubId, isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [torneos, setTorneos] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [activeSeason, setActiveSeason] = useState<number>(new Date().getFullYear());
  const [seasonFilter, setSeasonFilter] = useState<number | "todas">(new Date().getFullYear());

  const fetchAll = async () => {
    setLoading(true);
    let torneosQuery = supabase.from("torneos").select("*").order("fecha_inicio", { ascending: false });
    let categoriasQuery = supabase.from("categorias").select("*").eq("activa", true).order("orden");

    if (clubId) {
      torneosQuery = torneosQuery.eq("club_id", clubId);
      categoriasQuery = categoriasQuery.eq("club_id", clubId);
    }

    const [{ data: t, error: et }, { data: c, error: ec }, clubSeason] = await Promise.all([
      torneosQuery,
      categoriasQuery,
      fetchClubActiveSeason(clubId),
    ]);
    if (et) toast.error("Error cargando torneos: " + et.message);
    if (ec) toast.error("Error cargando categorías: " + ec.message);
    setActiveSeason(clubSeason);
    setSeasonFilter((prev) => (prev === new Date().getFullYear() && clubSeason !== prev ? clubSeason : prev));
    setTorneos(t ?? []);
    setCategorias(c ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (t: any) => {
    setEditing(t);
    setForm({
      nombre: t.nombre,
      tipo: t.tipo,
      categoria_id: t.categoria_id ?? "",
      categoria_libre: t.categoria_libre ?? "",
      genero: t.genero ?? "",
      fecha_inicio: t.fecha_inicio,
      fecha_fin: t.fecha_fin ?? "",
      sede: t.sede ?? "",
      costo_inscripcion: t.costo_inscripcion?.toString() ?? "",
      premios: t.premios ?? "",
      estado: t.estado,
      notas: t.notas ?? "",
      numero_fecha: t.numero_fecha?.toString() ?? "",
      multiplicador_puntos: t.multiplicador_puntos?.toString() ?? "1",
      cupo_maximo: t.cupo_maximo?.toString() ?? "",
      canchas_count: t.canchas_count?.toString() ?? "3",
      costo_fecha_jugador: t.costo_fecha_jugador?.toString() ?? "10000",
      costo_fecha_cancha: t.costo_fecha_cancha?.toString() ?? "22000",
      porcentaje_premios: t.porcentaje_premios?.toString() ?? "60",
      desafio_semanas: t.desafio_semanas?.toString() ?? "8",
      ingresos_sponsors: t.ingresos_sponsors?.toString() ?? "0",
      gastos_trofeos: t.gastos_trofeos?.toString() ?? "0",
      gastos_regalos: t.gastos_regalos?.toString() ?? "0",
      modalidad: (t.modalidad === "liga_parejas" || t.notas?.includes("[SISTEMA:liga_parejas]"))
        ? "liga_parejas"
        : (t.modalidad ?? "individual"),
      datos_bancarios: t.datos_bancarios ?? "",
      canchas_asignadas: Array.isArray(t.canchas_asignadas) && t.canchas_asignadas.length > 0
        ? [...t.canchas_asignadas].map(Number).sort((a, b) => a - b)
        : t.canchas_count
          ? Array.from({ length: Math.min(6, Math.max(1, Number(t.canchas_count))) }, (_, i) => i + 1)
          : [1, 2, 3],
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.nombre.trim()) {
      toast.error("El nombre es obligatorio");
      return;
    }
    if (!form.fecha_inicio) {
      toast.error("La fecha de inicio es obligatoria");
      return;
    }
    if (form.tipo === "oficial" && !form.categoria_id) {
      toast.error("Seleccioná una categoría para el torneo oficial");
      return;
    }
    if (form.canchas_asignadas.length === 0) {
      toast.error("Seleccioná al menos una cancha activa para el torneo");
      return;
    }
    if ((form.tipo === "americano" || form.tipo === "americano_individual") && !form.categoria_libre.trim()) {
      toast.error("Indicá la categoría del torneo");
      return;
    }
    if (form.tipo === "americano_individual") {
      if (!form.canchas_count || Number(form.canchas_count) < 1) {
        toast.error("Indicá una cantidad válida de canchas");
        return;
      }
      if (!form.costo_fecha_jugador || Number(form.costo_fecha_jugador) < 0) {
        toast.error("Indicá un costo por jugador válido");
        return;
      }
      if (!form.costo_fecha_cancha || Number(form.costo_fecha_cancha) < 0) {
        toast.error("Indicá un costo de cancha válido");
        return;
      }
      if (!form.porcentaje_premios || Number(form.porcentaje_premios) < 0 || Number(form.porcentaje_premios) > 100) {
        toast.error("Indicá un porcentaje de premios válido (0-100)");
        return;
      }
      if ((Number(form.desafio_semanas) || 0) < 7) {
        toast.error("La duración del torneo Desafío debe ser de al menos 7 semanas.");
        return;
      }
    }

    let computedFechaFin = form.fecha_fin || null;
    if (form.tipo === "americano_individual") {
      const semanasVal = Math.max(7, Number(form.desafio_semanas) || 8);
      const start = new Date(form.fecha_inicio + "T00:00:00");
      const end = new Date(start.getTime() + (semanasVal - 1) * 7 * 24 * 60 * 60 * 1000);
      const ey = end.getFullYear();
      const em = String(end.getMonth() + 1).padStart(2, "0");
      const ed = String(end.getDate()).padStart(2, "0");
      computedFechaFin = `${ey}-${em}-${ed}`;
    }

    let finalNotas = form.notas.trim() || null;
    if (form.modalidad === "liga_parejas") {
      if (!finalNotas) {
        finalNotas = "[SISTEMA:liga_parejas]";
      } else if (!finalNotas.includes("[SISTEMA:liga_parejas]")) {
        finalNotas = `${finalNotas} [SISTEMA:liga_parejas]`;
      }
    } else if (finalNotas?.includes("[SISTEMA:liga_parejas]")) {
      finalNotas = finalNotas.replace(/\[SISTEMA:liga_parejas\]/g, "").trim() || null;
    }

    const payload: any = {
      nombre: form.nombre.trim(),
      tipo: form.tipo,
      categoria_id: form.tipo === "oficial" ? form.categoria_id : null,
      categoria_libre: (form.tipo === "americano" || form.tipo === "americano_individual") ? form.categoria_libre.trim() : null,
      genero: form.genero || null,
      fecha_inicio: form.fecha_inicio,
      fecha_fin: computedFechaFin,
      sede: form.sede.trim() || null,
      costo_inscripcion: form.costo_inscripcion ? Number(form.costo_inscripcion) : null,
      premios: form.premios.trim() || null,
      estado: form.estado,
      notas: finalNotas,
      numero_fecha: form.numero_fecha ? Number(form.numero_fecha) : null,
      multiplicador_puntos: form.multiplicador_puntos ? Number(form.multiplicador_puntos) : 1,
      cupo_maximo: form.cupo_maximo ? Number(form.cupo_maximo) : null,
      canchas_count: form.tipo === "americano_individual" ? Number(form.canchas_count) : form.canchas_asignadas.length,
      costo_fecha_jugador: form.tipo === "americano_individual" ? Number(form.costo_fecha_jugador) : null,
      costo_fecha_cancha: form.tipo === "americano_individual" ? Number(form.costo_fecha_cancha) : null,
      porcentaje_premios: form.tipo === "americano_individual" ? Number(form.porcentaje_premios) : null,
      desafio_semanas: form.tipo === "americano_individual" ? Math.max(7, Number(form.desafio_semanas) || 8) : null,
      ingresos_sponsors: form.tipo === "americano_individual" ? Number(form.ingresos_sponsors) || 0 : null,
      gastos_trofeos: form.tipo === "americano_individual" ? Number(form.gastos_trofeos) || 0 : null,
      gastos_regalos: form.tipo === "americano_individual" ? Number(form.gastos_regalos) || 0 : null,
      modalidad: form.tipo === "americano_individual" ? (form.modalidad === "liga_parejas" ? "parejas" : (form.modalidad || "individual")) : null,
      datos_bancarios: form.datos_bancarios || null,
      club_id: clubId, // Se asigna automáticamente al club del admin
      canchas_asignadas: [...form.canchas_asignadas].sort((a, b) => a - b),
      canchas_disponibles: form.tipo === "oficial" ? form.canchas_asignadas.length : null,
      ...(form.estado === "finalizado" && (!editing || editing.estado !== "finalizado")
        ? { ranking_publicado: false }
        : {}),
    };

    if (editing) {
      const { error } = await supabase.from("torneos").update(payload).eq("id", editing.id);
      if (error) return toast.error("Error al guardar: " + error.message);
      toast.success("Torneo actualizado");
    } else {
      const { error } = await supabase.from("torneos").insert(payload);
      if (error) return toast.error("Error al crear: " + error.message);
      toast.success("Torneo creado");
    }
    setDialogOpen(false);
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("torneos").delete().eq("id", id);
    if (error) return toast.error("Error al eliminar: " + error.message);
    toast.success("Torneo eliminado");
    fetchAll();
  };

  const handleQuickEstado = async (t: any, estado: EstadoTorneo) => {
    const updatePayload: any = { estado };
    if (estado === "finalizado" && t.estado !== "finalizado") {
      updatePayload.ranking_publicado = false;
    }
    const { error } = await supabase.from("torneos").update(updatePayload).eq("id", t.id);
    if (error) return toast.error("Error: " + error.message);
    // Si pasa a finalizado, calcular ranking automáticamente pero dejarlo oculto al público hasta revisión
    if (estado === "finalizado") {
      const res = await calcularRankingTorneo(t.id);
      if (res.ok) {
        toast.success(
          `Torneo cerrado y ranking calculado (${res.jugadoresConPuntos} registros). Queda oculto al público hasta que lo publiques desde la sección Ranking.`
        );
        queryClient.invalidateQueries({ queryKey: ["ranking"] });
      } else {
        toast.error("Estado actualizado, pero falló el cálculo de ranking: " + res.error);
      }
    } else {
      toast.success("Estado actualizado");
    }
    fetchAll();
  };

  const handleRecalcularRanking = async (t: any) => {
    const res = await calcularRankingTorneo(t.id);
    if (res.ok) {
      toast.success(
        `Ranking recalculado (${res.jugadoresConPuntos} registros). ${t.ranking_publicado === false
          ? "Sigue oculto al público (podés publicarlo desde Ranking)."
          : "Visible en el Ranking Público."
        }`
      );
      queryClient.invalidateQueries({ queryKey: ["ranking"] });
      fetchAll();
    } else {
      toast.error("Error al recalcular: " + res.error);
    }
  };

  // URLs dinámicas
  const SHARE_INSCRIPCION_URL = `${window.location.origin}/inscribirse`;
  const SHARE_TORNEO_URL = `${window.location.origin}/torneo`;

  const handleCopiarLinkInscripcion = async (t: any) => {
    // Si hay error con el slug, usamos el ID para asegurar que funcione
    const identificador = t.id;
    const url = `${SHARE_INSCRIPCION_URL}/${identificador}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link de inscripción (por ID) copiado");
    } catch {
      window.prompt("Copiá el link:", url);
    }
  };

  const handleCopiarLinkPublico = async (t: any) => {
    const identificador = t.id;
    const url = `${SHARE_TORNEO_URL}/${identificador}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link del muro (por ID) copiado");
    } catch {
      window.prompt("Copiá el link:", url);
    }
  };

  const renderTorneoCard = (t: any) => (
    <Card key={t.id}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <CardTitle className="text-base truncate">{t.nombre}</CardTitle>
              {isTorneoArchived(t, activeSeason) && (
                <Badge variant="outline" className="shrink-0 text-[10px] px-1.5 py-0 h-5 border-amber-500/40 text-amber-600 dark:text-amber-400">
                  Archivo {getTorneoSeason(t)}
                </Badge>
              )}
              {Number(t.multiplicador_puntos) >= 2 && (
                <Badge className="shrink-0 bg-primary text-primary-foreground text-[10px] px-1.5 py-0 h-5">
                  x{Number(t.multiplicador_puntos)}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t.tipo === "americano" ? "Americano" : t.tipo === "americano_individual" ? "Individual" : "Oficial"} · {categoriaNombre(t)}
              {t.numero_fecha && ` · Fecha ${t.numero_fecha}`}
            </p>
          </div>
          <Badge className={`shrink-0 ${ESTADO_TORNEO_BADGE[t.estado as EstadoTorneo]}`}>
            {ESTADO_LABELS[t.estado as EstadoTorneo]}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <CalIcon className="h-3.5 w-3.5" />
          <span>
            {new Date(t.fecha_inicio).toLocaleDateString("es-AR")}
            {t.fecha_fin && ` → ${new Date(t.fecha_fin).toLocaleDateString("es-AR")}`}
          </span>
        </div>
        {t.sede && (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            <span className="truncate">{t.sede}</span>
          </div>
        )}
        {Array.isArray(t.canchas_asignadas) && t.canchas_asignadas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="text-xs text-muted-foreground">Canchas activas:</span>
            {[...t.canchas_asignadas]
              .map(Number)
              .sort((a, b) => a - b)
              .map((num) => (
                <Badge key={num} variant="outline" className="text-[10px] px-1.5 py-0 font-mono">
                  C{num}
                </Badge>
              ))}
          </div>
        )}

        <div className="grid gap-1.5 pt-1">
          <Label className="text-xs text-muted-foreground">Cambiar estado</Label>
          <Select value={t.estado} onValueChange={(v: EstadoTorneo) => handleQuickEstado(t, v)}>
            <SelectTrigger className="h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ESTADO_TORNEO_ORDEN.map((e) => (
                <SelectItem key={e} value={e}>
                  {ESTADO_LABELS[e]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {t.estado === "finalizado" && t.tipo !== "americano_individual" && (
          <div className="space-y-1.5 pt-1">
            {t.tipo === "oficial" && (
              <div className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 bg-muted/30">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  {t.ranking_publicado === false ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="text-amber-600 dark:text-amber-400">
                        Ranking oculto (en revisión)
                      </span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Ranking público visible
                      </span>
                    </>
                  )}
                </div>
                <Link
                  to="/ranking"
                  className="text-[11px] font-semibold text-primary hover:underline shrink-0"
                >
                  Ir a Ranking →
                </Link>
              </div>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() => handleRecalcularRanking(t)}
            >
              <Award className="h-3.5 w-3.5" />
              Recalcular ranking
            </Button>
          </div>
        )}

        {t.tipo === "americano_individual" && (
          <Button
            size="sm"
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
            asChild
          >
            <Link to={`/admin/torneo-individual/${t.id}`}>
              <Settings className="h-3.5 w-3.5 mr-1" />
              Gestionar Americano
            </Link>
          </Button>
        )}

        <div className="flex gap-2 pt-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={() => openEdit(t)}>
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleCopiarLinkInscripcion(t)}
            title="Copiar link de inscripción"
          >
            <Link2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const path = t.tipo === "americano_individual" ? `/torneo-individual/${t.id}` : `/torneo/${t.id}`;
              const url = `${window.location.origin}${path}`;
              navigator.clipboard.writeText(url);
              toast.success("¡Link del muro público copiado!");
            }}
            title="Copiar link del muro de resultados"
          >
            <Globe className="h-3.5 w-3.5" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar torneo?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta acción eliminará "{t.nombre}" y no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => handleDelete(t.id)}>
                  Eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        {t.tipo !== "americano_individual" && (
          <TorneoFranjasDialog torneo={t} onUpdateCanchas={() => fetchAll()} />
        )}
      </CardContent>
    </Card>
  );

  const torneosBySeason =
    seasonFilter === "todas"
      ? torneos
      : torneos.filter((t) => getTorneoSeason(t) === seasonFilter);
  const torneosOficiales = torneosBySeason.filter(t => t.tipo !== "americano_individual");
  const torneosSemanales = torneosBySeason.filter(t => t.tipo === "americano_individual");

  const categoriaNombre = (t: Torneo) => {
    if (t.tipo === "americano" || t.tipo === "americano_individual") return t.categoria_libre ?? "—";
    const c = categorias.find((c) => c.id === t.categoria_id);
    if (!c) return "—";
    return `${c.genero === "caballeros" ? "Cab." : c.genero === "damas" ? "Dam." : "Mix."} ${c.nombre}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Torneos</h1>
          <p className="text-sm text-muted-foreground">
            Crear, editar y cambiar el estado de los torneos.
          </p>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <Button
              type="button"
              size="sm"
              variant={seasonFilter === activeSeason ? "default" : "outline"}
              onClick={() => setSeasonFilter(activeSeason)}
              className="h-7 text-xs font-bold"
            >
              Temporada {activeSeason} (Activa)
            </Button>
            {SEASON_2026 < activeSeason && (
              <Button
                type="button"
                size="sm"
                variant={seasonFilter === SEASON_2026 ? "default" : "outline"}
                onClick={() => setSeasonFilter(SEASON_2026)}
                className="h-7 text-xs font-bold"
              >
                Archivo 2026 (Solo lectura)
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={seasonFilter === "todas" ? "default" : "outline"}
              onClick={() => setSeasonFilter("todas")}
              className="h-7 text-xs"
            >
              Todas
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <GestionFechasDialog torneos={torneos} fetchAll={fetchAll} />
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Nuevo torneo
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editing ? "Editar torneo" : "Nuevo torneo"}</DialogTitle>
                <DialogDescription>
                  Completá los datos del torneo. Los campos marcados son obligatorios.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="nombre">Nombre *</Label>
                  <Input
                    id="nombre"
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    placeholder="Ej: Torneo de Otoño 2026"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label>Tipo *</Label>
                    <Select
                      value={form.tipo}
                      onValueChange={(v: TipoTorneo) =>
                        setForm({ ...form, tipo: v, categoria_id: "", categoria_libre: "" })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="oficial">Oficial</SelectItem>
                        <SelectItem value="americano">Americano</SelectItem>
                        <SelectItem value="americano_individual">Americano Individual (Crown)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Estado *</Label>
                    <Select
                      value={form.estado}
                      onValueChange={(v: EstadoTorneo) => setForm({ ...form, estado: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ESTADO_TORNEO_ORDEN.map((e) => (
                          <SelectItem key={e} value={e}>
                            {ESTADO_LABELS[e]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {form.tipo === "oficial" ? (
                  <div className="grid gap-3">
                    <div className="grid gap-1.5">
                      <Label>Categoría *</Label>
                      <Select
                        value={form.categoria_id}
                        onValueChange={(v) => setForm({ ...form, categoria_id: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Elegir categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {categorias.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.genero === "caballeros" ? "Caballeros" : c.genero === "damas" ? "Damas" : "Mixto"} — {c.nombre}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <CanchasAsignadasField
                      value={form.canchas_asignadas}
                      onChange={(canchas_asignadas) => setForm({ ...form, canchas_asignadas })}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="grid gap-1.5">
                        <Label htmlFor="cat-libre">Categoría *</Label>
                        <Input
                          id="cat-libre"
                          value={form.categoria_libre}
                          onChange={(e) => setForm({ ...form, categoria_libre: e.target.value })}
                          placeholder="Ej: 4ta-5ta"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label>Género</Label>
                        <Select
                          value={form.genero}
                          onValueChange={(v: Genero) => setForm({ ...form, genero: v })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Opcional" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="caballeros">Caballeros</SelectItem>
                            <SelectItem value="damas">Damas</SelectItem>
                            <SelectItem value="mixto">Mixto</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <CanchasAsignadasField
                      value={form.canchas_asignadas}
                      onChange={(canchas_asignadas) =>
                        setForm({
                          ...form,
                          canchas_asignadas,
                          canchas_count:
                            form.tipo === "americano_individual" && canchas_asignadas.length > 0
                              ? String(canchas_asignadas.length)
                              : form.canchas_count,
                        })
                      }
                    />

                    {form.tipo === "americano_individual" && (
                      <div className="border p-3 rounded-md space-y-3 bg-muted/20">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Configuración Desafío</h4>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor="modalidad">Modalidad *</Label>
                            <Select
                              value={form.modalidad || "individual"}
                              onValueChange={(v) => {
                                const currentSemanas = form.desafio_semanas;
                                const currentCanchas = form.canchas_count;
                                if (v === "liga_parejas") {
                                  const nextSemanas = (!currentSemanas || currentSemanas === "8")
                                    ? (currentCanchas === "4" ? "14" : "11")
                                    : currentSemanas;
                                  setForm({ ...form, modalidad: v, desafio_semanas: nextSemanas });
                                } else {
                                  setForm({ ...form, modalidad: v });
                                }
                              }}
                            >
                              <SelectTrigger id="modalidad">
                                <SelectValue placeholder="Modalidad" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="individual">Individual</SelectItem>
                                <SelectItem value="parejas">Parejas Fijas (Escalera / Desafío)</SelectItem>
                                <SelectItem value="liga_parejas">Liga de Parejas (Ida y Vuelta)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="semanas">Semanas / Fechas *</Label>
                            <Input
                              id="semanas"
                              type="number"
                              min="7"
                              value={form.desafio_semanas}
                              onChange={(e) => setForm({ ...form, desafio_semanas: e.target.value })}
                              placeholder="Ej: 8, 11 o 14"
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="canchas-count">Cantidad de Canchas *</Label>
                            <Select
                              value={String(form.canchas_count || "3")}
                              onValueChange={(v) => {
                                const count = Math.max(2, Math.min(6, Number(v) || 3));
                                const nextAsignadas = Array.from({ length: count }, (_, i) => i + 1);
                                setForm({
                                  ...form,
                                  canchas_count: String(count),
                                  canchas_asignadas: nextAsignadas,
                                });
                              }}
                            >
                              <SelectTrigger id="canchas-count">
                                <SelectValue placeholder="Canchas" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="2">2 Canchas (8 jug. / 4 parejas)</SelectItem>
                                <SelectItem value="3">3 Canchas (12 jug. / 6 parejas)</SelectItem>
                                <SelectItem value="4">4 Canchas (16 jug. / 8 parejas)</SelectItem>
                                <SelectItem value="5">5 Canchas (20 jug. / 10 parejas)</SelectItem>
                                <SelectItem value="6">6 Canchas (24 jug. / 12 parejas)</SelectItem>
                              </SelectContent>
                            </Select>
                            <span className="text-[10px] text-muted-foreground mt-0.5 whitespace-nowrap">
                              {form.canchas_count
                                ? `${Number(form.canchas_count) * 4} jugadores (${Number(form.canchas_count) * 2} parejas)`
                                : ""}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor="costo-jugador">Costo por fecha/jugador *</Label>
                            <Input
                              id="costo-jugador"
                              type="number"
                              min="0"
                              value={form.costo_fecha_jugador}
                              onChange={(e) => setForm({ ...form, costo_fecha_jugador: e.target.value })}
                              placeholder="Ej: 10000"
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="costo-cancha">Costo alquiler/cancha/fecha *</Label>
                            <Input
                              id="costo-cancha"
                              type="number"
                              min="0"
                              value={form.costo_fecha_cancha}
                              onChange={(e) => setForm({ ...form, costo_fecha_cancha: e.target.value })}
                              placeholder="Ej: 22000"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor="porc-premios">% para Premios *</Label>
                            <Input
                              id="porc-premios"
                              type="number"
                              min="0"
                              max="100"
                              value={form.porcentaje_premios}
                              onChange={(e) => setForm({ ...form, porcentaje_premios: e.target.value })}
                              placeholder="Ej: 60"
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="sponsors">Ingresos Sponsors</Label>
                            <Input
                              id="sponsors"
                              type="number"
                              value={form.ingresos_sponsors}
                              onChange={(e) => setForm({ ...form, ingresos_sponsors: e.target.value })}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor="trofeos">Gastos Trofeos</Label>
                            <Input
                              id="trofeos"
                              type="number"
                              value={form.gastos_trofeos}
                              onChange={(e) => setForm({ ...form, gastos_trofeos: e.target.value })}
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor="regalos">Gastos Regalos / Extras</Label>
                            <Input
                              id="regalos"
                              type="number"
                              value={form.gastos_regalos}
                              onChange={(e) => setForm({ ...form, gastos_regalos: e.target.value })}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="fi">Fecha inicio *</Label>
                    <Input
                      id="fi"
                      type="date"
                      value={form.fecha_inicio}
                      onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="ff">Fecha fin</Label>
                    <Input
                      id="ff"
                      type="date"
                      value={form.fecha_fin}
                      onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="sede">Sede</Label>
                  <Input
                    id="sede"
                    value={form.sede}
                    onChange={(e) => setForm({ ...form, sede: e.target.value })}
                    placeholder="Club / dirección"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="costo">Costo inscripción</Label>
                    <Input
                      id="costo"
                      type="number"
                      inputMode="decimal"
                      value={form.costo_inscripcion}
                      onChange={(e) => setForm({ ...form, costo_inscripcion: e.target.value })}
                      placeholder="0"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="premios">Premios</Label>
                    <Input
                      id="premios"
                      value={form.premios}
                      onChange={(e) => setForm({ ...form, premios: e.target.value })}
                      placeholder="Ej: $50.000 + trofeos"
                    />
                  </div>
                </div>

                {form.tipo !== "americano_individual" && (
                  <div className="grid gap-1.5 border p-3 rounded-md bg-muted/20">
                    <Label htmlFor="datos_bancarios">Datos Bancarios para Inscripciones (Opcional)</Label>
                    <Input
                      id="datos_bancarios"
                      value={form.datos_bancarios}
                      onChange={(e) => setForm({ ...form, datos_bancarios: e.target.value })}
                      placeholder="Ej: ALIAS.CLUB / CBU: 123... / Titular: Complejo"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Si completas esto, los jugadores podrán subir su comprobante de transferencia al inscribirse.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="nfecha">N° de fecha (1-7)</Label>
                    <Input
                      id="nfecha"
                      type="number"
                      min="1"
                      max="7"
                      value={form.numero_fecha}
                      onChange={(e) => {
                        const v = e.target.value;
                        const mult = v === "4" ? "2" : (form.multiplicador_puntos === "2" && form.numero_fecha === "4") ? "1" : form.multiplicador_puntos;
                        setForm({ ...form, numero_fecha: v, multiplicador_puntos: mult });
                      }}
                      placeholder="Ej: 1, 2, 3..."
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="mult">Multiplicador puntos</Label>
                    <Input
                      id="mult"
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={form.multiplicador_puntos}
                      onChange={(e) => setForm({ ...form, multiplicador_puntos: e.target.value })}
                      placeholder="1"
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="cupo">Cupo máximo (opcional)</Label>
                  <Input
                    id="cupo"
                    type="number"
                    min="1"
                    value={form.cupo_maximo}
                    onChange={(e) => setForm({ ...form, cupo_maximo: e.target.value })}
                    placeholder="Ej: 16. Vacío = sin límite"
                  />
                  <p className="text-xs text-muted-foreground">
                    Las inscripciones públicas que superen el cupo quedan en lista de espera.
                  </p>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="notas">Notas</Label>
                  <Textarea
                    id="notas"
                    value={form.notas}
                    onChange={(e) => setForm({ ...form, notas: e.target.value })}
                    rows={2}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleSave}>{editing ? "Guardar cambios" : "Crear torneo"}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Cargando...</p>
      ) : torneos.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Todavía no hay torneos cargados. Hacé clic en "Nuevo torneo" para crear el primero.
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="oficiales" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="oficiales">Torneos Oficiales</TabsTrigger>
            <TabsTrigger value="semanales">Desafíos Semanales</TabsTrigger>
          </TabsList>
          <TabsContent value="oficiales" className="mt-0">
            {torneosOficiales.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No hay torneos oficiales cargados.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {torneosOficiales.map(renderTorneoCard)}
              </div>
            )}
          </TabsContent>
          <TabsContent value="semanales" className="mt-0">
            {torneosSemanales.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No hay desafíos semanales cargados.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {torneosSemanales.map(renderTorneoCard)}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

