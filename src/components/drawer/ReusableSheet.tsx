import * as React from 'react';
import { cn } from '@/lib/utils';
import {
  Sheet,
  SheetBackdrop,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

type ReusableSheetProps<THooks> = {
  open: boolean;
  onOpenChange: (open: boolean) => void;

  title: React.ReactNode;
  /** Sous-titre facultatif, sous le titre. */
  description?: React.ReactNode;
  /** Contenu libre entre le titre et le corps : badges, statuts, compteurs. */
  renderHeaderExtra?: (hooks: THooks) => React.ReactNode;
  /** Commandes sur la ligne du titre, à sa droite : navigation entre fiches. */
  headerActions?: React.ReactNode;

  /** Hook générique, appelé une fois pour toute la feuille. */
  useHooks: () => THooks;

  /** Slots (render props) */
  renderBody: (hooks: THooks) => React.ReactNode;
  renderFooter?: (hooks: THooks) => React.ReactNode;

  /** Options */
  preventClose?: boolean;
  onClosed?: (hooks: THooks) => void;
  /** Surcharge du dimensionnement. Par défaut : 70 % de l'écran. */
  className?: string;
};

/**
 * Panneau latéral — le conteneur standard des fiches de oui-crm.
 *
 * Même API de slots que `ReusableWindow` (open, useHooks, renderBody,
 * renderFooter, preventClose, onClosed) : passer d'une fenêtre centrée à un
 * panneau reste mécanique, et un écran n'a pas à réapprendre un contrat.
 *
 * Panneau flottant plutôt que collé au bord, comme dans soft-m : `inset-*`
 * détache la feuille, ce qui laisse voir la liste derrière et rend la
 * bordure lisible sur les quatre côtés.
 *
 * `modal={false}` avec un `SheetBackdrop` explicite : le mode modal de Radix
 * verrouille le défilement du document et pose `aria-hidden` sur le reste de
 * la page, ce qui gêne dès qu'on enchaîne les fiches.
 */
export function ReusableSheet<THooks>({
  open,
  onOpenChange,
  title,
  description,
  renderHeaderExtra,
  headerActions,
  useHooks,
  renderBody,
  renderFooter,
  preventClose = true,
  onClosed,
  className,
}: ReusableSheetProps<THooks>) {
  const hooks = useHooks();

  React.useEffect(() => {
    if (!open) onClosed?.(hooks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      {open ? (
        <SheetBackdrop
          onClick={() => {
            if (!preventClose) onOpenChange(false);
          }}
        />
      ) : null}

      <SheetContent
        data-testid="reusable-sheet"
        overlay={false}
        className={cn(
          // Panneau flottant : détaché des bords, coins arrondis.
          'inset-4 start-auto h-auto rounded-xl p-0 gap-0',
          // Bordure franche sur les quatre côtés, et une ombre portée qui
          // décolle le panneau du fond. `border-s` seul, hérité de la
          // variante `side`, ne se voyait que sur le bord gauche ; et
          // `--border` sert à séparer des éléments du même plan, il s'efface
          // sous un panneau flottant — d'où son propre token.
          'border-2 border-[var(--sheet-border)] shadow-2xl shadow-black/25',
          // 70 % de l'écran : les fiches portent des formulaires sur deux
          // colonnes, la valeur par défaut de la variante les serrait trop.
          'w-[calc(100%-2rem)] sm:w-[70%] sm:max-w-none',
          '[&_[data-slot=sheet-close]]:top-5 [&_[data-slot=sheet-close]]:end-5',
          className,
        )}
        onInteractOutside={(e) => {
          if (preventClose) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (preventClose) e.preventDefault();
        }}
        /*
         * À l'ouverture, Radix donne le focus au premier élément cliquable —
         * avec des commandes d'entête, la première d'entre elles, dont
         * l'infobulle s'affichait d'emblée sans que rien ne l'ait demandée.
         * Le focus va alors au panneau lui-même : il reste dans la feuille,
         * sans rien déclencher.
         */
        onOpenAutoFocus={(e) => {
          if (!headerActions) return;
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {/*
         * La gouttiere de la croix est reservee sur **tout** l'entete.
         *
         * `OVERLAY_CLOSE_CLASS` la pose en `absolute end-2 top-2` sur 44 px :
         * elle recouvre donc les deux premieres lignes, pas seulement le
         * titre. Seul celui-ci portait un `pe-10`, si bien que la ligne
         * suivante — sous-titre, pastilles, tout ce que `renderHeaderExtra`
         * rend — passait dessous. La reserve appartient a l'entete.
         */}
        <SheetHeader className="shrink-0 space-y-2 border-b border-border ps-6 pe-16 py-4">
          {/*
           * Ligne enveloppée seulement s'il y a des commandes : les autres
           * panneaux gardent exactement leur entête.
           *
           * Elle s'aligne sur la croix, posée en absolu à 20 px du haut :
           * `mt-1` ajoute 4 px aux 16 px de padding. Les commandes reprennent
           * le gabarit de la croix (`OVERLAY_CLOSE_SIZE_CLASS`), la ligne en
           * prend donc la hauteur. Le titre n'est pas tronqué : ses pastilles
           * passent à la ligne plutôt que d'être rognées quand le panneau est
           * étroit.
           */}
          {headerActions ? (
            <div className="mt-1 flex items-start gap-3">
              {/* `py-2` : (44 − 28) / 2. La premiere ligne du titre reste
                  centree sur la croix, meme quand les pastilles passent
                  dessous. */}
              <SheetTitle className="flex min-w-0 flex-1 items-center py-2 text-xl">
                {title}
              </SheetTitle>
              {/* `me-3` : la reserve `pe-16` s'arrete pile au bord de la
                  croix — sans cet ecart, le dernier bouton la touchait. */}
              <div className="me-3 flex shrink-0 items-center gap-1">
                {headerActions}
              </div>
            </div>
          ) : (
            <SheetTitle className="truncate text-xl">{title}</SheetTitle>
          )}
          {description ? (
            <SheetDescription>{description}</SheetDescription>
          ) : null}
          {renderHeaderExtra?.(hooks)}
        </SheetHeader>

        {/*
         * Le corps est lui-même la zone défilante.
         *
         * `min-h-0` est indispensable : sans lui, un enfant flex refuse de
         * rétrécir sous sa taille de contenu et le défilement ne prend pas.
         *
         * Pas de `ScrollArea` imbriquée ici : sa hauteur `h-full` est un
         * pourcentage, et un pourcentage ne résout rien quand le parent tire
         * sa hauteur du flex plutôt que d'une hauteur explicite — le contenu
         * passerait sous le pied de panneau.
         */}
        <SheetBody className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {renderBody(hooks)}
        </SheetBody>

        {renderFooter ? (
          <SheetFooter className="shrink-0 border-t border-border px-6 py-4">
            {renderFooter(hooks)}
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
