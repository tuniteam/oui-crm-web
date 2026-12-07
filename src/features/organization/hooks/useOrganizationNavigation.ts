import { useCallback, useEffect, useRef, useState } from 'react';
import type { PaginationState } from '@tanstack/react-table';
import type { PaginationMeta } from '@/components/table/reusable-table';

export type OrganizationNavigation = {
  /** Rang de la fiche dans la liste, à partir de 1 ; `null` si elle en est sortie. */
  position: number | null;
  total: number;
  canPrevious: boolean;
  canNext: boolean;
  previous: () => void;
  next: () => void;
};

type Args = {
  openedId: string | null;
  /** Lignes et méta de la dernière réponse de la liste. */
  rows: { id: string }[];
  meta: PaginationMeta | undefined;
  pagination: PaginationState;
  setPagination: React.Dispatch<React.SetStateAction<PaginationState>>;
  open: (id: string) => void;
};

/**
 * Navigation fiche à fiche dans la liste filtrée — SPEC-22 § 5.2.
 *
 * Aucune route dédiée : on rejoue la liste affichée. Changer de page passe par
 * la pagination de la table elle-même, ce qui donne deux règles d'un coup : la
 * page voisine est chargée avec exactement les mêmes filtres, et la liste se
 * retrouve, à la fermeture, sur la page de la dernière fiche vue.
 *
 * Renvoie `null` quand la fiche ouverte n'a jamais figuré dans la liste
 * (lien direct, fiche qu'on vient de créer) : il n'y a alors pas de position
 * à partir de laquelle naviguer.
 */
export function useOrganizationNavigation({
  openedId,
  rows,
  meta,
  pagination,
  setPagination,
  open,
}: Args): OrganizationNavigation | null {
  const { pageIndex, pageSize } = pagination;
  const total = meta?.total ?? 0;
  /* Les lignes sont-elles bien celles de la page demandée ? Pendant un
     changement de page, la table tient encore l'ancienne réponse. */
  const settled = meta !== undefined && meta.page - 1 === pageIndex;
  const rank = settled ? rows.findIndex((r) => r.id === openedId) : -1;

  /*
   * Dernière place connue de la fiche ouverte, en index global (base 0).
   *
   * Elle survit à la sortie de la fiche hors du filtre (règle 6) : la liste
   * rechargée a resserré ses rangs, la fiche suivante occupe désormais cette
   * place même. Exemple de la spec : sur la 18ᵉ de 60, la fiche sort du
   * filtre ; › mène à celle qui était 19ᵉ, et qui est maintenant 18ᵉ de 59.
   */
  const slot = useRef<{ id: string; index: number } | null>(null);
  if (openedId && rank >= 0) {
    slot.current = { id: openedId, index: pageIndex * pageSize + rank };
  }
  const known = slot.current?.id === openedId ? slot.current : null;

  /** Fiche à ouvrir quand la page demandée sera arrivée. */
  const [pending, setPending] = useState<{ page: number; rank: number } | null>(
    null,
  );

  useEffect(() => {
    if (!pending) return;
    // Panneau refermé avant l'arrivée de la page : on n'ouvre plus rien.
    if (!openedId) {
      setPending(null);
      return;
    }
    if (!settled || meta?.page !== pending.page + 1) return;
    setPending(null);
    // Page plus courte que prévu — la base a bougé entre-temps : la dernière.
    const row = rows[pending.rank] ?? rows[rows.length - 1];
    if (row) open(row.id);
  }, [pending, openedId, settled, meta, rows, open]);

  const goTo = useCallback(
    (index: number) => {
      const page = Math.floor(index / pageSize);
      const targetRank = index % pageSize;
      if (page === pageIndex) {
        const row = rows[targetRank];
        if (row) open(row.id);
        return;
      }
      setPending({ page, rank: targetRank });
      setPagination((p) => ({ ...p, pageIndex: page }));
    },
    [pageSize, pageIndex, rows, open, setPagination],
  );

  if (!openedId || !known) return null;

  const inList = rank >= 0;
  const previousIndex = known.index - 1;
  // Sortie de la liste : la suivante a pris sa place.
  const nextIndex = inList ? known.index + 1 : known.index;
  const busy = pending !== null || !settled;

  return {
    position: inList ? known.index + 1 : null,
    total,
    canPrevious: !busy && previousIndex >= 0,
    canNext: !busy && nextIndex < total,
    previous: () => goTo(previousIndex),
    next: () => goTo(nextIndex),
  };
}
