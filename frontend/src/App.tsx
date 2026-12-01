import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router';
import { Shell } from './components/Shell';
import { Dashboard } from './screens/Dashboard/Dashboard';
import { Organizations } from './screens/Organizations';
import { Contacts } from './screens/Contacts';
import { Deals } from './screens/Deals';
import { OrganizationPage } from './screens/OrganizationPage';
import { ContactPage } from './screens/ContactPage';
import { DealPage } from './screens/DealPage';
import { Pipeline } from './screens/Pipeline/Pipeline';
import { PageNotFound } from './screens/PageNotFound';

/** Every section and record has its own address (SH2). */
export const routes: RouteObject[] = [
  {
    element: <Shell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'organizations', element: <Organizations /> },
      { path: 'organizations/:id', element: <OrganizationPage /> },
      { path: 'contacts', element: <Contacts /> },
      { path: 'contacts/:id', element: <ContactPage /> },
      { path: 'deals', element: <Deals /> },
      { path: 'deals/:id', element: <DealPage /> },
      { path: 'pipeline', element: <Pipeline /> },
      { path: '*', element: <PageNotFound /> },
    ],
  },
];

const router = createBrowserRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}
