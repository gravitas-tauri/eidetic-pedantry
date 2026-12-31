import type { InjectionKey } from 'vue'

/** Where a page puts controls that belong in the header: before the title, such as Cancel. */
export const headerStartTarget = '#page-header-start'
/** After the title, such as End session or Save. */
export const headerActionTarget = '#page-header-action'

/** Header details a page sets while it is showing, overriding its route's title. */
export interface PageHeader {
  /** Title in place of the route's title, such as "Session complete". */
  title: string | null
  /** The study session in progress, which replaces the tabs with progress. */
  session: { position: number, total: number } | null
  /** A form has put Cancel and Save in the header, in place of the back link. */
  form: boolean
}

export const pageHeaderKey: InjectionKey<PageHeader> = Symbol('pageHeader')
