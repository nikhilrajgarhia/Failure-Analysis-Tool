import { createBrowserRouter } from 'react-router';
import { Login } from './Login';
import { Root } from './Root';
import { Dashboard } from './Dashboard';
import { Comparison } from './Comparison';
import { CommonFailures } from './CommonFailures';
import { ExpectedFailures } from './ExpectedFailures';
import { AdminOverview } from './AdminOverview';

export const router = createBrowserRouter([
  {
    path: '/login',
    Component: Login,
  },
  {
    path: '/',
    Component: Root,
    children: [
      { index: true, Component: Dashboard },
      { path: 'comparison', Component: Comparison },
      { path: 'common-failures', Component: CommonFailures },
      { path: 'expected-failures', Component: ExpectedFailures },
      { path: 'admin', Component: AdminOverview },
    ],
  },
]);
