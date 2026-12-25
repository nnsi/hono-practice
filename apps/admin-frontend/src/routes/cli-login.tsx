import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

type CliLoginSearch = {
  port?: string;
  state?: string;
  code_challenge?: string;
};

// router は検索パラメータを JSON として読むため、port は数値で届く
function toText(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
}

export const Route = createFileRoute("/cli-login")({
  validateSearch: (search: Record<string, unknown>): CliLoginSearch => ({
    port: toText(search.port),
    state: toText(search.state),
    code_challenge: toText(search.code_challenge),
  }),
  component: lazyRouteComponent(
    () => import("../components/cliLogin/CliLoginPage"),
    "CliLoginPage",
  ),
});
