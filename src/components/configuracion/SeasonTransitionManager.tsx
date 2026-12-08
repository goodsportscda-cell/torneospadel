import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  ArrowUpCircle,
  CheckCircle2,
  Copy,
  Loader2,
  Rocket,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  archive2026AndActivate2027,
  fetchClubSeasonStatus,
  registerPostMasterPromotion,
  SEASON_2026,
  SEASON_2027,
  type ClubSeasonStatus,
} from "@/lib/seasonService";

const MIGRATION_SQL = `ALTER TABLE public.clubes
  ADD COLUMN IF NOT EXISTS temporada_activa INTEGER NOT NULL DEFAULT 2026;

ALTER TABLE public.torneos
  ADD COLUMN IF NOT EXISTS temporada INTEGER,
  ADD COLUMN IF NOT EXISTS archivado BOOLEAN NOT NULL DEFAULT false;

UPDATE public.torneos
SET temporada = COALESCE(temporada, EXTRACT(YEAR FROM fecha_inicio)::INTEGER, 2026)
WHERE temporada IS NULL;

CREATE INDEX IF NOT EXISTS idx_torneos_club_temporada
  ON public.torneos (club_id, temporada, archivado);`;

type CategoriaOption = {
  id: string;
  nombre: string;
  genero: string;
};

type JugadorOption = {
  id: string;
  nombre: string;
  apellido: string;
  categoria_id: string | null;
  genero: string | null;
};

type AscensoRow = {
  id: string;
  jugador_id: string;
  categoria_origen_id: string;
  categoria_destino_id: string;
  notas: string | null;
  created_at: string;
};

export function SeasonTransitionManager() {
  const { clubId, refreshClub } = useAuth();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<ClubSeasonStatus | null>(null);
  const [categorias, setCategorias] = useState<CategoriaOption[]>([]);
  const [jugadores, setJugadores] = useState<JugadorOption[]>([]);
  const [ascensos, setAscensos] = useState<AscensoRow[]>([]);

  // Ascenso form
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedJugadorId, setSelectedJugadorId] = useState("");
  const [destinoCatId, setDestinoCatId] = useState("");
  const [notas, setNotas] = useState("");
  const [savingAscenso, setSavingAscenso] = useState(false);
  const [activating, setActivating] = useState(false);

  const loadData = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    try {
      const [seasonStatus, { data: cats }, { data: jugs }, { data: ascRows }] = await Promise.all([
        fetchClubSeasonStatus(clubId),
        supabase
          .from("categorias")
          .select("id, nombre, genero")
          .eq("club_id", clubId)
          .eq("activa", true)
          .order("orden"),
        supabase
          .from("jugadores")
          .select("id, nombre, apellido, categoria_id, genero")
          .eq("club_id", clubId)
          .order("apellido"),
        supabase
          .from("ascensos")
          .select("id, jugador_id, categoria_origen_id, categoria_destino_id, notas, created_at")
          .eq("club_id", clubId)
          .eq("anio", SEASON_2026)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      setStatus(seasonStatus);
      setCategorias((cats ?? []) as CategoriaOption[]);
      setJugadores((jugs ?? []) as JugadorOption[]);
      setAscensos((ascRows ?? []) as AscensoRow[]);
    } catch (err: any) {
      toast.error("Error cargando datos de temporada: " + (err?.message || ""));
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const catMap = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);
  const jugMap = useMemo(() => new Map(jugadores.map((j) => [j.id, j])), [jugadores]);

  const filteredJugadores = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return jugadores.slice(0, 60);
    return jugadores
      .filter((j) => `${j.apellido} ${j.nombre}`.toLowerCase().includes(q))
      .slice(0, 60);
  }, [jugadores, searchTerm]);

  const selectedJugador = selectedJugadorId ? jugMap.get(selectedJugadorId) : undefined;
  const origenCat = selectedJugador?.categoria_id ? catMap.get(selectedJugador.categoria_id) : undefined;

  const handleRegisterPromotion = async () => {
    if (!clubId || !selectedJugador) return;
    if (!selectedJugador.categoria_id) {
      toast.error("El jugador no tiene categoría actual asignada.");
      return;
    }
    if (!destinoCatId) {
      toast.error("Seleccioná la nueva categoría de destino.");
      return;
    }
    setSavingAscenso(true);
    try {
      await registerPostMasterPromotion({
        clubId,
        jugadorId: selectedJugador.id,
        categoriaOrigenId: selectedJugador.categoria_id,
        categoriaDestinoId: destinoCatId,
        notas,
      });
      toast.success(
        `Ascenso registrado: ${selectedJugador.apellido}, ${selectedJugador.nombre} arranca en 0 pts en su nueva categoría.`,
      );
      setSelectedJugadorId("");
      setDestinoCatId("");
      setNotas("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "No se pudo registrar el ascenso");
    } finally {
      setSavingAscenso(false);
    }
  };

  const handleActivate2027 = async () => {
    if (!clubId) return;
    setActivating(true);
    try {
      await archive2026AndActivate2027(clubId);
      await refreshClub();
      await loadData();
      toast.success("Temporada 2026 archivada y Temporada 2027 activada con rankings en 0.");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo activar la Temporada 2027");
    } finally {
      setActivating(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(MIGRATION_SQL);
      toast.success("SQL copiado al portapapeles.");
    } catch {
      toast.error("No se pudo copiar el SQL.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando estado de temporada...
      </div>
    );
  }

  const is2027Active = (status?.activeSeason ?? SEASON_2026) >= SEASON_2027;

  return (
    <div className="space-y-6">
      {status && !status.schemaReady && (
        <Card className="border-amber-500/50 bg-amber-500/10">
          <CardContent className="pt-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-sm text-amber-600 dark:text-amber-300">
                  Migración SQL pendiente en Supabase
                </p>
                <p className="text-muted-foreground">
                  Para persistir el archivado lógico y la temporada activa en la base de datos, ejecutá este script una vez en el SQL Editor de Supabase:
                </p>
              </div>
            </div>
            <pre className="rounded-lg bg-black/80 text-slate-100 p-3 text-[11px] overflow-x-auto">
              {MIGRATION_SQL}
            </pre>
            <Button size="sm" variant="outline" onClick={() => void handleCopySql()} className="gap-1.5">
              <Copy className="h-3.5 w-3.5" /> Copiar SQL
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Estado actual de temporadas */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Archive className="h-5 w-5 text-primary" />
                Estado de Temporadas
              </CardTitle>
              <CardDescription>
                Control de archivo histórico 2026 y arranque limpio 2027 sin borrar partidos ni palmarés.
              </CardDescription>
            </div>
            <Badge
              className={
                is2027Active
                  ? "bg-emerald-600 text-white hover:bg-emerald-600 font-bold"
                  : "bg-amber-500 text-slate-950 hover:bg-amber-500 font-bold"
              }
            >
              Temporada Activa: {status?.activeSeason ?? SEASON_2026}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg border p-3 bg-muted/30">
            <p className="text-xs text-muted-foreground">Torneos / Desafíos 2026</p>
            <p className="text-2xl font-black mt-1">{status?.count2026 ?? 0}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {status?.archived2026Count ?? 0} archivados (solo lectura)
            </p>
          </div>
          <div className="rounded-lg border p-3 bg-muted/30">
            <p className="text-xs text-muted-foreground">Torneos / Desafíos 2027</p>
            <p className="text-2xl font-black mt-1">{status?.count2027 ?? 0}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Rankings iniciales en 0 puntos
            </p>
          </div>
          <div className="rounded-lg border p-3 bg-muted/30 flex flex-col justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Transición 2026 → 2027</p>
              <p className="text-xs font-medium mt-1">
                {is2027Active
                  ? "Temporada 2027 activa y 2026 archivado."
                  : "Listo para cerrar 2026 y activar 2027."}
              </p>
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  className="mt-3 gap-1.5 font-bold"
                  disabled={activating || !status?.schemaReady}
                >
                  {activating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : is2027Active ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Rocket className="h-4 w-4" />
                  )}
                  {is2027Active ? "Re-sincronizar Cierre 2026" : "Archivar 2026 y Activar 2027"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Archivar Temporada 2026 y Activar 2027?</AlertDialogTitle>
                  <AlertDialogDescription className="space-y-2 text-xs">
                    <span className="block">
                      • Todos los torneos, desafíos semanales, partidos, cuadros y rankings de{" "}
                      <strong>2026</strong> pasarán a <strong>Archivo (solo lectura)</strong> sin borrar nada.
                    </span>
                    <span className="block">
                      • La temporada activa pasará a <strong>2027</strong> con todos los rankings iniciando en{" "}
                      <strong>0 puntos</strong>.
                    </span>
                    <span className="block">
                      • Se conservan intactas las categorías, canchas, jugadores y sus placas de títulos.
                    </span>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleActivate2027()}>
                    Confirmar Activación 2027
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      {/* Paso 1: Ascensos Post-Master */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowUpCircle className="h-5 w-5 text-amber-500" />
            Ascensos de Categoría Post-Master 2026
          </CardTitle>
          <CardDescription>
            Actualiza la categoría del jugador para 2027 y elimina cualquier arrastre de puntos previos para que arranque exactamente en 0 puntos (conservando el historial de 2026).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase">Buscar jugador</Label>
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Apellido o nombre..."
                  className="pl-9"
                />
              </div>
              <Select value={selectedJugadorId} onValueChange={setSelectedJugadorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccioná un jugador..." />
                </SelectTrigger>
                <SelectContent>
                  {filteredJugadores.map((j) => {
                    const c = j.categoria_id ? catMap.get(j.categoria_id) : undefined;
                    return (
                      <SelectItem key={j.id} value={j.id}>
                        {j.apellido}, {j.nombre} {c ? `(${c.nombre})` : "(Sin cat.)"}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase">Nueva categoría para 2027</Label>
              <div className="text-xs text-muted-foreground h-9 flex items-center px-3 rounded-md border bg-muted/30">
                Categoría actual:{" "}
                <strong className="ml-1 text-foreground">
                  {origenCat?.nombre || "Sin asignar"}
                </strong>
              </div>
              <Select value={destinoCatId} onValueChange={setDestinoCatId}>
                <SelectTrigger>
                  <SelectValue placeholder="Elegí categoría destino..." />
                </SelectTrigger>
                <SelectContent>
                  {categorias
                    .filter((c) => c.id !== selectedJugador?.categoria_id)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nombre}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full space-y-1.5">
              <Label className="text-xs font-bold uppercase">Motivo / Nota (opcional)</Label>
              <Input
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej: Campeón Master 2026 / Ascenso por mérito deportivo"
              />
            </div>
            <Button
              onClick={() => void handleRegisterPromotion()}
              disabled={savingAscenso || !selectedJugadorId || !destinoCatId}
              className="gap-1.5 font-bold shrink-0"
            >
              {savingAscenso ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Registrar Ascenso (0 pts en 2027)
            </Button>
          </div>

          {ascensos.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="text-xs font-bold uppercase text-muted-foreground">
                Últimos ascensos registrados ({ascensos.length})
              </p>
              <div className="grid gap-1.5 max-h-56 overflow-y-auto">
                {ascensos.map((a) => {
                  const jug = jugMap.get(a.jugador_id);
                  const orig = catMap.get(a.categoria_origen_id);
                  const dest = catMap.get(a.categoria_destino_id);
                  return (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs bg-muted/20"
                    >
                      <span className="font-bold">
                        {jug ? `${jug.apellido}, ${jug.nombre}` : "Jugador"}
                      </span>
                      <span className="text-muted-foreground">
                        {orig?.nombre || "?"} →{" "}
                        <strong className="text-foreground">{dest?.nombre || "?"}</strong>
                      </span>
                      {a.notas && (
                        <span className="text-[11px] text-muted-foreground truncate max-w-xs">
                          {a.notas}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
