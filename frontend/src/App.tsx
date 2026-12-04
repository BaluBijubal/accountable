import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router';
import { useMe } from './api/me';
import { useSession } from './auth/SessionProvider';
import { SignIn } from './auth/SignIn';
import { BackendDown, SignInServiceDown } from './components/BackendDown';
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

/** Signed in: the person, for the menu, and the shell at the address asked for. */
function SignedIn() {
  useMe();
  return <RouterProvider router={router} />;
}

/**
 * The sign-in screen until there's a session (SI1). The address stays as it was, so signing in
 * shows the page asked for. When the sign-in service can't say whether there is one, a notice
 * says so in its place (concern 20). The shell has its own backend notice; before it, this one.
 */
export function App() {
  const { status } = useSession();
  if (status === 'signed-in') return <SignedIn />;
  return (
    <>
      {status === 'signed-out' && <SignIn />}
      {status === 'unreachable' && <SignInServiceDown />}
      <BackendDown />
    </>
  );
}
