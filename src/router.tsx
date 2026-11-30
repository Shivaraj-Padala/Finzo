import { createRootRoute, createRoute, createRouter, lazyRouteComponent } from '@tanstack/react-router'
import { RouteErrorPage } from '@/app/error-boundary'
import { RootLayout } from '@/app/root-layout'
import { NotFoundPage } from '@/app/not-found'
import { monthSearchSchema, transactionsSearchSchema } from '@/features/transactions/search'

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: monthSearchSchema,
  component: lazyRouteComponent(() => import('@/features/dashboard/dashboard-page'), 'DashboardPage'),
})

const transactionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/transactions',
  validateSearch: transactionsSearchSchema,
  component: lazyRouteComponent(() => import('@/features/transactions/transactions-page'), 'TransactionsPage'),
})

const transactionDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/transactions/$transactionId',
  component: lazyRouteComponent(() => import('@/features/transactions/transaction-detail-page'), 'TransactionDetailPage'),
})

const insightsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/insights',
  validateSearch: monthSearchSchema,
  component: lazyRouteComponent(() => import('@/features/insights/insights-page'), 'InsightsPage'),
})

const plansRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans',
  component: lazyRouteComponent(() => import('@/features/plans/plans-page'), 'PlansPage'),
})

const budgetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans/budgets',
  validateSearch: monthSearchSchema,
  component: lazyRouteComponent(() => import('@/features/budgets/budgets-page'), 'BudgetsPage'),
})

const billsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans/bills',
  component: lazyRouteComponent(() => import('@/features/recurring/bills-page'), 'BillsPage'),
})

const incomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans/income',
  validateSearch: monthSearchSchema,
  component: lazyRouteComponent(() => import('@/features/income/income-page'), 'IncomePage'),
})

const loansRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans/loans',
  component: lazyRouteComponent(() => import('@/features/loans/loans-page'), 'LoansPage'),
})

const loanDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans/loans/$loanId',
  component: lazyRouteComponent(() => import('@/features/loans/loan-detail-page'), 'LoanDetailPage'),
})

const goalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/plans/goals',
  component: lazyRouteComponent(() => import('@/features/goals/goals-page'), 'GoalsPage'),
})

const moreRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/more',
  component: lazyRouteComponent(() => import('@/features/settings/more-page'), 'MorePage'),
})

const accountsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/more/accounts',
  component: lazyRouteComponent(() => import('@/features/accounts/accounts-page'), 'AccountsPage'),
})

const accountDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/more/accounts/$accountId',
  component: lazyRouteComponent(() => import('@/features/accounts/account-detail-page'), 'AccountDetailPage'),
})

const categoriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/more/categories',
  component: lazyRouteComponent(() => import('@/features/categories/categories-page'), 'CategoriesPage'),
})

const paymentMethodsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/more/payment-methods',
  component: lazyRouteComponent(() => import('@/features/categories/payment-methods-page'), 'PaymentMethodsPage'),
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  transactionsRoute,
  transactionDetailRoute,
  insightsRoute,
  plansRoute,
  budgetsRoute,
  billsRoute,
  incomeRoute,
  loansRoute,
  loanDetailRoute,
  goalsRoute,
  moreRoute,
  accountsRoute,
  accountDetailRoute,
  categoriesRoute,
  paymentMethodsRoute,
])

export const router = createRouter({
  routeTree,
  // Matches Vite's `base` so the app works when hosted under a sub-path (GitHub Pages).
  basepath: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
  defaultPreload: 'intent',
  defaultViewTransition: true,
  scrollRestoration: true,
  defaultPendingMs: 400,
  defaultErrorComponent: RouteErrorPage,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
