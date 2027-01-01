/** WatchPlugin.java. The website has none: a browser can't stay connected to a watch. */
import { Capacitor, registerPlugin } from '@capacitor/core'

export const isWatchSupported = Capacitor.getPlatform() === 'android'
export const Watch = isWatchSupported ? registerPlugin('Watch') : null
