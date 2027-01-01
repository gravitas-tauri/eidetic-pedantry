/** The separate app that connects to sync with synthetic histories. */
export const syncTestMode = import.meta.env.MODE === 'sync-test'
export const demoMode = import.meta.env.DEV && import.meta.env.MODE !== 'test' && !syncTestMode && import.meta.env.VITE_DEMO_DATA !== '0'
export const databaseName = demoMode ? 'eidetic-pedantry-demo' : syncTestMode ? 'eidetic-pedantry-sync-test' : 'eidetic-pedantry'
