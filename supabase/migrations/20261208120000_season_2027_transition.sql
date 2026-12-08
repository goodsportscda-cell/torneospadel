-- Transición de Temporada 2026 -> 2027 y Archivado Lógico por Temporada
-- Mantiene intactos todos los partidos, resultados, cuadros y rankings históricos de 2026.

-- 1. Temporada activa por club (por defecto 2026 hasta que el admin active 2027)
ALTER TABLE public.clubes
  ADD COLUMN IF NOT EXISTS temporada_activa INTEGER NOT NULL DEFAULT 2026;

-- 2. Temporada y flag de archivo en torneos (incluye torneos regulares y desafíos semanales)
ALTER TABLE public.torneos
  ADD COLUMN IF NOT EXISTS temporada INTEGER,
  ADD COLUMN IF NOT EXISTS archivado BOOLEAN NOT NULL DEFAULT false;

UPDATE public.torneos
SET temporada = COALESCE(
  temporada,
  EXTRACT(YEAR FROM fecha_inicio)::INTEGER,
  2026
)
WHERE temporada IS NULL;

CREATE INDEX IF NOT EXISTS idx_torneos_club_temporada
  ON public.torneos (club_id, temporada, archivado);

-- 3. Índice auxiliar para consultas de ranking por año/categoría
CREATE INDEX IF NOT EXISTS idx_ranking_jugadores_anio_cat
  ON public.ranking_jugadores (anio, categoria_id);
