import type { InjectionKey } from 'vue'

/** Where a page puts controls that belong in the header, such as End session. */
export const headerActionTarget = '#page-header-action'

/** Header details a page sets while it is showing, overriding its route's title. */
export interface PageHeader {
  /** Title in place of the route's title, such as "Session complete". */
  title: string | null
  /** The study session in progress, which replaces the tabs with progress. */
  session: { position: number, total: number } | null
}

export const pageHeaderKey: InjectionKey<PageHeader> = Symbol('pageHeader')
