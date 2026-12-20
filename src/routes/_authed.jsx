import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
import Layout from "@/components/Layout";
import { OrgProvider } from "@/lib/OrgContext";
import { getMyOrganization } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed")({
  ssr: false,
  beforeLoad: requireSignedIn,
  loader: () => getMyOrganization(),
  errorComponent: AuthGateError,
  component: AuthedLayout,
});

function AuthedLayout() {
  const org = Route.useLoaderData();
  return (
    <OrgProvider value={org}>
      <Layout orgName={org?.organization?.name} role={org?.role}>
        <Outlet />
      </Layout>
    </OrgProvider>
  );
}
