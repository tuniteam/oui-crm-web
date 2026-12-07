/**
 * La croix de fermeture d'une surface superposee — fenetre ou panneau.
 *
 * Elle est parfois le **seul** moyen de refermer : elle doit se viser sans
 * effort. D'ou une cible de 44 px autour d'une icone de 32, et un fond au
 * survol qui montre ou l'on clique.
 *
 * Partagee entre `dialog` et `sheet` : deux croix qui se ressemblent a peu pres
 * finissent toujours par diverger.
 */

/** Cible de la croix, reprise par les commandes posees a cote d'elle. */
export const OVERLAY_CLOSE_SIZE_CLASS = 'size-11';

/** Icone de la croix, meme raison. */
export const OVERLAY_CLOSE_ICON_CLASS = 'size-8';

export const OVERLAY_CLOSE_CLASS = `cursor-pointer absolute end-2 top-2 grid ${OVERLAY_CLOSE_SIZE_CLASS} place-items-center rounded-md opacity-70 ring-offset-background transition-colors hover:bg-accent hover:opacity-100 disabled:pointer-events-none`;
