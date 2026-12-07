import { formatInteger } from '@/shared/utils/string-utils';
import type { Tone } from '@/shared/constants/tone';
import type {
  CustomerStatus,
  Priority,
  SalesStatus,
} from '../types/organizationList';

/**
 * Libelles repris **tels quels** de la maquette V8 (`STAT_COM`, `STAT_CLIENT`,
 * `PRIORITES`), dans son ordre. La correspondance avec les enumerations du
 * contrat est exacte, valeur pour valeur.
 */
export const SALES_STATUS_LABELS: Record<SalesStatus, string> = {
  NOT_CONTACTED: 'Non contacté',
  TO_CONTACT: 'À contacter',
  IN_PROGRESS: 'En cours de prospection',
  MEETING_SCHEDULED: 'RDV programmé',
  CLOSED: 'Clôturé',
};

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  NOT_CUSTOMER: 'Non client',
  DEPLOYING: 'Client en déploiement',
  ACTIVE: 'Client actif',
  SUSPENDED: 'Client suspendu',
  TERMINATED: 'Client résilié',
  LOST_BEFORE_GOLIVE: 'Client perdu avant production',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: 'Basse',
  NORMAL: 'Normale',
  HIGH: 'Haute',
};

/**
 * Couleur de chaque valeur, a cote de son libelle.
 *
 * Une progression : on ne contacte pas encore (neutre), on doit contacter
 * (info), on prospecte (marque), un rendez-vous est pose (alerte, il engage
 * une date), c'est clos (neutre a nouveau). Le neutre encadre le parcours,
 * la couleur marque ce qui est en cours.
 */
export const SALES_STATUS_TONES: Record<SalesStatus, Tone> = {
  NOT_CONTACTED: 'secondary',
  TO_CONTACT: 'info',
  IN_PROGRESS: 'primary',
  MEETING_SCHEDULED: 'warning',
  CLOSED: 'secondary',
};

/**
 * Le client actif est le seul succes ; suspendu et resilie sont des alertes
 * de gravite croissante. « Non client » reste neutre : c'est l'etat de depart
 * de toute fiche, le colorer ferait clignoter la liste entiere.
 */
export const CUSTOMER_STATUS_TONES: Record<CustomerStatus, Tone> = {
  NOT_CUSTOMER: 'secondary',
  DEPLOYING: 'info',
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  TERMINATED: 'destructive',
  LOST_BEFORE_GOLIVE: 'destructive',
};

/** Seule la priorite haute merite d'attirer l'oeil ; sinon la colonne crie. */
export const PRIORITY_TONES: Record<Priority, Tone> = {
  LOW: 'secondary',
  NORMAL: 'secondary',
  HIGH: 'destructive',
};

export const ORGANIZATIONS_UI = {
  /**
   * Fiche ouverte, portee par l'URL — meme principe que le panneau de
   * Parametres. Sans cela, un doublon signale a la creation ne pouvait pas
   * etre propose a l'ouverture : il n'y avait aucune adresse a viser.
   */
  PANEL_PARAM: 'fiche',
  /** Onglet ouvert du panneau : un lien depuis l'agenda vise les actions. */
  TAB_PARAM: 'onglet',
  /** Ligne a mettre en avant dans l'onglet, s'il en gere une. */
  ANCHOR_PARAM: 'action',

  TITLE: 'Organismes',
  SUBTITLE:
    'La base de référence : communes, syndicats, EPCI, crèches et associations gestionnaires, avec leur environnement périscolaire et leur suivi.',

  TABLE_HEADERS: {
    NAME: 'Organisme',
    TYPE: 'Type',
    DEPARTMENT: 'Dépt.',
    POPULATION: 'Population',
    BRACKET: 'Strate',
    SOLUTION: 'Solution en place',
    SALES_STATUS: 'Statut commercial',
    CUSTOMER_STATUS: 'Statut client',
    PRIORITY: 'Priorité',
    NEXT_ACTIVITY: 'Prochaine action',
    SALES_REP: 'Commercial',
    ACTIONS: 'Actions',
  },

  SEARCH: {
    /* SPEC-26 : l'API cherche aussi le telephone et l'e-mail de la fiche, et
       le nom, le telephone et l'e-mail de ses contacts. Le libelle conseille
       par le handoff (« Nom, ville, SIRET, contact, telephone ou e-mail ») est
       coupe dans un champ de 240 px : la barre dit l'essentiel, l'infobulle
       ouverte au survol et au focus donne le detail. */
    PLACEHOLDER: 'Nom, ville, SIRET, contact…',
    TOOLTIP: [
      'Retrouvez un organisme par :',
      '• son nom, sa ville ou le début de son SIRET ;',
      '• son téléphone ou son e-mail ;',
      '• le nom, le téléphone ou l’e-mail de l’un de ses contacts.',
      'Un numéro se cherche à partir de 4 chiffres, avec ou sans espaces ; un e-mail, même en partie.',
      'Hors de votre secteur, seuls le nom, la ville et le SIRET sont cherchés.',
    ].join('\n'),
    ALL_TYPES: 'Tous les types',
    ALL_SALES_STATUSES: 'Statut commercial',
    ALL_CUSTOMER_STATUSES: 'Statut client',
    ALL_PRIORITIES: 'Toutes priorités',
    TYPE_PLACEHOLDER: 'Type',
    DEPARTMENT_PLACEHOLDER: 'Dépt.',
    ALL_SOLUTIONS: 'Toutes solutions',
    ALL_REGIONS: 'Toutes régions',
    ALL_LEAD_SOURCES: 'Toutes origines',
    ALL_SALES_REPS: 'Tous commerciaux',
    /** Campagnes du projet — SPEC-24 : la liste ne garde que leur cible. */
    ALL_CAMPAIGNS: 'Toutes campagnes',
    /**
     * Jour d'ouverture declare — filtre `openOn`, arrive le 06/09/2026.
     *
     * Les 421 fiches sans horaires n'apparaissent sous aucun jour : le filtre
     * restreint donc deux fois, sur le jour **et** sur la presence d'horaires.
     */
    ANY_DAY: 'N’importe quel jour',
    /** Strates de la grille **active** du projet : jamais une liste en dur. */
    ALL_BRACKETS: 'Toutes strates',
    /** Un lien partage peut porter une strate d'une grille tarifaire remplacee. */
    BRACKET_GONE:
      'La strate du lien n’existe plus dans la grille tarifaire : le filtre a été retiré.',
    COPY_LINK: 'Copier le lien',
    LINK_COPIED: 'Lien copié — il rejoue les mêmes filtres.',
    ALL_TAGS: 'Toutes étiquettes',
    /** Le bouton qui ouvre les criteres replies, et le compte de ceux qui agissent. */
  FILTERS: 'Filtres',
  /**
   * Le compte, filtre ou non.
   *
   * `meta.total` suit les filtres, il ne dit donc pas a lui seul si la base
   * est vide ou seulement le filtre trop etroit. « 0 sur 160 » le dit, et
   * evite qu'on croie la base perdue apres un filtre malheureux.
   */
  COUNT: (n: number) =>
    `${formatInteger(n)} organisme${n > 1 ? 's' : ''}`,
  COUNT_FILTERED: (shown: number, all: number) =>
    `${formatInteger(shown)} sur ${formatInteger(all)}`,
  FILTERS_TITLE: 'Affiner la recherche',
  /**
   * Un critere dont le menu se peuple depuis une route interdite.
   *
   * Il reste **affiche et inerte**, jamais masque : un critere qui disparait
   * laisse croire qu'il n'existe pas, alors qu'il manque seulement un droit.
   * On dit lequel, en nommant la donnee et non la permission — « la liste des
   * utilisateurs », pas « users:read ».
   */
  FILTER_NO_ACCESS: (what: string) =>
    `Filtre indisponible : vous n’avez pas accès ${what}.`,
  NO_ACCESS_USERS: 'à la liste des utilisateurs du projet',
  NO_ACCESS_CAMPAIGNS: 'à la liste des campagnes du projet',
  /**
   * Le filtre « Commercial » sans `users:read` : seul son propre nom est
   * proposé, ce qui laisse filtrer sur ses fiches — plutôt qu'un menu vide.
   */
  SALES_REP_ONLY_ME: 'Seul votre nom est proposé : la liste des utilisateurs du projet ne vous est pas accessible.',
  /**
   * Restreindre les régions proposées au périmètre de la personne.
   *
   * Ce n'est pas un filtre de plus : le serveur intersecte **toujours** avec
   * le périmètre. Le basculement décide seulement des régions qu'on propose —
   * les siennes, ou les quatorze. Il n'a donc de sens que pour quelqu'un qui a
   * un périmètre géographique ; sans cela, les deux modes rendent la même
   * table et le basculement est masqué.
   */
  WITHIN_SCOPE: 'Mon secteur',
  WITHIN_SCOPE_HINT:
    'Ne proposer que les régions de votre périmètre. Décoché, les quatorze régions sont proposées.',
  /** Le panneau ne se ferme plus en posant un critere : on le referme soi-meme. */
  FILTERS_CLOSE: 'Fermer les filtres',
  /**
   * Le nom du critere devant sa valeur : « Statut : A contacter ».
   *
   * Un filtre replie qu'on a oublie fait lire une liste tronquee pour une
   * liste complete. Les pastilles le disent, et se retirent d'un clic sans
   * rouvrir le panneau.
   */
  CHIPS: {
    TYPE: 'Type',
    SALES_STATUS: 'Statut commercial',
    CUSTOMER_STATUS: 'Statut client',
    PRIORITY: 'Priorité',
    SOLUTION: 'Solution',
    TAG: 'Étiquette',
    REGION: 'Région',
    LEAD_SOURCE: 'Origine',
    SALES_REP: 'Commercial',
    CAMPAIGN: 'Campagne',
    OPEN_ON: 'Ouvert le',
    BRACKET: 'Strate',
    INCOMPLETE: 'Fiches incomplètes',
  },
  REMOVE_FILTER: (label: string) => `Retirer le filtre ${label}`,

  RESET: 'Réinitialiser',
    INCOMPLETE_ONLY: 'Fiches incomplètes',
  },

  RESTRICTED: {
    /** Meme intention que le `tr.restricted` de la V8. */
    HINT: 'hors de votre périmètre',
  },

  UNASSIGNED: 'Non affecté',
  EMPTY_VALUE: '—',

  EMPTY_STATE: {
    ILLUSTRATION: '/media/illustrations/projects.svg',
    TITLE: 'Aucun organisme',
    DESCRIPTION: [
      'Aucun organisme ne correspond à votre recherche.',
      'Créez une fiche pour commencer à prospecter.',
    ],
    TIP: {
      TITLE: 'Le registre officiel remplit la fiche pour vous',
      CONTENT:
        'À la création, une recherche par nom ou par SIRET pré-remplit l’adresse, le code INSEE et le département.',
    },
  },

  ACTIONS: {
    NEW: 'Nouvel organisme',
  },

  ERRORS: {
    FETCH: 'Impossible de charger les organismes',
  },
} as const;

/**
 * Le sélecteur d'organisme — recherche serveur.
 *
 * `GET /organizations` plafonne à cent lignes par page : une liste déroulante
 * simple s'arrêtait au centième organisme sans le dire. On cherche donc, et on
 * annonce ce qui reste au-delà des résultats montrés.
 */
export const ORGANIZATION_PICKER = {
  PLACEHOLDER: 'Choisir un organisme',
  SEARCH: 'Nom, ville ou SIRET…',
  EMPTY: 'Aucun organisme ne correspond',
  /** Hors périmètre, le serveur refuse la création : la ligne reste inerte. */
  RESTRICTED: (name: string) => `${name} — hors de votre périmètre`,
  MORE: (shown: number, total: number) =>
    `${shown} sur ${total} — affinez votre recherche`,
} as const;
