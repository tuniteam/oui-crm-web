import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  OVERLAY_CLOSE_ICON_CLASS,
  OVERLAY_CLOSE_SIZE_CLASS,
} from '@/components/ui/overlay-close';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ORGANIZATION_DETAIL_UI } from '../constants/organizationDetail.constants';
import type { OrganizationNavigation } from '../hooks/useOrganizationNavigation';

const UI = ORGANIZATION_DETAIL_UI.NAVIGATION;

type Props = {
  navigation: OrganizationNavigation;
  /** Une saisie en cours : changer de fiche la perdrait. */
  locked: boolean;
};

/** ‹ 17 / 60 › dans l'entête de la fiche — SPEC-22. */
export function OrganizationNavigator({ navigation, locked }: Props) {
  const { position, total } = navigation;

  return (
    <div className="flex items-center gap-1" data-testid="organization-nav">
      <NavButton
        label={locked ? UI.LOCKED : UI.PREVIOUS}
        disabled={locked || !navigation.canPrevious}
        onClick={navigation.previous}
        testId="organization-nav-previous"
      >
        <ChevronLeft className={OVERLAY_CLOSE_ICON_CLASS} />
      </NavButton>
      {position !== null ? (
        <span
          data-testid="organization-nav-position"
          className="min-w-14 text-center text-sm text-muted-foreground tabular-nums"
        >
          {UI.POSITION(position, total)}
        </span>
      ) : null}
      <NavButton
        label={locked ? UI.LOCKED : UI.NEXT}
        disabled={locked || !navigation.canNext}
        onClick={navigation.next}
        testId="organization-nav-next"
      >
        <ChevronRight className={OVERLAY_CLOSE_ICON_CLASS} />
      </NavButton>
    </div>
  );
}

function NavButton({
  label,
  disabled,
  onClick,
  testId,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      {/* L'enveloppe porte l'infobulle : un bouton désactivé ne reçoit pas le
          survol, et c'est justement là qu'il faut dire pourquoi. */}
      <TooltipTrigger asChild>
        <span tabIndex={disabled ? 0 : -1}>
          {/* Même gabarit que la croix voisine : 44 px, icône de 32 px. */}
          <Button
            variant="outline"
            mode="icon"
            className={OVERLAY_CLOSE_SIZE_CLASS}
            aria-label={label}
            data-testid={testId}
            disabled={disabled}
            onClick={onClick}
          >
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
