import type { Component } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { routes } from '../src/app/router'

/** The app's route table, with every page replaced by `page`, for tests of the app shell. */
export function stubRoutes(page: Component): RouteRecordRaw[] {
  return routes.map(route => ('component' in route && route.component ? { ...route, component: page } : route) as RouteRecordRaw)
}
