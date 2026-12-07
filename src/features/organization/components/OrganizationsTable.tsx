import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DEFAULT_PAGE_SIZE, FILTER_ALL, FILTER_DEBOUNCE_MS, FILTER_OPTIONS_LIMIT, PERMISSIONS } from '@/constants';
import { useMeStore } from '@/contexts/useMeStore';
import { EMPTY_ARRAY } from '@/shared/constants/empty';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useGeoRegions } from '@/features/settings/hooks/useScopes';
import { useActivePricingGrid } from '@/features/pricing/hooks/useActivePricingGrid';
import { useUsers } from '@/features/user/hooks/useUsers';
import { useCampaigns } from '@/features/campaign/hooks/useCampaigns';
import { CirclePlus, Link2, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import EmptyTableComponent from '@/components/table/reusable-empty-table-component';
import { ReusableTable } from '@/components/table/reusable-table';
import {
  CUSTOMER_STATUS_LABELS,
  ORGANIZATIONS_UI,
  PRIORITY_LABELS,
  SALES_STATUS_LABELS,
} from '../constants/organizationList.constants';
import { CREATE_ORGANIZATION_UI } from '../constants/organizationCreate.constants';
import { useOrganizations } from '../hooks/useOrganizations';
import { useOrganizationNavigation } from '../hooks/useOrganizationNavigation';
import type { PaginationState } from '@tanstack/react-table';
import type { PaginationMeta } from '@/components/table/reusable-table';
import { useReferenceLabels } from '@/features/settings/hooks/useReferenceLabels';
import {
  CUSTOMER_STATUS_VALUES,
  PRIORITY_VALUES,
  SALES_STATUS_VALUES,
  type CustomerStatus,
  type OrganizationListItem,
  type OrganizationListParams,
  type Priority,
  type SalesStatus,
} from '../types/organizationList';
import { OPENING_DAYS, type OpeningDay } from '../types/organizationDetail';
import { ORGANIZATION_DETAIL_UI } from '../constants/organizationDetail.constants';
import { organizationColumns } from './organizationColumns';
import { CreateOrganizationWindow } from './CreateOrganizationWindow';
import { OrganizationPanel } from './OrganizationPanel';
import { OrganizationsBulkBar } from './OrganizationsBulkBar';
import type { BulkFilters } from '../types/bulk';

const { SEARCH, EMPTY_STATE } = ORGANIZATIONS_UI;

/**
 * Liste des organismes — US-01-01, ecran Organismes de la maquette V8.
 *
 * La maquette propose dix filtres ; on cable ceux que l'API sert directement,
 * plus le compteur « fiches incompletes » (`completenessMax=99`), qui n'est pas
 * un filtre de sa barre mais son raccourci de tete de page.
 *
 * Deux filtres de la V8 restent de cote : la strate, que l'API ne filtre pas,
 * et le commercial, qui demande la liste des membres du projet.
 */
/**
 * Les filtres d'une liste, moins ce qui ne designe qu'une page.
 *
 * `selectAll` porte sur un **ensemble**, pas sur un ecran : le contrat refuse
 * `page`, `limit`, `sort` et `order`.
 */
/** Ce que `filters` ne doit pas porter : le contrat agit sur tout l'ensemble. */
const PAGINATION_KEYS = ['page', 'limit', 'sort', 'order'] as const;
function stripPagination(params: OrganizationListParams | null): BulkFilters {
  if (!params) return {};
  const filters: OrganizationListParams = { ...params };
  for (const key of PAGINATION_KEYS) delete filters[key];
  return filters;
}

/**
 * Une enumeration en options de menu.
 *
 * Quatre listes — statuts, priorite, jours — se transformaient a l'identique.
 * Le cast en `string` est inevitable : les valeurs sont des unions litterales,
 * le selecteur ne connait que des chaines.
 */
const enumOptions = <T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
) => values.map((v) => ({ value: v as string, label: labels[v] }));


/**
 * Les filtres s'ecrivent dans l'URL, sous les noms du contrat.
 *
 * Un seul sens de synchronisation : l'URL **initialise** l'etat au premier
 * rendu, l'etat **reecrit** l'URL ensuite. Deux sens auraient demande de
 * casser une boucle ; celui-ci n'en cree aucune.
 *
 * La recherche plein texte n'y figure pas : elle vit dans `ReusableTable`,
 * hors de portee de cet ecran. Un lien partage porte donc les filtres, pas la
 * saisie libre.
 */
/** « Prenom Nom », sans double espace quand l'un des deux manque. */
const toSalesRepOption = (u: {
  id: string;
  firstName: string | null;
  lastName: string | null;
}) => ({
  value: u.id,
  label: [u.firstName, u.lastName].filter(Boolean).join(' '),
});

const urlFilter = (key: string, fallback: string) =>
  new URLSearchParams(window.location.search).get(key) ?? fallback;

/** Idem, mais une valeur hors enumeration est ignoree plutot que renvoyee a
 *  l'API, qui repondrait `400` et casserait l'ecran sur un lien mal recopie. */
const urlEnum = (key: string, values: readonly string[]) => {
  const v = new URLSearchParams(window.location.search).get(key);
  return v && values.includes(v) ? v : FILTER_ALL;
};

export default function OrganizationsTable() {
  const hasPermission = useMeStore((s) => s.hasPermission);
  const { labelOf, optionsOf } = useReferenceLabels();

  const [type, setType] = useState<string>(() => urlFilter('type', FILTER_ALL));
  const [salesStatus, setSalesStatus] = useState<string>(() =>
    urlEnum('salesStatus', SALES_STATUS_VALUES),
  );
  const [customerStatus, setCustomerStatus] = useState<string>(() =>
    urlEnum('customerStatus', CUSTOMER_STATUS_VALUES),
  );
  const [priority, setPriority] = useState<string>(() =>
    urlEnum('priority', PRIORITY_VALUES),
  );
  const [department, setDepartment] = useState(() => urlFilter('department', ''));
  const [solution, setSolution] = useState<string>(() => urlFilter('solution', FILTER_ALL));
  const [tag, setTag] = useState<string>(() => urlFilter('tag', FILTER_ALL));
  const [incompleteOnly, setIncompleteOnly] = useState(
    () => urlFilter('incomplete', '') === '1',
  );
  /* Les quatre criteres du contrat que la liste n'exposait pas encore.
     `bracket` reste absent : il se peuple depuis la grille tarifaire active,
     que le front ne lit pas encore (L2 · US-02-01). */
  const [region, setRegion] = useState<string>(() => urlFilter('region', FILTER_ALL));
  const [leadSource, setLeadSource] = useState<string>(() =>
    urlFilter('leadSource', FILTER_ALL),
  );
  const [salesRepId, setSalesRepId] = useState<string>(() =>
    urlFilter('salesRepId', FILTER_ALL),
  );
  const [campaignId, setCampaignId] = useState<string>(() =>
    urlFilter('campaignId', FILTER_ALL),
  );
  const [openOn, setOpenOn] = useState<string>(() => urlEnum('openOn', OPENING_DAYS));
  const [bracket, setBracket] = useState<string>(() => urlFilter('bracket', FILTER_ALL));
  const [openCreate, setOpenCreate] = useState(false);
  const canCreate = hasPermission(PERMISSIONS.ORGANIZATIONS.CREATE);
  /** Fiche ouverte dans le panneau lateral, ou `null`. */
  // La fiche ouverte vit dans l'URL : elle survit au rafraichissement, et une
  // fiche peut etre proposee depuis ailleurs — un doublon signale a la
  // creation, par exemple.
  const [params, setParams] = useSearchParams();
  const openedId = params.get(ORGANIZATIONS_UI.PANEL_PARAM);
  // Mise a jour fonctionnelle : sans elle le callback dependrait de `params`,
  // et les colonnes memorisees garderaient une version perimee qui effacerait
  // les autres parametres de l'URL.
  const setOpenedId = useCallback(
    (id: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (id) next.set(ORGANIZATIONS_UI.PANEL_PARAM, id);
          else next.delete(ORGANIZATIONS_UI.PANEL_PARAM);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const debouncedType = useDebouncedValue(type, FILTER_DEBOUNCE_MS);
  const debouncedSalesStatus = useDebouncedValue(salesStatus, FILTER_DEBOUNCE_MS);
  const debouncedCustomerStatus = useDebouncedValue(customerStatus, FILTER_DEBOUNCE_MS);
  const debouncedPriority = useDebouncedValue(priority, FILTER_DEBOUNCE_MS);
  const debouncedDepartment = useDebouncedValue(department, FILTER_DEBOUNCE_MS);
  const debouncedSolution = useDebouncedValue(solution, FILTER_DEBOUNCE_MS);
  const debouncedTag = useDebouncedValue(tag, FILTER_DEBOUNCE_MS);
  const debouncedIncompleteOnly = useDebouncedValue(incompleteOnly, FILTER_DEBOUNCE_MS);
  const debouncedRegion = useDebouncedValue(region, FILTER_DEBOUNCE_MS);
  const debouncedLeadSource = useDebouncedValue(leadSource, FILTER_DEBOUNCE_MS);
  const debouncedSalesRepId = useDebouncedValue(salesRepId, FILTER_DEBOUNCE_MS);
  const debouncedCampaignId = useDebouncedValue(campaignId, FILTER_DEBOUNCE_MS);
  const debouncedOpenOn = useDebouncedValue(openOn, FILTER_DEBOUNCE_MS);
  const debouncedBracket = useDebouncedValue(bracket, FILTER_DEBOUNCE_MS);



  const resetFilters = useCallback(() => {
    setType(FILTER_ALL);
    setSalesStatus(FILTER_ALL);
    setCustomerStatus(FILTER_ALL);
    setPriority(FILTER_ALL);
    setDepartment('');
    setSolution(FILTER_ALL);
    setTag(FILTER_ALL);
    setRegion(FILTER_ALL);
    setLeadSource(FILTER_ALL);
    setSalesRepId(FILTER_ALL);
    setCampaignId(FILTER_ALL);
    setOpenOn(FILTER_ALL);
    setBracket(FILTER_ALL);
    setIncompleteOnly(false);
  }, []);

  const typeOptions = useMemo(() => optionsOf('STRUCTURE_TYPE'), [optionsOf]);
  const solutionOptions = useMemo(() => optionsOf('SOLUTION'), [optionsOf]);
  const tagOptions = useMemo(() => optionsOf('TAG'), [optionsOf]);

  /** Les menus se construisent depuis l'API : referentiels et perimetres
   *  appartiennent au projet, jamais a une liste ecrite en dur. */
  /*
   * Le perimetre de la personne, **deja resolu par le serveur** (US-00-07 §4) :
   * regions traduites en departements plus les departements explicites. Vide
   * veut dire « tout le territoire », pas « aucun departement ».
   *
   * Il decide d'une seule chose ici : proposer ou non le basculement « Mon
   * secteur ». Sans perimetre geographique, les deux modes rendent la meme
   * table — un interrupteur sans effet serait pire que pas d'interrupteur.
   */
  /* Memorise : recreer ce tableau a chaque rendu relancerait le memo des
     criteres, et l'effet qui ecrit l'URL avec lui. */
  const me = useMeStore((s) => s.me);
  const meAsOption = useMemo(
    () => (me ? [toSalesRepOption({ id: me.contactId, firstName: me.firstName, lastName: me.lastName })] : EMPTY_ARRAY),
    [me],
  );

  const myDepartments = useMeStore(
    (s) => s.getActiveRoleRelationship()?.scope?.resolvedDepartments ?? EMPTY_ARRAY,
  );
  const hasGeoScope = myDepartments.length > 0;
  /* Preselectionne sur son secteur quand on en a un : c'est ce qu'on regarde
     en premier, et les quatorze regions restent a un clic. */
  const [withinScope, setWithinScope] = useState(false);
  useEffect(() => setWithinScope(hasGeoScope), [hasGeoScope]);

  /* `geo/regions` demande `references:read`, que tous les roles possedent :
     aucune garde. Le serveur taille la table au perimetre du demandeur — un
     consultant limite a un departement n'y voit que sa region. */
  const { regions } = useGeoRegions(true, withinScope && hasGeoScope);
  /* `pricing:read` est un droit que les commerciaux ont. Sans grille active,
     `brackets` est vide et le menu ne parait pas — voir useActivePricingGrid. */
  const canReadPricing = useMeStore((s) =>
    s.hasPermission(PERMISSIONS.PRICING.READ),
  );
  const { brackets } = useActivePricingGrid(canReadPricing);

  /*
   * Une strate disparue de la grille active.
   *
   * Les strates sont **versionnees** : un lien envoye en novembre peut porter
   * « 0 – 500 hab. » alors que la grille de janvier a renomme la tranche.
   * L'API repondrait `400` et l'ecran serait vide sans explication. On retire
   * le critere et on le dit.
   */
  useEffect(() => {
    if (bracket === FILTER_ALL || brackets.length === 0) return;
    if (brackets.some((b) => b.label === bracket)) return;
    setBracket(FILTER_ALL);
    toast.info(SEARCH.BRACKET_GONE);
  }, [bracket, brackets]);

  /*
   * Le menu du critere « Commercial » se remplit depuis la liste des
   * utilisateurs — une route que seul `users:read` ouvre. Sans garde, un
   * commercial declenchait un 403 a chaque ouverture de l'ecran, pour un
   * menu qu'il ne pouvait de toute facon pas remplir.
   */
  const canReadUsers = hasPermission(PERMISSIONS.USERS.READ);
  const { users } = useUsers(
    { page: 1, limit: FILTER_OPTIONS_LIMIT },
    canReadUsers,
  );
  const leadSourceOptions = useMemo(() => optionsOf('LEAD_SOURCE'), [optionsOf]);
  /* Meme garde pour le critere « Campagne » (SPEC-24) : son menu vient de
     `GET /campaigns`, que seul `campaigns:read` ouvre. */
  const canReadCampaigns = hasPermission(PERMISSIONS.CAMPAIGNS.READ);
  const { campaigns } = useCampaigns(
    { limit: FILTER_OPTIONS_LIMIT },
    canReadCampaigns,
  );

  const columns = useMemo(
    () => organizationColumns(labelOf, setOpenedId),
    [labelOf, setOpenedId],
  );

  const getData = useCallback(
    (r: ReturnType<typeof useOrganizations>) => r.organizations,
    [],
  );
  const getMeta = useCallback(
    (r: ReturnType<typeof useOrganizations>) => r.meta,
    [],
  );

  /*
   * Le total **sans filtre**, pour pouvoir dire « 12 sur 160 ».
   *
   * Une seule ligne demandee : seul `meta.total` nous interesse. La requete
   * est mise en cache par sa cle, donc payee une fois par session — et sans
   * elle, « 0 » laisserait croire que la base est vide alors que c'est le
   * filtre qui est trop etroit.
   */
  const baseTotal = useOrganizations({ page: 1, limit: 1 }).meta?.total ?? 0;

  /**
   * Les criteres repliables, decrits une fois.
   *
   * Six selecteurs ecrits a la main tenaient trois lignes de barre et se
   * repetaient a l'identique. Les decrire en donnees les rend uniformes, et le
   * panneau comme les pastilles lisent la meme source — un critere ajoute ici
   * apparait aux deux endroits.
   */
  const filterFields = useMemo(
    () => [
      /*
       * Region et strate en tete : ce sont les deux criteres par lesquels un
       * commercial entre dans la base — son secteur, puis la taille de commune
       * qu'il vend. Le reste affine.
       */
      {
        key: 'region',
        label: SEARCH.CHIPS.REGION,
        all: SEARCH.ALL_REGIONS,
        value: region,
        debounced: debouncedRegion,
        set: setRegion,
        /* La liste vient de `GET /geo/regions`, deja consommee par les
           perimetres — jamais d'une liste ecrite en dur. */
        options: regions.map((r) => ({ value: r.name, label: r.name })),
      },
      ...(brackets.length > 0
        ? [
            {
              key: 'bracket',
              label: SEARCH.CHIPS.BRACKET,
              all: SEARCH.ALL_BRACKETS,
              value: bracket,
              debounced: debouncedBracket,
              set: setBracket,
              /* Le libelle **est** la valeur envoyee : le serveur la traduit
                 en intervalle de population. Son tiret demi-cadratin est
                 encode par axios, une URL concatenee a la main ne le ferait
                 pas. */
              options: brackets.map((b) => ({ value: b.label, label: b.label })),
            },
          ]
        : []),
      {
        key: 'type',
        label: SEARCH.CHIPS.TYPE,
        all: SEARCH.ALL_TYPES,
        value: type,
        debounced: debouncedType,
        set: setType,
        options: typeOptions,
      },
      {
        key: 'salesStatus',
        label: SEARCH.CHIPS.SALES_STATUS,
        all: SEARCH.ALL_SALES_STATUSES,
        value: salesStatus,
        debounced: debouncedSalesStatus,
        set: setSalesStatus,
        options: enumOptions(SALES_STATUS_VALUES, SALES_STATUS_LABELS),
      },
      {
        key: 'customerStatus',
        label: SEARCH.CHIPS.CUSTOMER_STATUS,
        all: SEARCH.ALL_CUSTOMER_STATUSES,
        value: customerStatus,
        debounced: debouncedCustomerStatus,
        set: setCustomerStatus,
        options: enumOptions(CUSTOMER_STATUS_VALUES, CUSTOMER_STATUS_LABELS),
      },
      {
        key: 'priority',
        label: SEARCH.CHIPS.PRIORITY,
        all: SEARCH.ALL_PRIORITIES,
        value: priority,
        debounced: debouncedPriority,
        set: setPriority,
        options: enumOptions(PRIORITY_VALUES, PRIORITY_LABELS),
      },
      {
        key: 'solution',
        label: SEARCH.CHIPS.SOLUTION,
        all: SEARCH.ALL_SOLUTIONS,
        value: solution,
        debounced: debouncedSolution,
        set: setSolution,
        options: solutionOptions,
      },
      {
        key: 'tag',
        label: SEARCH.CHIPS.TAG,
        all: SEARCH.ALL_TAGS,
        value: tag,
        debounced: debouncedTag,
        set: setTag,
        options: tagOptions,
      },
      {
        key: 'leadSource',
        label: SEARCH.CHIPS.LEAD_SOURCE,
        all: SEARCH.ALL_LEAD_SOURCES,
        value: leadSource,
        debounced: debouncedLeadSource,
        set: setLeadSource,
        options: leadSourceOptions,
      },
      {
        key: 'salesRepId',
        label: SEARCH.CHIPS.SALES_REP,
        all: SEARCH.ALL_SALES_REPS,
        value: salesRepId,
        debounced: debouncedSalesRepId,
        set: setSalesRepId,
        /* Sans `users:read`, la liste du projet est hors de portee — mais on
           peut toujours proposer son propre nom, qui laisse filtrer sur ses
           fiches. Un menu reduit a soi vaut mieux qu'un menu vide, et mieux
           qu'un critere masque : on dit pourquoi il est reduit. */
        options: canReadUsers ? users.map(toSalesRepOption) : meAsOption,
        note: canReadUsers ? undefined : SEARCH.SALES_REP_ONLY_ME,
      },
      {
        key: 'campaignId',
        label: SEARCH.CHIPS.CAMPAIGN,
        all: SEARCH.ALL_CAMPAIGNS,
        value: campaignId,
        debounced: debouncedCampaignId,
        set: setCampaignId,
        options: campaigns.map((c) => ({ value: c.id, label: c.name })),
        note: canReadCampaigns
          ? undefined
          : SEARCH.FILTER_NO_ACCESS(SEARCH.NO_ACCESS_CAMPAIGNS),
      },
      {
        key: 'openOn',
        label: SEARCH.CHIPS.OPEN_ON,
        all: SEARCH.ANY_DAY,
        value: openOn,
        debounced: debouncedOpenOn,
        set: setOpenOn,
        options: enumOptions(
          OPENING_DAYS,
          ORGANIZATION_DETAIL_UI.OPENING_HOURS.DAYS as Record<OpeningDay, string>,
        ),
      },
    ],
    [
      type,
      salesStatus,
      customerStatus,
      priority,
      solution,
      tag,
      debouncedType,
      debouncedSalesStatus,
      debouncedCustomerStatus,
      debouncedPriority,
      debouncedSolution,
      debouncedTag,
      debouncedRegion,
      debouncedLeadSource,
      debouncedSalesRepId,
      debouncedCampaignId,
      debouncedOpenOn,
      debouncedBracket,
      typeOptions,
      solutionOptions,
      tagOptions,
      region,
      leadSource,
      salesRepId,
      campaignId,
      openOn,
      regions,
      leadSourceOptions,
      users,
      bracket,
      brackets,
      /* `me` arrive de facon asynchrone : sans lui, la note « filtre
         indisponible » s'afficherait au premier rendu et ne partirait jamais. */
      canReadUsers,
      meAsOption,
      campaigns,
      canReadCampaigns,
    ],
  );

  /*
   * L'etat reecrit l'URL — en `replace`, jamais en `push`.
   *
   * La saisie est deboncee a 500 ms : en `push`, chaque frappe empilerait une
   * entree d'historique et le bouton Retour deviendrait inutilisable.
   *
   * La pagination n'y figure pas a dessein : un lien partage doit ouvrir la
   * **premiere** page de la meme recherche, pas la page 7 de celui qui l'a
   * envoye.
   */
  /*
   * **N'ecrire que si l'URL change vraiment.**
   *
   * Cet effet depend de `filterFields`, un memo dont les dependances
   * contiennent `users`, `regions` et `brackets` — trois tableaux que leurs
   * hooks recreent a chaque rendu tant qu'ils n'ont pas de donnees
   * (`query.data?.data ?? []`). Le memo changeait donc d'identite a chaque
   * rendu, et l'effet ecrivait l'URL a chaque rendu.
   *
   * Or naviguer vers une URL identique n'est pas neutre : `createLocation`
   * fabrique une **cle neuve**, donc un objet `location` neuf, donc un rendu
   * de tout consommateur de `useLocation` — dont cet ecran. Rendu neuf,
   * tableau neuf, effet, navigation : la boucle etait fermee. React ne la
   * signalait pas, la navigation du routeur etant asynchrone : jamais
   * cinquante mises a jour imbriquees, juste un regime permanent.
   *
   * Symptome visible : la barre de progression du routeur, relancee sans
   * cesse, n'atteignait jamais son `complete()`.
   *
   * La comparaison rend l'effet idempotent, et couvre la classe entiere quelle
   * que soit la dependance qui s'agite.
   */
  useEffect(() => {
    const next = new URLSearchParams(params);
    /* Les noms viennent de `filterFields` : ecrits ici en plus, ils
       finiraient par diverger de ceux qu'on relit au chargement. */
    for (const f of filterFields) {
      if (f.debounced !== FILTER_ALL) next.set(f.key, f.debounced);
      else next.delete(f.key);
    }
    const dept = debouncedDepartment.trim();
    if (dept) next.set('department', dept);
    else next.delete('department');
    if (debouncedIncompleteOnly) next.set('incomplete', '1');
    else next.delete('incomplete');

    if (next.toString() === params.toString()) return;
    setParams(next, { replace: true });
  }, [
    params,
    setParams,
    filterFields,
    debouncedDepartment,
    debouncedIncompleteOnly,
  ]);

  const hasActiveFilters =
    filterFields.some((f) => f.debounced !== FILTER_ALL) ||
    debouncedDepartment.trim() !== '' ||
    debouncedIncompleteOnly;

  /** Ce qui agit vraiment sur la liste, en toutes lettres. */
  const activeChips = useMemo(() => {
    /* `field` porte le menu du critere : le changer depuis sa pastille evite
       de rouvrir « Affiner la recherche » et d'y retrouver la bonne ligne
       parmi onze. `null` pour la bascule « fiches incompletes », qui n'a rien
       a choisir — on ne peut que la retirer. */
    type Chip = {
      key: string;
      text: string;
      field: (typeof filterFields)[number] | null;
      clear: () => void;
    };

    const chips: Chip[] = filterFields
      .filter((f) => f.value !== FILTER_ALL)
      .map((f) => ({
        key: f.key,
        text: `${f.label} : ${f.options.find((o) => o.value === f.value)?.label ?? f.value}`,
        field: f,
        clear: () => f.set(FILTER_ALL),
      }));
    if (incompleteOnly) {
      chips.push({
        key: 'incomplete',
        text: SEARCH.CHIPS.INCOMPLETE,
        field: null,
        clear: () => setIncompleteOnly(false),
      });
    }
    return chips;
  }, [filterFields, incompleteOnly]);

  /*
   * L'ouverture du panneau de filtres, tenue ici plutot que par Radix.
   *
   * Le menu d'un `Select` vit dans un portail, tout en bas du `body` : cliquer
   * une option est donc, pour le panneau, un clic **hors de lui**, et il se
   * refermait a chaque critere pose. On pose dix criteres d'affilee, on
   * rouvrait dix fois.
   */
  const [filtersOpen, setFiltersOpen] = useState(false);

  const headerFilters = useMemo(
    () => (
      <div className="flex flex-wrap items-center gap-2">
        {/* Departement : saisie libre plutot qu'un selecteur. La V8 construit
            sa liste depuis les fiches affichees ; ici la liste est paginee, et
            les departements de la page courante ne sont pas ceux de la base.
            Il reste visible avec la recherche : c'est le critere que les
            commerciaux posent en premier, leur secteur etant departemental. */}
        <Input
          data-testid="organization-filter-department"
          value={department}
          onChange={(e) => setDepartment(e.target.value.toUpperCase())}
          placeholder={SEARCH.DEPARTMENT_PLACEHOLDER}
          className="w-32"
          maxLength={3}
        />


        <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" data-testid="organization-filters-open">
              <SlidersHorizontal />
              {SEARCH.FILTERS}
              {/* Le compte, sinon un critere replie agit sans se voir. */}
              {activeChips.length > 0 ? (
                <Badge size="sm" variant="primary">
                  {activeChips.length}
                </Badge>
              ) : null}
            </Button>
          </PopoverTrigger>
          {/* Deux colonnes, et une hauteur bornee.
              Six selecteurs empiles faisaient six cents pixels : sur un
              portable, les deux derniers tombaient sous l'ecran et on
              filtrait sans les voir. En deux colonnes ils tiennent en trois
              rangees ; le `max-h` garde un defilement interne si le
              referentiel s'allonge un jour. */}
          {/* Trois zones : seul le milieu defile. Le titre et le pied restent
              en vue — onze criteres font defiler, et une commande de sortie
              qui s'echappe vers le haut ne sert a rien au moment ou on en a
              besoin. Meme partage que le tiroir, cf. `ReusableSheet`. */}
          <PopoverContent
            align="start"
            className="flex max-h-[70vh] w-[34rem] flex-col overflow-hidden p-0"
            /* Un clic dans le menu d'un selecteur ne referme plus le panneau —
               il est hors de lui dans le DOM, pas a l'ecran. Un vrai clic
               ailleurs le referme toujours : c'est un reflexe acquis, et le
               retirer enfermerait l'utilisateur.
               L'element clique se lit dans `detail.originalEvent` : Radix
               emet un `CustomEvent` sur le panneau, donc `e.target` est le
               panneau lui-meme et le test ne verrait jamais rien. */
            onPointerDownOutside={(e) => {
              const target = e.detail.originalEvent.target as HTMLElement | null;
              if (target?.closest('[data-slot=select-content]')) {
                e.preventDefault();
              }
            }}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
              <p className="text-sm font-semibold">{SEARCH.FILTERS_TITLE}</p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    mode="icon"
                    aria-label={SEARCH.FILTERS_CLOSE}
                    data-testid="organization-filters-close"
                    onClick={() => setFiltersOpen(false)}
                    className="-me-2 text-muted-foreground"
                  >
                    <X />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{SEARCH.FILTERS_CLOSE}</TooltipContent>
              </Tooltip>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filterFields.map((f) => {
              /* Un critere qui agit se voit dans le panneau, pas seulement
                 dans la bande : sans cela, on rouvre « Affiner la recherche »
                 sans savoir lesquels des onze sont deja poses. */
              const actif = f.value !== FILTER_ALL;
              return (
              <div key={f.key} className="space-y-1.5">
                <Label
                  className={
                    actif
                      ? 'text-xs font-medium text-primary'
                      : 'text-xs text-muted-foreground'
                  }
                >
                  {f.label}
                </Label>
                <Select value={f.value} onValueChange={f.set} disabled={!!f.note}>
                  <SelectTrigger
                    data-testid={`organization-filter-${f.key}`}
                    data-active={actif ? 'true' : undefined}
                    /* Filet et texte azur, jamais d'aplat : un fond pastel sur
                       une commande la ferait passer pour une pastille. */
                    className={
                      actif
                        ? 'w-full border-primary text-primary'
                        : 'w-full'
                    }
                  >
                    <SelectValue placeholder={f.all} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>{f.all}</SelectItem>
                    {f.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {f.note ? (
                  <p className="text-xs text-muted-foreground">{f.note}</p>
                ) : null}
              </div>
              );
            })}
            </div>

            {/* Propose seulement a qui a un perimetre geographique : sans lui,
                les deux modes rendent la meme table et l'interrupteur serait
                sans effet. Il ne filtre rien — le serveur intersecte toujours
                avec le perimetre — il decide des regions proposees. */}
            {hasGeoScope ? (
              <Label className="flex items-start gap-2 text-sm text-muted-foreground">
                <Switch
                  data-testid="organization-filter-within-scope"
                  checked={withinScope}
                  onCheckedChange={setWithinScope}
                />
                <span>
                  <span className="block text-foreground">{SEARCH.WITHIN_SCOPE}</span>
                  <span className="block text-xs">{SEARCH.WITHIN_SCOPE_HINT}</span>
                </span>
              </Label>
            ) : null}

            <Label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                data-testid="organization-filter-incomplete"
                checked={incompleteOnly}
                onCheckedChange={setIncompleteOnly}
              />
              {SEARCH.INCOMPLETE_ONLY}
            </Label>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-3">
              {/* La remise a zero reste a gauche : elle defait, elle ne
                  conclut pas. Les deux gestes ne doivent pas se toucher.
                  Nom distinct de celui de la bande de criteres : les deux
                  coexistent quand le panneau est ouvert, et un selecteur qui
                  repond deux fois fait echouer la recette en mode strict. */}
              {hasActiveFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="organization-filters-reset-panel"
                  onClick={resetFilters}
                  className="me-auto gap-1.5 text-muted-foreground"
                >
                  <RotateCcw className="size-3.5" />
                  {SEARCH.RESET}
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                data-testid="organization-filters-done"
                onClick={() => setFiltersOpen(false)}
              >
                {SEARCH.FILTERS_CLOSE}
              </Button>
            </div>
          </PopoverContent>
        </Popover>

      </div>

    ),
    [
      department,
      filterFields,
      activeChips,
      incompleteOnly,
      hasActiveFilters,
      resetFilters,
      filtersOpen,
      /* Le basculement « Mon secteur » vit dans le panneau : sans eux, il
         resterait fige sur son etat du premier rendu. */
      withinScope,
      hasGeoScope,
    ],
  );

  /**
   * Les filtres **effectivement envoyés** par la liste, mémorisés au vol.
   *
   * `selectAll` les rejoue côté serveur : les reconstruire ailleurs les ferait
   * diverger tôt ou tard, et l'action porterait alors sur un autre ensemble
   * que celui qu'on regarde — sur une suppression, ce serait grave.
   */

  /**
   * Les criteres actifs, dans leur propre bande sous la barre.
   *
   * Rendue par `subHeader`, **hors de l'en-tete** : melangee aux champs, elle
   * les faisait passer sur deux lignes des le troisieme critere, et le
   * compteur comme « Nouvel organisme » tombaient avec. Ici la premiere ligne
   * ne bouge plus, et la bande **defile horizontalement** au lieu de grandir.
   */
  const activeFiltersBand =
    activeChips.length > 0 ? (
        <div
          data-testid="organization-active-filters"
          /*
           * Accolee a la barre, sans marge : un `mt` laissait une bande
           * blanche entre l'en-tete et la zone, qui la faisait flotter.
           *
           * Teinte azur, et non un gris : `bg-muted` a deux intensites
           * restait indistinct de l'en-tete du tableau, qui utilise le meme
           * jeton. L'azur est deja, dans le composant partage, le signal
           * « un filtre est actif » — le bouton Filtres s'y teinte.
           *
           * `--primary-soft`, le fond pastel de la charte, et non une opacite
           * choisie a la main : une teinte inventee sort du theme et derive au
           * premier changement de charte. Voir `docs/REVUE-THEME-COULEUR.md`.
           *
           * Aucune confusion avec la barre de selection groupee, qui partage
           * la famille mais pas la forme : elle est une carte encadree et
           * arrondie, posee en retrait ; cette bande file d'un bord a l'autre.
           */
          className="flex items-center gap-2 border-y border-border bg-primary-soft px-5 py-2"
        >
          {/* `py-1` laisse passer l'anneau de focus, que le defilement
              rognerait sinon. */}
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 pe-2">
          {/*
            * Chaque critere actif : son menu, puis sa croix.
            *
            * Deux commandes reunies dans un meme cadre plutot qu'un bouton
            * unique — imbriquer un bouton dans un bouton n'est pas du HTML
            * valide, et `docs/REGLE-BADGE-VS-BOUTON.md` veut que ce qui se
            * clique ait la forme d'un bouton. Le chevron rouvre la liste des
            * valeurs sans passer par « Affiner la recherche », la croix retire
            * le critere.
            */}
          {activeChips.map((c) => (
            <div
              key={c.key}
              className="flex shrink-0 items-center rounded-lg border border-input bg-background shadow-xs"
            >
              {c.field ? (
                <Select value={c.field.value} onValueChange={c.field.set}>
                  <SelectTrigger
                    data-testid={`organization-chip-${c.key}`}
                    className="h-8 border-0 bg-transparent px-2.5 text-xs shadow-none focus-visible:ring-0"
                  >
                    {c.text}
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>{c.field.all}</SelectItem>
                    {c.field.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="px-2.5 text-xs">{c.text}</span>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                mode="icon"
                aria-label={SEARCH.REMOVE_FILTER(c.text)}
                data-testid={`organization-chip-clear-${c.key}`}
                onClick={c.clear}
                className="size-7 text-muted-foreground"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ))}
          </div>

          {/*
            * Les actions, dans leur propre zone.
            *
            * Epinglees hors du defilement — sinon elles s'eloigneraient a
            * mesure qu'on ajoute des criteres. Le filet et le fond opaque les
            * separent des pastilles : sans eux, la derniere pastille passait
            * **sous** les boutons et paraissait coupee au hasard plutot que
            * tronquee par un bord.
            */}
          {/* `-my-2 -me-5` annulent les marges de la bande : la zone file
              jusqu'au bord de la carte, au lieu de laisser un liseré azur
              derriere elle. */}
          <div className="-my-2 -me-5 flex shrink-0 items-center gap-1 self-stretch border-s border-border bg-card ps-3 pe-4">
          {/*
            * En icones : deux libelles prenaient plus de place que les
            * criteres qu'ils accompagnent. L'infobulle porte le sens, et la
            * regle du projet admet le bouton-icone — un rond portant une seule
            * icone ne se lit pas comme une etiquette.
            */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                mode="icon"
                aria-label={SEARCH.COPY_LINK}
                data-testid="organization-copy-link"
                onClick={() => {
                  void navigator.clipboard.writeText(window.location.href);
                  toast.success(SEARCH.LINK_COPIED);
                }}
                className="text-muted-foreground"
              >
                <Link2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{SEARCH.COPY_LINK}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                mode="icon"
                aria-label={SEARCH.RESET}
                data-testid="organization-filters-reset"
                onClick={resetFilters}
                className="text-muted-foreground"
              >
                <RotateCcw />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{SEARCH.RESET}</TooltipContent>
          </Tooltip>
          </div>
        </div>
    ) : null;

  const lastParams = useRef<OrganizationListParams | null>(null);
  // Le formateur ne l'a pas : ni cases à cocher, ni barre.
  const canBulk = useMeStore((s) => s.hasPermission(PERMISSIONS.ORGANIZATIONS.BULK));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionKey, setSelectionKey] = useState(0);
  /*
   * La page vit ici et non dans la table : la navigation fiche a fiche
   * (SPEC-22) change de page depuis le panneau, et la liste doit se refermer
   * sur la page de la derniere fiche vue.
   */
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  /* Remonter la table par sa cle est ce qui vide sa selection. Trois raisons
     de le faire — un critere change, l'utilisateur annule, une action vient de
     s'appliquer — et un increment brut ne dit aucune des trois. Le remontage
     ramenait aussi a la premiere page ; la page vivant desormais ici, on l'y
     ramene nous-memes. */
  const clearSelection = useCallback(() => {
    setSelectionKey((k) => k + 1);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }, []);

  /* Les lignes de la page affichee, pour la navigation. Valeurs stables
     seulement — la liste vide du chargement est neuve a chaque rendu, et
     `onDataChange` est rappele a chaque rendu : une nouvelle reference
     relancerait le rendu sans fin. */
  const [pageRows, setPageRows] = useState<OrganizationListItem[]>(EMPTY_ARRAY);
  const [pageMeta, setPageMeta] = useState<PaginationMeta | undefined>();
  /** Total de la liste filtree, tel que la derniere reponse le donne. */
  const total = pageMeta?.total ?? 0;

  const navigation = useOrganizationNavigation({
    openedId,
    rows: pageRows,
    meta: pageMeta,
    pagination,
    setPagination,
    open: setOpenedId,
  });

  /*
   * Changer un critere vide la selection.
   *
   * « Tout ce qui correspond » est un accord sur un **ensemble**, pas sur un
   * nombre : le serveur rejoue les filtres au moment de l'action. Les laisser
   * bouger apres coup ciblait donc un ensemble que personne n'avait vu — et
   * l'ecran se contredisait, case d'en-tete decochee sous un bandeau annoncant
   * 2 049 fiches selectionnees, les identifiants d'avant ayant survecu hors de
   * la page affichee.
   *
   * La signature ne porte que les valeurs **envoyees**, pas `filterFields`
   * entier : ses options arrivent avec leurs requetes, et viderait la
   * selection au chargement des referentiels.
   */
  /* Pas de `useMemo` : la dependance est une **chaine**, que React compare par
     valeur. La memoriser n'eviterait qu'un `join` de treize elements, au prix
     d'un tableau de dependances de plus a tenir a jour. */
  const filterSignature = [
    ...filterFields.map((f) => `${f.key}=${f.debounced}`),
    `department=${debouncedDepartment.trim()}`,
    `incomplete=${debouncedIncompleteOnly}`,
  ].join('&');

  /* Au premier rendu il n'y a rien a vider, et remonter la table y relancerait
     sa requete pour rien. */
  const knownSignature = useRef(filterSignature);
  useEffect(() => {
    if (knownSignature.current === filterSignature) return;
    knownSignature.current = filterSignature;
    clearSelection();
  }, [filterSignature, clearSelection]);

  const buildParams = useCallback(
    (pagination: { pageIndex: number; pageSize: number }, search: string) => {
      const params = {
        page: pagination.pageIndex + 1,
        limit: pagination.pageSize,
        search: search || undefined,
        type: debouncedType === FILTER_ALL ? undefined : debouncedType,
        salesStatus:
          debouncedSalesStatus === FILTER_ALL
            ? undefined
            : (debouncedSalesStatus as SalesStatus),
        customerStatus:
          debouncedCustomerStatus === FILTER_ALL
            ? undefined
            : (debouncedCustomerStatus as CustomerStatus),
        priority:
          debouncedPriority === FILTER_ALL
            ? undefined
            : (debouncedPriority as Priority),
        department: debouncedDepartment.trim() || undefined,
        solution: debouncedSolution === FILTER_ALL ? undefined : debouncedSolution,
        tag: debouncedTag === FILTER_ALL ? undefined : debouncedTag,
        // 99 et non 100 : le contrat est inclusif, 100 ramenerait toute la base.
        completenessMax: debouncedIncompleteOnly ? 99 : undefined,
        /* `region` et `department` se cumulent en ET : demander la Normandie
           et le 89 ne ramene rien — verifie en direct, ce n'est pas un
           defaut. La barre les montre donc tous les deux. */
        region: debouncedRegion === FILTER_ALL ? undefined : debouncedRegion,
        leadSource:
          debouncedLeadSource === FILTER_ALL ? undefined : debouncedLeadSource,
        salesRepId:
          debouncedSalesRepId === FILTER_ALL ? undefined : debouncedSalesRepId,
        campaignId:
          debouncedCampaignId === FILTER_ALL ? undefined : debouncedCampaignId,
        openOn:
          debouncedOpenOn === FILTER_ALL
            ? undefined
            : (debouncedOpenOn as OpeningDay),
        bracket: debouncedBracket === FILTER_ALL ? undefined : debouncedBracket,
      } satisfies OrganizationListParams;
      lastParams.current = params;
      return params;
    },
    [
      debouncedType,
      debouncedSalesStatus,
      debouncedCustomerStatus,
      debouncedPriority,
      debouncedDepartment,
      debouncedSolution,
      debouncedTag,
      debouncedIncompleteOnly,
      debouncedRegion,
      debouncedLeadSource,
      debouncedSalesRepId,
      debouncedCampaignId,
      debouncedOpenOn,
      debouncedBracket,
    ],
  );

  return (
    <>
      <CreateOrganizationWindow
        open={openCreate}
        onOpenChange={setOpenCreate}
        // On enchaine sur la fiche creee : c'est la ou l'utilisateur va
        // completer ce que la creation ne demande pas.
        onCreated={(id) => setOpenedId(id)}
      />
      <OrganizationPanel
        organizationId={openedId}
        onOpenChange={(next) => !next && setOpenedId(null)}
        navigation={navigation}
      />
      <ReusableTable<
      OrganizationListItem,
      OrganizationListParams,
      ReturnType<typeof useOrganizations>
    >
      columns={columns}
       
      useData={useOrganizations}
      getData={getData}
      getMeta={getMeta}
      buildParams={buildParams}
      /* `key` : vider la sélection après une action groupée demande de
         remonter la table, qui garde son état de cases cochées. */
      key={selectionKey}
      enableRowSelection={canBulk}
      onSelectedIdsChange={setSelectedIds}
      pagination={pagination}
      onPaginationChange={setPagination}
      onDataChange={(result) => {
        setPageRows(
          result.organizations.length ? result.organizations : EMPTY_ARRAY,
        );
        setPageMeta(result.meta);
      }}
      subHeader={
        <>
          {activeFiltersBand}
          {canBulk && selectedIds.length > 0 ? (
          <OrganizationsBulkBar
            ids={selectedIds}
            total={total}
            /* Les filtres tels que la liste les a envoyés — jamais une copie
               reconstruite, qui divergerait. */
            filters={stripPagination(lastParams.current)}
            onClear={clearSelection}
            onDone={(done) => {
              clearSelection();
              /*
               * La fiche ouverte vit dans l'URL : une suppression groupee qui
               * l'emporte laisserait le panneau ouvert sur une fiche disparue,
               * que le rechargement ferait echouer en 404. En `selectAll` on
               * ne sait pas ce qui a ete pris — la fermer est le seul choix
               * sur.
               */
              if (
                done.action === 'DELETE' &&
                openedId &&
                (done.allMatching || done.ids.includes(openedId))
              ) {
                setOpenedId(null);
              }
            }}
          />
          ) : null}
        </>
      }
      enableSearch
      searchPlaceholder={SEARCH.PLACEHOLDER}
      searchToolTipText={SEARCH.TOOLTIP}
      headerFilters={headerFilters}
      hasActiveFilters={hasActiveFilters}
      toolbarActions={
        <>
          {/* A droite, contre les actions : sa largeur change avec le filtrage
              — « 34 969 organismes » puis « 545 sur 34 969 » — et poussait le
              bouton Filtres de 40 px des le premier critere. Ici il n'a plus
              de voisin a deplacer. */}
          {baseTotal > 0 ? (
            <Badge
              variant="secondary"
              appearance="outline"
              data-testid="organization-count"
              className="tabular-nums"
            >
              {total === baseTotal
                ? SEARCH.COUNT(total)
                : SEARCH.COUNT_FILTERED(total, baseTotal)}
            </Badge>
          ) : null}

          {canCreate ? (
            <Button
              data-testid="organization-create-btn"
              onClick={() => setOpenCreate(true)}
            >
              <CirclePlus />
              {CREATE_ORGANIZATION_UI.TITLE}
            </Button>
          ) : null}
        </>
      }
      emptyTableMessage={
        <EmptyTableComponent
          hasPermission={canCreate}
          illustration={EMPTY_STATE.ILLUSTRATION}
          title={EMPTY_STATE.TITLE}
          description={[...EMPTY_STATE.DESCRIPTION]}
          tip={{
            title: EMPTY_STATE.TIP.TITLE,
            content: EMPTY_STATE.TIP.CONTENT,
          }}
          onClick={() => setOpenCreate(true)}
          buttonIcon={<CirclePlus />}
          buttonText={CREATE_ORGANIZATION_UI.TITLE}
          buttonId="organization-create-btn"
          />
        }
      />
    </>
  );
}
