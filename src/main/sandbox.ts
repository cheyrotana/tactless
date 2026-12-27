import { app } from 'electron'

/** Only for tests: the app then works in this folder and leaves the real PC as it is. */
export const sandbox = app.isPackaged ? undefined : process.env['TACTLESS_SANDBOX']
